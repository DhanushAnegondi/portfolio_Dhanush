// G2-E: a --dur-* token read from getComputedStyle is "0.12s" or ".12s" in a minified build, so
// parseFloat/parseInt/Number on it yields 0.12 (ms). Every read must go through toMs.
// Rule: a file that mentions "--dur-" and parses a getPropertyValue result (inline, or through a
// variable assigned from one) with parseFloat/parseInt/Number fails. lib/motion/duration.js is exempt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const EXEMPT = join("lib", "motion", "duration.js");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

const PARSE = "(?:parseFloat|parseInt|Number)";

// Returns the list of offending snippets in `src` (empty when clean).
export function findBadParses(src) {
  if (!src.includes("--dur-") && !/getPropertyValue\(\s*name\b/.test(src)) return [];
  const bad = [];
  // inline: parseFloat( ... getPropertyValue( ... ) within one call expression, possibly across lines
  const inline = new RegExp(`${PARSE}\\(\\s*[^;]*?getPropertyValue\\(`, "g");
  for (const m of src.matchAll(inline)) bad.push(m[0].replace(/\s+/g, " ").slice(0, 80));
  // via variable: const v = ...getPropertyValue(...); then parseFloat(v)
  const assign = /(?:const|let|var)\s+(\w+)\s*=\s*[^;]*?getPropertyValue\(/g;
  for (const m of src.matchAll(assign)) {
    const via = new RegExp(`${PARSE}\\(\\s*${m[1]}\\b`);
    if (via.test(src)) bad.push(`${m[1]} -> parse`);
  }
  return bad;
}

test("no file parses a --dur token with parseFloat/parseInt/Number", () => {
  const files = [...walk(join(root, "components", "home")), ...walk(join(root, "lib"))]
    .filter((f) => relative(root, f) !== EXEMPT);
  assert.ok(files.length > 10, "scan found the source tree");
  const offenders = [];
  for (const f of files) {
    const bad = findBadParses(readFileSync(f, "utf8"));
    if (bad.length) offenders.push(`${relative(root, f).split(sep).join("/")}: ${bad.join("; ")}`);
  }
  assert.deepEqual(offenders, [], `use toMs from @/lib/motion/duration:\n${offenders.join("\n")}`);
});

test("detector flags inline, multi-line and variable forms, passes toMs", () => {
  assert.equal(findBadParses('parseFloat(getComputedStyle(e).getPropertyValue("--dur-1"))').length, 1);
  assert.equal(findBadParses('const n = Number(\n cs.getPropertyValue("--dur-3"))').length, 1);
  assert.equal(findBadParses('const raw = cs.getPropertyValue("--dur-2");\nconst v = parseInt(raw, 10);').length, 1);
  assert.deepEqual(findBadParses('toMs(cs.getPropertyValue("--dur-3"), 560)'), []);
  assert.deepEqual(findBadParses('const w = parseFloat(el.style.width); // "--dur-" in a comment'), []);
});
