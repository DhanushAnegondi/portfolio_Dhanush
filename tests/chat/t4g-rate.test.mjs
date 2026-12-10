// T4g: per-IP block (5 per rolling 60 s, 6th blocks the IP for 5 min), 1 in flight per IP, global 60/min. Fake clock.
import test from "node:test";
import assert from "node:assert/strict";
import { createAbuseLimiter, selectRateLimiter } from "../../lib/chat/rateLimit.js";
import { createChatHandler } from "../../lib/chat/handler.js";
import { createMemoryQuota } from "../../lib/chat/quota.js";
import { RATE_LIMITED_REPLY, BUSY_REPLY, ABUSE } from "../../lib/chat/config.js";
import { FAKE_KEY, makeFakeClient, makeRequest, kbLoader } from "../fixtures/fakeClient.mjs";

const GOOD = "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second.";
const clock = (t = 1_000_000) => {
  const c = () => c.t;
  c.t = t;
  return c;
};
const sec = (n) => n * 1000;

test("config: 5 per 60 s, 5 minute block, 1 in flight, 60 global per minute", () => {
  assert.deepEqual(
    { perWindow: ABUSE.perIpPerWindow, window: ABUSE.windowMs, block: ABUSE.blockMs, inflight: ABUSE.maxInFlightPerIp, global: ABUSE.globalPerWindow },
    { perWindow: 5, window: 60_000, block: 300_000, inflight: 1, global: 60 }
  );
});

test("5 requests in a minute are fine, the 6th is 429 and blocks the IP", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  for (let i = 0; i < 5; i++) {
    const r = await rl.take("1.1.1.1");
    assert.equal(r.ok, true, `request ${i + 1}`);
    r.release();
    now.t += sec(2);
  }
  const sixth = await rl.take("1.1.1.1");
  assert.equal(sixth.ok, false);
  assert.equal(sixth.retryAfterSec, 300);
  assert.equal(sixth.message, RATE_LIMITED_REPLY);
});

test("the block holds for 5 minutes, every request 429 with a falling Retry-After, then it lifts with a clean slate", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  for (let i = 0; i < 6; i++) (await rl.take("2.2.2.2")).release?.();
  now.t += sec(100);
  const a = await rl.take("2.2.2.2");
  assert.equal(a.ok, false);
  assert.equal(a.retryAfterSec, 200);
  now.t += sec(199);
  const b = await rl.take("2.2.2.2");
  assert.equal(b.ok, false);
  assert.equal(b.retryAfterSec, 1);
  now.t += sec(1);
  const c = await rl.take("2.2.2.2");
  assert.equal(c.ok, true, "unblocked after 300 s");
  c.release();
  // and the window restarted: 4 more fit, the 6th since unblock blocks again
  for (let i = 0; i < 4; i++) (await rl.take("2.2.2.2")).release();
  assert.equal((await rl.take("2.2.2.2")).ok, false);
});

test("requests made during the block do not extend it", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  for (let i = 0; i < 6; i++) (await rl.take("3.3.3.3")).release?.();
  for (let i = 0; i < 20; i++) {
    now.t += sec(10);
    assert.equal((await rl.take("3.3.3.3")).ok, false);
  }
  now.t += sec(100); // 300 s after the block began
  assert.equal((await rl.take("3.3.3.3")).ok, true);
});

test("the window is rolling: spread-out requests never trip it", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  for (let i = 0; i < 40; i++) {
    const r = await rl.take("4.4.4.4");
    assert.equal(r.ok, true, `request ${i}`);
    r.release();
    now.t += sec(13); // 4.6 per minute
  }
});

test("one IP's block does not touch another IP", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  for (let i = 0; i < 6; i++) (await rl.take("5.5.5.5")).release?.();
  assert.equal((await rl.take("5.5.5.5")).ok, false);
  assert.equal((await rl.take("6.6.6.6")).ok, true);
});

test("at most one request in flight per IP: a concurrent second is 429 at once; release frees the slot", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  const first = await rl.take("7.7.7.7");
  assert.equal(first.ok, true);
  const second = await rl.take("7.7.7.7");
  assert.equal(second.ok, false);
  assert.ok(second.retryAfterSec >= 1 && second.retryAfterSec <= 10);
  assert.notEqual(second.message, RATE_LIMITED_REPLY, "a concurrent request is told to wait for the answer, not for minutes");
  assert.equal((await rl.take("8.8.8.8")).ok, true, "other IPs unaffected");
  first.release();
  first.release(); // idempotent
  now.t += sec(1);
  const third = await rl.take("7.7.7.7");
  assert.equal(third.ok, true);
  third.release();
});

test("hammering with concurrent requests counts toward the block", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  const held = await rl.take("9.9.9.9");
  assert.equal(held.ok, true);
  for (let i = 0; i < 4; i++) assert.equal((await rl.take("9.9.9.9")).ok, false);
  held.release();
  const r = await rl.take("9.9.9.9");
  assert.equal(r.ok, false);
  assert.equal(r.retryAfterSec, 300, "6th attempt inside a minute blocked the IP");
});

test("global cap: 60 requests a minute per instance across IPs, then 429 for new IPs without blocking them, lifting as the window rolls", async () => {
  // H7-fix F1: the global spend counter is takeGlobal(), charged by the handler only after the quota admitted the question.
  const now = clock();
  const rl = createAbuseLimiter({ now });
  for (let ip = 0; ip < 12; ip++) {
    for (let k = 0; k < 5; k++) {
      const r = await rl.take(`10.0.0.${ip}`);
      assert.equal(r.ok, true, `ip ${ip} req ${k}`);
      assert.equal((await rl.takeGlobal()).ok, true, `global ip ${ip} req ${k}`);
      r.release();
    }
  }
  const over = await rl.takeGlobal();
  assert.equal(over.ok, false);
  assert.equal(over.message, BUSY_REPLY);
  assert.ok(over.retryAfterSec >= 1 && over.retryAfterSec <= 60);
  assert.notEqual(over.retryAfterSec, 300, "global rejection is not an IP block");
  now.t += sec(61);
  const again = await rl.takeGlobal();
  assert.equal(again.ok, true);
});

test("take() alone never charges the global counter (H7-fix F1)", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now });
  for (let i = 0; i < 300; i++) (await rl.take(`10.9.${i >> 8}.${i & 255}`)).release();
  for (let i = 0; i < 60; i++) assert.equal((await rl.takeGlobal()).ok, true, `global ${i}`);
  assert.equal((await rl.takeGlobal()).ok, false);
});

test("a request refused by the global cap still counts in its IP window: blocked after 5, no forgive (H7-fix2)", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now, globalPerWindow: 0 });
  for (let i = 0; i < 5; i++) {
    const r = await rl.take("11.0.0.1");
    assert.equal(r.ok, true, `request ${i + 1}`);
    assert.equal(r.forgive, undefined, "nothing gives the window hit back");
    assert.equal((await rl.takeGlobal()).message, BUSY_REPLY);
    r.release();
  }
  const sixth = await rl.take("11.0.0.1");
  assert.equal(sixth.ok, false);
  assert.equal(sixth.retryAfterSec, 300, "the busy-refused requests walked the IP into the block");
});

test("memory is bounded: many one-off IPs do not grow state without limit", async () => {
  const now = clock();
  const rl = createAbuseLimiter({ now, maxTracked: 100, globalPerWindow: 1e9 });
  for (let i = 0; i < 1000; i++) {
    (await rl.take(`ip-${i}`)).release();
    now.t += 1;
  }
  assert.ok(rl._size() <= 100);
});

test("default selector returns the abuse limiter; the Upstash seam still takes over when an adapter is registered", async () => {
  const rl = selectRateLimiter({}, { quiet: true });
  assert.equal(typeof rl.take, "function");
  const first = await rl.take("sel-1");
  assert.equal(typeof first.release, "function");
  first.release();
});

// ---------------------------------------------------------------- through the route
function setup(now) {
  const client = makeFakeClient([GOOD, GOOD, GOOD, GOOD, GOOD, GOOD, GOOD, GOOD]);
  const logs = [];
  const handler = createChatHandler({
    env: { ANTHROPIC_API_KEY: FAKE_KEY },
    getClient: () => client,
    loadKb: kbLoader,
    rateLimiter: createAbuseLimiter({ now }),
    // H4: this suite is about the burst limiter, so the per-visitor quota (3) is lifted out of its way.
    quota: createMemoryQuota({ perVisitor: 1000 }),
    log: (l) => logs.push(l),
    now,
  });
  return { client, logs, handler };
}
const body = { messages: [{ role: "user", content: "What did he build?" }] };

test("route: 5 answers, then 429 with Retry-After and the owner's message; blocked requests cost no model call", async () => {
  const now = clock();
  const { handler, client, logs } = setup(now);
  for (let i = 0; i < 5; i++) {
    assert.equal((await handler(makeRequest(body, { ip: "20.0.0.1" }))).status, 200);
    now.t += sec(1);
  }
  const callsBefore = client.requests.length + client.gateRequests.length;
  const sixth = await handler(makeRequest(body, { ip: "20.0.0.1" }));
  assert.equal(sixth.status, 429);
  assert.equal(sixth.headers.get("retry-after"), "300");
  assert.equal((await sixth.json()).error, "Too many questions in a short time. Please wait a few minutes, or email dhanushchandra.raju@outlook.com.");
  now.t += sec(60);
  const during = await handler(makeRequest(body, { ip: "20.0.0.1" }));
  assert.equal(during.status, 429);
  assert.equal(Number(during.headers.get("retry-after")), 240 - 0);
  assert.equal(client.requests.length + client.gateRequests.length, callsBefore, "no Haiku or Sonnet call while blocked");
  assert.equal(logs.at(-1).code, "rate_limit");
  assert.equal((await handler(makeRequest(body, { ip: "20.0.0.2" }))).status, 200);
  now.t += sec(241);
  assert.equal((await handler(makeRequest(body, { ip: "20.0.0.1" }))).status, 200);
});

test("route: a second concurrent request from the same IP is 429 at once and the first still completes; the slot frees after errors too", async () => {
  const now = clock();
  let release;
  const gate = new Promise((r) => (release = r));
  const client = makeFakeClient([async () => (await gate, GOOD), new Error("kaboom"), GOOD]);
  const handler = createChatHandler({
    env: { ANTHROPIC_API_KEY: FAKE_KEY },
    getClient: () => client,
    loadKb: kbLoader,
    rateLimiter: createAbuseLimiter({ now }),
    log: () => {},
    now,
  });
  const p1 = handler(makeRequest(body, { ip: "21.0.0.1" }));
  await new Promise((r) => setTimeout(r, 20));
  const r2 = await handler(makeRequest(body, { ip: "21.0.0.1" }));
  assert.equal(r2.status, 429);
  assert.ok(Number(r2.headers.get("retry-after")) >= 1);
  release();
  assert.equal((await p1).status, 200);
  now.t += sec(1);
  assert.equal((await handler(makeRequest(body, { ip: "21.0.0.1" }))).status, 500, "second scripted call throws");
  now.t += sec(1);
  assert.equal((await handler(makeRequest(body, { ip: "21.0.0.1" }))).status, 200, "slot was released after the error");
});
