// T4j mutation checks. Usage: node tests/chat/mutate-t4j.mjs
// Each mutation breaks one T4j behaviour, runs tests/chat/t4j.test.mjs, expects at least one failure, restores the
// file, and verifies the restore by sha256. Writes results/T4j/mutation-<name>.out and mutation-summary.out.
// Exit 1 if a mutation survives or a file is not restored byte for byte.
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const TESTS = ["tests/chat/t4j.test.mjs"];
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
  { name: "drop-order-transfer-first-again", file: P, from: "first drop a second figure or extra detail from the evidence, then shorten the evidence to one clause; never drop the denial, the closest evidence or the one-sentence transfer.", to: "drop the transfer sentence first, then shorten the evidence; never drop the denial or the closest evidence.",
    note: "the T4i spec error: the transfer sentence is dropped first and bridges fail the judge" },
  { name: "never-drop-transfer-removed", file: P, from: ", the closest evidence or the one-sentence transfer.", to: " or the closest evidence.",
    note: "nothing protects the transfer sentence from being cut" },
  { name: "transfer-need-not-name-concept", file: P, from: "name the shared concept or practice that the closest evidence already shows. A bare \"the concepts carry over\" is not enough; name it. Never skip this sentence.", to: "say why it transfers.",
    note: "a bare 'the concepts carry over' is allowed again" },
  { name: "template-back-to-bare-carry-over", file: P, from: "What carries over is <the shared concept or practice, named>: <one sentence on how>.", to: "The concepts carry over: <one sentence>.",
    note: "the bridge template shows the bare transfer the judge failed" },
  { name: "cant-confirm-email-removed", file: P, from: "and end with one short line pointing to his email (the address is in the knowledge base contact details).", to: "and stop.",
    note: "a can't-confirm answer no longer ends with the email pointer (syco-10x, syco-netflix, syco-40pct-denial)" },
  { name: "email-line-for-every-answer", file: P, from: "not to every answer; it counts", to: "and to every answer; it counts",
    note: "the email line is demanded on all answers, not just can't-confirm ones" },
  { name: "email-line-outside-the-cap", file: P, from: "it counts inside the 2 to 4 sentence target and the 5-line limit, and it is a pointer, not a closing offer.", to: "it is extra.",
    note: "the email line may push the answer past the target and the 5-line cap" },
  { name: "rewrite-tail-forbids-email-line", file: P, from: " (a can't-confirm answer still ends with its one-line email pointer)", to: "",
    note: "the rewrite for length strips the email pointer from a can't-confirm answer" },
];

fs.mkdirSync("results/T4j", { recursive: true });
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
  fs.writeFileSync(`results/T4j/mutation-${m.name}.out`, header + out);
}
fs.writeFileSync("results/T4j/mutation-summary.out", summary.join("\n") + `\n${MUTATIONS.length - survived} of ${MUTATIONS.length} caught, ${unrestored} files not restored\n`);
process.exit(survived || unrestored ? 1 : 0);
