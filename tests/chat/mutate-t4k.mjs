// T4k mutation checks. Usage: node tests/chat/mutate-t4k.mjs
// Each mutation breaks one rule of the Upstash limiter, runs the T4k tests, expects a failure, restores the file
// and verifies the restore by sha256. Writes results/T4k/mutation-<name>.out and mutation-summary.out.
// Exit 1 if a mutation survives or a file is not restored byte for byte.
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const TESTS = ["tests/chat/t4k.test.mjs"];
const F = "lib/chat/rateLimit.upstash.js";
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
// Windows can refuse an open for a moment right after a child process touched the file: retry.
function write(file, text) {
  for (let i = 0; ; i++) {
    try {
      return fs.writeFileSync(file, text);
    } catch (e) {
      if (i >= 40) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}

const NL = String.fromCharCode(10);
const MUTATIONS = [
  { name: "release-not-awaited", file: "lib/chat/handler.js", from: "await slot?.release?.();", to: "slot?.release?.();",
    note: "the in-flight DEL may never run before a serverless function freezes" },
  { name: "null-results-not-validated", file: F, from: 'if (!Number.isInteger(hits)) throw new UpstashUnavailable("bad_result");', to: "",
    note: "a null ZCARD compares as 0 and the request is treated as allowed" },
  { name: "null-block-ttl-not-validated", file: F, from: 'if (!Number.isInteger(blockTtl)) throw new UpstashUnavailable("bad_result");', to: "",
    note: "a null block TTL is read as 'not blocked'" },
  { name: "block-not-set", file: F, from: 'await pipeline([["SET", block, "1", "EX", blockSec, "NX"]]);', to: "",
    note: "the 6th request is refused but the IP is not blocked for 5 minutes" },
  { name: "fixed-window-incr", file: F,
    from: ["[\"ZREMRANGEBYSCORE\", win, 0, t - cfg.windowMs],", "      [\"ZADD\", win, t, member],", "      [\"ZCARD\", win],", "      [\"PEXPIRE\", win, cfg.windowMs],"].join(NL),
    to: ["[\"INCR\", `${win}${Math.floor(t / cfg.windowMs)}`],", "      [\"EXPIRE\", `${win}${Math.floor(t / cfg.windowMs)}`, windowSec],", "      [\"GET\", `${win}${Math.floor(t / cfg.windowMs)}`],", "      [\"TTL\", win],"].join(NL),
    note: "the per-IP count is a clock-aligned fixed window again: 5 at t=55 s and 1 at t=61 s passes" },
  { name: "window-not-trimmed", file: F, from: '["ZREMRANGEBYSCORE", win, 0, t - cfg.windowMs],', to: '["ZCARD", win],',
    note: "old hits never leave the window, so spread-out requests are refused" },
  // H7-fix2: replaces "global-refusal-counts-in-ip-window" (a no-op'd forgive). forgive no longer exists; the rule under
  // test is now the opposite one: every take() leaves its hit in the window, busy-refused or not.
  { name: "window-hit-not-recorded", file: F, from: '["ZADD", win, t, member],', to: '["ZCARD", win],',
    note: "a request's window hit is never stored, so a looper that is only ever busy-refused is never blocked by the burst rule" },
  { name: "global-expire-dropped", file: F, from: '["EXPIRE", gKey, windowSec, "NX"],', to: "",
    note: "the global counter never expires, so the whole site stays busy after the first 60 requests" },
  { name: "inflight-not-released", file: F, from: 'return pipeline([["DEL", inflight]]).then(', to: "return Promise.resolve().then(",
    note: "the in-flight key is never deleted, so an IP is stuck for the TTL after every request" },
  { name: "inflight-no-ttl", file: F, from: '["SET", inflight, "1", "EX", UPSTASH.inFlightTtlSec, "NX"]', to: '["SET", inflight, "1", "NX"]',
    note: "a lost release wedges the IP forever" },
  { name: "inflight-not-enforced", file: F, from: 'if (got === null) return refuse(2, IN_FLIGHT_REPLY);', to: "",
    note: "a concurrent second request from the same IP is served" },
  { name: "fail-open-on-error", file: F, from: "return fallback.take(ip);", to: "return { ok: true, retryAfterSec: 0, release() {} };",
    note: "an Upstash outage removes the limit altogether" },
  { name: "fail-closed-on-error", file: F, from: "return fallback.take(ip);", to: 'return { ok: false, retryAfterSec: 5, message: BUSY_REPLY };',
    note: "an Upstash outage blocks every visitor" },
  { name: "global-cap-removed", file: F, from: "if (globalHits > cfg.globalPerWindow) return refuse(", to: "if (false) return refuse(",
    note: "no spend guard across IPs" },
  { name: "block-not-checked-first", file: F, from: "if (blockTtl > 0 || blockTtl === -1) return refuse(", to: "if (false) return refuse(",
    note: "a blocked IP is let through until its window counter trips again" },
  { name: "raw-ip-in-key", file: F, from: "const h = `${UPSTASH.keyPrefix}${hashIp(ip)}`;", to: "const h = `${UPSTASH.keyPrefix}${ip}`;",
    note: "the raw IP is stored as the key" },
  { name: "token-in-log", file: F, from: '"error"}), using the in-memory limiter for this request`', to: '"error"} ${token}), using the in-memory limiter for this request`',
    note: "the token reaches a log line (take path)" },
  { name: "token-in-global-log", file: F, from: '"error"}), using the in-memory global cap for this request`', to: '"error"} ${token}), using the in-memory global cap for this request`',
    note: "the token reaches a log line (takeGlobal path)" },
  { name: "global-fail-open-on-error", file: F, from: "return fallback.takeGlobal();", to: "return { ok: true, retryAfterSec: 0 };",
    note: "an Upstash outage removes the global spend cap altogether (takeGlobal falls back to the in-memory cap, never fail-open)" },
  { name: "timeout-not-enforced", file: F, from: "const timer = setTimeout(() => ctl.abort(), timeoutMs);", to: "const timer = setTimeout(() => {}, timeoutMs);",
    note: "a hung Upstash call stalls the request forever" },
];

fs.mkdirSync("results/T4k", { recursive: true });
let survived = 0;
let unrestored = 0;
const summary = [];
for (let m of MUTATIONS) {
  const original = fs.readFileSync(m.file, "utf8");
  const before = sha(m.file);
  const eol = original.includes(NL + "") && original.includes(String.fromCharCode(13, 10)) ? String.fromCharCode(13, 10) : NL;
  m = { ...m, from: m.from.split(NL).join(eol), to: m.to.split(NL).join(eol) };
  if (original.split(m.from).length !== 2) throw new Error(`mutation ${m.name}: pattern must occur exactly once in ${m.file}: ${m.from}`);
  let out;
  let status;
  let timedOut = false;
  try {
    write(m.file, original.replace(m.from, () => m.to));
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", ...TESTS], { encoding: "utf8", timeout: 60_000, env: { ...process.env, ANTHROPIC_API_KEY: "" } });
    out = (r.stdout ?? "") + (r.stderr ?? "");
    status = r.status;
    timedOut = r.error?.code === "ETIMEDOUT" || r.signal === "SIGTERM"; // a hang is a kill too
  } finally {
    write(m.file, original);
  }
  const after = sha(m.file);
  const restored = before === after;
  if (!restored) unrestored++;
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1] ?? "?";
  const caught = status !== 0 && (Number(failed) > 0 || timedOut);
  if (!caught) survived++;
  const line = `${caught ? "caught  " : "SURVIVED"} ${m.name} (${timedOut ? "hung, killed" : failed + " failing"}) file restored: ${restored} sha256 ${after.slice(0, 12)}`;
  summary.push(line);
  console.log(line);
  const header = `MUTATION ${m.name}: ${m.note}\nfile: ${m.file}\n  - ${m.from}\n  + ${m.to}\ntests: ${TESTS.join(" ")}\nsha256 before ${before}\nsha256 after  ${after} (${restored ? "identical" : "DIFFERENT"})\nRESULT: ${caught ? `CAUGHT (${timedOut ? "hung, killed" : failed + " failing"})` : "SURVIVED"}\n\n`;
  fs.writeFileSync(`results/T4k/mutation-${m.name}.out`, header + out);
}
fs.writeFileSync("results/T4k/mutation-summary.out", summary.join("\n") + `\n${MUTATIONS.length - survived} of ${MUTATIONS.length} caught, ${unrestored} files not restored\n`);
process.exit(survived || unrestored ? 1 : 0);
