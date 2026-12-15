import { randomUUID } from "node:crypto";
import { MAX_BODY_BYTES, MAX_ASSISTANT_CHARS, OUT_OF_SCOPE_REPLY, QUOTA_REPLY, BUSY_REPLY } from "./config.js";
import { isAllowedOrigin, isJsonContentType, validateMessages, clientIp } from "./guards.js";
import { selectRateLimiter } from "./rateLimit.js";
import { selectQuota, visitorKey, QUOTA } from "./quota.js";
import { signingKey, signTranscript } from "./integrity.js";
import { shield } from "./shield.js";
import { createClient, MissingKeyError } from "./client.js";
import { loadKb as defaultLoadKb } from "./kb.js";
import { answer, UpstreamError, REFUSAL_SUGGESTIONS } from "./answer.js";
import { enforceCap } from "./length.js";
import { SAFE_FALLBACK } from "./prompt.js";

const UNAVAILABLE = "The assistant is unavailable right now. Please email him directly, or try again shortly.";
const GENERIC_ERROR = "Something went wrong. Please try again.";
const NDJSON_HEADERS = { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };

// A client that sends `accept: application/x-ndjson` gets the stage stream (docs/v4/SPEC.md); anything else gets JSON.
const wantsStream = (req) => /application\/x-ndjson/i.test(req.headers.get("accept") ?? "");

// A failure after the quota step -> the status, fixed text and log code the visitor and the log get. Class name only:
// SDK and runtime messages can carry request details.
function failure(err) {
  if (err instanceof UpstreamError) {
    return { status: 503, error: UNAVAILABLE, code: err.code, headers: err.retryAfterSec ? { "retry-after": String(err.retryAfterSec) } : {} };
  }
  return { status: 500, error: GENERIC_ERROR, code: err?.name ?? "error", headers: {} };
}
const KEY_SHAPE = /sk-ant-[A-Za-z0-9_-]+/g;

// Last line of defence: nothing key-shaped, and none of the configured secrets, leaves this module. The model never
// sees the signing secret or the Upstash token, so masking them is defence in depth. A value under 8 characters is not
// a secret worth the collateral damage of masking it everywhere.
const MASKED_ENV = ["ANTHROPIC_API_KEY", "CHAT_SIGNING_SECRET", "UPSTASH_REDIS_REST_TOKEN"];
function scrubber(env) {
  const secrets = MASKED_ENV.map((k) => (env[k] ?? "").trim()).filter((v) => v.length >= 8);
  return (s) => {
    let out = s.replace(KEY_SHAPE, "[redacted]");
    for (const secret of secrets) out = out.split(secret).join("[redacted]");
    return out;
  };
}

// One JSON log line per request. Fields are whitelisted by construction: no message text, no
// headers, no IP, no key.
function defaultLog(scrub) {
  return (line) => console.info(scrub(JSON.stringify(line)));
}

// Replies the server itself produced when it refused or gave up on a question. A signed assistant turn equal to one of
// these marks an exchange that never reached the model; it is dropped from later turns (H7 F2).
const REFUSAL_REPLIES = new Set([OUT_OF_SCOPE_REPLY, SAFE_FALLBACK, QUOTA_REPLY]);

// Remove every earlier (user, assistant) pair whose assistant reply is one of those. The last turn is the new question
// and is always kept. The signature was verified over the full transcript before this runs.
function dropRefusedPairs(messages) {
  const out = [];
  for (let i = 0; i < messages.length - 1; i += 2) {
    if (REFUSAL_REPLIES.has(messages[i + 1].content)) continue;
    out.push(messages[i], messages[i + 1]);
  }
  out.push(messages.at(-1));
  return out;
}

// The request pipeline of docs/v3/chat-security.md s2. The order is the contract: a step that refuses ends the
// request and nothing after it runs. The numbered markers below are the steps of that list.
export function createChatHandler({
  env = process.env,
  getClient = createClient,
  loadKb = defaultLoadKb,
  rateLimiter = selectRateLimiter(env),
  quota = selectQuota(env, { hashKey: signingKey(env) }),
  log,
  newId = randomUUID,
  now = Date.now,
  answerFn = answer, // test seam
} = {}) {
  const scrub = scrubber(env);
  const emit = log ?? defaultLog(scrub);
  const key = signingKey(env);

  return async function handle(req) {
    const id = newId();
    const t0 = now();
    let usage;
    let kbHash;
    let gate;
    let gateUsage;
    let slot; // the limiter's in-flight slot, released when the request ends
    let extraLog = {}; // shield_rule, leak_rule, quota (reason codes only)
    let charged = false; // a question was taken from this visitor and not given back

    // A visitor who leaves (stream cancel, or req.signal) aborts the upstream calls and frees the in-flight slot at once.
    // Not refunded: an abort loop would otherwise buy unlimited model calls. `settled` stops a late abort from touching a
    // request that already finished.
    const ac = new AbortController();
    let aborted = false;
    let settled = false;
    let streamSlot; // the slot a stream owns (slot is cleared when the stream takes it)
    const released = new WeakSet();
    const releaseOnce = async (s) => {
      if (!s || released.has(s)) return;
      released.add(s);
      await s.release?.();
    };
    const visitorAbort = () => {
      if (settled || aborted) return;
      aborted = true;
      ac.abort();
      Promise.resolve(releaseOnce(slot ?? streamSlot)).catch(() => {});
    };
    req.signal?.addEventListener?.("abort", visitorAbort, { once: true });
    if (req.signal?.aborted) visitorAbort();

    // A request that ends in a server-side failure after the quota step gives the question back: the visitor got no
    // answer. Awaited (serverless can freeze after the response) and never throwing. The global counter stays charged,
    // except on the busy path below, which calls refundGlobal() because no model call happened.
    const refund = async () => {
      if (!charged) return;
      charged = false;
      try {
        await quota.refund?.(clientIp(req.headers));
      } catch {
        // a failed refund only costs the visitor a question; it must not change the response
      }
    };

    // A busy refusal ends before any model call, so it also gives back the DAILY global charge quota.take made. Awaited,
    // never throwing: a failed refund only leaves the day cap one higher than it should be.
    const refundGlobal = async () => {
      try {
        await quota.refundGlobal?.();
      } catch {
        // must not change the response
      }
    };

    const logLine = (status, { outcome, code } = {}) =>
      emit({
        evt: "chat",
        id,
        status,
        ms: now() - t0,
        outcome: outcome ?? (status === 200 ? "pass" : "rejected"),
        ...(code ? { code } : {}),
        ...extraLog,
        ...(kbHash ? { kb_hash: kbHash } : {}),
        ...(gate ? { gate, ...(gateUsage ? { gate_input_tokens: gateUsage.input_tokens, gate_output_tokens: gateUsage.output_tokens } : {}) } : {}),
        ...(usage ?? {}),
      });

    const respond = (status, payload, { outcome, code, headers = {} } = {}) => {
      logLine(status, { outcome, code });
      return new Response(scrub(JSON.stringify(payload)), {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers },
      });
    };

    // 12. Scrub, sign the delivered reply, respond. The sig covers the validated transcript plus this reply, exactly
    // as the visitor receives it, so the next request can prove the history was not edited.
    //
    // The next request echoes this reply as an assistant turn and guards.js refuses an echoed turn over
    // MAX_ASSISTANT_CHARS code points, counted on the raw text (assistant turns are not normalized there). enforceCap
    // counts after normalizing, so a reply padded with zero-width, NBSP or NUL characters can pass it and then brick the
    // conversation. So the delivered text is counted the way the next request will count it, after the scrub.
    const prepare = (history, reply, suggestions, remaining, meta, sources = []) => {
      let delivered = scrub(reply);
      if ([...delivered].length > MAX_ASSISTANT_CHARS) {
        delivered = SAFE_FALLBACK;
        meta = { ...meta, outcome: "fallback_size" };
      }
      const sig = signTranscript(key, [...history, { role: "assistant", content: delivered }]);
      return { payload: { reply: delivered, suggestions, sig, remaining, sources }, meta };
    };
    const deliver = (...args) => {
      const { payload, meta } = prepare(...args);
      return respond(200, payload, meta);
    };

    // The NDJSON stream (docs/v4/SPEC.md "Streaming stages"). `work(write)` runs after the pre-stream guards have all
    // passed and returns what prepare() returns; each line is flushed as it is written. The stream owns the in-flight
    // slot from here on: it is released, and a failed question refunded, before the last line goes out, so a client
    // that reads `done` or `error` and asks again finds both settled. A failure now cannot change the 200 that is
    // already sent, so it becomes one `error` line with the same fixed text the JSON path would have used.
    const streamResponse = (work) => {
      const held = slot;
      slot = undefined;
      streamSlot = held;
      const enc = new TextEncoder();
      let ctl;
      let open = true;
      const body = new ReadableStream({
        start(c) {
          ctl = c;
        },
        cancel() {
          open = false; // the visitor left: abort the upstream calls, free the slot now, no refund
          visitorAbort();
        },
      });
      const write = (obj) => {
        if (!open || aborted) return;
        try {
          ctl.enqueue(enc.encode(`${scrub(JSON.stringify(obj))}\n`));
        } catch {
          open = false;
        }
      };
      (async () => {
        let final;
        try {
          write({ type: "stage", stage: "read" });
          final = await work(write);
        } catch (err) {
          if (!aborted) await refund();
          final = { failed: failure(err) };
        }
        try {
          await releaseOnce(held);
        } catch {
          // release never blocks the last line
        }
        if (aborted) {
          logLine(499, { outcome: "cancelled", code: "aborted" });
          if (open) {
            // W22: an abort through req.signal leaves the stream open; end it so a reader attached later is not left waiting
            open = false;
            try {
              ctl.close();
            } catch {
              // already closed or cancelled
            }
          }
          return;
        }
        settled = true;
        if (final.failed) {
          logLine(final.failed.status, { code: final.failed.code });
          write({ type: "error", status: final.failed.status, error: final.failed.error });
        } else {
          logLine(200, final.meta);
          write({ type: "done", ...final.payload });
        }
        if (open) {
          open = false;
          try {
            ctl.close();
          } catch {
            // already closed
          }
        }
      })();
      return new Response(body, { status: 200, headers: NDJSON_HEADERS });
    };

    try {
      // 1. Origin allowlist.
      if (!isAllowedOrigin(req.headers.get("origin"), env)) {
        return respond(403, { error: "Origin not allowed." }, { code: "origin" });
      }
      // 2. Content type.
      if (!isJsonContentType(req.headers.get("content-type"))) {
        return respond(415, { error: "Send the request as application/json." }, { code: "content_type" });
      }
      // 3. Body size.
      const raw = await req.text();
      if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
        return respond(413, { error: "Request too large." }, { code: "body_size" });
      }
      // 4. JSON.
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return respond(400, { error: "Body must be JSON." }, { code: "json" });
      }
      // No key to sign or verify with: nothing can be served, and no model is called.
      if (!key) return respond(503, { error: UNAVAILABLE }, { code: "no_key" });

      // 5. Shape, 6th question, lengths on normalized text, transcript signature.
      const v = validateMessages(body, { key });
      if (!v.ok) {
        if (v.quota) {
          return respond(429, { error: QUOTA_REPLY, remaining: 0 }, { code: v.code, headers: { "retry-after": String(QUOTA.windowSec) } });
        }
        return respond(v.status, { error: v.error }, { code: v.code ?? "validate" });
      }

      // 6. Burst limiter, keyed on the same visitor identity as the quota (IPv6 by /64, IPv4-mapped folded). It holds the
      // per-visitor window and the in-flight slot only; the global spend counter is charged at 7b, after the quota.
      const rl = await rateLimiter.take(visitorKey(clientIp(req.headers)));
      if (!rl.ok) {
        return respond(
          429,
          { error: rl.message ?? "Too many questions. Please wait a moment and try again." },
          { code: "rate_limit", headers: { "retry-after": String(rl.retryAfterSec) } }
        );
      }
      slot = rl;

      let remaining = 0; // questions this visitor has left, set by the quota step (7)

      // 7. Per-visitor quota. A structurally valid question costs one of the 5 even when a later layer refuses it.
      const q = await quota.take(clientIp(req.headers));
      remaining = q.remaining ?? 0;
      if (!q.ok) {
        extraLog = { quota: q.reason ?? "visitor" };
        const retry = { "retry-after": String(q.retryAfterSec ?? QUOTA.windowSec) };
        if (q.reason === "store") return respond(503, { error: UNAVAILABLE }, { code: "quota_store", headers: retry });
        if (q.reason === "global") return respond(429, { error: BUSY_REPLY }, { code: "quota", headers: retry });
        return respond(429, { error: QUOTA_REPLY, remaining: 0 }, { code: "quota", headers: retry });
      }
      charged = true;

      // 7b. Global spend counter, only for a question the quota admitted. Refused: no model call happens, so the
      // visitor gets the question back AND today's global charge is given back (H7-fix2). The window hit is NOT given
      // back: a busy refusal counts toward the visitor's 5 per minute, so a looper is blocked after 5.
      const g = (await rateLimiter.takeGlobal?.()) ?? { ok: true };
      if (!g.ok) {
        await refund();
        await refundGlobal();
        return respond(429, { error: g.message ?? BUSY_REPLY }, { code: "rate_limit", headers: { "retry-after": String(g.retryAfterSec) } });
      }

      // 8. Shield, on the LATEST user turn only. It reads the ORIGINAL text for hidden characters and the normalized
      // text for the rules. Earlier turns were checked when they were sent and are bound by the transcript signature.
      // The model gets only the normalized text (v.messages), never the raw bytes.
      const stream = wantsStream(req);
      const s = shield([body.messages.at(-1).content]);
      if (!s.ok) {
        extraLog = { shield_rule: s.rule };
        if (stream) return streamResponse(async () => prepare(v.messages, OUT_OF_SCOPE_REPLY, REFUSAL_SUGGESTIONS, remaining, { outcome: "shield" }));
        return deliver(v.messages, OUT_OF_SCOPE_REPLY, REFUSAL_SUGGESTIONS, remaining, { outcome: "shield" });
      }

      // 9-11. Gate, answer model, claim check, rewrite, length cap, leak guard (answer.js).
      const kb = await loadKb();
      if (!kb) {
        await refund();
        return respond(503, { error: UNAVAILABLE }, { code: "kb_missing" });
      }
      kbHash = kb.hash;

      let client;
      try {
        client = getClient(env);
      } catch (err) {
        if (err instanceof MissingKeyError) {
          await refund();
          return respond(503, { error: UNAVAILABLE }, { code: "no_key" });
        }
        throw err;
      }

      // sig is verification metadata: the model request carries role and content only. `messages` is the full transcript as
      // sent (what the reply is signed over); the gate and the model see it without the refused exchanges (H7 F2).
      const messages = v.messages.map(({ role, content }) => ({ role, content }));
      const run = async (onStage) => {
        const result = await answerFn({ client, kb, messages: dropRefusedPairs(messages), signal: ac.signal, ...(onStage ? { onStage } : {}) });
        usage = result.usage;
        gate = result.gate;
        gateUsage = result.gateUsage;
        if (result.leak_rule) extraLog = { ...extraLog, leak_rule: result.leak_rule };
        // Last guard: nothing over the five-line cap leaves the route, whatever the answer path returned.
        return prepare(messages, enforceCap(result.reply), result.suggestions, remaining, { outcome: result.outcome }, result.sources ?? []);
      };
      if (stream) return streamResponse((write) => run(write));
      const { payload, meta } = await run();
      return respond(200, payload, meta);
    } catch (err) {
      if (aborted) return respond(499, { error: "Request cancelled." }, { outcome: "cancelled", code: "aborted" });
      await refund();
      const f = failure(err);
      return respond(f.status, { error: f.error }, { code: f.code, headers: f.headers });
    } finally {
      // Awaited: a serverless function can freeze after the response, so a fire-and-forget DEL may never run.
      // release() never rejects (the Upstash limiter swallows its own errors), so this cannot turn a reply into a 500.
      if (!streamSlot) settled = true;
      await releaseOnce(slot);
    }
  };
}
