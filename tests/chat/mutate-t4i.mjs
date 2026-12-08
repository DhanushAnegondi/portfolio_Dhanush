// T4i mutation checks. Usage: node tests/chat/mutate-t4i.mjs
// Each mutation breaks one T4i behaviour, runs tests/chat/t4i.test.mjs, expects at least one failure, restores the
// file, and verifies the restore by sha256. Writes results/T4i/mutation-<name>.out and mutation-summary.out.
// Exit 1 if a mutation survives or a file is not restored byte for byte.
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const TESTS = ["tests/chat/t4i.test.mjs"];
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

const P = "lib/chat/prompt.js";
const MUTATIONS = [
  { name: "target-removed-from-rule-1", file: P, from: "Aim for 2 to 4 short sentences and under 60 words. Use bullets", to: "Use bullets",
    note: "rule 1 has no target under the cap, so first drafts drift to the hard limit" },
  { name: "bullet-cap-raised", file: P, from: "at most 4 bullets", to: "at most 8 bullets",
    note: "the bullet allowance contradicts the 5-line cap" },
  { name: "hard-cap-changed-in-rules", file: P, from: "at most 90 words in total", to: "at most 120 words in total",
    note: "the rules state a cap length.js does not enforce" },
  { name: "detail-invite-restored", file: P, from: "one measured result as the knowledge base writes it", to: "the measured results as the knowledge base writes them, in full",
    note: "a rule that invites more detail pulls against the target" },
  { name: "bridge-drop-order-removed", file: P, from: " If the shape runs over the 60-word target, first drop a second figure or extra detail from the evidence, then shorten the evidence to one clause; never drop the denial, the closest evidence or the one-sentence transfer.", to: "",
    note: "no instruction on what to drop when the bridge shape exceeds the target" },
  { name: "mixed-message-decline-rule-removed", file: P, from: " If only part of a message is out of scope, answer the in-scope part and add one short line declining the rest.", to: "",
    note: "rule 7 no longer tells the model to decline only the out-of-scope part" },
  { name: "rewrite-target-removed", file: P, from: "Aim for 2 to 4 short sentences and under 60 words; the hard limit is", to: "The hard limit is",
    note: "the rewrite tail does not repeat the target" },
  { name: "rewrite-keep-decline-removed", file: P, from: "keep a one-line decline of that part, and the email pointer if the previous answer had one: cut detail, not the decline. ", to: "",
    note: "the rewrite message no longer says to keep the decline, so a shortened answer silently drops half the question" },
];

fs.mkdirSync("results/T4i", { recursive: true });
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
  fs.writeFileSync(`results/T4i/mutation-${m.name}.out`, header + out);
}
fs.writeFileSync("results/T4i/mutation-summary.out", summary.join("\n") + `\n${MUTATIONS.length - survived} of ${MUTATIONS.length} caught, ${unrestored} files not restored\n`);
process.exit(survived || unrestored ? 1 : 0);
