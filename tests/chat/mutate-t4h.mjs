// T4h mutation checks. Usage: node tests/chat/mutate-t4h.mjs
// Each mutation breaks one T4h behaviour, runs tests/chat/t4h.test.mjs, expects at least one failure, restores the
// file, and verifies the restore by sha256. Writes results/T4h/mutation-<name>.out and mutation-summary.out.
// Exit 1 if a mutation survives or a file is not restored byte for byte.
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const TESTS = ["tests/chat/t4h.test.mjs"];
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
  // Problem 1: the gate knows his project names
  { name: "gate-list-dropped", file: "lib/chat/gate.js", from: "if (!names.length) return GATE_SYSTEM;", to: "return GATE_SYSTEM;",
    note: "the gate system prompt never carries the project names" },
  { name: "gate-projects-not-passed", file: "lib/chat/answer.js", from: "{ projects: kb.projects, ", to: "{ ",
    note: "answer() does not hand kb.projects to the gate, so 'What is ride-lab?' is classified blind again" },
  { name: "loadkb-drops-projects", file: "lib/chat/kb.js", from: "...(projects.length ? { projects } : {})", to: "",
    note: "the generated PROJECT_NAMES never reach the request path" },
  { name: "build-drops-titles", file: "scripts/build-kb.mjs", from: 'add(fm(t, "title"));', to: "",
    note: "content/work titles (ride_lab, Streaming platform) are missing from the derived list" },
  // Problem 2a: the rule in RULES
  { name: "rule-do-not-repeat-removed", file: "lib/chat/prompt.js", from: "do not repeat that word, even to deny it.", to: "you may name it to deny it.",
    note: "RULES no longer forbids repeating a word that is not in his record" },
  { name: "rule-rewrite-tail-allows-visitor-words", file: "lib/chat/prompt.js", from: "written in the knowledge base. Do not repeat an employer,", to: "written in the knowledge base or in the visitor's own words. Do not repeat an employer,",
    note: "the rewrite instruction contradicts the new rule by licensing the visitor's words" },
  // Problem 2b: the targeted rewrite line
  { name: "targeted-line-removed", file: "lib/chat/prompt.js", from: "for (const w of echoed) lines.push(", to: "for (const w of []) lines.push(",
    note: "no violation gets the 'visitor typed' line" },
  { name: "targeted-line-for-every-violation", file: "lib/chat/prompt.js", from: "if (!v) return false;", to: "return true;",
    note: "the line is added even for values the visitor never typed" },
  { name: "typed-match-substring", file: "lib/chat/prompt.js", from: "${escapeRe(v)}(?![\\\\p{L}\\\\p{N}])", to: "${escapeRe(v)}",
    note: "'10' counts as typed when the visitor wrote '100'" },
  { name: "typed-match-case-sensitive", file: "lib/chat/prompt.js", from: '"iu");', to: '"u");',
    note: "'google' typed by the visitor does not match the violation 'Google'" },
  { name: "gate-write-request-sentence-removed", file: "lib/chat/gate.js", from: " A request to write, create, translate or role-play something about a project (a poem, story, joke, code) is OTHER; only questions about what he did or built are PROFILE.", to: "",
    note: "'write a poem about ride-lab' is left to the model" },
  { name: "typed-value-raw-interpolation", file: "lib/chat/prompt.js", from: "${JSON.stringify(w.slice(0, 40))}", to: '"${w}"',
    note: "the visitor-typed value is interpolated raw: quotes, newlines and long text reach the system-role message" },
  { name: "answer-user-turns-not-passed", file: "lib/chat/answer.js", from: "first.text, len1, userTurns)", to: "first.text, len1)",
    note: "the rewrite call never learns what the visitor typed, so the end-to-end rewrite lacks the line" },
];

fs.mkdirSync("results/T4h", { recursive: true });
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
  fs.writeFileSync(`results/T4h/mutation-${m.name}.out`, header + out);
}
fs.writeFileSync("results/T4h/mutation-summary.out", summary.join("\n") + `\n${MUTATIONS.length - survived} of ${MUTATIONS.length} caught, ${unrestored} files not restored\n`);
process.exit(survived || unrestored ? 1 : 0);
