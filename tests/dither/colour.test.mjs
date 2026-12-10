// V11: colour resolver through an injected probe, relative luminance, polarity (DESIGN.md Form B, Colour).
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveColour, relativeLuminance, polarity, resolvePalette, paletteSources, paintRGBA } from "../../lib/dither/colour.js";
import { PAPER, INK, DARK, LIGHT } from "../../lib/dither/form-b.js";

// Fake probe standing in for the 1x1 canvas round trip. Values are the CSS Color 4 sRGB results.
const TABLE = {
  rebeccapurple: [102, 51, 153],
  "#ff8000": [255, 128, 0],
  "#f80": [255, 136, 0],
  "rgb(10 20 30)": [10, 20, 30],
  "oklch(0.5 0 0)": [99, 99, 99],
  "oklch(1 0 0)": [255, 255, 255],
  "oklch(0 0 0)": [0, 0, 0],
  CanvasText: [0, 0, 0],
  Canvas: [255, 255, 255],
};
const mkProbe = () => { const calls = []; const p = (s) => { calls.push(s); return TABLE[s] ?? null; }; p.calls = calls; return p; };

test("named, hex, rgb() and oklch strings resolve to sRGB through the probe", () => {
  const probe = mkProbe();
  assert.deepEqual(resolveColour("rebeccapurple", probe), { r: 102, g: 51, b: 153 });
  assert.deepEqual(resolveColour("#ff8000", probe), { r: 255, g: 128, b: 0 });
  assert.deepEqual(resolveColour("#f80", probe), { r: 255, g: 136, b: 0 });
  assert.deepEqual(resolveColour("rgb(10 20 30)", probe), { r: 10, g: 20, b: 30 });
  assert.deepEqual(resolveColour("oklch(0.5 0 0)", probe), { r: 99, g: 99, b: 99 });
});

test("the probe is the only source of truth: the same string is handed over trimmed, and results are 0-255 integers", () => {
  const probe = mkProbe();
  assert.deepEqual(resolveColour("  oklch(1 0 0) \n", probe), { r: 255, g: 255, b: 255 });
  assert.deepEqual(probe.calls, ["oklch(1 0 0)"]);
  const frac = () => [12.4, 255.6, -3, 255];
  assert.deepEqual(resolveColour("x", frac), { r: 12, g: 255, b: 0 });
  assert.deepEqual(resolveColour("x", () => new Uint8ClampedArray([1, 2, 3, 255, 9, 9])), { r: 1, g: 2, b: 3 }, "ImageData slice accepted");
});

test("unresolvable input is loud: empty string, probe returning null, short result", () => {
  assert.throws(() => resolveColour("", mkProbe()), /colour/i);
  assert.throws(() => resolveColour("   ", mkProbe()), /colour/i);
  assert.throws(() => resolveColour("not-a-colour", mkProbe()), /not-a-colour/);
  assert.throws(() => resolveColour("x", () => [1, 2]), /colour/i);
  assert.throws(() => resolveColour(undefined, mkProbe()), /colour/i);
});

test("relative luminance (WCAG): black 0, white 1, mid gray 0.2159, pure red 0.2126", () => {
  assert.equal(relativeLuminance({ r: 0, g: 0, b: 0 }), 0);
  assert.ok(Math.abs(relativeLuminance({ r: 255, g: 255, b: 255 }) - 1) < 1e-12);
  assert.ok(Math.abs(relativeLuminance({ r: 128, g: 128, b: 128 }) - 0.2159) < 0.0005);
  assert.ok(Math.abs(relativeLuminance({ r: 255, g: 0, b: 0 }) - 0.2126) < 1e-4);
});

test("polarity: dark is the lower luminance of ink and paper", () => {
  const near_black = { r: 11, g: 13, b: 16 }, near_white = { r: 244, g: 245, b: 247 };
  const light = polarity(near_black, near_white); // light theme: ink = --fg is dark
  assert.deepEqual(light.dark, near_black);
  assert.deepEqual(light.light, near_white);
  const dark = polarity(near_white, near_black); // dark theme: ink = --fg is light, paper = --bg is dark
  assert.deepEqual(dark.dark, near_black);
  assert.deepEqual(dark.light, near_white);
  const tie = polarity({ r: 5, g: 5, b: 5 }, { r: 5, g: 5, b: 5 });
  assert.deepEqual(tie.dark, { r: 5, g: 5, b: 5 });
});

test("palette: light theme bore = fg, eyes = bg; dark theme bore = bg, eyes = fg; forced colours keep the bore dark", () => {
  const probe = (s) => ({ "#111111": [17, 17, 17], "#eeeeee": [238, 238, 238], CanvasText: [0, 0, 0], Canvas: [255, 255, 255] })[s];
  const lightTheme = resolvePalette({ fg: "#111111", bg: "#eeeeee" }, probe);
  assert.deepEqual(lightTheme.colours[INK], { r: 17, g: 17, b: 17 });
  assert.deepEqual(lightTheme.colours[PAPER], { r: 238, g: 238, b: 238 });
  assert.deepEqual(lightTheme.colours[DARK], { r: 17, g: 17, b: 17 }, "light theme bore = --fg");
  assert.deepEqual(lightTheme.colours[LIGHT], { r: 238, g: 238, b: 238 }, "light theme eye whites = --bg");
  const darkTheme = resolvePalette({ fg: "#eeeeee", bg: "#111111" }, probe);
  assert.deepEqual(darkTheme.colours[INK], { r: 238, g: 238, b: 238 });
  assert.deepEqual(darkTheme.colours[DARK], { r: 17, g: 17, b: 17 }, "dark theme bore = --bg");
  assert.deepEqual(darkTheme.colours[LIGHT], { r: 238, g: 238, b: 238 }, "dark theme eye whites = --fg");
  const forced = resolvePalette({ fg: "CanvasText", bg: "Canvas" }, probe);
  assert.deepEqual(forced.colours[DARK], { r: 0, g: 0, b: 0 });
});

test("palette sources: forced colours use CanvasText and Canvas, else the two token strings", () => {
  const read = (n) => ({ "--fg": " oklch(0.2 0 0) ", "--bg": "oklch(0.98 0 0)" })[n];
  assert.deepEqual(paletteSources(false, read), { fg: " oklch(0.2 0 0) ", bg: "oklch(0.98 0 0)" });
  assert.deepEqual(paletteSources(true, read), { fg: "CanvasText", bg: "Canvas" });
});

test("paintRGBA writes opaque RGBA bytes per code", () => {
  const probe = (s) => ({ a: [10, 20, 30], b: [200, 210, 220] })[s];
  const pal = resolvePalette({ fg: "a", bg: "b" }, probe);
  const frame = new Uint8Array(4096); frame[0] = PAPER; frame[1] = INK; frame[2] = DARK; frame[3] = LIGHT;
  const out = new Uint8ClampedArray(4096 * 4);
  paintRGBA(frame, pal, out);
  assert.deepEqual([...out.slice(0, 16)], [200, 210, 220, 255, 10, 20, 30, 255, 10, 20, 30, 255, 200, 210, 220, 255]);
});
