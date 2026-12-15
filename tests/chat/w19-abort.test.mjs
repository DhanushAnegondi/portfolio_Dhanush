// W19: a visitor who disconnects aborts the upstream calls, frees the in-flight slot at once (exactly once), is not
// refunded (an abort loop would otherwise buy unlimited model calls) and is logged as "cancelled".
// Offline: fake client that honours the request-option signal, no key, no network.
import test from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { createChatHandler } from "../../lib/chat/handler.js";
import { createRateLimiter } from "../../lib/chat/rateLimit.js";
import { createMemoryQuota } from "../../lib/chat/quota.js";
import { signingKey } from "../../lib/chat/integrity.js";
import { UpstreamError } from "../../lib/chat/answer.js";
import { FAKE_KEY, KB_SAMPLE, GATE_MODEL_ID, gateReply, textReply } from "../fixtures/fakeClient.mjs";
import { CORPUS } from "./fixtures/v4-chunks.mjs";

const GOOD = "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second.";
const ENV = { ANTHROPIC_API_KEY: FAKE_KEY };
const KEY = signingKey(ENV);
const NDJSON = "application/x-ndjson";
const ASK = [{ role: "user", content: "What work did he do with Kafka?" }];
const KB = { text: `${KB_SAMPLE}\n${CORPUS.map((c) => c.text).join("\n")}`, core: KB_SAMPLE, chunks: CORPUS, hash: "h" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 1000) => {
  const end = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > end) throw new Error("timed out waiting");
    await sleep(5);
  }
};

// A model that finishes after `finishMs` unless the request-option signal aborts first (as the real SDK does).
// The SDK may take a moment to reject after an abort (`lagMs`), so a slot freed only when the work settles is caught.
function pending(signal, finishMs, onFinish, lagMs = 0) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => (onFinish(), resolve(textReply(GOOD))), finishMs);
    signal?.addEventListener("abort", () => (clearTimeout(t), setTimeout(() => reject(new Anthropic.APIUserAbortError()), lagMs)), { once: true });
  });
}

function build({ answerFn, gatePending = false, finishMs = 400 } = {}) {
  const calls = { model: [], gate: [] };
  const st = { modelFinished: false, releases: 0, releasedBeforeFinish: null, refunds: 0, logs: [] };
  const client = {
    beta: {
      messages: {
        async create(params, opts) {
          if (params.model === GATE_MODEL_ID) {
            calls.gate.push(opts);
            if (gatePending) return pending(opts?.signal, 5000, () => {});
            return gateReply("PROFILE");
          }
          calls.model.push(opts);
          return pending(opts?.signal, finishMs, () => (st.modelFinished = true), 150);
        },
      },
    },
  };
  const inner = createRateLimiter({ capacity: 100, refillPerSec: 100 });
  const limiter = {
    async take(k) {
      const rl = await inner.take(k);
      return { ...rl, release: async () => (st.releases++, (st.releasedBeforeFinish ??= !st.modelFinished), rl.release?.()) };
    },
  };
  const q = createMemoryQuota({ hashKey: KEY });
  const handler = createChatHandler({
    env: ENV,
    getClient: () => client,
    loadKb: async () => KB,
    ...(answerFn ? { answerFn } : {}),
    rateLimiter: limiter,
    quota: { take: (ip) => q.take(ip), refund: async (ip) => (st.refunds++, q.refund(ip)) },
    log: (l) => st.logs.push(l),
    newId: () => "req-w19",
  });
  return { handler, calls, st };
}

function req({ accept, signal } = {}) {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.7", origin: "http://localhost:3000", "content-type": "application/json" });
  if (accept) headers.set("accept", accept);
  return new Request("http://localhost:3000/api/chat", { method: "POST", headers, body: JSON.stringify({ messages: ASK }), ...(signal ? { signal } : {}) });
}

function guardRejections() {
  const seen = [];
  const on = (e) => seen.push(e);
  process.on("unhandledRejection", on);
  return { seen, stop: () => process.off("unhandledRejection", on) };
}

test("stream: the visitor cancels while the model call is pending -> upstream aborted, slot released once and early, no refund, cancelled", async () => {
  const rej = guardRejections();
  const { handler, calls, st } = build();
  const res = await handler(req({ accept: NDJSON }));
  const reader = res.body.getReader();
  await reader.read(); // the "read" stage line
  await until(() => calls.model.length === 1);
  const signal = calls.model[0]?.signal;
  assert.ok(signal instanceof AbortSignal, "the answer call gets a request-option signal");
  assert.equal(signal.aborted, false);
  assert.equal(st.releases, 0, "slot held while the model works");

  await reader.cancel();
  await sleep(40); // well inside the 150 ms the fake takes to reject
  assert.equal(signal.aborted, true, "the pending model call was aborted");
  assert.equal(st.releases, 1, "slot released at the abort, not when the upstream call settles");
  await until(() => st.logs.length === 1);
  assert.equal(st.modelFinished, false);
  assert.equal(st.releasedBeforeFinish, true, "released before the model would have finished");
  assert.equal(st.refunds, 0, "no refund on a visitor abort");
  assert.equal(st.logs[0].outcome, "cancelled");
  assert.notEqual(st.logs[0].status, 200);

  await sleep(500); // past the model's would-be finish time
  assert.equal(st.releases, 1, "never released twice");
  assert.equal(st.refunds, 0);
  assert.equal(st.logs.length, 1, "one log line");
  assert.equal(st.modelFinished, false);
  rej.stop();
  assert.deepEqual(rej.seen, [], "no unhandled rejection");
});

test("stream: cancelled while the gate call is pending -> gate aborted, no answer call, no refund, cancelled", async () => {
  const { handler, calls, st } = build({ gatePending: true });
  const res = await handler(req({ accept: NDJSON }));
  const reader = res.body.getReader();
  await reader.read();
  await until(() => calls.gate.length === 1);
  const signal = calls.gate[0]?.signal;
  assert.ok(signal instanceof AbortSignal, "the gate call gets a signal");
  await reader.cancel();
  await until(() => st.logs.length === 1);
  assert.equal(signal.aborted, true);
  assert.equal(calls.model.length, 0, "the answer model is never called after an abort");
  assert.equal(st.releases, 1);
  assert.equal(st.refunds, 0);
  assert.equal(st.logs[0].outcome, "cancelled");
});

test("stream: an upstream (non-abort) error still refunds once and releases once", async () => {
  const { handler, st } = build({ answerFn: async () => { throw new UpstreamError("overloaded"); } });
  const text = await (await handler(req({ accept: NDJSON }))).text();
  assert.match(text, /"type":"error"/);
  assert.equal(st.refunds, 1);
  assert.equal(st.releases, 1);
  assert.equal(st.logs.length, 1);
  assert.equal(st.logs[0].status, 503);
  assert.notEqual(st.logs[0].outcome, "cancelled");
});

test("stream: a normal completion releases once, aborts nothing, logs pass", async () => {
  const { handler, calls, st } = build({ finishMs: 10 });
  const text = await (await handler(req({ accept: NDJSON }))).text();
  assert.match(text, /"type":"done"/);
  assert.equal(st.releases, 1);
  assert.equal(st.refunds, 0);
  assert.equal(calls.model[0].signal.aborted, false);
  assert.equal(st.logs[0].status, 200);
  assert.equal(st.logs[0].outcome, "pass");
});

test("json: req.signal aborted while the model call is pending -> upstream aborted, slot released once, no refund, cancelled", async () => {
  const rej = guardRejections();
  const ac = new AbortController();
  const { handler, calls, st } = build();
  const out = handler(req({ signal: ac.signal }));
  await until(() => calls.model.length === 1);
  assert.ok(calls.model[0].signal instanceof AbortSignal);
  ac.abort();
  await sleep(40);
  assert.equal(st.releases, 1, "slot released at the abort, not when the upstream call settles");
  await out; // never throws
  assert.equal(calls.model[0].signal.aborted, true);
  assert.equal(st.releases, 1);
  assert.equal(st.releasedBeforeFinish, true);
  assert.equal(st.refunds, 0);
  assert.equal(st.logs.length, 1);
  assert.equal(st.logs[0].outcome, "cancelled");
  await sleep(500);
  assert.equal(st.releases, 1);
  rej.stop();
  assert.deepEqual(rej.seen, []);
});

test("json: an upstream error still refunds once and releases once", async () => {
  const { handler, st } = build({ answerFn: async () => { throw new UpstreamError("server_error"); } });
  const res = await handler(req());
  assert.equal(res.status, 503);
  assert.equal(st.refunds, 1);
  assert.equal(st.releases, 1);
});

test("stream: req.signal aborted while the model call is pending -> a reader attached afterwards reaches done within 1 s (W22)", async () => {
  const rej = guardRejections();
  const ac = new AbortController();
  const { handler, calls, st } = build();
  const res = await handler(req({ accept: NDJSON, signal: ac.signal }));
  await until(() => calls.model.length === 1);
  ac.abort();
  await until(() => st.logs.length === 1); // the abort path has run; the reader is attached only now
  const reader = res.body.getReader();
  const drained = (async () => {
    for (;;) {
      const { done } = await reader.read();
      if (done) return "done";
    }
  })();
  const winner = await Promise.race([drained, sleep(1000).then(() => "waiting")]);
  assert.equal(winner, "done", "the body ends; a reader is not left waiting on an aborted request");
  assert.equal(st.logs[0].outcome, "cancelled");
  assert.equal(st.releases, 1);
  assert.equal(st.refunds, 0);
  rej.stop();
  assert.deepEqual(rej.seen, []);
});
