// Colour resolution through an injected probe, and the polarity rule (DESIGN.md Character, Colour).
// probe(css) -> [r, g, b, ...] in 0-255 (in the browser: set a 1x1 canvas fillStyle, fillRect, getImageData),
// or null when the string does not parse.
import { N, PAPER, INK, DARK, LIGHT } from "./codes.js";

export function resolveColour(css, probe) {
  const s = typeof css === "string" ? css.trim() : "";
  if (!s) throw new Error("colour: empty value");
  const v = probe(s);
  if (!v || v.length < 3) throw new Error(`colour: cannot resolve "${s}"`);
  const ch = (n) => Math.min(255, Math.max(0, Math.round(n)));
  return { r: ch(v[0]), g: ch(v[1]), b: ch(v[2]) };
}

// WCAG relative luminance of an sRGB colour.
export function relativeLuminance({ r, g, b }) {
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// dark = the lower luminance, light = the higher; on a tie ink is dark.
export function polarity(ink, paper) {
  return relativeLuminance(ink) <= relativeLuminance(paper) ? { dark: ink, light: paper } : { dark: paper, light: ink };
}

// Forced colours use CanvasText and Canvas; otherwise the two token strings read from computed style.
export function paletteSources(forced, read) {
  return forced ? { fg: "CanvasText", bg: "Canvas" } : { fg: read("--fg"), bg: read("--bg") };
}

// colours[code] for PAPER, INK, DARK, LIGHT; bytes is the same as 16 RGBA bytes.
export function resolvePalette({ fg, bg }, probe) {
  const ink = resolveColour(fg, probe), paper = resolveColour(bg, probe);
  const { dark, light } = polarity(ink, paper);
  const colours = [];
  colours[PAPER] = paper; colours[INK] = ink; colours[DARK] = dark; colours[LIGHT] = light;
  const bytes = new Uint8ClampedArray(16);
  colours.forEach((c, i) => { bytes[i * 4] = c.r; bytes[i * 4 + 1] = c.g; bytes[i * 4 + 2] = c.b; bytes[i * 4 + 3] = 255; });
  return { ink, paper, dark, light, colours, bytes };
}

// frame -> RGBA bytes for putImageData.
export function paintRGBA(frame, palette, out) {
  const b = palette.bytes;
  for (let i = 0, o = 0; i < N * N; i++, o += 4) {
    const c = frame[i] * 4;
    out[o] = b[c]; out[o + 1] = b[c + 1]; out[o + 2] = b[c + 2]; out[o + 3] = b[c + 3];
  }
  return out;
}
