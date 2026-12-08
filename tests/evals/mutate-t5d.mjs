// Mutation check for the T5d negation helper and widened sets in evals/graders.mjs. Each mutation is a real source
// edit; t5d.test.mjs must FAIL for every one; the file is restored and its sha256 verified.
// Run: node tests/evals/mutate-t5d.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const target = path.join(root, "evals", "graders.mjs");
const testFile = path.join(root, "tests", "evals", "t5d.test.mjs");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const original = readFileSync(target, "utf8");
const before = sha(original);

// Each mutation is a list of [from, to] edits. The helper has overlapping safeguards (breaker words, the clean-negation
// rule, the window), so the guards that another one also covers are mutated together with it.
const CLEAN_OFF = ["export const CLEAN_NEGATION_REQUIRED = true;", "export const CLEAN_NEGATION_REQUIRED = false;"];
const BREAKERS = "export const IDIOM_BREAKERS = /^(?:doubt|unlike|unless|deny|denied|denies|mind|stop|stopped|avoid|avoided|refuse|refused|hesitate|without|fail|failed|lack|lacked)$/i;";
const MUTATIONS = [
  ["helper never negates", [["export const NEGATION_HELPER = true;", "export const NEGATION_HELPER = false;"]]],
  ["helper always negates", [["if (!NEGATION_HELPER) return false;", "return true;"]]],
  ["'not only / just / but' is negation (breaker and clean rule off)", [["const NEG_BREAKER = /^(?:only|just|merely|solely|even|also|but)$/i;", "const NEG_BREAKER = /^(?!)$/;"], CLEAN_OFF]],
  ["negation window widened to 40 words (clean rule off)", [["j >= words.length - 5", "j >= words.length - 40"], ["return fillers.length <= 3;", "return fillers.length <= 40;"], CLEAN_OFF]],
  ["idiom breaker set emptied", [[BREAKERS, "export const IDIOM_BREAKERS = /^(?!)$/;"]]],
  ["clean-negation requirement dropped", [CLEAN_OFF]],
  ["clause breaks ignored (clean rule off)", [["split(/[.;:!?,()\\n]/)", "split(/[.]/)"], CLEAN_OFF]],
  ["subj group ignored", [["const at = sub?.[0] ?? m.index;", "const at = m.index;"]]],
  ["'not only in a' accepted as bridge denial", [["(?<!\\\\bnot )\\\\bonly (in|as", "\\\\bonly (in|as"]]],
  ["neither form ignores punctuation", [["\\\\b(?:is|are|was|were)\\\\b[^.,;:]{0,40}\\\\b(?:in|part of|among|listed in|recorded in)", "\\\\b(?:is|are|was|were)\\\\b.{0,40}\\\\b(?:in|part of|among|listed in|recorded in)"]]],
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
