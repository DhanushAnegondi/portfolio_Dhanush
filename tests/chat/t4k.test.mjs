// T4k: the abuse rule (5 per 60 s, 6th blocks the IP 5 min, 1 in flight, 60/min global) held in Upstash Redis so
// every serverless instance shares it. Offline: a fake fetch emulates the Redis REST /pipeline endpoint in memory
// (SET EX NX, GET, INCR, EXPIRE NX, TTL, DEL) on an injectable clock. No network, no real token.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createUpstashLimiter } from "../../lib/chat/rateLimit.upstash.js";
import { createAbuseLimiter, selectRateLimiter } from "../../lib/chat/rateLimit.js";
import { createChatHandler } from "../../lib/chat/handler.js";
import { RATE_LIMITED_REPLY, IN_FLIGHT_REPLY, BUSY_REPLY } from "../../lib/chat/config.js";
import { FAKE_KEY, makeFakeClient, makeRequest, kbLoader } from "../fixtures/fakeClient.mjs";

const URL_ = "https://fake-instance.upstash.io";
const TOKEN = "AXtoken-SECRET-0123456789-fake";
const ENV = { UPSTASH_REDIS_REST_URL: URL_, UPSTASH_REDIS_REST_TOKEN: TOKEN };
const sec = (n) => n * 1000;
const clock = (t = 1_000_000) => {
  const c = () => c.t;
  c.t = t;
  return c;
};

// ---- fake Redis behind a fake fetch, shared by every limiter instance in a test ----------------
function fakeRedis(now) {
  const store = new Map(); // key -> { v: string, exp: ms | null }
  const sent = []; // every pipeline body, for inspection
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
      case "SET": {
        const nx = a.map(String).some((x) => x.toUpperCase() === "NX");
        const exI = a.findIndex((x) => String(x).toUpperCase() === "EX");
        if (nx && live(key)) return null;
        store.set(key, { v: String(a[0]), exp: exI >= 0 ? now() + Number(a[exI + 1]) * 1000 : null });
        return "OK";
      }
      case "GET":
        return live(key)?.v ?? null;
      case "INCR": {
        const e = live(key);
        const n = (e ? Number(e.v) : 0) + 1;
        store.set(key, { v: String(n), exp: e ? e.exp : null });
        return n;
      }
      case "EXPIRE": {
        const e = live(key);
        if (!e) return 0;
        if (a.map(String).some((x) => x.toUpperCase() === "NX") && e.exp !== null) return 0;
        e.exp = now() + Number(a[0]) * 1000;
        return 1;
      }
      case "TTL": {
        const e = live(key);
        if (!e) return -2;
        return e.exp === null ? -1 : Math.ceil((e.exp - now()) / 1000);
      }
      case "ZREMRANGEBYSCORE": {
        const e = live(key);
        if (!e) return 0;
        let n = 0;
        for (const [m, sc] of e.v) if (sc >= Number(a[0]) && sc <= Number(a[1])) (e.v.delete(m), n++);
        return n;
      }
      case "ZADD": {
        const e = live(key) ?? { v: new Map(), exp: null };
        e.v.set(String(a[1]), Number(a[0]));
        store.set(key, e);
        return 1;
      }
      case "ZREM": {
        const e = live(key);
        return e && e.v.delete(String(a[0])) ? 1 : 0;
      }
      case "ZCARD":
        return live(key)?.v.size ?? 0;
      case "PEXPIRE": {
        const e = live(key);
        if (!e) return 0;
        e.exp = now() + Number(a[0]);
        return 1;
      }
      case "DEL":
        return store.delete(key) ? 1 : 0;
      default:
        throw new Error(`fake redis: unsupported ${cmd}`);
    }
  }
  const redis = {
    store,
    sent,
    mode: "ok", // ok | http500 | throw | hang | garbage | entryError | badAuth
    calls: 0,
    keys: () => [...store.keys()].filter((k) => live(k) !== undefined),
    fetch: async (url, init = {}) => {
      redis.calls += 1;
      if (redis.mode === "throw") throw new TypeError(`connect failed ${url} ${init.headers?.Authorization}`);
      if (redis.mode === "hang") {
        return new Promise((_, rej) => init.signal?.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
      }
      if (url !== `${URL_}/pipeline` || init.method !== "POST") return new Response("not found", { status: 404 });
      if (redis.mode === "http500") return new Response(`boom token ${TOKEN}`, { status: 500 });
      if (redis.mode === "badAuth" || init.headers?.Authorization !== `Bearer ${TOKEN}`) return new Response("unauthorized", { status: 401 });
      const cmds = JSON.parse(init.body);
      assert.ok(Array.isArray(cmds) && cmds.every(Array.isArray), "body is a JSON array of commands");
      sent.push(cmds);
      if (redis.mode === "garbage") return new Response("<html>", { status: 200 });
      if (redis.mode === "entryError") return Response.json(cmds.map(() => ({ error: "ERR boom" })));
      return Response.json(cmds.map((c) => ({ result: run(c) })));
    },
  };
  return redis;
}

function setup({ timeoutMs = 50, fallbackOver = {}, ...over } = {}) {
  const now = clock();
  const redis = fakeRedis(now);
  const logs = [];
  const make = () =>
    createUpstashLimiter({
      url: URL_,
      token: TOKEN,
      fetch: redis.fetch,
      timeoutMs,
      fallback: createAbuseLimiter({ now, ...fallbackOver }),
      log: (l) => logs.push(String(l)),
      now,
      ...over,
    });
  return { now, redis, logs, make };
}

// ---------------------------------------------------------------- one combined limit
test("two instances share one limit: 3 + 3 from one IP, the 6th overall is refused and blocks the IP", async () => {
  const { make } = setup();
  const a = make();
  const b = make();
  for (let i = 0; i < 3; i++) (await a.take("1.1.1.1")).release();
  for (let i = 0; i < 2; i++) {
    const r = await b.take("1.1.1.1");
    assert.equal(r.ok, true, `request ${4 + i}`);
    await r.release();
  }
  const sixth = await b.take("1.1.1.1");
  assert.equal(sixth.ok, false);
  assert.equal(sixth.retryAfterSec, 300);
  assert.equal(sixth.message, RATE_LIMITED_REPLY);
  const seventh = await a.take("1.1.1.1"); // the OTHER instance sees the block
  assert.equal(seventh.ok, false);
  assert.equal(seventh.message, RATE_LIMITED_REPLY);
  assert.equal((await a.take("2.2.2.2")).ok, true, "another IP is untouched");
});

test("the block lasts 300 s on the shared clock, does not extend, then lifts with a clean window", async () => {
  const { make, now } = setup();
  const a = make();
  const b = make();
  for (let i = 0; i < 6; i++) (await a.take("3.3.3.3")).release?.();
  now.t += sec(100);
  const mid = await b.take("3.3.3.3");
  assert.equal(mid.ok, false);
  assert.equal(mid.retryAfterSec, 200);
  now.t += sec(199);
  const edge = await a.take("3.3.3.3");
  assert.equal(edge.ok, false, "still blocked at 299 s");
  assert.equal(edge.retryAfterSec, 1);
  now.t += sec(1);
  const after = await b.take("3.3.3.3");
  assert.equal(after.ok, true, "free at 300 s");
  await after.release();
  for (let i = 0; i < 4; i++) await (await a.take("3.3.3.3")).release();
  assert.equal((await a.take("3.3.3.3")).ok, false, "fresh window: the 6th since unblock blocks again");
});

test("the window is a true sliding window: 5 at t=55 s then 1 at t=61 s is refused and blocks (a fixed window would pass it)", async () => {
  const { make, now } = setup();
  const a = make();
  const b = make();
  now.t = 1_022_000 + sec(55); // a clock-aligned 60 s bucket boundary falls at t=58 s
  for (let i = 0; i < 5; i++) await (await (i % 2 ? a : b).take("40.0.0.1")).release();
  now.t += sec(6); // t = 61 s: the first five are 6 s old, still inside the last 60 s
  const sixth = await a.take("40.0.0.1");
  assert.equal(sixth.ok, false);
  assert.equal(sixth.retryAfterSec, 300);
  assert.equal((await b.take("40.0.0.1")).message, RATE_LIMITED_REPLY, "blocked on the other instance too");
});

test("the same burst spread over more than 60 s passes", async () => {
  const { make, now } = setup();
  const a = make();
  for (let i = 0; i < 5; i++) {
    const r = await a.take("41.0.0.1");
    assert.equal(r.ok, true, `request ${i + 1}`);
    await r.release();
    now.t += sec(i === 0 ? 30 : 8);
  }
  now.t += sec(1); // the first request is now 63 s old
  const r = await a.take("41.0.0.1");
  assert.equal(r.ok, true, "6th request: only 4 of the earlier ones are inside the last 60 s");
  await r.release();
});

test("a request refused by the global cap still counts in its IP window: 5 busy refusals, then the 6th request blocks the IP (H7-fix2)", async () => {
  // H7-fix2: no forgive any more. take() is per visitor, takeGlobal() runs after the quota; a busy refusal is the
  // visitor's own request and stays in the window, so a looper is blocked after 5 instead of draining the daily cap.
  const { make, redis } = setup({ globalPerWindow: 1 });
  const a = make();
  const served = await a.take("42.0.0.1");
  assert.equal((await a.takeGlobal()).ok, true);
  await served.release();
  for (let i = 0; i < 5; i++) {
    const slot = await a.take("42.0.0.2");
    assert.equal(slot.ok, true, `request ${i + 1}`);
    assert.equal(slot.forgive, undefined, "a slot cannot give its window hit back");
    const g = await a.takeGlobal();
    assert.equal(g.ok, false);
    assert.equal(g.message, BUSY_REPLY);
    await slot.release();
  }
  const members = [...redis.store.entries()].filter(([k]) => k.endsWith(":win")).map(([, e]) => e.v.size);
  assert.deepEqual(members.sort(), [1, 5], "the served IP has 1 window entry, the busy-refused IP keeps all 5");
  const sixth = await a.take("42.0.0.2");
  assert.equal(sixth.ok, false);
  assert.equal(sixth.message, RATE_LIMITED_REPLY, "blocked for the 5 minutes, not told 'busy'");
});

test("take() makes no global call: no INCR of the global key is sent for per-visitor checks (H7-fix F1)", async () => {
  const { make, redis } = setup();
  const a = make();
  for (let i = 0; i < 10; i++) await (await a.take(`43.0.0.${i}`)).release();
  assert.ok(!JSON.stringify(redis.sent).includes("pf:global"), "no global key touched by take()");
  assert.equal((await a.takeGlobal()).ok, true);
  assert.ok(JSON.stringify(redis.sent).includes("pf:global"), "takeGlobal() uses it");
});

test("the window counter expires: spread-out requests never trip it (EXPIRE is set)", async () => {
  const { make, now } = setup();
  const a = make();
  for (let i = 0; i < 40; i++) {
    const r = await (i % 2 ? a : make()).take("4.4.4.4");
    assert.equal(r.ok, true, `request ${i}`);
    await r.release();
    now.t += sec(13);
  }
});

test("in-flight is shared across instances; release frees the slot, release is idempotent", async () => {
  const { make, now, redis } = setup();
  const a = make();
  const b = make();
  const first = await a.take("5.5.5.5");
  assert.equal(first.ok, true);
  const second = await b.take("5.5.5.5");
  assert.equal(second.ok, false);
  assert.equal(second.message, IN_FLIGHT_REPLY);
  assert.ok(second.retryAfterSec >= 1 && second.retryAfterSec <= 10);
  const other = await b.take("6.6.6.6");
  assert.equal(other.ok, true, "other IPs unaffected");
  await other.release();
  await first.release();
  await first.release();
  now.t += sec(1);
  const third = await b.take("5.5.5.5");
  assert.equal(third.ok, true);
  await third.release();
  assert.ok(!redis.keys().some((k) => k.endsWith(":inflight")), "no in-flight key left behind");
});

test("a lost release cannot wedge an IP: the in-flight key expires on its own", async () => {
  const { make, now, redis } = setup();
  const a = make();
  const r = await a.take("7.7.7.7");
  assert.equal(r.ok, true);
  redis.mode = "throw"; // the DEL fails
  await r.release(); // must not throw or reject
  redis.mode = "ok";
  now.t += sec(5);
  assert.equal((await a.take("7.7.7.7")).ok, false, "still held at 5 s");
  now.t += sec(26);
  assert.equal((await a.take("7.7.7.7")).ok, true, "key expired by 31 s");
});

test("global cap: 60 per minute across IPs and instances, refused without blocking, lifts as the window ends", async () => {
  const { make, now, redis } = setup();
  const insts = [make(), make()];
  for (let ip = 0; ip < 12; ip++) {
    for (let k = 0; k < 5; k++) {
      const inst = insts[(ip + k) % 2];
      const r = await inst.take(`10.0.0.${ip}`);
      assert.equal(r.ok, true, `ip ${ip} req ${k}`);
      assert.equal((await inst.takeGlobal()).ok, true, `global ip ${ip} req ${k}`);
      await r.release();
    }
  }
  const over = await insts[0].takeGlobal();
  assert.equal(over.ok, false);
  assert.equal(over.message, BUSY_REPLY);
  assert.ok(over.retryAfterSec >= 1 && over.retryAfterSec <= 60);
  assert.ok(!redis.keys().some((k) => k.endsWith(":block")), "a global refusal blocks nobody");
  now.t += sec(61);
  assert.equal((await insts[1].takeGlobal()).ok, true);
});

// ---------------------------------------------------------------- failure policy
for (const mode of ["http500", "throw", "hang", "garbage", "entryError", "badAuth"]) {
  test(`Upstash ${mode}: falls back to the in-memory limiter for that request; it still limits and does not block everyone`, async () => {
    const { make, redis, logs } = setup();
    const a = make();
    redis.mode = mode;
    for (let i = 0; i < 5; i++) {
      const r = await a.take("8.8.8.8");
      assert.equal(r.ok, true, `request ${i + 1} is served (not blocked for everyone)`);
      await r.release();
    }
    const sixth = await a.take("8.8.8.8");
    assert.equal(sixth.ok, false, "not fail-open: the memory limiter still refuses the 6th");
    assert.equal(sixth.retryAfterSec, 300);
    assert.equal((await a.take("9.9.9.9")).ok, true, "other IPs are served");
    assert.ok(logs.length >= 1);
    for (const l of logs) {
      assert.ok(!l.includes("\n"), "one line");
      assert.ok(!l.includes(TOKEN) && !l.includes("Bearer") && !l.includes("8.8.8.8") && !l.includes("9.9.9.9") && !l.includes(URL_), `log line leaks: ${l}`);
    }
  });
}

for (const mode of ["http500", "throw", "hang", "garbage", "entryError", "badAuth"]) {
  test(`Upstash ${mode}: takeGlobal() falls back to the in-memory global cap, never fail-open, never fail-closed`, async () => {
    const { make, redis, logs } = setup({ globalPerWindow: 3, fallbackOver: { globalPerWindow: 3 } });
    const a = make();
    redis.mode = mode;
    for (let i = 0; i < 3; i++) assert.equal((await a.takeGlobal()).ok, true, `global ${i}`);
    const over = await a.takeGlobal();
    assert.equal(over.ok, false);
    assert.equal(over.message, BUSY_REPLY);
    assert.ok(logs.length >= 1);
    for (const l of logs) assert.ok(!l.includes(TOKEN) && !l.includes(URL_), `log line leaks: ${l}`);
  });
}

test("fallback keeps in-flight: a concurrent second request is refused and release frees it", async () => {
  const { make, redis } = setup();
  const a = make();
  redis.mode = "http500";
  const first = await a.take("11.0.0.1");
  assert.equal(first.ok, true);
  assert.equal((await a.take("11.0.0.1")).ok, false);
  await first.release();
  assert.equal((await a.take("11.0.0.1")).ok, true);
});

test("when Upstash recovers the shared limiter is used again", async () => {
  const { make, redis } = setup();
  const a = make();
  redis.mode = "http500";
  await (await a.take("12.0.0.1")).release();
  redis.mode = "ok";
  const callsBefore = redis.sent.length;
  await (await a.take("12.0.0.1")).release();
  assert.ok(redis.sent.length > callsBefore);
});

test("a hung Upstash call is cut off at the timeout and does not stall the request", async () => {
  const { make, redis } = setup({ timeoutMs: 30 });
  redis.mode = "hang";
  const t0 = Date.now();
  const r = await make().take("13.0.0.1");
  assert.equal(r.ok, true);
  assert.ok(Date.now() - t0 < 1000, "returned promptly");
});

// ---------------------------------------------------------------- selection
test("selection: both env vars set -> Upstash; anything less -> in-memory", async () => {
  const { redis, now } = setup();
  const pick = (env) => selectRateLimiter(env, { quiet: true, fetch: redis.fetch });
  const up = pick(ENV);
  assert.equal(redis.calls, 0);
  assert.equal((await up.take("20.0.0.1")).ok, true);
  assert.ok(redis.calls > 0, "the Upstash path made a REST call");
  for (const env of [{}, { UPSTASH_REDIS_REST_URL: URL_ }, { UPSTASH_REDIS_REST_TOKEN: TOKEN }, { UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "" }]) {
    const before = redis.calls;
    const mem = pick(env);
    const r = await mem.take("20.0.0.2");
    assert.equal(r.ok, true);
    assert.equal(typeof r.release, "function");
    assert.equal(redis.calls, before, `no REST call for ${JSON.stringify(Object.keys(env))}`);
  }
  void now;
});

test("selected Upstash limiter is the handler's default and its in-flight slot is released on an error path", async () => {
  const { redis, now } = setup();
  const client = makeFakeClient([new Error("kaboom"), "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second."]);
  const handler = createChatHandler({
    env: { ANTHROPIC_API_KEY: FAKE_KEY },
    getClient: () => client,
    loadKb: kbLoader,
    rateLimiter: selectRateLimiter(ENV, { quiet: true, fetch: redis.fetch }),
    log: () => {},
    now,
  });
  const body = { messages: [{ role: "user", content: "What did he build?" }] };
  assert.equal((await handler(makeRequest(body, { ip: "21.0.0.1" }))).status, 500);
  assert.ok(!redis.keys().some((k) => k.endsWith(":inflight")), "in-flight key deleted after the failed request");
  now.t += sec(1);
  assert.equal((await handler(makeRequest(body, { ip: "21.0.0.1" }))).status, 200);
  assert.ok(!redis.keys().some((k) => k.endsWith(":inflight")), "and after the successful one");
});

test("the existing adapter seam still wins when one is registered", async () => {
  const { setRateLimitAdapter } = await import("../../lib/chat/rateLimit.js");
  setRateLimitAdapter("upstash", () => ({ take: async () => ({ ok: false, retryAfterSec: 9 }) }));
  try {
    assert.deepEqual(await selectRateLimiter({ UPSTASH_REDIS_REST_URL: URL_ }).take("x"), { ok: false, retryAfterSec: 9 });
  } finally {
    setRateLimitAdapter("upstash", null);
  }
});

// ---------------------------------------------------------------- secrets and keys
test("the token only travels in the Authorization header: not in bodies, keys, logs, thrown errors or the client bundle path", async () => {
  const { make, redis, logs } = setup();
  const a = make();
  for (const mode of ["ok", "throw", "http500", "garbage"]) {
    redis.mode = mode;
    await (await a.take("30.0.0.1")).release?.();
  }
  const wire = JSON.stringify(redis.sent);
  assert.ok(!wire.includes(TOKEN), "token not in any request body");
  assert.ok(!wire.includes("30.0.0.1"), "raw IP not in any key");
  for (const k of redis.store.keys()) assert.match(k, /^pf:[0-9a-f]{16}:|^pf:global/, `key ${k}`);
  assert.ok(wire.includes(createHash("sha256").update("30.0.0.1").digest("hex").slice(0, 16)), "keys use sha256(ip) first 16 hex");
  assert.ok(logs.every((l) => !l.includes(TOKEN)), "token not in logs");
  // construction errors never echo the token either
  assert.throws(
    () => createUpstashLimiter({ url: "", token: TOKEN, fetch: redis.fetch, fallback: createAbuseLimiter() }),
    (e) => !String(e.message).includes(TOKEN)
  );
  // through the handler, an Upstash outage leaves the token out of every log line and body
  const handlerLogs = [];
  const client = makeFakeClient(["At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second."]);
  const handler = createChatHandler({
    env: { ANTHROPIC_API_KEY: FAKE_KEY },
    getClient: () => client,
    loadKb: kbLoader,
    rateLimiter: a,
    log: (l) => handlerLogs.push(JSON.stringify(l)),
  });
  redis.mode = "throw";
  const res = await handler(makeRequest({ messages: [{ role: "user", content: "What did he build?" }] }, { ip: "30.0.0.2" }));
  assert.equal(res.status, 200);
  assert.ok(!(await res.text()).includes(TOKEN));
  assert.ok(handlerLogs.every((l) => !l.includes(TOKEN)));
});

test("server-only: the limiter source reads no NEXT_PUBLIC variable and hard-codes no token", () => {
  for (const f of ["lib/chat/rateLimit.upstash.js", "lib/chat/rateLimit.js", "lib/chat/config.js"]) {
    const src = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
    assert.ok(!/NEXT_PUBLIC/.test(src.replace(/\/\/.*$/gm, "")), `${f} uses a NEXT_PUBLIC variable`);
  }
  const src = readFileSync(new URL("../../lib/chat/rateLimit.upstash.js", import.meta.url), "utf8");
  assert.ok(/UPSTASH_REDIS_REST_TOKEN/.test(readFileSync(new URL("../../lib/chat/rateLimit.js", import.meta.url), "utf8")));
  assert.ok(!/console\.\w+\([^)]*token/i.test(src), "no console call mentions the token");
});

// ---------------------------------------------------------------- review hardening
test("the handler awaits release(): a slow DEL finishes before the handler's promise resolves", async () => {
  let released = false;
  const limiter = {
    async take() {
      return { ok: true, retryAfterSec: 0, release: () => new Promise((r) => setTimeout(() => ((released = true), r()), 30)) };
    },
  };
  const client = makeFakeClient(["At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second."]);
  const handler = createChatHandler({ env: { ANTHROPIC_API_KEY: FAKE_KEY }, getClient: () => client, loadKb: kbLoader, rateLimiter: limiter, log: () => {} });
  const res = await handler(makeRequest({ messages: [{ role: "user", content: "What did he build?" }] }, { ip: "50.0.0.1" }));
  assert.equal(res.status, 200);
  assert.equal(released, true, "release had completed when the handler resolved");
});

// A null (or non-integer) TTL / ZCARD / INCR result is not "allowed": it is an Upstash failure -> in-memory fallback.
// Result positions across the two pipelines of one take: [0] block TTL | [1] ZREM [2] ZADD [3] ZCARD [4] PEXPIRE.
// takeGlobal() is its own pipeline: [0] INCR [1] EXPIRE [2] TTL.
function corruptingLimiter(corrupt) {
  const { redis, logs, now } = setup();
  let seen = 0;
  const limiter = createUpstashLimiter({
    url: URL_,
    token: TOKEN,
    timeoutMs: 50,
    fallback: createAbuseLimiter({ now }),
    log: (l) => logs.push(String(l)),
    now,
    fetch: async (url, init) => {
      const out = await (await redis.fetch(url, init)).json();
      const bad = out.map((e, i) => (corrupt(seen + i) ? { result: null } : e));
      seen += out.length;
      return Response.json(bad);
    },
  });
  return { limiter, logs };
}
for (const [label, idx] of [["block TTL", 0], ["window ZCARD", 3]]) {
  test(`a null ${label} result is an Upstash failure: the request goes to the in-memory limiter, which still limits`, async () => {
    const { limiter, logs } = corruptingLimiter((n) => n === idx || n >= 1000);
    const first = await limiter.take("60.0.0.1");
    assert.equal(first.ok, true, "served by the fallback");
    assert.ok(logs[0]?.includes("bad_result"), `logged a failure: ${logs[0]}`);
    await first.release();
    // a 6th request still hits a limit once everything returns null
    const { limiter: all } = corruptingLimiter(() => true);
    for (let i = 0; i < 5; i++) await (await all.take("60.0.0.2")).release();
    assert.equal((await all.take("60.0.0.2")).ok, false, "never fail-open");
  });
}

for (const [label, idx] of [["global INCR", 0], ["global TTL", 2]]) {
  test(`a null ${label} result is an Upstash failure: takeGlobal() goes to the in-memory cap, which still limits`, async () => {
    const { limiter, logs } = corruptingLimiter((n) => n === idx);
    assert.equal((await limiter.takeGlobal()).ok, true, "served by the fallback");
    assert.ok(logs[0]?.includes("bad_result"), `logged a failure: ${logs[0]}`);
    const { limiter: all } = corruptingLimiter(() => true);
    for (let i = 0; i < 60; i++) assert.equal((await all.takeGlobal()).ok, true);
    assert.equal((await all.takeGlobal()).ok, false, "never fail-open");
  });
}
