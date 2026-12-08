import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedOrigin, validateMessages, clientIp, capMaxTokens } from "../../lib/chat/guards.js";
import { MAX_TURNS, MAX_USER_CHARS, MAX_TOKENS } from "../../lib/chat/config.js";
import { createRateLimiter, selectRateLimiter, setRateLimitAdapter } from "../../lib/chat/rateLimit.js";

const turns = (n) => {
  const m = [];
  for (let i = 0; i < n; i++) {
    m.push({ role: "user", content: `q${i}` });
    if (i < n - 1) m.push({ role: "assistant", content: `a${i}` });
  }
  return m;
};

test("origin: localhost on any port is allowed; others rejected; missing rejected", () => {
  assert.equal(isAllowedOrigin("http://localhost:3000", {}), true);
  assert.equal(isAllowedOrigin("http://127.0.0.1:3111", {}), true);
  assert.equal(isAllowedOrigin("https://evil.example", {}), false);
  assert.equal(isAllowedOrigin("http://localhost.evil.example", {}), false);
  assert.equal(isAllowedOrigin(null, {}), false);
  assert.equal(isAllowedOrigin("null", {}), false);
});

test("origin: ALLOWED_ORIGINS adds exact origins (comma list, trailing slash tolerated)", () => {
  const env = { ALLOWED_ORIGINS: "https://site.example, https://www.site.example/" };
  assert.equal(isAllowedOrigin("https://site.example", env), true);
  assert.equal(isAllowedOrigin("https://www.site.example", env), true);
  assert.equal(isAllowedOrigin("https://site.example.evil.test", env), false);
  assert.equal(isAllowedOrigin("http://site.example", env), false);
});

test("validate: 12 user turns ok, the 13th is 429", () => {
  assert.equal(validateMessages({ messages: turns(MAX_TURNS) }).ok, true);
  const r = validateMessages({ messages: turns(MAX_TURNS + 1) });
  assert.equal(r.ok, false);
  assert.equal(r.status, 429);
});

test("validate: over-long user turn is 413, exactly at the cap is fine", () => {
  assert.equal(validateMessages({ messages: [{ role: "user", content: "x".repeat(MAX_USER_CHARS) }] }).ok, true);
  const r = validateMessages({ messages: [{ role: "user", content: "x".repeat(MAX_USER_CHARS + 1) }] });
  assert.equal(r.status, 413);
});

test("validate: bad shapes are 400", () => {
  const bad = [
    null,
    {},
    { messages: [] },
    { messages: "hi" },
    { messages: [{ role: "user" }] },
    { messages: [{ role: "user", content: 5 }] },
    { messages: [{ role: "system", content: "x" }] },
    { messages: [{ role: "assistant", content: "x" }] },
    { messages: [{ role: "user", content: "a" }, { role: "user", content: "b" }] },
    { messages: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }] },
    { messages: [{ role: "user", content: "   " }] },
  ];
  for (const b of bad) {
    const r = validateMessages(b);
    assert.equal(r.ok, false, JSON.stringify(b));
    assert.equal(r.status, 400, JSON.stringify(b));
  }
});

test("validate: extra fields on messages are dropped (only role and content are forwarded)", () => {
  const r = validateMessages({ messages: [{ role: "user", content: "hi", cache_control: { type: "ephemeral" }, x: 1 }] });
  assert.deepEqual(r.messages, [{ role: "user", content: "hi" }]);
});

test("max_tokens is capped", () => {
  assert.equal(capMaxTokens(999999), MAX_TOKENS);
  assert.equal(capMaxTokens(50), 50);
  assert.equal(capMaxTokens(undefined), MAX_TOKENS);
});

test("clientIp reads the first forwarded address, falls back to unknown", () => {
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })), "1.2.3.4");
  assert.equal(clientIp(new Headers({ "x-real-ip": "5.6.7.8" })), "5.6.7.8");
  assert.equal(clientIp(new Headers()), "unknown");
});

test("rate limiter: bucket trips after capacity, is per IP, and refills over time", async () => {
  let t = 0;
  const rl = createRateLimiter({ capacity: 3, refillPerSec: 1, now: () => t });
  for (let i = 0; i < 3; i++) assert.equal((await rl.take("a")).ok, true);
  const blocked = await rl.take("a");
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal((await rl.take("b")).ok, true, "other IP unaffected");
  t += 2000;
  assert.equal((await rl.take("a")).ok, true, "refilled");
});

test("rate limiter: Upstash seam is used when the env var is set and an adapter is registered", async () => {
  const calls = [];
  setRateLimitAdapter("upstash", () => ({ take: async (k) => (calls.push(k), { ok: false, retryAfterSec: 9 }) }));
  try {
    const rl = selectRateLimiter({ UPSTASH_REDIS_REST_URL: "https://redis.example" });
    assert.deepEqual(await rl.take("ip1"), { ok: false, retryAfterSec: 9 });
    assert.deepEqual(calls, ["ip1"]);
  } finally {
    setRateLimitAdapter("upstash", null);
  }
});

test("rate limiter: with the env var set but no adapter, falls back to memory (does not crash)", async () => {
  const rl = selectRateLimiter({ UPSTASH_REDIS_REST_URL: "https://redis.example" }, { quiet: true });
  assert.equal((await rl.take("x")).ok, true);
});
