// G2-F: the metric-adjusted fallback faces that keep the Google Sans swap under CLS 0.02 (DESIGN.md "Type").
// Offline: reads app/(v3)/v3.css and app/(v3)/layout.js, compares the override numbers to
// tests/design/font-fallback.metrics.json (written by scripts/font-metrics.mjs from the real font files).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const css = fs.readFileSync(path.join(root, "app", "(v3)", "v3.css"), "utf8");
const layout = fs.readFileSync(path.join(root, "app", "(v3)", "layout.js"), "utf8");
const expected = JSON.parse(fs.readFileSync(path.join(root, "tests", "design", "font-fallback.metrics.json"), "utf8"));

const OVERRIDES = [
  ["size-adjust", "sizeAdjust"],
  ["ascent-override", "ascent"],
  ["descent-override", "descent"],
  ["line-gap-override", "lineGap"],
];

function fontFace(family) {
  const re = /@font-face\s*\{([^}]*)\}/g;
  for (const m of css.matchAll(re)) {
    const fam = m[1].match(/font-family:\s*["']?([^;"']+)["']?\s*;/);
    if (fam && fam[1].trim() === family) return m[1];
  }
  return null;
}

const near = (got, want) => Math.abs(got - want) <= Math.abs(want) * 0.005 + 1e-9;

for (const key of ["flex", "code"]) {
  const want = expected[key];
  test(`v3.css declares the ${want.family} face over a local font with all four overrides`, () => {
    const block = fontFace(want.family);
    assert.ok(block, `@font-face for "${want.family}" missing`);
    assert.match(block, /src:\s*local\(/, "src must be a local() face");
    for (const [prop, k] of OVERRIDES) {
      const m = block.match(new RegExp(`${prop}:\\s*([0-9.]+)%`));
      assert.ok(m, `${prop} missing in ${want.family}`);
      assert.ok(near(parseFloat(m[1]), want[k]), `${prop} ${m[1]}% is not ${want[k]}% (+-0.5%)`);
    }
  });
}

test("the Flex fallback is not the identity: size-adjust differs from 100%", () => {
  const m = (fontFace(expected.flex.family) || "").match(/size-adjust:\s*([0-9.]+)%/);
  assert.ok(m && Math.abs(parseFloat(m[1]) - 100) > 0.5, "a 100% size-adjust cannot cancel the width difference");
});

test("layout.js turns off Next's missing generated fallback and names ours in both fonts", () => {
  assert.equal((layout.match(/adjustFontFallback:\s*false/g) || []).length, 2, "adjustFontFallback: false on both next/font calls");
  for (const key of ["flex", "code"]) {
    assert.ok(layout.includes(`"${expected[key].family}"`), `layout.js must list "${expected[key].family}" in fallback`);
  }
  assert.equal((layout.match(/fallback:\s*\[/g) || []).length, 2, "a fallback list on both next/font calls");
});

test("display stays swap (D02)", () => {
  assert.equal((layout.match(/display:\s*"swap"/g) || []).length, 2);
  assert.doesNotMatch(layout, /display:\s*"optional"/);
});
