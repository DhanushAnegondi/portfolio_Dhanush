import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedOrigin, isJsonContentType, validateMessages, clientIp, capMaxTokens } from "../../lib/chat/guards.js";
import { MAX_TURNS, MAX_USER_CHARS, MAX_ASSISTANT_CHARS, MAX_TOKENS, QUOTA_REPLY } from "../../lib/chat/config.js";
import { signTranscript } from "../../lib/chat/integrity.js";
import { createRateLimiter, selectRateLimiter, setRateLimitAdapter } from "../../lib/chat/rateLimit.js";

const KEY = Buffer.alloc(32, 9);
const V = { key: KEY };
// n user turns, every assistant turn signed like the route signs it (HMAC over the transcript up to that reply).
const turns = (n) => {
  const m = [];
  for (let i = 0; i < n; i++) {
    m.push({ role: "user", content: `q${i}` });
    if (i < n - 1) {
      const a = { role: "assistant", content: `a${i}` };
      m.push({ ...a, sig: signTranscript(KEY, [...m, a]) });
    }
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

test("origin: Vercel system hosts are accepted as https only, exact host", () => {
  const prod = { NODE_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "portfolio-dhanush.vercel.app" };
  assert.equal(isAllowedOrigin("https://portfolio-dhanush.vercel.app", prod), true);
  assert.equal(isAllowedOrigin("https://Portfolio-Dhanush.vercel.app", prod), true);
  assert.equal(isAllowedOrigin("http://portfolio-dhanush.vercel.app", prod), false);
  assert.equal(isAllowedOrigin("https://evil.portfolio-dhanush.vercel.app", prod), false);
  assert.equal(isAllowedOrigin("https://portfolio-dhanush.vercel.app.evil.com", prod), false);
  assert.equal(isAllowedOrigin("https://evil.example", prod), false);
  assert.equal(isAllowedOrigin("http://localhost:3000", prod), false);

  assert.equal(isAllowedOrigin("https://p-git-main.vercel.app", { VERCEL_BRANCH_URL: "p-git-main.vercel.app" }), true);
  assert.equal(isAllowedOrigin("https://p-abc123.vercel.app", { VERCEL_URL: "p-abc123.vercel.app" }), true);
  assert.equal(isAllowedOrigin("https://p-abc123.vercel.app", { VERCEL_BRANCH_URL: "p-git-main.vercel.app" }), false);
});

test("origin: Vercel env value tolerates a protocol prefix and trailing slash; empty accepts nothing", () => {
  assert.equal(isAllowedOrigin("https://a.vercel.app", { VERCEL_URL: "https://a.vercel.app/" }), true);
  assert.equal(isAllowedOrigin("https://a.vercel.app", { VERCEL_URL: "HTTP://A.vercel.app/" }), true);
  assert.equal(isAllowedOrigin("http://a.vercel.app", { VERCEL_URL: "https://a.vercel.app/" }), false);
  const empty = { VERCEL_PROJECT_PRODUCTION_URL: "", VERCEL_BRANCH_URL: "  ", VERCEL_URL: "https://" };
  assert.equal(isAllowedOrigin("https://", empty), false);
  assert.equal(isAllowedOrigin("https://a.vercel.app", empty), false);
  assert.equal(isAllowedOrigin("https://evil.example", empty), false);
});

test("origin: ALLOWED_ORIGINS still works alongside the Vercel hosts", () => {
  const env = { NODE_ENV: "production", ALLOWED_ORIGINS: "https://site.example", VERCEL_URL: "a.vercel.app" };
  assert.equal(isAllowedOrigin("https://site.example", env), true);
  assert.equal(isAllowedOrigin("https://a.vercel.app", env), true);
  assert.equal(isAllowedOrigin("https://b.vercel.app", env), false);
});

test("validate: 5 user turns ok, the 6th is 429 with the quota reply", () => {
  assert.equal(MAX_TURNS, 5);
  assert.equal(validateMessages({ messages: turns(MAX_TURNS) }, V).ok, true);
  const r = validateMessages({ messages: turns(MAX_TURNS + 1) }, V);
  assert.equal(r.ok, false);
  assert.equal(r.status, 429);
  assert.equal(r.error, QUOTA_REPLY);
  assert.equal(r.quota, true);
});

test("validate: over-long user turn is 413, exactly at the cap is fine", () => {
  assert.equal(MAX_USER_CHARS, 500);
  assert.equal(validateMessages({ messages: [{ role: "user", content: "x".repeat(MAX_USER_CHARS) }] }).ok, true);
  const r = validateMessages({ messages: [{ role: "user", content: "x".repeat(MAX_USER_CHARS + 1) }] });
  assert.equal(r.status, 413);
});

test("validate: the user cap counts code points of the normalized text, not UTF-16 units or raw length", () => {
  const ok = (content) => validateMessages({ messages: [{ role: "user", content }] });
  // 500 astral characters are 1000 UTF-16 units but 500 code points
  assert.equal(ok("\u{1F600}".repeat(500)).ok, true);
  assert.equal(ok("\u{1F600}".repeat(501)).status, 413);
  // 2000 zero-width characters and spaces around 10 letters normalize to 10
  const padded = `${" ".repeat(300)}${"\u200b".repeat(1000)}abcdefghij${"\u00a0".repeat(300)}`;
  const r = ok(padded);
  assert.equal(r.ok, true);
  assert.equal(r.messages[0].content, "abcdefghij");
  // a message that is empty after normalize is empty
  assert.equal(ok("\u200b\u200b \u00a0").status, 400);
});

test("validate: assistant turn over 700 characters is 413, exactly at the cap is fine", () => {
  assert.equal(MAX_ASSISTANT_CHARS, 700);
  const withReply = (content) => {
    const a = { role: "assistant", content };
    return { messages: [{ role: "user", content: "q" }, { ...a, sig: signTranscript(KEY, [{ role: "user", content: "q" }, a]) }, { role: "user", content: "q2" }] };
  };
  assert.equal(validateMessages(withReply("a".repeat(700)), V).ok, true);
  assert.equal(validateMessages(withReply("a".repeat(701)), V).status, 413);
});

test("validate: every assistant turn needs a valid sig (400, code sig); user sigs are ignored; no key means no assistant turn verifies", () => {
  const good = turns(3);
  assert.equal(validateMessages({ messages: good }, V).ok, true);
  const bad = (mut) => validateMessages({ messages: mut(good.map((m) => ({ ...m }))) }, V);
  for (const [name, mut] of [
    ["missing sig", (m) => (delete m[1].sig, m)],
    ["empty sig", (m) => ((m[1].sig = ""), m)],
    ["non-string sig", (m) => ((m[1].sig = 7), m)],
    ["edited reply", (m) => ((m[1].content += " x"), m)],
    ["edited earlier user turn", (m) => ((m[0].content = "other"), m)],
    ["swapped sigs", (m) => ([m[1].sig, m[3].sig] = [m[3].sig, m[1].sig], m)],
  ]) {
    const r = bad(mut);
    assert.equal(r.ok, false, name);
    assert.equal(r.status, 400, name);
    assert.equal(r.code, "sig", name);
    assert.equal(r.error, "This conversation could not be verified. Please start a new one.", name);
  }
  const withUserSig = good.map((m) => (m.role === "user" ? { ...m, sig: "junk" } : m));
  assert.equal(validateMessages({ messages: withUserSig }, V).ok, true);
  assert.equal(validateMessages({ messages: good }).status, 400, "no key: fail closed");
  assert.equal(validateMessages({ messages: good }, { key: Buffer.alloc(32, 1) }).status, 400, "another key");
  assert.equal(validateMessages({ messages: [{ role: "user", content: "first question" }] }).ok, true, "a first question needs no sig");
});

test("validate: user content comes back normalized, assistant content and sig come back unchanged", () => {
  const a = { role: "assistant", content: "Reply\u00a0one" };
  const q1 = "What\u00a0did\u200b he build?";
  const sig = signTranscript(KEY, [{ role: "user", content: "What did he build?" }, a]);
  const r = validateMessages({ messages: [{ role: "user", content: q1 }, { ...a, sig }, { role: "user", content: "next" }] }, V);
  assert.equal(r.ok, true);
  assert.deepEqual(r.messages, [{ role: "user", content: "What did he build?" }, { ...a, sig }, { role: "user", content: "next" }]);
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

test("validate: extra fields on messages are dropped (only role, content and an assistant sig are kept)", () => {
  const r = validateMessages({ messages: [{ role: "user", content: "hi", cache_control: { type: "ephemeral" }, x: 1 }] });
  assert.deepEqual(r.messages, [{ role: "user", content: "hi" }]);
  const a = { role: "assistant", content: "r" };
  const sig = signTranscript(KEY, [{ role: "user", content: "hi" }, a]);
  const r2 = validateMessages({ messages: [{ role: "user", content: "hi" }, { ...a, sig, cache_control: { type: "ephemeral" }, x: 1 }, { role: "user", content: "q" }] }, V);
  assert.deepEqual(r2.messages[1], { ...a, sig });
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

test("clientIp strips a port (IPv4 and bracketed IPv6) and uses only the first forwarded entry", () => {
  const ip = (h) => clientIp(new Headers(h));
  assert.equal(ip({ "x-forwarded-for": "1.2.3.4:5678" }), "1.2.3.4");
  assert.equal(ip({ "x-forwarded-for": "[2001:db8::1]:443" }), "2001:db8::1");
  assert.equal(ip({ "x-forwarded-for": "[2001:db8::1]" }), "2001:db8::1");
  assert.equal(ip({ "x-forwarded-for": "1.2.3.4:5678, 10.0.0.1:99" }), "1.2.3.4");
  assert.equal(ip({ "x-forwarded-for": "2001:db8::1, 10.0.0.1" }), "2001:db8::1", "a bare IPv6 address is not a port");
  assert.equal(ip({ "x-forwarded-for": "::ffff:1.2.3.4" }), "::ffff:1.2.3.4");
  assert.equal(ip({ "x-real-ip": "5.6.7.8:9000" }), "5.6.7.8");
  assert.equal(ip({ "x-forwarded-for": "  " }), "unknown");
});

test("isJsonContentType: application/json with optional parameters only", () => {
  for (const ok of ["application/json", "application/json; charset=utf-8", " APPLICATION/JSON ;charset=UTF-8"]) assert.equal(isJsonContentType(ok), true, ok);
  for (const bad of ["text/plain", "application/jsonx", "application/x-www-form-urlencoded", "", null]) assert.equal(isJsonContentType(bad), false, String(bad));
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
