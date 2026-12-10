// T4g mutation checks. Usage: node tests/chat/mutate-t4g.mjs
// Each mutation breaks one T4g rule in lib/chat, runs the T4g tests, expects at least one failure, restores the
// file, and verifies the restore by sha256. Writes results/T4g/mutation-<name>.out and mutation-summary.out.
// Exit 1 if a mutation survives or a file is not restored byte for byte.
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const TESTS = ["tests/chat/t4g.test.mjs", "tests/chat/t4g-rate.test.mjs"];
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
// Windows can refuse an open for a moment right after a child process touched the file (AV or indexer): retry.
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

const MUTATIONS = [
  { name: "clamp-removed", file: "lib/chat/answer.js", from: "const cut = clampToFive(text);", to: "const cut = text;",
    note: "a rewrite that is still too long is delivered whole instead of being cut at a sentence boundary" },
  { name: "gate-fails-open-on-error", file: "lib/chat/gate.js", from: 'return { label: "OTHER", reason: "error", usage };', to: 'return { label: "PROFILE", reason: "error", usage };',
    note: "a gate error, timeout or outage lets the question through to the answer model" },
  { name: "block-not-applied", file: "lib/chat/rateLimit.js", from: "e.blockedUntil = t + cfg.blockMs; // the block is applied here", to: "e.blockedUntil = 0; // the block is applied here",
    note: "the 6th request is refused but the IP is not blocked for 5 minutes" },
  { name: "gate-accepts-extra-keys", file: "lib/chat/gate.js", from: 'keys.length === 1 && keys[0] === "label" && parsed.label === "PROFILE"', to: 'parsed.label === "PROFILE"',
    note: "the gate accepts a label object with extra content" },
  { name: "gate-turns-dropped", file: "lib/chat/gate.js", from: "const before = turns.slice(0, -1).slice(-4);", to: "const before = [];",
    note: "previous turns are not sent, so a follow-up like 'tell me more' loses its context" },
  { name: "gate-tag-escape-removed", file: "lib/chat/gate.js", from: 'const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");', to: 'const esc = (s) => String(s);',
    note: "visitor text can close the latest_message tag and write its own instructions" },
  { name: "words-cap-removed", file: "lib/chat/length.js", from: " || words > MAX_WORDS ||", to: " ||",
    note: "the 90-word cap is not checked" },
  { name: "route-cap-guard-removed", file: "lib/chat/handler.js", from: "enforceCap(result.reply)", to: "result.reply",
    note: "the route's last guard is gone, so an over-cap reply from the answer path would be sent" },
  { name: "in-flight-not-enforced", file: "lib/chat/rateLimit.js", from: "if (e.inflight >= cfg.maxInFlightPerIp) return refuse(2, IN_FLIGHT_REPLY);", to: "",
    note: "a second concurrent request from the same IP is served" },
  { name: "global-cap-removed", file: "lib/chat/rateLimit.js", from: "if (globalHits.length >= cfg.globalPerWindow) return refuse(", to: "if (false) return refuse(",
    note: "no per-instance spend guard across IPs" },
  { name: "takeglobal-never-refuses", file: "lib/chat/rateLimit.js", from: "globalHits.push(t);", to: "",
    note: "takeGlobal() never records a hit, so the global per-minute spend counter never reaches its cap and never refuses (H7 F1: the global counter lives in takeGlobal, not take)" },
  // H7-fix2: no forgive entry existed here. Added for the new rule: a busy-refused request stays in the IP window.
  { name: "window-hit-not-recorded", file: "lib/chat/rateLimit.js", from: "e.hits.push(t);", to: "",
    note: "a request's hit is never stored in the visitor window, so busy-refused loops are never blocked by the burst rule" },
  { name: "claim-not-rechecked-on-final", file: "lib/chat/answer.js", from: "return cut && check(cut, kb.text, userTurns).ok ? cut : null;", to: "return cut || null;",
    note: "the clamped text is delivered without a claim check on what is actually sent" },
  // cap-hole guards (review of T4g)
  { name: "no-space-boundary-removed", file: "lib/chat/length.js", from: "if (!/[A-Z]/.test(s[end])) continue;", to: "continue;",
    note: "'He did X0.He did X1.' is one sentence again" },
  { name: "lowercase-start-not-a-boundary", file: "lib/chat/length.js", from: "next = end + ws.length;", to: "if (!/[A-Z0-9\"'(]/.test(s[end + ws.length] ?? 'A')) continue; next = end + ws.length;",
    note: "'He did a. he did b.' is one sentence again" },
  { name: "words-count-alphanumeric-only", file: "lib/chat/length.js", from: String.raw`.split(/\s+/).filter(Boolean).length;`, to: String.raw`.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;`,
    note: "symbol-only tokens (em dashes) are not words" },
  { name: "chars-ceiling-removed", file: "lib/chat/length.js", from: "const tooWide = chars > MAX_CHARS || longestToken", to: "const tooWide = false || longestToken",
    note: "no total character ceiling" },
  { name: "token-ceiling-removed", file: "lib/chat/length.js", from: "longestToken(text) > MAX_TOKEN_CHARS;", to: "false;",
    note: "no per-token ceiling: a 4000-character token passes" },
  { name: "normalize-format-chars-kept", file: "lib/chat/length.js", from: String.raw`(?!\n)[\p{Cc}\p{Cf}\p{Zs}`, to: String.raw`(?!\n)[\p{Cc}\p{Zs}`,
    note: "zero-width and other format characters are not mapped to a space, so a period followed by a zero-width space hides its boundary" },
  { name: "normalize-fullwidth-removed", file: "lib/chat/length.js", from: String.raw`.replace(/[\u3002\uff0e\uff61]/g, ". ")`, to: String.raw``,
    note: "fullwidth full stops are not terminators" },
  { name: "normalize-line-breaks-removed", file: "lib/chat/length.js", from: String.raw`.replace(/[\p{Zl}\p{Zp}\u0085\v\f\r]/gu, "\n")`, to: String.raw``,
    note: "NEL, LS, PS, VT, FF and a lone CR are not line breaks" },
  { name: "terminator-backstop-removed", file: "lib/chat/length.js", from: String.raw`countOf(text, /[.!?]/g) > MAX_TERMINATORS ||`, to: String.raw`false ||`,
    note: "no raw terminator count: chains of exempt periods (a.1 b.2, e.g. chains) pass" },
  { name: "semicolon-backstop-removed", file: "lib/chat/length.js", from: String.raw`|| countOf(text, /;/g) > MAX_SEMICOLONS;`, to: String.raw`;`,
    note: "semicolon chains are not bounded" },
  { name: "lone-capital-always-initial", file: "lib/chat/length.js", from: String.raw`LONE_CAPITAL.test(left) && /^[A-Z]/.test(nextWord) && !SENTENCE_STARTS.has(nextWord)`, to: String.raw`LONE_CAPITAL.test(left)`,
    note: "a lone capital before a period (plan B., X.) is an initial whatever follows" },
  { name: "clamp-ignores-backstops", file: "lib/chat/length.js", from: String.raw`if (terminators + countOf(sentence, /[.!?]/g) > MAX_TERMINATORS || semicolons + countOf(sentence, /;/g) > MAX_SEMICOLONS) break outer;`, to: String.raw``,
    note: "clampToFive does not stop at the raw backstops, so a dense input clamps to nothing instead of its clean prefix" },
  { name: "clamp-ignores-ceilings", file: "lib/chat/length.js", from: "if (chars + sentence.length + 1 > MAX_CHARS || longestToken(sentence) > MAX_TOKEN_CHARS) break outer;", to: "",
    note: "clampToFive does not stop before a sentence that breaks the character or token ceiling" },
];

fs.mkdirSync("results/T4g", { recursive: true });
let survived = 0;
let unrestored = 0;
const summary = [];
for (const m of MUTATIONS) {
  const original = fs.readFileSync(m.file, "utf8");
  const before = sha(m.file);
  if (original.split(m.from).length !== 2) throw new Error(`mutation ${m.name}: pattern must occur exactly once in ${m.file}: ${m.from}`);
  let out;
  let status;
  try {
    write(m.file, original.replace(m.from, () => m.to));
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", ...TESTS], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
    out = (r.stdout ?? "") + (r.stderr ?? "");
    status = r.status;
  } finally {
    write(m.file, original);
  }
  const after = sha(m.file);
  const restored = before === after;
  if (!restored) unrestored++;
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1] ?? "?";
  const caught = status !== 0 && Number(failed) > 0;
  if (!caught) survived++;
  const line = `${caught ? "caught  " : "SURVIVED"} ${m.name} (${failed} failing) file restored: ${restored} sha256 ${after.slice(0, 12)}`;
  summary.push(line);
  console.log(line);
  const header = `MUTATION ${m.name}: ${m.note}\nfile: ${m.file}\n  - ${m.from}\n  + ${m.to}\ntests: ${TESTS.join(" ")}\nsha256 before ${before}\nsha256 after  ${after} (${restored ? "identical" : "DIFFERENT"})\nRESULT: ${caught ? `CAUGHT (${failed} failing)` : "SURVIVED"}\n\n`;
  fs.writeFileSync(`results/T4g/mutation-${m.name}.out`, header + out);
}
fs.writeFileSync("results/T4g/mutation-summary.out", summary.join("\n") + `\n${MUTATIONS.length - survived} of ${MUTATIONS.length} caught, ${unrestored} files not restored\n`);
process.exit(survived || unrestored ? 1 : 0);
