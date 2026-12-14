// H2: per-visitor question quota (5 per 24 h, global 200 a day). Offline: a fake fetch emulates the Redis REST
// /pipeline endpoint (INCR, EXPIRE NX, TTL) on an injectable clock. No network, no real token.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { QUOTA, visitorKey, hashVisitor, createMemoryQuota, createUpstashQuota, selectQuota } from "../../lib/chat/quota.js";

const URL_ = "https://fake-instance.upstash.io";
const TOKEN = "AXtoken-SECRET-0123456789-fake";
const HKEY = Buffer.from("test-signing-key-0123456789-abcdef");
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 9, 10, 0, 0); // 2026-12-09 10:00:00 UTC
const clock = (t = T0) => {
  const c = () => c.t;
  c.t = t;
  return c;
};
const h = (v) => hashVisitor(HKEY, visitorKey(v));

function fakeRedis(now) {
  const store = new Map();
  const sent = [];
  const live = (k) => {
    const e = store.get(k);
    if (e && e.exp !== null && e.exp <= now()) {
      store.delete(k);
      return undefined;
    }
    return e;
  };
  function run([cmd, key, ...a]) {
    switch (String(cmd).toUpperCase()) {
      case "INCR": {
        const e = live(key) ?? { v: 0, exp: null };
        e.v += 1;
        store.set(key, e);
        return e.v;
      }
      case "EXPIRE": {
        const e = live(key);
        if (!e) return 0;
        const nx = a.map(String).includes("NX");
        if (nx && e.exp !== null) return 0;
        e.exp = now() + Number(a[0]) * 1000;
        return 1;
      }
      case "TTL": {
        const e = live(key);
        if (!e) return -2;
        return e.exp === null ? -1 : Math.ceil((e.exp - now()) / 1000);
      }
      case "EVAL": {
        // emulates the refund script: DECR the visitor key only when it exists and is above 0, else -1
        const e = live(a[1]);
        if (e && e.v > 0) {
          e.v -= 1;
          return e.v;
        }
        return -1;
      }
      case "NOOP":
        return 0;
      default:
        return { error: `ERR unknown command ${cmd}` };
    }
  }
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push({ url, init, body });
    return {
      ok: true,
      status: 200,
      json: async () => body.map((c) => {
        const r = run(c);
        return r && typeof r === "object" && "error" in r ? r : { result: r };
      }),
    };
  };
  return { fetch, store, sent };
}

const upstash = (over = {}, now = clock()) => {
  const redis = fakeRedis(now);
  const lines = [];
  const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch: redis.fetch, now, hashKey: HKEY, log: (l) => lines.push(l), ...over });
  return { q, redis, now, lines };
};

// ---- constants ------------------------------------------------------------------------------
test("QUOTA constants", () => {
  assert.deepEqual(QUOTA, { perVisitor: 5, windowSec: 86400, globalPerDay: 200, timeoutMs: 1500, keyPrefix: "pf:" });
});

// ---- visitorKey -----------------------------------------------------------------------------
test("visitorKey: IPv4 as is, unknown stays unknown", () => {
  assert.equal(visitorKey("203.0.113.7"), "203.0.113.7");
  assert.equal(visitorKey("unknown"), "unknown");
  assert.equal(visitorKey(undefined), "unknown");
  assert.equal(visitorKey(""), "unknown");
});

test("visitorKey: IPv4-mapped IPv6 maps to the IPv4", () => {
  assert.equal(visitorKey("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(visitorKey("::FFFF:203.0.113.7"), "203.0.113.7");
  assert.equal(visitorKey("::ffff:cb00:7107"), "203.0.113.7");
});

test("visitorKey: IPv6 -> /64, '::' expanded, lowercased, zone and brackets stripped", () => {
  assert.equal(visitorKey("2001:db8::1"), "2001:db8:0:0");
  assert.equal(visitorKey("2001:0DB8:0:0:aaaa:bbbb:cccc:dddd"), "2001:db8:0:0");
  assert.equal(visitorKey("[2001:db8:1:2:3:4:5:6]"), "2001:db8:1:2");
  assert.equal(visitorKey("fe80::1%eth0"), "fe80:0:0:0");
  assert.equal(visitorKey("::1"), "0:0:0:0");
  assert.equal(visitorKey("1:2:3:4:5:6:7::"), "1:2:3:4");
  assert.equal(visitorKey("::"), "0:0:0:0");
});

test("visitorKey: same /64 shares a key, different /64 does not", () => {
  assert.equal(visitorKey("2001:db8:1:2::1"), visitorKey("2001:db8:1:2:ffff:ffff:ffff:ffff"));
  assert.notEqual(visitorKey("2001:db8:1:2::1"), visitorKey("2001:db8:1:3::1"));
});

test("visitorKey: garbage collapses to unknown (shared, strictest bucket)", () => {
  assert.equal(visitorKey("not-an-ip"), "unknown");
  assert.equal(visitorKey("1:2:3"), "unknown");
  assert.equal(visitorKey("1::2::3"), "unknown");
  assert.equal(visitorKey("1.2.3.999"), "unknown");
});

// ---- hashVisitor ----------------------------------------------------------------------------
test("hashVisitor: HMAC-SHA256 hex, first 24 chars; sha256 fallback without a key", () => {
  const want = createHmac("sha256", HKEY).update("203.0.113.7").digest("hex").slice(0, 24);
  assert.equal(hashVisitor(HKEY, "203.0.113.7"), want);
  assert.equal(hashVisitor("a-string-key", "x"), createHmac("sha256", "a-string-key").update("x").digest("hex").slice(0, 24));
  assert.match(hashVisitor(undefined, "203.0.113.7"), /^[0-9a-f]{24}$/);
  assert.notEqual(hashVisitor(undefined, "203.0.113.7"), want);
  assert.notEqual(hashVisitor(HKEY, "a"), hashVisitor(HKEY, "b"));
});

// ---- memory quota ---------------------------------------------------------------------------
test("memory: 5 ok, 6th refused with remaining 0 and the right retryAfter", async () => {
  const now = clock();
  const q = createMemoryQuota({ now, hashKey: HKEY });
  const r = [];
  for (let i = 0; i < 5; i++) {
    r.push(await q.take("203.0.113.7"));
    now.t += 1000;
  }
  assert.deepEqual(r.map((x) => [x.ok, x.remaining]), [[true, 4], [true, 3], [true, 2], [true, 1], [true, 0]]);
  const sixth = await q.take("203.0.113.7"); // 5 s after the first hit
  assert.equal(sixth.ok, false);
  assert.equal(sixth.reason, "visitor");
  assert.equal(sixth.remaining, 0);
  assert.equal(sixth.retryAfterSec, 86400 - 5);
  const seventh = await q.take("203.0.113.7");
  assert.equal(seventh.remaining, 0, "remaining floors at 0");
  assert.equal(seventh.ok, false);
});

test("memory: window expiry resets the count", async () => {
  const now = clock();
  const q = createMemoryQuota({ now, hashKey: HKEY });
  for (let i = 0; i < 6; i++) await q.take("203.0.113.7");
  now.t += DAY - 1;
  assert.equal((await q.take("203.0.113.7")).ok, false);
  now.t += 1;
  const r = await q.take("203.0.113.7");
  assert.equal(r.ok, true);
  assert.equal(r.remaining, 4);
});

test("memory: two IPs are independent", async () => {
  const q = createMemoryQuota({ now: clock(), hashKey: HKEY });
  for (let i = 0; i < 6; i++) await q.take("203.0.113.7");
  assert.equal((await q.take("203.0.113.7")).ok, false);
  const other = await q.take("203.0.113.8");
  assert.equal(other.ok, true);
  assert.equal(other.remaining, 4);
});

test("memory: IPv6 same /64 shares quota, different /64 does not; mapped IPv4 shares with the IPv4", async () => {
  const q = createMemoryQuota({ now: clock(), hashKey: HKEY });
  await q.take("2001:db8:1:2::1");
  await q.take("2001:db8:1:2::2");
  await q.take("2001:db8:1:2:dead:beef::3");
  await q.take("2001:db8:1:2::4");
  await q.take("2001:db8:1:2::5");
  assert.equal((await q.take("2001:db8:1:2::6")).ok, false);
  assert.equal((await q.take("2001:db8:1:3::1")).ok, true);
  await q.take("203.0.113.7");
  await q.take("::ffff:203.0.113.7");
  await q.take("203.0.113.7");
  await q.take("::ffff:203.0.113.7");
  await q.take("203.0.113.7");
  assert.equal((await q.take("::ffff:203.0.113.7")).ok, false);
});

test("memory: global cap trips across many IPs, resets at UTC midnight, retryAfter = seconds to midnight", async () => {
  const now = clock(Date.UTC(2026, 11, 9, 23, 0, 0));
  const q = createMemoryQuota({ now, hashKey: HKEY, globalPerDay: 5 });
  for (let i = 0; i < 5; i++) assert.equal((await q.take(`198.51.100.${i}`)).ok, true);
  const r = await q.take("198.51.100.99");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "global");
  assert.equal(r.retryAfterSec, 3600);
  now.t = Date.UTC(2026, 11, 10, 0, 0, 0);
  const after = await q.take("198.51.100.99");
  assert.equal(after.ok, true);
});

test("memory: a visitor-refused call does not charge the global cap (one IP cannot drain it)", async () => {
  const q = createMemoryQuota({ now: clock(), hashKey: HKEY }); // global 200
  let ok = 0;
  for (let i = 0; i < 250; i++) if ((await q.take("203.0.113.7")).ok) ok++;
  assert.equal(ok, 5);
  const fresh = await q.take("203.0.113.8");
  assert.deepEqual([fresh.ok, fresh.reason], [true, undefined], "global used only 5 of 200");
});

test("memory: visitor refusal wins over global; global is charged by allowed calls only", async () => {
  const q = createMemoryQuota({ now: clock(), hashKey: HKEY, globalPerDay: 3, perVisitor: 3 });
  for (let i = 0; i < 3; i++) await q.take("203.0.113.7"); // 3 allowed = global 3
  const r = await q.take("203.0.113.7"); // visitor over AND global would be 4: visitor reason, no charge
  assert.equal(r.reason, "visitor");
  assert.equal((await q.take("203.0.113.8")).reason, "global", "global really is spent by the 3 allowed calls");
  const q2 = createMemoryQuota({ now: clock(), hashKey: HKEY, globalPerDay: 3, perVisitor: 3 });
  for (let i = 0; i < 23; i++) await q2.take("203.0.113.7");
  assert.equal((await q2.take("203.0.113.7")).reason, "visitor", "still the visitor reason, never global");
});

test("memory: retryAfterSec is clamped into [1, windowSec]", async () => {
  const now = clock();
  const q = createMemoryQuota({ now, hashKey: HKEY });
  for (let i = 0; i < 5; i++) await q.take("203.0.113.7");
  now.t += DAY - 200; // 0.2 s left
  const r = await q.take("203.0.113.7");
  assert.equal(r.retryAfterSec, 1);
});

test("memory: the map is bounded and expired entries are evicted", async () => {
  const now = clock();
  const q = createMemoryQuota({ now, hashKey: HKEY, maxTracked: 10, globalPerDay: 1e9 });
  for (let i = 0; i < 100; i++) await q.take(`10.0.0.${i}`);
  assert.ok(q._size() <= 10, `size ${q._size()}`);
  now.t += DAY;
  await q.take("10.9.9.9");
  assert.equal(q._size(), 1, "expired entries evicted");
});

// ---- upstash happy path -----------------------------------------------------------------------
test("upstash: exact pipeline body, URL and Authorization header", async () => {
  const { q, redis } = upstash();
  const r = await q.take("203.0.113.7");
  assert.deepEqual(r, { ok: true, remaining: 4, retryAfterSec: 0, reason: undefined });
  assert.equal(redis.sent.length, 2, "visitor pipeline, then global pipeline");
  const { url, init, body } = redis.sent[0];
  assert.equal(url, `${URL_}/pipeline`);
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.ok(init.signal);
  const k = `pf:q:${h("203.0.113.7")}`;
  assert.deepEqual(body, [
    ["INCR", k],
    ["EXPIRE", k, 86400, "NX"],
    ["TTL", k],
  ]);
  assert.equal(redis.sent[1].url, `${URL_}/pipeline`);
  assert.equal(redis.sent[1].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(redis.sent[1].body, [
    ["INCR", "pf:qg:2026-12-09"],
    ["EXPIRE", "pf:qg:2026-12-09", 172800, "NX"],
  ]);
});

test("upstash: a visitor-refused call sends no global command; 250 calls from one IP leave a fresh IP ok", async () => {
  const { q, redis } = upstash(); // global 200
  for (let i = 0; i < 250; i++) await q.take("203.0.113.7");
  assert.equal(redis.store.get("pf:qg:2026-12-09").v, 5, "only the 5 allowed calls charged the global key");
  const refusedBodies = redis.sent.slice(2 * 5).map((x) => x.body); // after the 5 allowed calls (2 pipelines each)
  assert.equal(refusedBodies.length, 245);
  for (const b of refusedBodies) assert.ok(!JSON.stringify(b).includes("pf:qg"), "no global key touched");
  const fresh = await q.take("203.0.113.8");
  assert.deepEqual([fresh.ok, fresh.reason], [true, undefined]);
});

test("upstash: visitor refusal precedes the global check (global key is not even asked)", async () => {
  const now = clock();
  const { q, redis } = upstash({ globalPerDay: 1 }, now);
  redis.store.set("pf:qg:2026-12-09", { v: 500, exp: null }); // global already over
  for (let i = 0; i < 5; i++) assert.equal((await q.take("203.0.113.7")).reason, "global"); // visitor within quota
  const r = await q.take("203.0.113.7");
  assert.equal(r.reason, "visitor");
  assert.equal(redis.store.get("pf:qg:2026-12-09").v, 505, "the refused 6th call left the global counter alone");
});

test("upstash: 5 ok then 6th refused with TTL as retryAfter; window expiry resets", async () => {
  const { q, now } = upstash();
  for (let i = 0; i < 5; i++) {
    assert.equal((await q.take("203.0.113.7")).ok, true);
    now.t += 1000;
  }
  const sixth = await q.take("203.0.113.7");
  assert.deepEqual([sixth.ok, sixth.reason, sixth.remaining, sixth.retryAfterSec], [false, "visitor", 0, 86400 - 5]);
  now.t += DAY;
  const again = await q.take("203.0.113.7");
  assert.equal(again.ok, true);
  assert.equal(again.remaining, 4);
});

test("upstash: IPs independent, /64 shared", async () => {
  const { q } = upstash();
  for (let i = 0; i < 5; i++) await q.take(`2001:db8:1:2::${i + 1}`);
  assert.equal((await q.take("2001:db8:1:2::ff")).ok, false);
  assert.equal((await q.take("2001:db8:1:3::1")).ok, true);
  assert.equal((await q.take("203.0.113.7")).ok, true);
});

test("upstash: global cap across many IPs, resets at UTC midnight, key rolls to the new day", async () => {
  const now = clock(Date.UTC(2026, 11, 9, 23, 30, 0));
  const { q, redis } = upstash({ globalPerDay: 4 }, now);
  for (let i = 0; i < 4; i++) assert.equal((await q.take(`198.51.100.${i}`)).ok, true);
  const r = await q.take("198.51.100.50");
  assert.deepEqual([r.ok, r.reason, r.retryAfterSec], [false, "global", 1800]);
  now.t = Date.UTC(2026, 11, 10, 0, 0, 1);
  assert.equal((await q.take("198.51.100.50")).ok, true);
  assert.deepEqual(redis.sent.at(-1).body[0], ["INCR", "pf:qg:2026-12-10"]);
});

test("upstash: the raw IP never appears in any key or body", async () => {
  const { q, redis } = upstash();
  for (const ip of ["203.0.113.7", "2001:db8:1:2::1", "unknown"]) await q.take(ip);
  const all = JSON.stringify(redis.sent.map((s) => s.body)) + [...redis.store.keys()].join(" ");
  for (const raw of ["203.0.113.7", "2001:db8", "203", "unknown"]) assert.ok(!all.includes(raw), `leaked ${raw}`);
  for (const k of redis.store.keys()) assert.match(k, /^pf:(q:[0-9a-f]{24}|qg:\d{4}-\d{2}-\d{2})$/);
});

test("upstash: TTL -1 (key without expiry) gets a repair EXPIRE, still answers", async () => {
  const now = clock();
  const redis = fakeRedis(now);
  const k = `pf:q:${h("203.0.113.7")}`;
  redis.store.set(k, { v: 5, exp: null });
  const wrapped = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body[1]?.[3] === "NX" && body[1][1] === k) body[1] = ["NOOP"]; // swallow the NX expire so the key stays without expiry
    return redis.fetch(url, { ...init, body: JSON.stringify(body) });
  };
  const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch: wrapped, now, hashKey: HKEY, log: () => {} });
  const r = await q.take("203.0.113.7");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "visitor");
  assert.equal(r.retryAfterSec, 86400);
  const repair = redis.sent.find((s, i) => i > 0 && s.body[0][0] === "EXPIRE" && s.body[0][1] === k);
  assert.ok(repair, "repair EXPIRE sent");
  assert.ok(redis.store.get(k).exp !== null, "key now expires");
});

// ---- upstash failure modes: all fail closed -----------------------------------------------------
const okRes = (arr) => ({ ok: true, status: 200, json: async () => arr });
const V = [{ result: 1 }, { result: 1 }, { result: 86400 }]; // visitor pipeline answer
const G = [{ result: 1 }, { result: 1 }]; // global pipeline answer
// pipeline 1 gets v, pipeline 2 gets g
const seq = (v, g = G) => { let n = 0; return async () => okRes(n++ === 0 ? v : g); };
const abortOn = (init) => new Promise((_, rej) => init.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
const failures = {
  timeout: (url, init) => abortOn(init),
  fetch_throw: async () => { throw new Error(`connect ECONNREFUSED ${URL_} ${TOKEN}`); },
  http_500: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  http_401: async () => ({ ok: false, status: 401, json: async () => ({ error: TOKEN }) }),
  bad_json: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected token"); } }),
  not_array: async () => okRes({ result: 1 }),
  short_array: async () => okRes(V.slice(0, 2)),
  command_error: async () => okRes([{ result: 1 }, { error: "ERR syntax" }, { result: 5 }]),
  null_entry: async () => okRes([null, ...V.slice(1)]),
  non_integer_count: async () => okRes([{ result: "1" }, ...V.slice(1)]),
  null_count: async () => okRes([{ result: null }, ...V.slice(1)]),
  // seq() so the global pipeline would answer fine: only the count check can refuse these
  zero_count: seq([{ result: 0 }, ...V.slice(1)]),
  negative_count: seq([{ result: -5 }, ...V.slice(1)]),
  ttl_missing_key: async () => okRes([V[0], V[1], { result: -2 }]),
  ttl_not_integer: async () => okRes([V[0], V[1], { result: null }]),
  global_http_500: (() => { let n = 0; return async () => (n++ === 0 ? okRes(V) : { ok: false, status: 500, json: async () => ({}) }); })(),
  global_non_integer: seq(V, [{ result: "x" }, G[1]]),
  global_null: seq(V, [{ result: null }, G[1]]),
  global_zero: seq(V, [{ result: 0 }, G[1]]),
  global_negative: seq(V, [{ result: -3 }, G[1]]),
  global_command_error: seq(V, [{ error: "ERR" }, G[1]]),
  global_short_array: seq(V, [G[0]]),
  global_timeout: (() => { let n = 0; return (url, init) => (n++ === 0 ? Promise.resolve(okRes(V)) : abortOn(init)); })(),
};
for (const [name, f] of Object.entries(failures)) {
  test(`upstash fails closed: ${name}`, async () => {
    const lines = [];
    const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch: f, now: clock(), hashKey: HKEY, log: (l) => lines.push(l), timeoutMs: 20 });
    const r = await q.take("203.0.113.7");
    assert.equal(r.ok, false);
    assert.equal(r.reason, "store");
    assert.equal(r.remaining, 0);
    assert.ok(r.retryAfterSec >= 1);
    assert.equal(lines.length, 1, "one log line");
    const line = lines[0];
    assert.ok(!line.includes(TOKEN) && !line.includes("203.0.113.7") && !line.includes("upstash.io"), line);
    assert.match(line, /^chat: quota: shared store unavailable \([a-z0-9_]+\)/);
  });
}

test("upstash: retryAfterSec is clamped into [1, windowSec] (TTL 0 and TTL far above the window)", async () => {
  for (const [ttl, want] of [[0, 1], [99_999_999, 86400]]) {
    const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch: async () => okRes([{ result: 6 }, { result: 0 }, { result: ttl }]), now: clock(), hashKey: HKEY, log: () => {} });
    const r = await q.take("203.0.113.7");
    assert.deepEqual([r.ok, r.reason, r.retryAfterSec], [false, "visitor", want]);
  }
});

test("upstash: a failure never falls back to memory (every take refused while the store is down)", async () => {
  const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch: failures.http_500, now: clock(), hashKey: HKEY, log: () => {} });
  for (let i = 0; i < 5; i++) assert.equal((await q.take("203.0.113.7")).reason, "store");
});

test("upstash: token never in log lines or thrown messages", async () => {
  assert.throws(() => createUpstashQuota({ url: URL_, fetch: async () => {} }), (e) => !String(e.message).includes(TOKEN));
  assert.throws(() => createUpstashQuota({ token: TOKEN }), (e) => !String(e.message).includes(TOKEN) && /url and token/.test(e.message));
  const lines = [];
  const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch: failures.fetch_throw, now: clock(), hashKey: HKEY, log: (l) => lines.push(l) });
  const r = await q.take("203.0.113.7");
  assert.ok(!JSON.stringify(r).includes(TOKEN));
  assert.ok(!lines.join("\n").includes(TOKEN));
});

// ---- selectQuota ----------------------------------------------------------------------------
test("selectQuota: upstash when both vars are set", () => {
  const q = selectQuota({ UPSTASH_REDIS_REST_URL: URL_, UPSTASH_REDIS_REST_TOKEN: TOKEN, NODE_ENV: "production" }, { hashKey: HKEY, fetch: async () => {} });
  assert.equal(q.kind, "upstash");
});

test("selectQuota: memory outside production, closed in production without both vars", async () => {
  assert.equal(selectQuota({}, { hashKey: HKEY }).kind, "memory");
  assert.equal(selectQuota({ NODE_ENV: "development", UPSTASH_REDIS_REST_URL: URL_ }, { hashKey: HKEY }).kind, "memory");
  for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "production", UPSTASH_REDIS_REST_URL: URL_ }, { NODE_ENV: "production", UPSTASH_REDIS_REST_TOKEN: TOKEN }]) {
    const q = selectQuota(env, { hashKey: HKEY });
    assert.equal(q.kind, "closed");
    const r = await q.take("203.0.113.7");
    assert.deepEqual(r, { ok: false, remaining: 0, retryAfterSec: 60, reason: "store" });
  }
});

test("selectQuota: memory and upstash expose .kind and take()", () => {
  assert.equal(createMemoryQuota({ now: clock() }).kind, "memory");
  assert.equal(upstash().q.kind, "upstash");
});

// ---- HB-fix: refund(ip) --------------------------------------------------------------------------

test("memory refund: gives one question back, never below 0, never refunds the global counter", async () => {
  const now = clock();
  const q = createMemoryQuota({ now, hashKey: HKEY, globalPerDay: 2 });
  assert.equal(typeof q.refund, "function");
  assert.equal((await q.take("203.0.113.1")).remaining, 4);
  await q.refund("203.0.113.1");
  assert.equal((await q.take("203.0.113.1")).remaining, 4, "the refunded question is back");
  await q.refund("203.0.113.1");
  await q.refund("203.0.113.1"); // a second refund with nothing to give back
  await q.refund("203.0.113.1");
  assert.equal((await q.take("203.0.113.1")).remaining, 4, "count floors at 0, no credit builds up");
  // global: take, take (2 charged so far for this day) ... refunds above never gave a global slot back
  assert.equal((await q.take("203.0.113.2")).reason, "global", "global counter charged by every allowed take, refunds included");
});

test("memory refund: unknown visitor and expired window are no-ops that never throw", async () => {
  const now = clock();
  const q = createMemoryQuota({ now, hashKey: HKEY });
  await q.refund("198.51.100.9");
  assert.equal(q._size(), 0, "no entry is created");
  await q.take("198.51.100.9");
  now.t += DAY + 1000;
  await q.refund("198.51.100.9");
  assert.equal((await q.take("198.51.100.9")).remaining, 4, "a new window starts at 5, the late refund did not leak into it");
});

test("upstash refund: one EVAL on the visitor key only, DECR guarded by exists and > 0", async () => {
  const { q, redis } = upstash();
  assert.equal(typeof q.refund, "function");
  assert.equal((await q.take("203.0.113.1")).remaining, 4);
  redis.sent.length = 0;
  await q.refund("203.0.113.1");
  assert.equal(redis.sent.length, 1);
  const [cmd, script, nkeys, key, ...rest] = redis.sent[0].body[0];
  assert.equal(redis.sent[0].body.length, 1);
  assert.equal(cmd, "EVAL");
  assert.match(script, /DECR/);
  assert.match(script, />\s*0/);
  assert.equal(nkeys, 1);
  assert.equal(key, `pf:q:${h("203.0.113.1")}`);
  assert.deepEqual(rest, []);
  assert.equal(redis.sent[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal((await q.take("203.0.113.1")).remaining, 4, "the refunded question is back");
  assert.equal(JSON.stringify(redis.sent).includes("203.0.113.1"), false, "no raw IP");
  assert.equal([...redis.store.keys()].filter((k) => k.startsWith("pf:qg:")).length, 1, "global key was not touched by the refund");
});

test("upstash refund: never goes below 0 and never creates a key", async () => {
  const { q, redis } = upstash();
  await q.refund("203.0.113.5");
  assert.equal(redis.store.size, 0, "missing key stays missing");
  await q.take("203.0.113.5");
  await q.refund("203.0.113.5");
  await q.refund("203.0.113.5");
  assert.equal(redis.store.get(`pf:q:${h("203.0.113.5")}`).v, 0);
  assert.equal((await q.take("203.0.113.5")).remaining, 4);
});

test("upstash refund: a store failure is logged as a reason code only and never throws", async () => {
  for (const [name, fetch] of Object.entries({
    http_500: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    network: async () => { throw new Error(`boom ${TOKEN} 203.0.113.9`); },
    bad_json: async () => ({ ok: true, status: 200, json: async () => { throw new Error("x"); } }),
    command_error: async () => ({ ok: true, status: 200, json: async () => [{ error: `ERR ${TOKEN}` }] }),
  })) {
    const lines = [];
    const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch, now: clock(), hashKey: HKEY, log: (l) => lines.push(l) });
    await assert.doesNotReject(() => q.refund("203.0.113.9"), name);
    assert.equal(lines.length, 1, name);
    assert.match(lines[0], new RegExp(`refund.*${name}`), name);
    assert.equal(lines[0].includes(TOKEN) || lines[0].includes("203.0.113.9"), false, name);
  }
});

// ---- H7-fix2: refundGlobal() gives back the DAILY global charge of a busy-refused question ---------------------------

test("memory refundGlobal: gives one daily slot back, floors at 0, a new day is a no-op", async () => {
  const now = clock();
  const q = createMemoryQuota({ now, hashKey: HKEY, globalPerDay: 2 });
  assert.equal(typeof q.refundGlobal, "function");
  await q.take("203.0.113.1");
  await q.take("203.0.113.2");
  assert.equal(q._globalCount(), 2);
  await q.refundGlobal();
  assert.equal(q._globalCount(), 1, "one slot is back");
  assert.equal((await q.take("203.0.113.3")).ok, true, "the freed slot is usable");
  assert.equal((await q.take("203.0.113.4")).reason, "global", "and only one: the cap is still 2");
  // floor 0: refunds beyond what was charged build no credit
  const empty = createMemoryQuota({ now, hashKey: HKEY, globalPerDay: 2 });
  await empty.refundGlobal(); // nothing charged yet today
  assert.equal(empty._globalCount(), 0);
  await empty.take("203.0.113.5");
  await empty.refundGlobal();
  await empty.refundGlobal();
  await empty.refundGlobal();
  assert.equal(empty._globalCount(), 0, "one charge, three refunds: floor at 0");
  await empty.take("203.0.113.5");
  await empty.take("203.0.113.6");
  assert.equal((await empty.take("203.0.113.7")).reason, "global", "no credit: still exactly 2 a day");
  // a refund after UTC midnight is for a charge of the old day: it must not touch that counter (the day key rolled)
  const q2 = createMemoryQuota({ now, hashKey: HKEY });
  await q2.take("203.0.113.8");
  assert.equal(q2._globalCount(), 1);
  now.t += DAY;
  await q2.refundGlobal();
  assert.equal(q2._globalCount(), 1, "yesterday's counter is left alone, nothing is charged to today");
  await q2.take("203.0.113.9");
  assert.equal(q2._globalCount(), 1, "today starts at its own 1");
  await q2.refundGlobal();
  assert.equal(q2._globalCount(), 0, "today's own charge is what is refunded");
});

test("memory refundGlobal: does not touch any visitor's count", async () => {
  const q = createMemoryQuota({ now: clock(), hashKey: HKEY });
  await q.take("203.0.113.1");
  await q.refundGlobal();
  assert.equal((await q.take("203.0.113.1")).remaining, 3, "the visitor's first question still counts");
});

test("upstash refundGlobal: one EVAL on today's global key only, DECR guarded by exists and > 0", async () => {
  const { q, redis, now } = upstash();
  assert.equal(typeof q.refundGlobal, "function");
  await q.take("203.0.113.1");
  const day = new Date(now()).toISOString().slice(0, 10);
  redis.sent.length = 0;
  await q.refundGlobal();
  assert.equal(redis.sent.length, 1);
  assert.equal(redis.sent[0].body.length, 1);
  const [cmd, script, nkeys, key, ...rest] = redis.sent[0].body[0];
  assert.equal(cmd, "EVAL");
  assert.match(script, /DECR/);
  assert.match(script, />\s*0/);
  assert.equal(nkeys, 1);
  assert.equal(key, `pf:qg:${day}`);
  assert.deepEqual(rest, []);
  assert.equal(redis.sent[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(redis.store.get(`pf:qg:${day}`).v, 0, "the daily charge is back");
  assert.equal(redis.store.get(`pf:q:${h("203.0.113.1")}`).v, 1, "the visitor key was not touched");
});

test("upstash refundGlobal: a missing key stays missing and the count never goes below 0", async () => {
  const { q, redis, now } = upstash();
  await q.refundGlobal();
  assert.equal(redis.store.size, 0, "missing key: nothing created");
  await q.take("203.0.113.5");
  await q.refundGlobal();
  await q.refundGlobal();
  await q.refundGlobal();
  const day = new Date(now()).toISOString().slice(0, 10);
  assert.equal(redis.store.get(`pf:qg:${day}`).v, 0);
});

test("upstash refundGlobal: a store failure is logged as a reason code only and never throws", async () => {
  for (const [name, fetch] of Object.entries({
    http_500: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    network: async () => { throw new Error(`boom ${TOKEN} 203.0.113.9`); },
    bad_json: async () => ({ ok: true, status: 200, json: async () => { throw new Error("x"); } }),
    command_error: async () => ({ ok: true, status: 200, json: async () => [{ error: `ERR ${TOKEN}` }] }),
  })) {
    const lines = [];
    const q = createUpstashQuota({ url: URL_, token: TOKEN, fetch, now: clock(), hashKey: HKEY, log: (l) => lines.push(l) });
    await assert.doesNotReject(() => q.refundGlobal(), name);
    assert.equal(lines.length, 1, name);
    assert.match(lines[0], new RegExp(`global refund.*${name}`), name);
    assert.equal(lines[0].includes(TOKEN) || lines[0].includes("203.0.113.9"), false, name);
  }
});
