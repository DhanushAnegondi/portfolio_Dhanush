// G2-F, G2-G, G2-H: the metric-adjusted fallback faces for the Google Sans fonts (DESIGN.md "Type", D71).
// Offline: reads app/(v3)/v3.css and app/(v3)/layout.js, compares the override numbers of every weight band to
// tests/design/font-fallback.metrics.json (written by scripts/font-metrics.mjs from the real font files).
// D71: both fonts load with display "optional"; the sans fallback is three plain per-weight faces over Arial, no
// unicode-range glyph classes (G2-G's 14 faces rendered letters at mixed sizes while loading).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bandRanges } from "../../scripts/font-metrics.mjs";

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

// Every @font-face block of one family, as { body, weight, src } (weight descriptor whitespace-normalised or null,
// src as the list of local() names).
function faces(family) {
  const out = [];
  for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const fam = m[1].match(/font-family:\s*["']?([^;"']+)["']?\s*;/);
    if (!fam || fam[1].trim() !== family) continue;
    const w = m[1].match(/font-weight:\s*([0-9]+(?:\s+[0-9]+)?)\s*;/);
    const s = m[1].match(/src:\s*([^;]+);/);
    const src = s ? [...s[1].matchAll(/local\("([^"]+)"\)/g)].map((x) => x[1]) : [];
    out.push({ body: m[1], weight: w ? w[1].replace(/\s+/g, " ") : null, src });
  }
  return out;
}

const near = (got, want) => Math.abs(got - want) <= Math.abs(want) * 0.005 + 1e-9;
const SANS = expected.flex.family;
const MONO = expected.code.family;

test("both next/font calls load with display optional (D71, supersedes the swap of D02)", () => {
  assert.equal((layout.match(/display:\s*"optional"/g) || []).length, 2);
  assert.doesNotMatch(layout, /display:\s*"swap"/);
});

test("the sans fallback is exactly 3 weight-band faces: 100-450 and 451-530 over Arial, 531-1000 over Arial Bold then Arial", () => {
  const f = faces(SANS);
  assert.deepEqual(f.map((x) => x.weight), ["100 450", "451 530", "531 1000"]);
  assert.equal(f[0].src[0], "Arial");
  assert.equal(f[1].src[0], "Arial");
  assert.ok(!f[0].src.concat(f[1].src).some((n) => /Bold/.test(n)), "the regular bands list no Bold file");
  assert.equal(f[2].src[0], "Arial Bold", "Chrome does not embolden a local() regular face whose range reaches 600");
  assert.equal(f[2].src.at(-1), "Arial", "the heavy band falls back to Arial");
});

test("no unicode-range descriptor anywhere in the fallback block (D71)", () => {
  assert.doesNotMatch(css, /unicode-range/i);
});

test("the mono fallback is 1 face over Courier New with no weight descriptor", () => {
  const f = faces(MONO);
  assert.equal(f.length, 1);
  assert.equal(f[0].src[0], "Courier New");
  assert.equal(f[0].weight, null);
});

for (const key of ["flex", "code"]) {
  const want = expected[key];
  want.bands.forEach((band, i) => {
    test(`${want.family} band ${band.weight || "(none)"}: all four overrides match font-fallback.metrics.json within 0.5%`, () => {
      const hit = faces(want.family).filter((f) => f.weight === band.weight);
      assert.equal(hit.length, 1, "exactly one @font-face for the band");
      for (const [prop, k] of OVERRIDES) {
        const m = hit[0].body.match(new RegExp(`${prop}:\\s*([0-9.]+)%`));
        assert.ok(m, `${prop} missing in band ${i}`);
        assert.ok(near(parseFloat(m[1]), band[k]), `${prop} ${m[1]}% is not ${band[k]}% (+-0.5%)`);
      }
    });
  });
}

test("the JSON has 3 sans bands and 1 mono band, with one number set per band (no faces array)", () => {
  assert.equal(expected.flex.bands.length, 3);
  assert.equal(expected.code.bands.length, 1);
  for (const b of [...expected.flex.bands, ...expected.code.bands]) assert.equal(b.faces, undefined);
});

test("the Flex bands tile 100 to 1000 with no gap and no overlap", () => {
  const spans = faces(SANS).map((f) => f.weight.split(" ").map(Number)).sort((a, b) => a[0] - b[0]);
  assert.equal(spans[0][0], 100);
  assert.equal(spans.at(-1)[1], 1000);
  for (let i = 1; i < spans.length; i++) assert.equal(spans[i][0], spans[i - 1][1] + 1, `band ${i} starts one above the band before`);
});

test("bandRanges puts edges at the midpoint between weights (400, 500, 560 -> 100-450, 451-530, 531-1000)", () => {
  assert.deepEqual(bandRanges([560, 400, 500, 400]).map((b) => b.range), ["100 450", "451 530", "531 1000"]);
  assert.deepEqual(bandRanges([400]).map((b) => b.range), ["100 1000"]);
});

test("the heavy Flex band is Arial Bold and narrower than the regular bands (real Flex grows with weight)", () => {
  const bands = expected.flex.bands;
  assert.equal(bands.at(-1).face, "bold");
  assert.ok(bands.at(-1).sizeAdjust < bands[0].sizeAdjust - 1, "a Bold fallback is wider than Regular, so its size-adjust must be lower than the 400 band's");
});

test("the Flex fallback is not the identity: no band is 100%", () => {
  for (const b of expected.flex.bands) assert.ok(Math.abs(b.sizeAdjust - 100) > 0.2, `band ${b.weight} at ${b.sizeAdjust}% cannot cancel the width difference`);
});

test("layout.js turns off Next's missing generated fallback and names ours in both fonts", () => {
  assert.equal((layout.match(/adjustFontFallback:\s*false/g) || []).length, 2, "adjustFontFallback: false on both next/font calls");
  for (const family of [SANS, MONO]) assert.ok(layout.includes(`"${family}"`), `layout.js must list "${family}" in fallback`);
  assert.equal((layout.match(/fallback:\s*\[/g) || []).length, 2, "a fallback list on both next/font calls");
});
