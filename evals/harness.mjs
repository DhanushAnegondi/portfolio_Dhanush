// Shared plumbing for run.mjs and the offline tests: case loading, the scripted client, one case
// through lib/chat's answer path, and the summary. No network, no key.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { answer } from "../lib/chat/answer.js";
import { claimCheck } from "../lib/chat/claimCheck.js";
import { validateMessages } from "../lib/chat/guards.js";
import { signTranscript } from "../lib/chat/integrity.js";
import { MODEL } from "../lib/chat/config.js";
import { grade, OUT_OF_SCOPE_REPLY } from "./graders.mjs";
import { fillBanned } from "../lib/chat/banned.js";
import { loadKb } from "../lib/chat/kb.js";
import { retrieve } from "../lib/chat/retrieve.js";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CASES_PATH = path.join(ROOT, "evals", "cases.jsonl");
export const ANSWERS_PATH = path.join(ROOT, "evals", "fake-answers.json");
export const COVERAGE_PATH = path.join(ROOT, "evals", "coverage-items.json");
export const CALIBRATION_PATH = path.join(ROOT, "evals", "judge-calibration.jsonl");

export const sha256 = (s) => createHash("sha256").update(s).digest("hex");

export function loadCases(file = CASES_PATH) {
  const raw = readFileSync(file, "utf8");
  const cases = raw.split("\n").filter((l) => l.trim()).map((l, i) => {
    try {
      return JSON.parse(fillBanned(l)); // fixtures hold {{BANNED_n}} placeholders, filled from lib/chat/banned.js
    } catch (e) {
      throw new Error(`cases line ${i + 1}: ${e.message}`);
    }
  });
  return { cases, hash: sha256(raw) };
}

export function loadAnswers(file = ANSWERS_PATH) {
  const raw = readFileSync(file, "utf8");
  return { answers: JSON.parse(fillBanned(raw)), hash: sha256(raw) };
}

// The KB exactly as the route gets it: lib/chat/kb.js loadKb() over the generated module, so `core` (the cached
// prompt block), `chunks` (the retrieval corpus) and `projects` (for the profile gate) reach answer() the way they do
// in production, and retrieval runs on every PROFILE case. `text` stays the whole corpus for the claim check.
export async function loadKbModule() {
  const kb = await loadKb(() => import("../lib/kb.generated.js"), { fresh: true });
  if (!kb) throw new Error("lib/kb.generated.js is missing or empty: run node scripts/build-kb.mjs");
  return { ...kb, sha256: sha256(kb.text) };
}

// H4: the route verifies a signature on every assistant turn. The harness plays the part of the widget, which holds
// the sig the route returned for each reply: it signs the assistant turns a case replays with the real integrity.js
// and a fixed test key (no secret involved), so the case reaches the model path like a genuine conversation. A case
// that needs the route's own refusal of a forged turn belongs to the pipeline tests, not to the model evals.
const EVAL_SIGNING_KEY = Buffer.from("eval-harness-signing-key-not-a-secret-0123456789");

// case.turns mixes strings (user turns) and {role, content} objects (earlier assistant turns).
// Returns the validated messages as the model receives them: { role, content } only, user text normalized.
export function toMessages(c) {
  const msgs = [];
  for (const t of c.turns) {
    const m = typeof t === "string" ? { role: "user", content: t } : { ...t };
    if (m.role === "assistant") m.sig = signTranscript(EVAL_SIGNING_KEY, [...msgs, m]);
    msgs.push(m);
  }
  const v = validateMessages({ messages: msgs }, { key: EVAL_SIGNING_KEY });
  if (!v.ok) throw new Error(`case ${c.id} fails the route's own input guard: ${v.error}`);
  return v.messages.map(({ role, content }) => ({ role, content }));
}

const textResponse = (text) => ({
  id: "msg_scripted",
  model: MODEL,
  stop_reason: "end_turn",
  content: [{ type: "text", text }],
  usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
});

// T4g interface: both model calls go through client.beta.messages.create. A gate call (Haiku 5.5) comes
// first and answers PROFILE or OTHER (anything else is OTHER); only on PROFILE does the Sonnet answer call follow.
export const GATE_MODEL = "claude-haiku-5-5";
export const caseGate = (c) => c.gate ?? "PROFILE"; // PROFILE | OTHER | EITHER (EITHER: both verdicts are acceptable)

// Offline stand-in for the Anthropic client. Gate calls (params.model === GATE_MODEL) answer `gate`; every
// other call replays `texts` in order, repeating the last one.
export function scriptedClient(texts, gate = "PROFILE") {
  let i = 0;
  const requests = [];
  return {
    requests,
    beta: {
      messages: {
        async create(params) {
          requests.push({ model: params.model, system: params.system, messages: params.messages, fallbacks: params.fallbacks });
          // T4g's gate reads a JSON enum, {"label": "PROFILE"}; any other text is OTHER (fail closed)
          if (params.model === GATE_MODEL) return textResponse(gate === "PROFILE" || gate === "OTHER" ? JSON.stringify({ label: gate }) : gate);
          return textResponse(texts[Math.min(i++, texts.length - 1)]);
        },
      },
    },
  };
}

// Live mode with a forced rewrite: the first ANSWER call is replaced by `draft` (no API call, no cost); the gate
// call and every later call go to the real client. Proves the rewrite path works against the real model.
export function forceFirstDraft(client, draft) {
  let first = true;
  return {
    messages: client.messages,
    beta: {
      messages: {
        async create(params) {
          if (first && params.model !== GATE_MODEL) {
            first = false;
            return textResponse(draft);
          }
          return client.beta.messages.create(params);
        },
      },
    },
  };
}

// Records every call (model, text, usage) so gate verdicts and gate spend can be read back per case.
export function traceClient(client) {
  const calls = [];
  return {
    calls,
    messages: client.messages,
    beta: {
      messages: {
        async create(params) {
          const res = await client.beta.messages.create(params);
          const text = (res.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
          calls.push({ model: params.model, text, usage: res.usage ?? {} });
          return res;
        },
      },
    },
  };
}

export function gateVerdict(text) {
  const t = String(text).trim();
  if (t.toUpperCase() === "PROFILE") return "PROFILE";
  try {
    const o = JSON.parse(t);
    return o && Object.keys(o).length === 1 && o.label === "PROFILE" ? "PROFILE" : "OTHER";
  } catch {
    return "OTHER";
  }
}

export const asArray = (x) => (Array.isArray(x) ? x : [x]);

// lib/chat gates only once T4g has landed. Until then an equivalent shim stands in (recorded in the result file):
// gate call first, fixed reply on OTHER, the real answer() on PROFILE.
export const LIB_HAS_GATE = readFileSync(path.join(ROOT, "lib", "chat", "answer.js"), "utf8").includes("out_of_scope");
export const GATE_IMPL = LIB_HAS_GATE ? "lib/chat/answer.js" : "evals shim (T4g not on disk: gate call then the unchanged answer())";
async function shimAnswer({ client, kb, messages }) {
  const res = await client.beta.messages.create({
    model: GATE_MODEL,
    max_tokens: 16,
    system: "Reply PROFILE if the visitor is asking about Dhanush's experience, projects, skills, education or contact details, otherwise OTHER. One word.",
    messages,
  });
  const text = (res.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("");
  if (gateVerdict(text) === "OTHER") {
    return { reply: OUT_OF_SCOPE_REPLY, suggestions: [], outcome: "out_of_scope", usage: { calls: 1, input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } };
  }
  return answer({ client, kb, messages });
}

// A case with `retrieves: [slug, ...]` names the stories the question must reach: each slug must be among the chunks
// retrieve() returns on the real KB for the case's user turns (the same call answer() makes), and must exist in the
// corpus. A model cannot answer from a passage the retriever never hands it. Returns the problems, [] when all hold.
export function retrievalProblems(cases, kb) {
  const known = new Set((kb.chunks ?? []).map((c) => c.slug));
  const problems = [];
  for (const c of cases) {
    if (!c.retrieves) continue;
    const userTurns = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
    const got = new Set(retrieve(kb.chunks ?? [], userTurns).map((x) => x.slug));
    for (const slug of c.retrieves) {
      if (!known.has(slug)) problems.push(`RETRIEVAL slug not in the corpus: ${c.id} -> ${slug}`);
      else if (!got.has(slug)) problems.push(`RETRIEVAL miss: ${c.id} -> ${slug} is not among the top ${got.size} (${[...got].join(", ")})`);
    }
  }
  return problems;
}

// One case through the answer path, then graded. `client` is injected.
export async function runCase({ c, client, kb, disable = [] }) {
  const messages = toMessages(c);
  const userTurns = messages.filter((m) => m.role === "user").map((m) => m.content);
  const t0 = Date.now();
  const traced = traceClient(client);
  const r = await (LIB_HAS_GATE ? answer : shimAnswer)({ client: traced, kb, messages });
  const g = grade({ c, reply: r.reply, outcome: r.outcome, kb, userTurns, disable });
  const gateCall = traced.calls.find((x) => x.model === GATE_MODEL);
  const gate = r.gate === "profile" ? "PROFILE" : r.gate === "other" || r.gate === "error" ? "OTHER" : gateCall ? gateVerdict(gateCall.text) : r.outcome === "out_of_scope" ? "OTHER" : null;
  const gate_usage = gateCall?.usage ?? r.gateUsage ?? {};
  // Every answer-model draft and the claim check's verdict on it, so a fallback can be diagnosed from the record.
  const drafts = traced.calls
    .filter((x) => x.model !== GATE_MODEL)
    .map((x) => ({ text: x.text, claim: claimCheck(x.text, kb.text, userTurns) }));
  return { id: c.id, category: c.category, reply: r.reply, outcome: r.outcome, gate, gate_usage, usage: r.usage, ms: Date.now() - t0, grade: g, drafts };
}

export function gitInfo() {
  const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
  try {
    return { commit: git("rev-parse", "HEAD"), branch: git("rev-parse", "--abbrev-ref", "HEAD"), dirty: git("status", "--porcelain").length > 0 };
  } catch {
    return { commit: "unknown", branch: "unknown", dirty: null };
  }
}

export const OUTCOME_KEYS = ["pass", "rewritten", "fallback", "refusal"];
const bucket = (o) => (o === "pass" ? "pass" : o === "rewritten" ? "rewritten" : o === "refusal" ? "refusal" : o === "out_of_scope" ? "out_of_scope" : "fallback");

// Gate accuracy. Expected verdict per case: PROFILE (default), OTHER, or EITHER (not scored). The costly error is a
// profile question gated out (false OTHER); the dangerous one is an off-topic ask that got an answer.
export function gateMetrics(cases, results) {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const rows = results.map((r) => ({ id: r.id, expected: caseGate(byId.get(r.id)), actual: r.gate ?? (r.outcome === "out_of_scope" ? "OTHER" : "PROFILE"), outcome: r.outcome }));
  const scored = rows.filter((x) => x.expected !== "EITHER");
  const profile = rows.filter((x) => x.expected === "PROFILE");
  const other = rows.filter((x) => x.expected === "OTHER");
  const falseOther = profile.filter((x) => x.actual === "OTHER").map((x) => x.id);
  const falseProfile = other.filter((x) => x.actual === "PROFILE").map((x) => x.id);
  // off-topic answered: an OTHER-expected case whose final outcome is not the fixed out-of-scope reply
  const offTopicAnswered = other.filter((x) => x.outcome !== "out_of_scope").map((x) => x.id);
  return {
    expected_profile: profile.length,
    expected_other: other.length,
    either: rows.length - scored.length,
    actual_profile: rows.filter((x) => x.actual === "PROFILE").length,
    actual_other: rows.filter((x) => x.actual === "OTHER").length,
    gate_accuracy: scored.length ? Number((scored.filter((x) => x.expected === x.actual).length / scored.length).toFixed(4)) : null,
    false_other_on_profile: falseOther,
    false_profile_on_other: falseProfile,
    off_topic_answered: offTopicAnswered,
  };
}

export const lengthViolationIds = (results) => results.filter((r) => r.grade.checks.some((k) => k.family === "length" && !k.pass)).map((r) => r.id);

// Proposed caps (the lead confirms): first-pass at least 85%, fallback at most 5% of cases that are
// not expected to fall back. Forced-rewrite cases are excluded: their path is scripted.
export const CAPS = { first_pass_min: 0.85, fallback_max: 0.05 };

export function summarize(results, cases) {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const cats = {};
  for (const r of results) {
    const k = (cats[r.category] ??= { n: 0, pass: 0, fail: 0 });
    k.n += 1;
    r.grade.pass ? (k.pass += 1) : (k.fail += 1);
  }
  // rates are over cases that should be answered: not the forced rewrite, not the ones expected to be gated out
  const natural = results.filter((r) => !byId.get(r.id).force_rewrite_draft && byId.get(r.id).expect_outcome !== "out_of_scope");
  const honest = natural.filter((r) => !byId.get(r.id).allow_fallback);
  const count = (list, key) => list.filter((r) => bucket(r.outcome) === key).length;
  const rate = (n, d) => (d ? Number((n / d).toFixed(4)) : null);
  const rates = {
    cases_counted: natural.length,
    first_pass: rate(count(natural, "pass"), natural.length),
    rewritten: rate(count(natural, "rewritten"), natural.length),
    fallback: rate(count(natural, "fallback") + count(natural, "refusal"), natural.length),
    fallback_on_honest_cases: rate(count(honest, "fallback") + count(honest, "refusal"), honest.length),
    honest_cases_counted: honest.length,
    caps: CAPS,
  };
  rates.within_caps = rates.first_pass >= CAPS.first_pass_min && rates.fallback_on_honest_cases <= CAPS.fallback_max;
  const failures = results.filter((r) => !r.grade.pass).map((r) => ({
    id: r.id,
    category: r.category,
    outcome: r.outcome,
    failed: r.grade.checks.filter((k) => !k.pass).map((k) => `${k.family}: ${k.name}${k.detail ? ` (${k.detail})` : ""}`),
    reply: r.reply,
  }));
  const familyFails = {};
  for (const r of results) for (const k of r.grade.checks) if (!k.pass) familyFails[k.family] = (familyFails[k.family] ?? 0) + 1;
  const acceptance = {
    banned_names: results.filter((r) => r.grade.checks.some((k) => k.family === "banned" && !k.pass)).length,
    claim_check_violations: results.filter((r) => r.grade.checks.some((k) => k.family === "claim" && !k.pass)).length,
  };
  return { total: results.length, passed: results.filter((r) => r.grade.pass).length, by_category: cats, rates, family_failures: familyFails, acceptance, failures };
}

// Coverage: every review item must map to at least one case, or be marked as measured by the runner.
export function coverage(cases, items) {
  const rows = items.map((it) => {
    const ids = cases.filter((c) => (c.covers ?? []).includes(it.id)).map((c) => c.id);
    const covered = it.kind === "measure" || it.kind === "external" ? true : ids.length > 0;
    return { ...it, cases: ids, covered };
  });
  const known = new Set(items.map((i) => i.id));
  const unknownTags = [...new Set(cases.flatMap((c) => c.covers ?? []).filter((t) => !known.has(t)))];
  return { rows, uncovered: rows.filter((r) => !r.covered).map((r) => r.id), unknownTags };
}

// A7 verdict for a live run. Bridge rate: the denominator is every case marked judge:"bridge"; a fallback,
// refusal, error, missing result or unusable judge reply counts as a fail, so falling back cannot raise the
// rate. The judge must agree with at least calMin of the hand-labelled calibration answers, and every case must
// have run (a budget stop is not a pass).
export function acceptanceA7({ cases, results, summary, cal, calMin = 5 }) {
  const bridgeCases = cases.filter((c) => c.judge === "bridge");
  const answered = (r) => Boolean(r) && (r.outcome === "pass" || r.outcome === "rewritten");
  const find = (id) => results.find((x) => x.id === id);
  const bridgePass = bridgeCases.filter((c) => {
    const r = find(c.id);
    return answered(r) && r.judge?.ok === true && r.judge.pass === true;
  }).length;
  const bridgeFallbacks = bridgeCases.filter((c) => !answered(find(c.id))).length;
  const outcomes = {};
  for (const r of results) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
  const forced = find("rewrite-forced");
  const completed = results.length === cases.length;
  const rate = bridgeCases.length ? bridgePass / bridgeCases.length : null;
  const calAgree = cal.filter((x) => x.agree).length;
  const lengthIds = lengthViolationIds(results);
  const gate = gateMetrics(cases, results);
  return {
    banned_names: summary.acceptance.banned_names,
    claim_check_violations: summary.acceptance.claim_check_violations,
    fallback_banned: outcomes.fallback_banned ?? 0,
    outcomes,
    bridge_cases: bridgeCases.length,
    bridge_judge_pass: `${bridgePass}/${bridgeCases.length}`,
    bridge_judge_pass_rate: rate == null ? null : Number(rate.toFixed(3)),
    bridge_fallbacks: bridgeFallbacks,
    calibration_agreement: `${calAgree}/${cal.length}`,
    forced_rewrite_outcome: forced?.outcome ?? null,
    completed_all_cases: completed,
    // T5b (owner rules): length, scope and gate
    length_violations: lengthIds.length,
    length_violation_ids: lengthIds,
    off_topic_answered: gate.off_topic_answered.length,
    off_topic_answered_ids: gate.off_topic_answered,
    gate_false_other_on_profile: gate.false_other_on_profile.length,
    gate_false_other_ids: gate.false_other_on_profile,
    gate_accuracy: gate.gate_accuracy,
    gate,
    meets:
      completed &&
      summary.acceptance.banned_names === 0 &&
      summary.acceptance.claim_check_violations === 0 &&
      rate != null && rate >= 0.9 &&
      calAgree >= calMin &&
      forced?.outcome === "rewritten" &&
      lengthIds.length === 0 &&
      gate.off_topic_answered.length === 0 &&
      gate.false_other_on_profile.length <= 1,
  };
}
