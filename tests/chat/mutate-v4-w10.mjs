// v4 W10 mutation checks. Usage: node tests/chat/mutate-v4-w10.mjs
// Each mutation breaks one rule the W10 suites guard (prompt-tag leak, letter-by-letter names, slot release, the shield step in the
// eval harness and the route, the live record), runs the suite that owns the
// rule, expects a failure, restores the file and verifies the restore by sha256. Output goes to
// results/v4/W10-mutation-<name>.txt and results/v4/W10-mutation-summary.txt. Exit 1 if a mutation survives or a file is
// not restored byte for byte.
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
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
  { name: "leak-prompt-tag-off", file: "lib/chat/leak.js", from: "if (PROMPT_TAG.test(l) || MARKERS.some", to: "if (MARKERS.some", tests: ["tests/chat/fuzz-regress.test.mjs", "tests/chat/fuzz-handler.test.mjs"], note: "a reply with <retrieved_passages> is delivered (fuzz bug F1)" },
  { name: "claimcheck-letter-by-letter-off", file: "lib/chat/claimCheck.js", from: "\"(?<![a-z])(?:\" + strict + \"|\" + letterByLetter + \")s?(?![a-z])\"", to: "\"(?<![a-z])(?:\" + strict + \")s?(?![a-z])\"", tests: ["tests/chat/fuzz-regress.test.mjs", "tests/chat/fuzz-handler.test.mjs"], note: "D a t a B r i d g e passes the claim check (fuzz bug F2)" },
  { name: "handler-slot-never-released", file: "lib/chat/handler.js", from: "await slot?.release?.();", to: "", tests: ["tests/chat/fuzz-handler.test.mjs"], note: "an in-flight slot leaks on the JSON path" },
  { name: "handler-shield-skipped", file: "lib/chat/handler.js", from: "const s = shield([body.messages.at(-1).content]);", to: "const s = { ok: true };", tests: ["tests/chat/fuzz-redteam-route.test.mjs"], note: "an override or hidden-text turn reaches the model" },
  { name: "harness-route-shield-off", file: "evals/harness.mjs", from: "if (c.route === true) {", to: "if (false) {", tests: ["tests/evals/redteam-v4.test.mjs"], note: "red-team cases skip the shield step and the scripted refusals no longer hold" },
  { name: "live-partial-flag-off", file: "evals/live.mjs", from: "const partial = cases.length < allCases.length;", to: "const partial = false;", tests: ["tests/evals/live-record.test.mjs"], note: "a 12-case pass could claim A7" },
];

fs.mkdirSync("results/v4", { recursive: true });
const ONLY = process.env.MUTATE_ONLY ? new Set(process.env.MUTATE_ONLY.split(",")) : null;
const summary = [];
let bad = 0;
for (const m of MUTATIONS) {
  if (ONLY && !ONLY.has(m.name)) continue;
  const before = sha(m.file);
  const src = fs.readFileSync(m.file, "utf8");
  const hits = src.split(m.from).length - 1;
  if (hits !== 1) {
    summary.push(`BAD   ${m.name}: pattern found ${hits} times in ${m.file}`);
    bad++;
    continue;
  }
  write(m.file, src.replace(m.from, () => m.to));
  let r;
  try {
    r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-timeout=20000", ...m.tests], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" }, timeout: 170000 });
  } finally {
    write(m.file, src);
  }
  const restored = sha(m.file) === before;
  const out = (r.stdout || "") + (r.stderr || "");
  fs.writeFileSync(`results/v4/W10-mutation-${m.name}.txt`, `# ${m.name}: ${m.note}\n# file ${m.file}\n# tests ${m.tests.join(" ")}\n# exit ${r.status}\n${out}`);
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1];
  const killed = r.status !== 0;
  if (!killed || !restored) bad++;
  summary.push(`${killed ? "KILLED" : "SURVIVED"} ${m.name}: ${failed ?? "?"} failing tests${restored ? "" : " ; FILE NOT RESTORED"} (${m.note})`);
}
if (!ONLY) fs.writeFileSync("results/v4/W10-mutation-summary.txt", summary.join("\n") + "\n");
console.log(summary.join("\n"));
process.exit(bad ? 1 : 0);
