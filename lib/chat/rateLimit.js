import { ABUSE, RATE_LIMITED_REPLY, IN_FLIGHT_REPLY, BUSY_REPLY } from "./config.js";
import { createUpstashLimiter } from "./rateLimit.upstash.js";

const MAX_TRACKED = 5000;

// In-memory token bucket per key. Per server instance only: on serverless each instance has its
// own buckets, which is the known limit; the Upstash seam below is the shared-state upgrade.
// take() is async so a network-backed limiter has the same shape.
export function createRateLimiter({ capacity, refillPerSec, now = Date.now }) {
  const buckets = new Map();
  return {
    async take(key) {
      const t = now();
      let b = buckets.get(key);
      if (!b) {
        if (buckets.size >= MAX_TRACKED) {
          // Drop the oldest-touched half; a full bucket is indistinguishable from a new one.
          const drop = [...buckets.entries()].sort((x, y) => x[1].t - y[1].t).slice(0, MAX_TRACKED / 2);
          for (const [k] of drop) buckets.delete(k);
        }
        b = { tokens: capacity, t };
        buckets.set(key, b);
      }
      b.tokens = Math.min(capacity, b.tokens + ((t - b.t) / 1000) * refillPerSec);
      b.t = t;
      if (b.tokens >= 1) {
        b.tokens -= 1;
        return { ok: true, retryAfterSec: 0 };
      }
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((1 - b.tokens) / refillPerSec)) };
    },
  };
}

// ---- Abuse limiter (T4g) ------------------------------------------------------------------
// Owner rule: more than 5 requests at a time blocks the requester. Per IP, at most `perIpPerWindow` requests in a
// rolling `windowMs`; the next one is refused and blocks that IP for `blockMs` (every request in the block gets
// 429 with the seconds left, and does not extend it). At most one request in flight per IP; a concurrent second
// is refused at once, and counts toward the window. A global per-instance cap is a spend guard and does not block.
// take(key) -> { ok, retryAfterSec, message, release }: per-visitor window and in-flight only. The caller
// keys it on visitorKey(ip) and must call release() when the request ends.
// takeGlobal() -> { ok, retryAfterSec, message }: the global spend counter. The handler calls it only AFTER the quota
// admitted the question, so a flood the quota refuses never spends it (H7 F1). A refused takeGlobal() leaves the
// visitor's window entry in place (H7-fix2): a busy refusal counts toward the visitor's 5 per minute, so one address
// looping during a busy minute is blocked after 5 instead of draining the daily cap.
//
// In-memory, so PER SERVER INSTANCE: on Vercel each serverless instance keeps its own counters and an
// attacker can spread over instances. Production uses rateLimit.upstash.js to share state.
export function createAbuseLimiter({ now = Date.now, maxTracked = MAX_TRACKED, ...overrides } = {}) {
  const cfg = { ...ABUSE, ...overrides };
  const ips = new Map(); // ip -> { hits: number[], blockedUntil, inflight }
  let globalHits = [];

  const refuse = (retryAfterSec, message) => ({ ok: false, retryAfterSec: Math.max(1, retryAfterSec), message });
  const blockedReply = (ms) => refuse(Math.ceil(ms / 1000), RATE_LIMITED_REPLY);

  function evict(t) {
    for (const [k, e] of ips) {
      if (!e.inflight && e.blockedUntil <= t && e.hits.every((h) => h <= t - cfg.windowMs)) ips.delete(k);
    }
    for (const [k, e] of ips) {
      if (ips.size < maxTracked) break;
      if (!e.inflight && e.blockedUntil <= t) ips.delete(k);
    }
  }

  return {
    _size: () => ips.size,
    async take(key) {
      const t = now();
      let e = ips.get(key);
      if (!e) {
        if (ips.size >= maxTracked) evict(t);
        e = { hits: [], blockedUntil: 0, inflight: 0 };
        ips.set(key, e);
      }
      if (e.blockedUntil > t) return blockedReply(e.blockedUntil - t);
      e.hits = e.hits.filter((h) => h > t - cfg.windowMs);
      e.hits.push(t);
      if (e.hits.length > cfg.perIpPerWindow) {
        e.blockedUntil = t + cfg.blockMs; // the block is applied here
        e.hits = [];
        return blockedReply(cfg.blockMs);
      }
      if (e.inflight >= cfg.maxInFlightPerIp) return refuse(2, IN_FLIGHT_REPLY);
      e.inflight += 1;
      let released = false;
      return {
        ok: true,
        retryAfterSec: 0,
        release() {
          if (released) return;
          released = true;
          e.inflight = Math.max(0, e.inflight - 1);
        },
      };
    },
    async takeGlobal() {
      const t = now();
      globalHits = globalHits.filter((h) => h > t - cfg.windowMs);
      if (globalHits.length >= cfg.globalPerWindow) return refuse(Math.ceil((globalHits[0] + cfg.windowMs - t) / 1000), BUSY_REPLY);
      globalHits.push(t);
      return { ok: true, retryAfterSec: 0 };
    },
  };
}

// ---- Upstash selection ---------------------------------------------------------------------
// See selectRateLimiter below and rateLimit.upstash.js. setRateLimitAdapter is a test/override seam that wins
// over the built-in Upstash limiter.
const adapters = { upstash: null };
let warned = false;

export function setRateLimitAdapter(name, factory) {
  adapters[name] = factory;
}

// T4k: with BOTH UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set, the shared Upstash limiter is used
// (rateLimit.upstash.js, plain fetch, in-memory fallback on any Upstash failure). A registered adapter still wins.
// With either missing: in-memory per instance (local dev, tests). Server-only variables, never NEXT_PUBLIC.
export function selectRateLimiter(env = process.env, { quiet = false, fetch: fetchImpl } = {}) {
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  if (url) {
    if (adapters.upstash) return adapters.upstash(env);
    if (token) {
      return createUpstashLimiter({ url, token, fallback: createAbuseLimiter(), ...(fetchImpl ? { fetch: fetchImpl } : {}) });
    }
    if (!warned && !quiet) {
      warned = true;
      console.warn("chat: UPSTASH_REDIS_REST_URL is set without UPSTASH_REDIS_REST_TOKEN; using the in-memory limiter");
    }
  }
  return createAbuseLimiter();
}
