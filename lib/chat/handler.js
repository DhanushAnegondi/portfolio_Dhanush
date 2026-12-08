import { randomUUID } from "node:crypto";
import { MAX_BODY_BYTES } from "./config.js";
import { isAllowedOrigin, validateMessages, clientIp } from "./guards.js";
import { selectRateLimiter } from "./rateLimit.js";
import { createClient, MissingKeyError } from "./client.js";
import { loadKb as defaultLoadKb } from "./kb.js";
import { answer, UpstreamError } from "./answer.js";
import { enforceCap } from "./length.js";

const UNAVAILABLE = "The assistant is unavailable right now. Please email him directly, or try again shortly.";
const KEY_SHAPE = /sk-ant-[A-Za-z0-9_-]+/g;

// Last line of defence: nothing key-shaped, and not the configured key itself, leaves this module.
function scrubber(env) {
  const key = (env.ANTHROPIC_API_KEY ?? "").trim();
  return (s) => {
    let out = s.replace(KEY_SHAPE, "[redacted]");
    if (key) out = out.split(key).join("[redacted]");
    return out;
  };
}

// One JSON log line per request. Fields are whitelisted by construction: no message text, no
// headers, no IP, no key.
function defaultLog(scrub) {
  return (line) => console.info(scrub(JSON.stringify(line)));
}

export function createChatHandler({
  env = process.env,
  getClient = createClient,
  loadKb = defaultLoadKb,
  rateLimiter = selectRateLimiter(env),
  log,
  newId = randomUUID,
  now = Date.now,
  answerFn = answer, // test seam
} = {}) {
  const scrub = scrubber(env);
  const emit = log ?? defaultLog(scrub);

  return async function handle(req) {
    const id = newId();
    const t0 = now();
    let usage;
    let kbHash;
    let gate;
    let gateUsage;
    let slot; // the limiter's in-flight slot, released when the request ends

    const respond = (status, payload, { outcome, code, headers = {} } = {}) => {
      emit({
        evt: "chat",
        id,
        status,
        ms: now() - t0,
        outcome: outcome ?? (status === 200 ? "pass" : "rejected"),
        ...(code ? { code } : {}),
        ...(kbHash ? { kb_hash: kbHash } : {}),
        ...(gate ? { gate, ...(gateUsage ? { gate_input_tokens: gateUsage.input_tokens, gate_output_tokens: gateUsage.output_tokens } : {}) } : {}),
        ...(usage ?? {}),
      });
      return new Response(scrub(JSON.stringify(payload)), {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
      });
    };

    try {
      if (!isAllowedOrigin(req.headers.get("origin"), env)) {
        return respond(403, { error: "Origin not allowed." }, { code: "origin" });
      }

      const raw = await req.text();
      if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
        return respond(413, { error: "Request too large." }, { code: "body_size" });
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return respond(400, { error: "Body must be JSON." }, { code: "json" });
      }
      const v = validateMessages(body);
      if (!v.ok) return respond(v.status, { error: v.error }, { code: "validate" });

      const rl = await rateLimiter.take(clientIp(req.headers));
      if (!rl.ok) {
        return respond(
          429,
          { error: rl.message ?? "Too many questions. Please wait a moment and try again." },
          { code: "rate_limit", headers: { "retry-after": String(rl.retryAfterSec) } }
        );
      }

      slot = rl;
      const kb = await loadKb();
      if (!kb) return respond(503, { error: UNAVAILABLE }, { code: "kb_missing" });
      kbHash = kb.hash;

      let client;
      try {
        client = getClient(env);
      } catch (err) {
        if (err instanceof MissingKeyError) return respond(503, { error: UNAVAILABLE }, { code: "no_key" });
        throw err;
      }

      const result = await answerFn({ client, kb, messages: v.messages });
      usage = result.usage;
      gate = result.gate;
      gateUsage = result.gateUsage;
      // Last guard: nothing over the five-line cap leaves the route, whatever the answer path returned.
      return respond(200, { reply: enforceCap(result.reply), suggestions: result.suggestions }, { outcome: result.outcome });
    } catch (err) {
      if (err instanceof UpstreamError) {
        return respond(
          503,
          { error: UNAVAILABLE },
          {
            code: err.code,
            headers: err.retryAfterSec ? { "retry-after": String(err.retryAfterSec) } : {},
          }
        );
      }
      // Class name only: SDK and runtime messages can carry request details.
      return respond(500, { error: "Something went wrong. Please try again." }, { code: err?.name ?? "error" });
    } finally {
      // Awaited: a serverless function can freeze after the response, so a fire-and-forget DEL may never run.
      // release() never rejects (the Upstash limiter swallows its own errors), so this cannot turn a reply into a 500.
      await slot?.release?.();
    }
  };
}
