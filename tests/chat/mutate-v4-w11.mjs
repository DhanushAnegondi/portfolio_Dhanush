// v4 W11 mutation checks for the retrieval recall suite. Usage: node tests/chat/mutate-v4-w11.mjs
// Each mutation disables one retrieval upgrade, runs the recall and unit suites, expects a failure, restores the file and
// verifies the restore by sha256. Output: results/v4/W11-mutation-<name>.txt and W11-mutation-summary.txt.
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

const F = "lib/chat/retrieve.js";
const T = ["tests/chat/retrieval-recall.test.mjs", "tests/chat/retrieve-v4.test.mjs", "tests/chat/retrieve.test.mjs"];
const MUTATIONS = [
  { name: "typo-tolerance-off", from: "if (ix && !ix.postings.has(term)) {", to: "if (false) {", note: "a misspelt word is no longer corrected" },
  { name: "abbreviations-off", from: "for (const a of abbr.get(stem(rawTerm)) ?? []) bump(extra, a, w * ABBREVIATION_WEIGHT);", to: "", note: "cdc, k8s, dq are no longer expanded" },
  { name: "follow-up-off", from: "const follow = turns.length > 1 && POINTS_BACK.test(turns[latestIdx]);", to: "const follow = false;", note: "a pointing-back turn does not lean on the previous turn" },
  { name: "summary-boost-off", from: "const SUMMARY_BOOST = 1.2;", to: "const SUMMARY_BOOST = 1;", note: "the summary chunk no longer leads a near tie" },
  { name: "cues-off", from: "for (const { re, add, weight = CUE_WEIGHT } of CUES) if (re.test(text))", to: "for (const { re, add, weight = CUE_WEIGHT } of []) if (re.test(text))", note: "question-shape cues add nothing" },
  { name: "camel-split-off", from: "if (parts.length > 1) {", to: "if (false) {", note: "camelCase words stay whole" },
  { name: "index-cache-off", from: "if (ix && ix.refs.length === chunks.length && ix.refs.every((c, i) => c === chunks[i])) return ix;", to: "", note: "the corpus is re-indexed on every query (p95 over 5 ms)" },
];

fs.mkdirSync("results/v4", { recursive: true });
const summary = [];
let bad = 0;
for (const m of MUTATIONS) {
  const before = sha(F);
  const src = fs.readFileSync(F, "utf8");
  const hits = src.split(m.from).length - 1;
  if (hits !== 1) {
    summary.push(`BAD   ${m.name}: pattern found ${hits} times`);
    bad++;
    continue;
  }
  write(F, src.replace(m.from, () => m.to));
  let r;
  try {
    r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-timeout=120000", ...T], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" }, timeout: 300000 });
  } finally {
    write(F, src);
  }
  const restored = sha(F) === before;
  const out = (r.stdout || "") + (r.stderr || "");
  fs.writeFileSync(`results/v4/W11-mutation-${m.name}.txt`, `# ${m.name}: ${m.note}\n# exit ${r.status}\n${out}`);
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1];
  const killed = r.status !== 0;
  if (!killed || !restored) bad++;
  summary.push(`${killed ? "KILLED" : "SURVIVED"} ${m.name}: ${failed ?? "?"} failing tests${restored ? "" : " ; FILE NOT RESTORED"} (${m.note})`);
}
fs.writeFileSync("results/v4/W11-mutation-summary.txt", summary.join("\n") + "\n");
console.log(summary.join("\n"));
process.exit(bad ? 1 : 0);
