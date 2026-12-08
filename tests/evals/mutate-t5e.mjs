// Mutation check for the T5e paths in evals/graders.mjs: negation after the subject, the rule-5 bridge denial, and the
// negation-aware attribution rules. Each mutation is a real source edit; t5e.test.mjs must FAIL for every one; the file is
// restored and its sha256 verified. Run: node tests/evals/mutate-t5e.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const target = path.join(root, "evals", "graders.mjs");
const testFile = path.join(root, "tests", "evals", "t5e.test.mjs");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const original = readFileSync(target, "utf8");
const before = sha(original);

const MUTATIONS = [
  ["negation after the subject disabled", [["export const NEGATION_AFTER_ENABLED = true;", "export const NEGATION_AFTER_ENABLED = false;"]]],
  ["negation after the subject: anything counts as negation", [["if (p < 0) return false;", ""], ["return next.length === 0 || AFTER_OK.test(next[0]);", "return true;"]]],
  ["negation after the subject: continuation unchecked", [["return next.length === 0 || AFTER_OK.test(next[0]);", "return true;"], ["if (next.some((x) => NEG_BREAKER.test(x) || IDIOM_BREAKERS.test(x))) return false;", ""]]],
  ["rule-5 bridge denial removed", [["that (?:platform|company|tool|technology|skill|name)", "thatx (?:platform|company|tool|technology|skill|name)"]]],
  ["rule-5 bridge denial accepts 'is part of his record'", [["(?:isn['’]t|is not|wasn['’]t|was not)\\\\s+(?:part of|in)\\\\s+(?:his|the)", "(?:isn['’]t|is not|wasn['’]t|was not|is)\\\\s+(?:part of|in)\\\\s+(?:his|the)"]]],
  ["attribution rules not negation-aware", [["const p = list.find((r) => excludeMatch(r, text));", "const p = list.find((r) => re(r.replace(\"@UNLESS_NEGATED \", \"\")).test(text));"]]],
];

const env = { ...process.env };
delete env.ANTHROPIC_API_KEY;
delete env.EVAL_LIVE;
let bad = 0;
try {
  for (const [name, edits] of MUTATIONS) {
    let src = original;
    for (const [from, to] of edits) {
      if (!src.includes(from)) throw new Error(`mutation anchor not found: ${name}: ${from.slice(0, 40)}`);
      src = src.replace(from, to);
    }
    writeFileSync(target, src);
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", testFile], { env, encoding: "utf8", cwd: root });
    const failed = r.status !== 0;
    const names = [...r.stdout.matchAll(/^✖ (.+?) \(/gm)].map((m) => m[1].slice(0, 60));
    console.log(`mutation ${name}: ${failed ? "CAUGHT" : "NOT CAUGHT"}${failed ? " (" + [...new Set(names)].length + " failing)" : ""}`);
    if (!failed) bad += 1;
  }
} finally {
  writeFileSync(target, original);
}
const after = sha(readFileSync(target, "utf8"));
console.log(`graders.mjs sha256 before ${before.slice(0, 16)} after ${after.slice(0, 16)}: ${before === after ? "restored" : "NOT RESTORED"}`);
process.exit(bad === 0 && before === after ? 0 : 1);
