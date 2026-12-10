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
// A unary plus follows an operator, an opening bracket or `return`, never an operand (that is concatenation).
const UNARY_START = "(?:^|[=(,:?&|!<>\\[{;]|\\breturn\\b)\\s*";

// Returns the list of offending snippets in `src` (empty when clean).
export function findBadParses(src) {
  if (!src.includes("--dur-") && !/getPropertyValue\(\s*name\b/.test(src)) return [];
  const bad = [];
  // inline: parseFloat( ... getPropertyValue( ... ) within one call expression, possibly across lines
  const inline = new RegExp(`${PARSE}\\(\\s*[^;]*?getPropertyValue\\(`, "g");
  for (const m of src.matchAll(inline)) bad.push(m[0].replace(/\s+/g, " ").slice(0, 80));
  // unary plus and multiply-by-one coercions of a getPropertyValue result, inline (V23)
  for (const m of src.matchAll(new RegExp(`${UNARY_START}\\+\\s*(?!\\+)[^;]*?getPropertyValue\\(`, "g"))) bad.push(m[0].replace(/\s+/g, " ").trim().slice(0, 80));
  for (const m of src.matchAll(/getPropertyValue\([^;]*?\)\s*\*\s*1(?![\d.])/g)) bad.push(m[0].replace(/\s+/g, " ").slice(0, 80));
  for (const m of src.matchAll(/(?<![\w.])1\s*\*\s*[^;]*?getPropertyValue\(/g)) bad.push(m[0].replace(/\s+/g, " ").slice(0, 80));
  // via variable: const v = ...getPropertyValue(...); then parseFloat(v), +v, v*1, 1*v
  const assign = /(?:const|let|var)\s+(\w+)\s*=\s*[^;]*?getPropertyValue\(/g;
  for (const m of src.matchAll(assign)) {
    const v = m[1];
    const via = [
      new RegExp(`${PARSE}\\(\\s*${v}\\b`),
      new RegExp(`${UNARY_START}\\+\\s*\\(*\\s*${v}\\b`),
      new RegExp(`(?<![\\w.])${v}(?:\\s*\\.\\s*trim\\(\\s*\\))?\\s*\\)*\\s*\\*\\s*1(?![\\d.])`),
      new RegExp(`(?<![\\w.])1\\s*\\*\\s*\\(*\\s*${v}\\b`),
    ];
    if (via.some((re) => re.test(src))) bad.push(`${v} -> parse`);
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

// V23: coercions that skip parseFloat/parseInt/Number but make the same mistake ("0.56s" becomes NaN or 0.56).
// Fixtures are test data, never component code.
test("detector flags unary plus and *1 coercion of a --dur read, inline and via a variable", () => {
  const fixtures = [
    'const d = +getComputedStyle(e).getPropertyValue("--dur-2");',
    'const d = + cs.getPropertyValue("--dur-2");',
    'const d = (+cs.getPropertyValue("--dur-4")) / 1000;',
    'return +cs.getPropertyValue("--dur-1");',
    'const d = cs.getPropertyValue("--dur-3")*1;',
    'const d = cs.getPropertyValue("--dur-3") * 1;',
    'const d = (cs.getPropertyValue("--dur-3").trim()) * 1;',
    'const d = 1 * cs.getPropertyValue("--dur-3");',
    'const raw = cs.getPropertyValue("--dur-2");\nconst v = +raw;',
    'const raw = cs.getPropertyValue("--dur-2");\nconst v = raw*1;',
    'const raw = cs.getPropertyValue("--dur-2");\nconst v = 1 * raw;',
  ];
  for (const f of fixtures) assert.ok(findBadParses(f).length >= 1, f);
});

test("detector leaves string concatenation, other multipliers and toMs alone", () => {
  const clean = [
    'const s = "--dur-" + cs.getPropertyValue("--dur-2");',
    'const label = prefix + cs.getPropertyValue("--dur-2");',
    'const t = toMs(cs.getPropertyValue("--dur-2"), 200) * 1000;',
    'const raw = cs.getPropertyValue("--dur-2");\nconst n = toMs(raw, 200) * 10;',
    'const raw = cs.getPropertyValue("--dur-2");\nconst a = base + raw;',
    'const x = cs.getPropertyValue("--dur-2") ?? "";\nconst y = n * 1.5;',
  ];
  for (const f of clean) assert.deepEqual(findBadParses(f), [], f);
});

// V25-09: parentheses or .trim() around the variable must not hide the coercion.
test("detector flags a parenthesised or trimmed variable in *1, 1* and unary plus", () => {
  const head = "const raw = cs.getPropertyValue(\"--dur-2\");\n";
  const fixtures = [
    "const v = (raw) * 1;",
    "const v = (raw.trim()) * 1;",
    "const v = raw.trim() * 1;",
    "const v = 1 * (raw);",
    "const v = 1 * raw.trim();",
    "const v = +(raw);",
    "const v = +raw.trim();",
  ];
  for (const f of fixtures) assert.ok(findBadParses(head + f).length >= 1, f);
});

test("detector leaves a parenthesised variable with another multiplier or name alone", () => {
  const head = "const raw = cs.getPropertyValue(\"--dur-2\");\n";
  const clean = [
    "const v = (raw) * 10;",
    "const v = (raw.trim()) * 1.5;",
    "const v = (rawer) * 1;",
    "const v = 1 * (other.raw);",
    "const v = toMs((raw), 200) * 1;",
  ];
  for (const f of clean) assert.deepEqual(findBadParses(head + f), [], f);
});
