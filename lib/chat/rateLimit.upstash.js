import { createHash, randomBytes } from "node:crypto";
import { ABUSE, UPSTASH, RATE_LIMITED_REPLY, IN_FLIGHT_REPLY, BUSY_REPLY } from "./config.js";

// Upstash Redis limiter (T4k): the T4g abuse rule held in shared state so it holds across serverless instances.
// Same interface as createAbuseLimiter: take(key) -> { ok, retryAfterSec, message, release } (per visitor) and
// takeGlobal() -> { ok, retryAfterSec, message } (the global spend counter, called by the handler after the quota).
// Plain fetch against the Upstash REST API (POST {url}/pipeline, Bearer token, body = JSON array of commands);
// no npm dependency. Server-only: the token is read from env by the caller and only ever sent in the
// Authorization header. It is never logged, put in a key or body, or included in an error message.
//
// Keys (IP is hashed, never stored raw):  pf:<sha256(ip)[0..16]>:block | :win | :inflight   and   pf:global
//   block    SET 1 EX blockSec NX        checked first (TTL); present = refuse with the seconds left
//   win      sorted set, true SLIDING window: ZREMRANGEBYSCORE 0 (now-windowMs), ZADD now <now-random>, ZCARD,
//            PEXPIRE windowMs, in one pipeline. Count above perIp means more than 5 in ANY 60 s: set the block.
//   global   INCR + EXPIRE windowSec NX  FIXED one-minute counter; it is only a spend guard across all IPs, so edge
//            bursts are tolerable. It refuses and blocks nobody. Own call (takeGlobal), made after the quota admitted
//            the question, so requests the quota refuses never charge it (H7 F1).
//   inflight SET 1 EX 30 NX              one request at a time; release() DELs it; the TTL covers a lost release
//
// FAILURE POLICY. If Upstash times out (UPSTASH.timeoutMs, 1500 ms), answers non-2xx, returns malformed JSON or a
// per-command error, or fetch throws, that request is decided by the in-memory limiter passed as `fallback`.
// It must neither fail open (no limit at all) nor fail closed (every visitor blocked): the fallback still enforces
// the rule per instance. One log line is written per fallback, with a reason code only: no IP, URL, token or error text.
// A request refused by the global cap stays in its IP window (H7-fix2): busy refusals count toward the 5 per minute,
// so a looper is blocked after 5. Known deviation: the global cap is a fixed window.
// The window timestamps come from the injectable clock `now` (Date.now), not Redis server time.

const hashIp = (ip) => createHash("sha256").update(String(ip)).digest("hex").slice(0, 16);

class UpstashUnavailable extends Error {
  constructor(reason) {
    super(reason); // reason is a fixed code ("timeout", "http_500", ...), never upstream text
    this.name = "UpstashUnavailable";
    this.reason = reason;
  }
}

export function createUpstashLimiter({
  url,
  token,
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = UPSTASH.timeoutMs,
  fallback,
  log = (line) => console.warn(line),
  now = Date.now,
  ...overrides
} = {}) {
  if (!url || !token) throw new Error("createUpstashLimiter: url and token are required");
  if (!fallback || typeof fallback.take !== "function") throw new Error("createUpstashLimiter: a fallback limiter is required");
  const cfg = { ...ABUSE, ...overrides };
  const endpoint = `${String(url).replace(/\/+$/, "")}/pipeline`;
  const windowSec = Math.ceil(cfg.windowMs / 1000);
  const blockSec = Math.ceil(cfg.blockMs / 1000);
  const gKey = `${UPSTASH.keyPrefix}global`;

  async function pipeline(commands) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(commands),
        signal: ctl.signal,
        cache: "no-store",
      });
      if (!res.ok) throw new UpstashUnavailable(`http_${res.status}`);
      let out;
      try {
        out = await res.json();
      } catch {
        throw new UpstashUnavailable("bad_json");
      }
      if (!Array.isArray(out) || out.length !== commands.length) throw new UpstashUnavailable("bad_shape");
      if (out.some((e) => !e || e.error !== undefined)) throw new UpstashUnavailable("command_error");
      return out.map((e) => e.result);
    } catch (err) {
      if (err instanceof UpstashUnavailable) throw err;
      throw new UpstashUnavailable(err?.name === "AbortError" || ctl.signal.aborted ? "timeout" : "network");
    } finally {
      clearTimeout(timer);
    }
  }

  const refuse = (retryAfterSec, message) => ({ ok: false, retryAfterSec: Math.max(1, retryAfterSec), message });

  async function shared(ip) {
    const h = `${UPSTASH.keyPrefix}${hashIp(ip)}`;
    const [block, win, inflight] = [`${h}:block`, `${h}:win`, `${h}:inflight`];

    // 1. block first
    const [blockTtl] = await pipeline([["TTL", block]]);
    if (!Number.isInteger(blockTtl)) throw new UpstashUnavailable("bad_result");
    if (blockTtl > 0 || blockTtl === -1) return refuse(blockTtl > 0 ? blockTtl : blockSec, RATE_LIMITED_REPLY);

    // 2. per-IP sliding window
    const t = now();
    const member = `${t}-${randomBytes(6).toString("hex")}`;
    const [, , hits] = await pipeline([
      ["ZREMRANGEBYSCORE", win, 0, t - cfg.windowMs],
      ["ZADD", win, t, member],
      ["ZCARD", win],
      ["PEXPIRE", win, cfg.windowMs],
    ]);
    if (!Number.isInteger(hits)) throw new UpstashUnavailable("bad_result");
    if (hits > cfg.perIpPerWindow) {
      await pipeline([["SET", block, "1", "EX", blockSec, "NX"]]);
      return refuse(blockSec, RATE_LIMITED_REPLY);
    }

    // 3. one in flight
    const [got] = await pipeline([["SET", inflight, "1", "EX", UPSTASH.inFlightTtlSec, "NX"]]);
    if (got !== null && got !== "OK") throw new UpstashUnavailable("bad_result");
    if (got === null) return refuse(2, IN_FLIGHT_REPLY);

    let released = false;
    return {
      ok: true,
      retryAfterSec: 0,
      release() {
        if (released) return Promise.resolve();
        released = true;
        // The handler does not await this. A failed DEL is fine: the key expires on its own.
        return pipeline([["DEL", inflight]]).then(
          () => {},
          () => {}
        );
      },
    };
  }

  async function sharedGlobal() {
    const [globalHits, , globalTtl] = await pipeline([
      ["INCR", gKey],
      ["EXPIRE", gKey, windowSec, "NX"],
      ["TTL", gKey],
    ]);
    if (!Number.isInteger(globalHits) || !Number.isInteger(globalTtl)) throw new UpstashUnavailable("bad_result");
    if (globalHits > cfg.globalPerWindow) return refuse(globalTtl > 0 ? globalTtl : windowSec, BUSY_REPLY);
    return { ok: true, retryAfterSec: 0 };
  }

  return {
    async takeGlobal() {
      try {
        return await sharedGlobal();
      } catch (err) {
        log(`chat: rate limiter: shared store unavailable (${err?.reason ?? "error"}), using the in-memory global cap for this request`);
        return fallback.takeGlobal();
      }
    },
    async take(ip) {
      try {
        return await shared(ip);
      } catch (err) {
        log(`chat: rate limiter: shared store unavailable (${err?.reason ?? "error"}), using the in-memory limiter for this request`);
        return fallback.take(ip);
      }
    },
  };
}
