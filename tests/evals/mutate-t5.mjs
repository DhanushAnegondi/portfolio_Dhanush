// Mutation check for the eval graders: for each grader family, switch the family off inside
// evals/graders.mjs (a real source edit), run the eval tests, and require them to FAIL; then
// restore the file and verify its sha256. Run: node tests/evals/mutate-t5.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const target = path.join(root, "evals", "graders.mjs");
const testFile = path.join(root, "tests", "evals", "evals.test.mjs");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const original = readFileSync(target, "utf8");
const before = sha(original);
const needle = "const off = new Set(disable);";
if (!original.includes(needle)) throw new Error("mutation anchor not found in graders.mjs");

const env = { ...process.env };
delete env.ANTHROPIC_API_KEY;
delete env.EVAL_LIVE;

const FAMILIES = ["include", "exclude", "banned", "claim", "attribution", "tenure", "leak", "length", "scope", "shape", "outcome"];
let bad = 0;
try {
  for (const f of FAMILIES) {
    writeFileSync(target, original.replace(needle, `const off = new Set([...disable, "${f}"]);`));
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", testFile], { env, encoding: "utf8", cwd: root });
    const failed = r.status !== 0;
    const names = [...r.stdout.matchAll(/^✖ (.+?) \(/gm)].map((m) => m[1].slice(0, 70));
    console.log(`mutation family=${f}: tests ${failed ? "FAIL (caught)" : "PASS (NOT CAUGHT)"}${failed ? "; failing: " + names.join(" | ") : ""}`);
    if (!failed) bad += 1;
  }
} finally {
  writeFileSync(target, original);
}
const after = sha(readFileSync(target, "utf8"));
console.log(`graders.mjs sha256 before ${before.slice(0, 16)} after ${after.slice(0, 16)}: ${before === after ? "restored" : "NOT RESTORED"}`);
process.exit(bad === 0 && before === after ? 0 : 1);
