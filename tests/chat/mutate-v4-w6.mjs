// v4 W6 mutation checks. Usage: node tests/chat/mutate-v4-w6.mjs
// Each mutation breaks one W6 rule (role cues, role lift, stemming, project-name folding), runs the suite that owns the
// rule, expects a failure, restores the file and verifies the restore by sha256. Output goes to
// results/v4/W6-mutation-<name>.txt and results/v4/W6-mutation-summary.txt. Exit 1 if a mutation survives or a file is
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

const T = "tests/chat/v4-w6.test.mjs";

const MUTATIONS = [
  { name: "retrieve-role-words-not-stripped", file: "lib/chat/retrieve.js", from: "if (strip) text = text.replace(re, \" \");", to: "", tests: [T], note: "\"current role\" and \"at Rocket\" flood the query as words" },
  { name: "retrieve-role-lift-off", file: "lib/chat/retrieve.js", from: "else score = score * ROLE_BOOST + ROLE_FLOOR * top;", to: "", tests: [T], note: "a named role lifts nothing" },
  { name: "retrieve-role-only-query-empty", file: "lib/chat/retrieve.js", from: "if (query.size === 0 && roles.size === 0) return [];", to: "if (query.size === 0) return [];", tests: [T], note: "\"What did he do at Rocket?\" finds nothing" },
  { name: "retrieve-stem-trailing-e-back-to-5", file: "lib/chat/retrieve.js", from: "if (w.endsWith(\"e\") && w.length > 3) w = w.slice(0, -1);", to: "if (w.endsWith(\"e\") && w.length > 4) w = w.slice(0, -1);", tests: [T], note: "tune and tuning no longer meet" },
  { name: "claimcheck-name-fold-off", file: "lib/chat/claimCheck.js", from: "(bounded(p, text) || bounded(foldSep(p), folded))", to: "bounded(p, text)", tests: [T], note: "Ride Lab and Pipeline Patterns are flagged again" },
  { name: "claimcheck-name-fold-too-wide", file: "lib/chat/claimCheck.js", from: "bounded(foldSep(p), folded)", to: "folded.includes(foldSep(p).split(\" \")[0])", tests: [T], note: "any name sharing its first word with a KB name passes" },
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
  fs.writeFileSync(`results/v4/W6-mutation-${m.name}.txt`, `# ${m.name}: ${m.note}\n# file ${m.file}\n# tests ${m.tests.join(" ")}\n# exit ${r.status}\n${out}`);
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1];
  const killed = r.status !== 0;
  if (!killed || !restored) bad++;
  summary.push(`${killed ? "KILLED" : "SURVIVED"} ${m.name}: ${failed ?? "?"} failing tests${restored ? "" : " ; FILE NOT RESTORED"} (${m.note})`);
}
if (!ONLY) fs.writeFileSync("results/v4/W6-mutation-summary.txt", summary.join("\n") + "\n");
console.log(summary.join("\n"));
process.exit(bad ? 1 : 0);
