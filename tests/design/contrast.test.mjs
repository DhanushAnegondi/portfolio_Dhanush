// V6b: v3 tokens and contrast. Parses app/(v3)/v3.css (hex and oklch), resolves every role in both
// themes and checks each pair DESIGN.md "Contrast, computed" lists. The pair list, the role values and
// the documented ratios below are hand-copied from DESIGN.md; nothing expected is computed by the code
// under test. Converter checks use known-good literals (WCAG 21:1, #767676 on white 4.54, the CSS
// Color 4 red, DESIGN.md's own oklch inputs and their hex).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { contrastRatio, parseColor, oklchToRgb255, relativeLuminance } from "../../lib/design/contrast.js";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const CSS = read("app/(v3)/v3.css");

// ---- converter, known values -------------------------------------------------------------------
test("contrast: black on white is 21", () => {
  assert.equal(contrastRatio([0, 0, 0], [255, 255, 255]).toFixed(2), "21.00");
  assert.equal(contrastRatio([255, 255, 255], [0, 0, 0]).toFixed(2), "21.00");
});
test("contrast: identical colours are 1", () => {
  assert.equal(contrastRatio([18, 52, 86], [18, 52, 86]).toFixed(2), "1.00");
});
test("contrast: #767676 on white is the 4.54 AA edge, #777777 is 4.48", () => {
  assert.equal(contrastRatio([0x76, 0x76, 0x76], [255, 255, 255]).toFixed(2), "4.54");
  assert.equal(contrastRatio([0x77, 0x77, 0x77], [255, 255, 255]).toFixed(2), "4.48");
});
test("luminance: white 1, black 0", () => {
  assert.equal(relativeLuminance([255, 255, 255]), 1);
  assert.equal(relativeLuminance([0, 0, 0]), 0);
});
test("oklch: white, black, and the sRGB red from CSS Color 4", () => {
  assert.deepEqual(oklchToRgb255(1, 0, 0), [255, 255, 255]);
  assert.deepEqual(oklchToRgb255(0, 0, 0), [0, 0, 0]);
  assert.deepEqual(oklchToRgb255(0.62796, 0.25768, 29.234), [255, 0, 0]);
});
test("oklch: DESIGN.md inputs give DESIGN.md hex within one level per channel", () => {
  const cases = [
    ["oklch(0.988 0.002 250)", [0xfa, 0xfb, 0xfc]],
    ["oklch(0.22 0.014 250)", [0x16, 0x1b, 0x21]],
    ["oklch(0.5 0.165 252)", [0x00, 0x63, 0xbd]],
    ["oklch(0.17 0.008 250)", [0x0d, 0x10, 0x13]],
    ["oklch(0.76 0.115 245)", [0x6f, 0xb8, 0xf5]],
  ];
  for (const [css, want] of cases) {
    const got = parseColor(css);
    got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) <= 1, `${css} -> ${got} want ${want}`));
  }
});
test("oklch: out-of-gamut colours clip into 0..255", () => {
  const rgb = parseColor("oklch(0.7 0.4 150)");
  assert.equal(rgb.length, 3);
  for (const v of rgb) assert.ok(Number.isInteger(v) && v >= 0 && v <= 255, String(rgb));
});
test("parseColor: hex short and long, percent lightness, alpha ignored", () => {
  assert.deepEqual(parseColor("#fff"), [255, 255, 255]);
  assert.deepEqual(parseColor("#0063BD"), [0, 99, 189]);
  assert.deepEqual(parseColor("oklch(100% 0 0)"), [255, 255, 255]);
  assert.deepEqual(parseColor("oklch(1 0 0 / 0.5)"), [255, 255, 255]);
  assert.throws(() => parseColor("rebeccapurple"));
});

// ---- css parsing (independent of the converter) ----------------------------------------------
function parseBlocks(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [];
  let i = 0;
  while (i < src.length) {
    const open = src.indexOf("{", i);
    const semi = src.indexOf(";", i);
    if (open === -1) break;
    if (semi !== -1 && semi < open) { i = semi + 1; continue; } // at-rule statement such as @config
    const selector = src.slice(i, open).trim().replace(/\s+/g, " ");
    let depth = 1, j = open + 1;
    while (depth && j < src.length) { if (src[j] === "{") depth++; else if (src[j] === "}") depth--; j++; }
    const body = src.slice(open + 1, j - 1);
    out.push({ selector, body, children: selector.startsWith("@media") ? parseBlocks(body) : null });
    i = j;
  }
  return out;
}
function decls(body) {
  const m = {};
  for (const part of body.replace(/\{[^}]*\}/g, "").split(";")) {
    const k = part.indexOf(":");
    if (k < 0) continue;
    const name = part.slice(0, k).trim();
    if (name.startsWith("--")) m[name] = part.slice(k + 1).trim();
  }
  return m;
}
const sels = (s) => s.split(",").map((x) => x.trim());
function themeMap(blocks, match) {
  const m = {};
  for (const b of blocks) if (!b.children && sels(b.selector).some(match)) Object.assign(m, decls(b.body));
  return m;
}
const BLOCKS = parseBlocks(CSS);
const lightRaw = themeMap(BLOCKS, (s) => s === ":root" || s === '[data-theme="light"]');
const darkRaw = themeMap(BLOCKS, (s) => s === '[data-theme="dark"]');
const mediaDark = BLOCKS.filter((b) => b.selector.replace(/\s+/g, "") === "@media(prefers-color-scheme:dark)")
  .flatMap((b) => b.children)
  .reduce((m, b) => (sels(b.selector).includes(":root:not([data-theme])") ? Object.assign(m, decls(b.body)) : m), {});

function resolve(raw, name, seen = []) {
  let v = raw[name];
  assert.ok(v !== undefined, `role ${name} is not defined`);
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  if (ref) {
    assert.ok(!seen.includes(ref[1]), `cycle at ${ref[1]}`);
    return resolve(raw, ref[1], [...seen, name]);
  }
  return v;
}
const rgbOf = (raw, role) => parseColor(resolve(raw, role));

// ---- DESIGN.md role values, hand-copied ("Colour roles, light / dark theme") -------------------
const VALUES = {
  light: {
    "--bg": "#fafbfc", "--surface": "#eaebed", "--surface-hover": "#dadbde", "--border": "#caccce",
    "--border-strong": "#7e8286", "--fg": "#161b21", "--fg-muted": "#54595e", "--fg-subtle": "#7e8286",
    "--accent": "#0063bd", "--accent-fg": "#fafbfc", "--focus": "#0063bd", "--ok": "#21763c",
    "--bad": "#be2323", "--mark-tile": "#fafbfc",
  },
  dark: {
    "--bg": "#0d1013", "--surface": "#181b1e", "--surface-hover": "#232629", "--border": "#2f3235",
    "--border-strong": "#727578", "--fg": "#eceff1", "--fg-muted": "#9ea1a3", "--fg-subtle": "#727578",
    "--accent": "#6fb8f5", "--accent-fg": "#0d1013", "--focus": "#6fb8f5", "--ok": "#6fd087",
    "--bad": "#f87e77", "--mark-tile": "#e6e8ea",
  },
};
const ELEV = {
  light: "0 1px 2px oklch(0.22 0.014 250 / 0.08), 0 12px 32px -12px oklch(0.22 0.014 250 / 0.24)",
  dark: "0 0 0 1px oklch(0.95 0.004 250 / 0.06), 0 16px 40px -12px oklch(0 0 0 / 0.72)",
};

// ---- DESIGN.md "Contrast, computed" pairs: [foreground, background, minimum, documented ratio] ---
// 4.5 = text, 3 = non-text (SC 1.4.11) and icons. Ratios are DESIGN.md / results/V3/contrast.out.
const PAIRS = {
  light: [
    ["--fg", "--bg", 4.5, 16.71], ["--fg", "--surface", 4.5, 14.52], ["--fg", "--surface-hover", 4.5, 12.51],
    ["--fg-muted", "--bg", 4.5, 6.83], ["--fg-muted", "--surface", 4.5, 5.93], ["--fg-muted", "--surface-hover", 4.5, 5.11],
    ["--accent", "--bg", 4.5, 5.76], ["--accent", "--surface", 4.5, 5.0],
    ["--accent-fg", "--accent", 4.5, 5.76], ["--bg", "--fg", 4.5, 16.71],
    ["--ok", "--bg", 4.5, 5.45], ["--ok", "--surface", 4.5, 4.73],
    ["--bad", "--bg", 4.5, 5.87], ["--bad", "--surface", 4.5, 5.1],
    ["--border-strong", "--bg", 3, 3.74], ["--border-strong", "--surface", 3, 3.25],
    ["--focus", "--bg", 3, 5.76], ["--focus", "--surface", 3, 5.0],
    ["--fg-subtle", "--bg", 3, 3.74], ["--fg-subtle", "--surface", 3, 3.25],
    ["--accent", "--surface-hover", 3, 4.31],
  ],
  dark: [
    ["--fg", "--bg", 4.5, 16.52], ["--fg", "--surface", 4.5, 14.97], ["--fg", "--surface-hover", 4.5, 13.17],
    ["--fg-muted", "--bg", 4.5, 7.34], ["--fg-muted", "--surface", 4.5, 6.65], ["--fg-muted", "--surface-hover", 4.5, 5.85],
    ["--accent", "--bg", 4.5, 8.95], ["--accent", "--surface", 4.5, 8.11],
    ["--accent-fg", "--accent", 4.5, 8.95], ["--bg", "--fg", 4.5, 16.52],
    ["--ok", "--bg", 4.5, 10.04], ["--ok", "--surface", 4.5, 9.1],
    ["--bad", "--bg", 4.5, 7.49], ["--bad", "--surface", 4.5, 6.79],
    ["--border-strong", "--bg", 3, 4.12], ["--border-strong", "--surface", 3, 3.73],
    ["--focus", "--bg", 3, 8.95], ["--focus", "--surface", 3, 8.11],
    ["--fg-subtle", "--bg", 3, 4.12], ["--fg-subtle", "--surface", 3, 3.73],
    ["--accent", "--surface-hover", 3, 7.13],
  ],
};

const RAW = { light: lightRaw, dark: darkRaw };

for (const theme of ["light", "dark"]) {
  test(`tokens (${theme}): every role has DESIGN.md's value`, () => {
    for (const [role, hex] of Object.entries(VALUES[theme])) {
      assert.deepEqual(rgbOf(RAW[theme], role), parseColor(hex), `${theme} ${role} should be ${hex}, css has ${RAW[theme][role]}`);
    }
  });
  test(`tokens (${theme}): --elev is DESIGN.md's value`, () => {
    assert.equal(RAW[theme]["--elev"]?.replace(/\s+/g, " "), ELEV[theme]);
  });
  for (const [fg, bg, min, doc] of PAIRS[theme]) {
    test(`contrast (${theme}): ${fg} on ${bg} >= ${min} (DESIGN.md ${doc})`, () => {
      const ratio = contrastRatio(rgbOf(RAW[theme], fg), rgbOf(RAW[theme], bg));
      assert.ok(ratio >= min, `${theme} ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
      assert.ok(Math.abs(ratio - doc) <= 0.011, `${theme} ${fg} on ${bg} is ${ratio.toFixed(3)}, DESIGN.md says ${doc}`);
    });
  }
}

test("theme wiring: no-JS dark fallback repeats the dark values", () => {
  for (const role of Object.keys(VALUES.dark)) {
    assert.ok(mediaDark[role] !== undefined, `@media dark :root:not([data-theme]) lacks ${role}`);
    assert.deepEqual(rgbOf(mediaDark, role), rgbOf(darkRaw, role), `${role} differs in the media fallback`);
  }
  assert.equal(mediaDark["--elev"]?.replace(/\s+/g, " "), ELEV.dark);
});

test("theme wiring: color-scheme per theme", () => {
  assert.match(lightRaw["color-scheme"] ?? CSS.match(/:root[^{]*\{[^}]*color-scheme:\s*light/)?.[0] ?? "", /light/);
  assert.match(CSS, /\[data-theme="dark"\][^{]*\{[^}]*color-scheme:\s*dark/);
});

test("theme wiring: no hard-coded data-theme in a default light block other than the selector list", () => {
  assert.match(CSS, /:root,\s*\[data-theme="light"\]\s*\{/);
});

// ---- grammar tokens, hand-copied from DESIGN.md Grammar, Type, Layers, Motion ------------------
const GRAMMAR = {
  "--r-1": "4px", "--r-2": "8px", "--r-3": "12px", "--r-4": "16px", "--r-full": "9999px",
  "--dur-1": "120ms", "--dur-2": "200ms", "--dur-3": "320ms", "--dur-4": "560ms", "--dur-5": "1100ms", "--dur-theme": "240ms",
  "--ease-out": "cubic-bezier(0.23, 1, 0.32, 1)", "--ease-in-out": "cubic-bezier(0.77, 0, 0.175, 1)",
  "--z-pills": "10", "--z-dock": "50", "--z-tooltip": "60", "--z-chat": "70", "--z-palette": "80", "--z-skip": "90",
  "--container": "60rem", "--measure": "36rem",
};
test("tokens: radius, duration, easing, z and measure values match DESIGN.md", () => {
  for (const [k, v] of Object.entries(GRAMMAR)) assert.equal(lightRaw[k]?.replace(/\s+/g, " "), v, k);
});
test("tokens: type scale sizes match DESIGN.md Type", () => {
  const want = { "--text-h2": "1.5rem", "--text-h3": "1.0625rem", "--text-body": "1rem", "--text-small": "0.875rem", "--text-caption": "0.8125rem", "--text-mono": "0.8125rem" };
  for (const [k, v] of Object.entries(want)) assert.equal(lightRaw[k], v, k);
  assert.equal(lightRaw["--text-display"], "2.25rem");
  assert.match(CSS, /@media \(min-width: 768px\)\s*\{[^}]*:root\s*\{[^}]*--text-display:\s*3rem/);
});
test("tokens: focus ring is 2px --focus at 2px offset, with a forced-colours path", () => {
  assert.match(CSS, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/);
  assert.match(CSS, /:focus-visible\s*\{[^}]*outline-offset:\s*2px/);
  assert.match(CSS, /forced-colors:\s*active/);
});
test("reduced motion: theme and durations collapse", () => {
  assert.match(CSS, /prefers-reduced-motion:\s*reduce/);
});

// ---- tailwind wiring and isolation --------------------------------------------------------------
test("css: the v3 Tailwind config is loaded through @config as the first statement", () => {
  const stripped = CSS.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  assert.ok(stripped.startsWith('@config "../../tailwind.v3.config.js";'), "v3.css must start with @config");
  assert.match(CSS, /@tailwind base;[\s\S]*@tailwind components;[\s\S]*@tailwind utilities;/);
});
test("css: no literal colours or font-family outside the token blocks", () => {
  const stripped = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  const outside = stripped.replace(/(:root|\[data-theme="(?:light|dark)"\])[^{]*\{[^}]*\}/g, "");
  assert.doesNotMatch(outside, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(outside, /oklch\(/);
});
const require = createRequire(import.meta.url);
const cfg = require("../../tailwind.v3.config.js");
test("tailwind.v3.config: content covers the v3 dirs only", () => {
  const joined = cfg.content.join("|");
  assert.match(joined, /v3/);
  assert.match(joined, /components\/home/);
  assert.match(joined, /lib\//);
  assert.doesNotMatch(joined, /components\/ui|components\/site|\(site\)|data\//);
  assert.ok(!cfg.content.includes("./app/**/*.{js,jsx}"), "app/** would pull in the old site");
});
test("tailwind.v3.config: dark mode follows data-theme", () => {
  assert.deepEqual(cfg.darkMode, ["selector", '[data-theme="dark"]']);
});
test("tailwind.v3.config: colours are roles only, no literals, no Console names", () => {
  const colors = cfg.theme.colors;
  for (const role of ["bg", "surface", "surface-hover", "border", "border-strong", "fg", "fg-muted", "fg-subtle", "accent", "accent-fg", "focus", "ok", "bad", "mark-tile"]) {
    assert.equal(colors[role], `var(--${role})`, role);
  }
  for (const gone of ["paper", "ink", "signal", "cool", "rule", "edge", "primary", "muted", "card", "popover", "destructive", "gray", "blue", "red"]) {
    assert.equal(colors[gone], undefined, `${gone} must not exist in v3`);
  }
  assert.doesNotMatch(JSON.stringify(cfg.theme), /#[0-9a-fA-F]{3,8}\b|rgb\(|oklch\(|hsl\(/);
});
