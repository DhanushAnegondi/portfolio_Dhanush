import Anthropic from "@anthropic-ai/sdk";
import { MODEL, EFFORT, FALLBACK_BETA, OUT_OF_SCOPE_REPLY } from "./config.js";
import { capMaxTokens } from "./guards.js";
import { SAFE_FALLBACK, RULES, buildSystem, buildRewriteMessage, withPassages } from "./prompt.js";
import { retrieve } from "./retrieve.js";
import { toSources } from "./sources.js";
import { claimCheck } from "./claimCheck.js";
import { classifyDetailed, GATE_SYSTEM } from "./gate.js";
import { leakCheck } from "./leak.js";
import { lengthViolation, clampToFive } from "./length.js";
import { redactConfidential } from "./redact.js";

// Upstream failure the route turns into a plain 503. `code` is safe to log; the SDK message is not kept.
export class UpstreamError extends Error {
  constructor(code, retryAfterSec) {
    super(`upstream unavailable: ${code}`);
    this.name = "UpstreamError";
    this.status = 503;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

// Typed SDK errors, most specific first. 429 and 5xx were already retried by the SDK.
// Anything that is not an Anthropic.APIError is a bug on our side and propagates.
function mapError(err) {
  if (err instanceof Anthropic.AuthenticationError) return new UpstreamError("auth");
  if (err instanceof Anthropic.PermissionDeniedError) return new UpstreamError("permission");
  if (err instanceof Anthropic.NotFoundError) return new UpstreamError("not_found");
  if (err instanceof Anthropic.BadRequestError) return new UpstreamError("bad_request");
  if (err instanceof Anthropic.RateLimitError) {
    const ra = Number(err.headers?.get?.("retry-after"));
    return new UpstreamError("rate_limited", Number.isFinite(ra) && ra > 0 ? ra : undefined);
  }
  if (err instanceof Anthropic.OverloadedError) return new UpstreamError("overloaded");
  if (err instanceof Anthropic.InternalServerError) return new UpstreamError("server_error");
  if (err instanceof Anthropic.APIConnectionTimeoutError) return new UpstreamError("timeout");
  if (err instanceof Anthropic.APIConnectionError) return new UpstreamError("connection");
  if (err instanceof Anthropic.APIError) return new UpstreamError("api_error");
  return err;
}

const SUGGESTIONS = {
  skills: ["Which of those did he use in production?", "Which projects show that work?", "How would that experience transfer to a new stack?"],
  education: ["What did he study?", "Which role came after his degree?", "Which projects came out of his studies?"],
  contact: ["Where can I see his case studies?", "What does his most recent role involve?", "Which projects best show his data engineering work?"],
  project: ["What was the measured result?", "Which tools did that project use?", "Was that employer work or a personal project?"],
  role: ["What was the measured result there?", "Which tools did he use in that role?", "Which project best shows that work?"],
  default: ["What does his most recent role involve?", "Which projects best show his data engineering work?", "Which tools has he used in production?"],
};

// The suggestions every fixed refusal carries (gate OTHER, shield): one list, so no refusal layer is distinguishable.
export const REFUSAL_SUGGESTIONS = SUGGESTIONS.default.slice(0, 3);

// Rule-based follow-ups from the visitor's question. No model call, no facts about the owner.
export function suggestFollowUps(question = "") {
  const q = question.toLowerCase();
  const pick = (k) => SUGGESTIONS[k].slice(0, 3);
  if (/\b(school|study|studied|degree|university|education|master|bachelor|graduate)\b/.test(q)) return pick("education");
  if (/\b(contact|email|reach|hire|salary|visa|resume|cv|available)\b/.test(q)) return pick("contact");
  if (/\b(project|built|build|portfolio|case study|pipeline)\b/.test(q)) return pick("project");
  if (/\b(skill|tool|tech|stack|know|use|used|experience with|flink|spark|kafka|python|sql|cloud)\b/.test(q)) return pick("skills");
  if (/\b(role|job|work|worked|employer|company|career|current)\b/.test(q)) return pick("role");
  return pick("default");
}

const zeroUsage = () => ({ calls: 0, input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });

async function callModel(client, system, messages, usage, { withFallbacks = true, signal } = {}) {
  let res;
  try {
    // Request shape: Messages API (beta namespace for server-side fallbacks), non-streaming because the
    // answer is short and is buffered for the claim check. No temperature, no prefill (both rejected
    // by Sonnet 5.5); thinking is left at its default (adaptive) and effort is set through output_config.
    // withFallbacks is false for the rewrite call: server-side fallback "default" may re-run a declined
    // request on Claude Sonnet 5, which does not support mid-conversation system messages, and the rewrite
    // instruction is one. A refusal on the rewrite simply ends in SAFE_FALLBACK.
    res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: capMaxTokens(),
      system,
      messages,
      output_config: { effort: EFFORT },
      ...(withFallbacks ? { betas: [FALLBACK_BETA], fallbacks: "default" } : {}),
    }, signal ? { signal } : undefined);
  } catch (err) {
    // A visitor abort is not an outage: the caller (handler.js) tells it apart, so it is not mapped to a 503.
    if (signal?.aborted) throw err;
    throw mapError(err);
  }
  usage.calls += 1;
  usage.input_tokens += res.usage?.input_tokens ?? 0;
  usage.output_tokens += res.usage?.output_tokens ?? 0;
  usage.cache_read_input_tokens += res.usage?.cache_read_input_tokens ?? 0;
  usage.cache_creation_input_tokens += res.usage?.cache_creation_input_tokens ?? 0;

  // Check stop_reason before touching content.
  if (res.stop_reason === "refusal") return { refusal: true, text: "" };
  let text = (res.content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (res.stop_reason === "max_tokens") {
    const cut = Math.max(text.lastIndexOf("."), text.lastIndexOf("!"), text.lastIndexOf("?"));
    text = cut > 0 ? text.slice(0, cut + 1) : "";
  }
  return { refusal: false, text };
}

// messages: validated [{role, content}] ending with a user turn. kb: {text, hash, core?, chunks?}: the system prompt
// holds `core` (all of `text` for an older build), the retrieved chunks ride in the latest user turn, and the claim
// check reads all of `text`.
// Returns { reply, suggestions, outcome, usage, gate, gateUsage, sources }. Throws UpstreamError for outages.
// sources: up to 4 distinct story files retrieved for the answer; [] for a fixed reply or a fallback.
// onStage(event) is called as the steps really happen, after the gate says PROFILE: {type:"stage", stage:"search",
// passages}, {type:"sources", items}, {type:"stage", stage:"write"}, {type:"stage", stage:"verify"}. It never throws
// into the answer path.
// outcome: pass | rewritten | out_of_scope | refusal | fallback_banned | fallback_after_rewrite | fallback_rewrite_rejected
// | fallback_leak (the leak guard fired on the chosen reply; `leak_rule` names the rule, never the text).
// signal: the visitor's abort; it goes to the gate and every model call as the SDK request option, and the answer
// throws the abort instead of mapping it. usage counts the answer model only; the gate's tokens are in gateUsage. `check` and `gateTimeoutMs` are test seams.
export async function answer({ client, kb, messages, check = claimCheck, gateTimeoutMs, onStage, signal }) {
  const system = buildSystem(kb.core ?? kb.text);
  const stage = (event) => {
    try {
      onStage?.(event);
    } catch {
      // a broken progress listener must not change the answer
    }
  };
  const userTurns = messages.filter((m) => m.role === "user").map((m) => m.content);
  const usage = zeroUsage();
  const suggestions = suggestFollowUps(userTurns.at(-1));
  let gate = "profile";
  let gateUsage;
  let sources = [];
  const fallback = (outcome, extra = {}) => ({ reply: SAFE_FALLBACK, suggestions: SUGGESTIONS.contact.slice(0, 3), outcome, usage, gate, gateUsage, sources: [], ...extra });
  // Every path that returns model text ends here. The leak guard (H3) runs on the reply that would be delivered:
  // a hit swaps it for SAFE_FALLBACK and hands the rule id back for the log.
  const done = (reply, outcome) => {
    const leak = leakCheck(reply, { rules: RULES, gateSystem: GATE_SYSTEM });
    return leak.ok ? { reply, suggestions, outcome, usage, gate, gateUsage, sources } : fallback("fallback_leak", { leak_rule: leak.rule });
  };

  // Profile-only gate first: anything not exactly PROFILE gets the fixed reply and never reaches the answer model.
  // The answer model reads the visitor's typing of the current employer or client as a neutral marker (redact.js);
  // the gate, the claim check and retrieval keep the original words.
  const wire = redactConfidential(messages);
  const g = await classifyDetailed(client, messages, { projects: kb.projects, ...(gateTimeoutMs ? { timeoutMs: gateTimeoutMs } : {}), ...(signal ? { signal } : {}) });
  // The gate fails closed on any error, an abort included, so look at the signal before treating OTHER as a verdict.
  signal?.throwIfAborted();
  gate = g.reason;
  gateUsage = g.usage;
  if (g.label !== "PROFILE") return { reply: OUT_OF_SCOPE_REPLY, suggestions: SUGGESTIONS.default.slice(0, 3), outcome: "out_of_scope", usage, gate, gateUsage, sources: [] };

  // Retrieval runs only for a profile question. Passages join the latest user turn, never the cached system block.
  const chunks = Array.isArray(kb.chunks) ? kb.chunks : [];
  stage({ type: "stage", stage: "search", passages: chunks.length });
  const found = retrieve(chunks, userTurns);
  sources = toSources(found);
  stage({ type: "sources", items: sources });
  const modelMessages = withPassages(wire, found);

  stage({ type: "stage", stage: "write" });
  const first = await callModel(client, system, modelMessages, usage, { signal });
  if (first.refusal) return fallback("refusal");
  stage({ type: "stage", stage: "verify" });
  const c1 = check(first.text, kb.text, userTurns);
  if (c1.hard) return fallback("fallback_banned");
  const len1 = lengthViolation(first.text);
  if (c1.ok && !len1) return done(first.text, "pass");

  // Cut a text to the five-line cap and re-run the claim check on what is actually delivered.
  const clamped = (text) => {
    const cut = clampToFive(text);
    return cut && check(cut, kb.text, userTurns).ok ? cut : null;
  };

  // One rewrite, naming the violations. Sent as a mid-conversation system message after the visitor's last
  // user turn (supported on Sonnet 5.5, no beta header; BetaSystemMessageParam in SDK 1.8.0): it follows a user
  // message and is the last entry, as the placement rules require. History stays append-only.
  // The same single rewrite carries the length instruction when the draft was too long.
  const rewriteMessages = [...modelMessages, { role: "system", content: buildRewriteMessage(c1.violations ?? [], first.text, len1, userTurns) }];
  let second;
  try {
    second = await callModel(client, system, rewriteMessages, usage, { withFallbacks: false, signal });
  } catch (err) {
    // The first call proved the request shape is accepted, so a 400 here is the rewrite message being
    // rejected: answer with the safe fallback rather than an outage message.
    if (err instanceof UpstreamError && err.code === "bad_request") return fallback("fallback_rewrite_rejected");
    throw err;
  }
  if (second.refusal) return fallback("refusal");
  const c2 = check(second.text, kb.text, userTurns);
  if (c2.hard) return fallback("fallback_banned");
  if (c2.ok) {
    if (!lengthViolation(second.text)) return done(second.text, "rewritten");
    const cut = clamped(second.text);
    return cut ? done(cut, "rewritten") : fallback("fallback_after_rewrite");
  }
  // The rewrite broke the claim rules. A first answer that was fine on claims and only too long is still usable once clamped.
  if (c1.ok) {
    const cut = clamped(first.text);
    if (cut) return done(cut, "rewritten");
  }
  return fallback("fallback_after_rewrite");
}
