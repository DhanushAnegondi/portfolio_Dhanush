import { createHash, createHmac } from "node:crypto";

// H2: per-visitor question quota (D62, D66). 3 questions per visitor per 24 h, 200 a day across everyone.
// take(ip) -> { ok, remaining, retryAfterSec, reason } with reason "visitor" | "global" | "store" when not ok.
// Every call counts against the VISITOR, refused ones included (a structurally valid question costs a hit). The global
// counter is charged only for calls the visitor limit allowed, so one visitor cannot drain the 200 a day for everyone.
//
// Visitor = server-seen IP: IPv4 as is, IPv4-mapped IPv6 as the IPv4, other IPv6 by its /64 (rotation inside a
// /64 is free for the attacker). Stored only as HMAC-SHA256(signing key, visitor) hex[0..24]; the raw IP is never
// a key, a log field or a body. The signing key comes from the caller (integrity.js, H3/H4); without one the hash
// falls back to plain sha256, which is for local dev only.
//
// Upstash (plain fetch to {url}/pipeline, Bearer token, no npm dependency), TWO pipelines per allowed take, one per refusal:
//   1. INCR pf:q:<h>, EXPIRE pf:q:<h> 86400 NX, TTL pf:q:<h>            (always)
//   2. INCR pf:qg:<YYYY-MM-DD UTC>, EXPIRE pf:qg:<day> 172800 NX         (only when the visitor is within quota)
// Two round trips instead of a Lua EVAL: the fake-Redis tests stay plain commands and a refused visitor costs one trip.
// The visitor window is fixed from the first hit (EXPIRE NX); retryAfterSec is the key's TTL. The global counter is
// per UTC day; retryAfterSec is the time to the next UTC midnight.
//
// refund(ip) gives one visitor question back after a server-side failure (503 or 500 after the quota step): the visitor
// did not get an answer, so it should not cost one. The GLOBAL counter is not refunded on those paths (the day cap bounds
// spend, and the model may have been called). Upstash: one EVAL on the visitor key, DECR only when the key exists and is
// above 0. A refund that fails logs a reason code and returns; it never throws and never blocks the response.
//
// refundGlobal() gives back today's global charge for a question the handler refused as "busy" before any model call
// (H7-fix2): the refusal costs the daily cap nothing, so a looper during a busy minute cannot burn the 200 a day.
// Upstash: one EVAL on pf:qg:<UTC day>, DECR only when the key exists and is above 0; memory: floor 0, today only.
// Same failure rule as refund(): log a reason code, never throw.
//
// FAILURE POLICY (D66): any Upstash failure (timeout, non-2xx, malformed JSON, per-command error, fetch throw,
// unusable TTL) answers { ok: false, reason: "store" }. There is NO memory fallback: a per-instance quota is
// bypassable on serverless. One log line per failure with a reason code only: no IP, URL, token or error text.
// selectQuota in production without Upstash returns a quota that always answers reason "store".
// A TTL of -1 (key without expiry, which would lock that visitor out for good) gets a best-effort repair EXPIRE;
// a TTL of -2 (key missing right after INCR) is a store fault.

export const QUOTA = { perVisitor: 3, windowSec: 86400, globalPerDay: 200, timeoutMs: 1500, keyPrefix: "pf:" };

const GLOBAL_KEY_TTL_SEC = 172800;
// Atomic "give one back": DECR only an existing counter that is above 0. Returns the new count, or -1 for nothing to refund.
// The same script serves the visitor key and today's global key.
const REFUND_SCRIPT = "local v = tonumber(redis.call('GET', KEYS[1])) if v and v > 0 then return redis.call('DECR', KEYS[1]) end return -1";
const STORE_RETRY_SEC = 60;
const MAX_TRACKED = 5000;
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const HEXTET = /^[0-9a-f]{1,4}$/;

export function visitorKey(ip) {
  let s = String(ip ?? "").trim().toLowerCase();
  s = s.replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  if (!s || s === "unknown") return "unknown";
  if (IPV4.test(s)) return s;
  if (!s.includes(":")) return "unknown";

  // An embedded IPv4 tail (::ffff:1.2.3.4) becomes two hextets.
  const tail = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    if (!IPV4.test(tail[2])) return "unknown";
    const [a, b, c, d] = tail[2].split(".").map(Number);
    s = `${tail[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return "unknown";
  const head = halves[0] === "" ? [] : halves[0].split(":");
  const rest = halves.length === 2 ? (halves[1] === "" ? [] : halves[1].split(":")) : [];
  let groups;
  if (halves.length === 2) {
    const fill = 8 - head.length - rest.length;
    if (fill < 1) return "unknown";
    groups = [...head, ...Array(fill).fill("0"), ...rest];
  } else {
    groups = head;
  }
  if (groups.length !== 8 || !groups.every((g) => HEXTET.test(g))) return "unknown";
  const n = groups.map((g) => parseInt(g, 16));
  // ::ffff:a:b is IPv4-mapped.
  if (n.slice(0, 5).every((x) => x === 0) && n[5] === 0xffff) {
    return `${n[6] >> 8}.${n[6] & 255}.${n[7] >> 8}.${n[7] & 255}`;
  }
  return n.slice(0, 4).map((x) => x.toString(16)).join(":");
}

export function hashVisitor(key, visitor) {
  const h = key ? createHmac("sha256", key) : createHash("sha256");
  return h.update(String(visitor)).digest("hex").slice(0, 24);
}

const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
const secondsToUtcMidnight = (t) => {
  const d = new Date(t);
  return Math.max(1, Math.ceil((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - t) / 1000));
};

const clampRetry = (cfg, sec) => Math.min(cfg.windowSec, Math.max(1, sec));
const visitorRefusal = (cfg, count, retrySec) =>
  count > cfg.perVisitor ? { ok: false, remaining: 0, retryAfterSec: clampRetry(cfg, retrySec), reason: "visitor" } : null;
function globalDecision(cfg, count, globalCount, t) {
  const remaining = Math.max(0, cfg.perVisitor - count);
  if (globalCount > cfg.globalPerDay) return { ok: false, remaining, retryAfterSec: secondsToUtcMidnight(t), reason: "global" };
  return { ok: true, remaining, retryAfterSec: 0, reason: undefined };
}

export function createMemoryQuota({ now = Date.now, hashKey, maxTracked = MAX_TRACKED, ...overrides } = {}) {
  const cfg = { ...QUOTA, ...overrides };
  const windowMs = cfg.windowSec * 1000;
  const visitors = new Map(); // hash -> { count, first }
  let global = { day: "", n: 0 };

  function evict(t) {
    for (const [k, e] of visitors) if (e.first + windowMs <= t) visitors.delete(k);
    if (visitors.size >= maxTracked) {
      // Still full of live entries: drop the oldest half. Memory is dev only; production without Upstash is closed.
      const drop = [...visitors.entries()].sort((x, y) => x[1].first - y[1].first).slice(0, Math.ceil(maxTracked / 2));
      for (const [k] of drop) visitors.delete(k);
    }
  }

  return {
    kind: "memory",
    _size: () => visitors.size,
    _globalCount: () => global.n,
    async take(ip) {
      const t = now();
      const k = hashVisitor(hashKey, visitorKey(ip));
      let e = visitors.get(k);
      if (e && e.first + windowMs <= t) e = undefined;
      if (!e) {
        if (!visitors.has(k) && visitors.size >= maxTracked) evict(t);
        e = { count: 0, first: t };
      }
      e.count += 1;
      visitors.set(k, e);
      const refused = visitorRefusal(cfg, e.count, Math.ceil((e.first + windowMs - t) / 1000));
      if (refused) return refused;
      const day = utcDay(t);
      if (global.day !== day) global = { day, n: 0 };
      global.n += 1;
      return globalDecision(cfg, e.count, global.n, t);
    },
    async refund(ip) {
      const e = visitors.get(hashVisitor(hashKey, visitorKey(ip)));
      if (e && e.first + windowMs > now() && e.count > 0) e.count -= 1;
    },
    async refundGlobal() {
      if (global.day === utcDay(now()) && global.n > 0) global.n -= 1;
    },
  };
}

class QuotaStoreError extends Error {
  constructor(reason) {
    super(reason); // fixed code ("timeout", "http_500", ...), never upstream text
    this.name = "QuotaStoreError";
    this.reason = reason;
  }
}

export function createUpstashQuota({
  url,
  token,
  fetch: fetchImpl = globalThis.fetch,
  now = Date.now,
  hashKey,
  log = (line) => console.warn(line),
  ...overrides
} = {}) {
  if (!url || !token) throw new Error("createUpstashQuota: url and token are required");
  const cfg = { ...QUOTA, ...overrides };
  const endpoint = `${String(url).replace(/\/+$/, "")}/pipeline`;

  async function pipeline(commands) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs);
    try {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(commands),
        signal: ctl.signal,
        cache: "no-store",
      });
      if (!res.ok) throw new QuotaStoreError(`http_${res.status}`);
      let out;
      try {
        out = await res.json();
      } catch {
        throw new QuotaStoreError("bad_json");
      }
      if (!Array.isArray(out) || out.length !== commands.length) throw new QuotaStoreError("bad_shape");
      if (out.some((e) => !e || e.error !== undefined)) throw new QuotaStoreError("command_error");
      return out.map((e) => e.result);
    } catch (err) {
      if (err instanceof QuotaStoreError) throw err;
      throw new QuotaStoreError(err?.name === "AbortError" || ctl.signal.aborted ? "timeout" : "network");
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    kind: "upstash",
    async take(ip) {
      try {
        const t = now();
        const vKey = `${cfg.keyPrefix}q:${hashVisitor(hashKey, visitorKey(ip))}`;
        const gKey = `${cfg.keyPrefix}qg:${utcDay(t)}`;
        const [count, , ttl] = await pipeline([
          ["INCR", vKey],
          ["EXPIRE", vKey, cfg.windowSec, "NX"],
          ["TTL", vKey],
        ]);
        // INCR returns >= 1; anything else is a store fault, never a free pass
        if (!Number.isInteger(count) || count < 1 || !Number.isInteger(ttl)) throw new QuotaStoreError("bad_result");
        if (ttl === -2) throw new QuotaStoreError("bad_result");
        let retry = ttl;
        if (ttl === -1) {
          retry = cfg.windowSec;
          await pipeline([["EXPIRE", vKey, cfg.windowSec]]); // failure here is a store fault too: fail closed
        }
        const refused = visitorRefusal(cfg, count, retry);
        if (refused) return refused;
        const [globalCount] = await pipeline([
          ["INCR", gKey],
          ["EXPIRE", gKey, GLOBAL_KEY_TTL_SEC, "NX"],
        ]);
        if (!Number.isInteger(globalCount) || globalCount < 1) throw new QuotaStoreError("bad_result");
        return globalDecision(cfg, count, globalCount, t);
      } catch (err) {
        log(`chat: quota: shared store unavailable (${err?.reason ?? "error"}), refusing this request`);
        return { ok: false, remaining: 0, retryAfterSec: STORE_RETRY_SEC, reason: "store" };
      }
    },
    async refund(ip) {
      try {
        const vKey = `${cfg.keyPrefix}q:${hashVisitor(hashKey, visitorKey(ip))}`;
        await pipeline([["EVAL", REFUND_SCRIPT, 1, vKey]]);
      } catch (err) {
        log(`chat: quota: refund failed (${err?.reason ?? "error"})`);
      }
    },
    async refundGlobal() {
      try {
        await pipeline([["EVAL", REFUND_SCRIPT, 1, `${cfg.keyPrefix}qg:${utcDay(now())}`]]);
      } catch (err) {
        log(`chat: quota: global refund failed (${err?.reason ?? "error"})`);
      }
    },
  };
}

function createClosedQuota() {
  return {
    kind: "closed",
    async take() {
      return { ok: false, remaining: 0, retryAfterSec: STORE_RETRY_SEC, reason: "store" };
    },
  };
}

// Both Upstash variables -> Upstash. Otherwise production is closed (D66); anything else is the in-memory quota.
export function selectQuota(env = process.env, { hashKey, fetch: fetchImpl, now, log } = {}) {
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return createUpstashQuota({
      url,
      token,
      hashKey,
      ...(fetchImpl ? { fetch: fetchImpl } : {}),
      ...(now ? { now } : {}),
      ...(log ? { log } : {}),
    });
  }
  if (env.NODE_ENV === "production") return createClosedQuota();
  return createMemoryQuota({ hashKey, ...(now ? { now } : {}) });
}
