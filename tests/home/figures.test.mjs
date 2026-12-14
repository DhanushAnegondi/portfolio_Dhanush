// Owner decision 2026-12-14: these figures stay in the chat KB (kb/) but never appear on the site (content/**).
// Cognizant: 200+ GB a day, 3+ hours to 48 minutes, SLA about 70% to 99%+. Rocket: 5+ TB a day.
// The list is typed here on purpose: the test must not read the figures from the files it guards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const HIDDEN = [
  ["Cognizant 200+ GB a day", /200\+\s*GB/i],
  ["Cognizant 3+ hours", /3\+\s*hours?/i],
  ["Cognizant 48 minutes", /\b48\s*min(ute)?s?\b/i],
  ["Cognizant SLA about 70%", /\b70\s*%/],
  ["Cognizant SLA 99%+", /99\s*%\s*\+/],
  ["Rocket 5+ TB a day", /5\+\s*TB/i],
];

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(md|json|js|mjs)$/.test(n) ? [p] : [];
  });

test("content/** holds none of the figures the owner keeps off the site (2026-12-14)", () => {
  const files = walk(join(ROOT, "content"));
  assert.ok(files.length >= 10, `content files found: ${files.length}`);
  const found = [];
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    for (const [label, re] of HIDDEN) if (re.test(text)) found.push(`${label} in ${f.slice(ROOT.length + 1)}`);
  }
  assert.deepEqual(found, []);
});

test("the matcher is not vacuous: each hidden figure is caught in a planted sentence, and the kb still holds them", () => {
  const planted = "200+ GB a day, from 3+ hours to 48 minutes, SLA from about 70% to 99%+, and 5+ TB a day.";
  for (const [label, re] of HIDDEN) assert.ok(re.test(planted), label);
  const kb = readFileSync(join(ROOT, "kb", "experience", "cognizant-etrade.md"), "utf8") + readFileSync(join(ROOT, "kb", "experience", "rocket-cdm.md"), "utf8");
  for (const [label, re] of HIDDEN) assert.ok(re.test(kb), `${label} stays in kb/ for the chat`);
});
