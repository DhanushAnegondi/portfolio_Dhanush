// WCAG 2.x contrast for the v3 tokens (V6b). Pure: no DOM, no I/O.
// parseColor reads hex (#rgb, #rrggbb) and oklch(); both give 8-bit sRGB [r, g, b], the values a
// browser paints. oklch is converted with Bjorn Ottosson's Oklab matrices; a colour outside sRGB
// clips per channel, as results/V3/contrast.mjs did when it made the DESIGN.md hex.

const clamp01 = (x) => Math.min(1, Math.max(0, x));

function oklchToLinear(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const encode = (v) => {
  const x = clamp01(v);
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
};

/** oklch to 8-bit sRGB. L is 0..1, C >= 0, h in degrees. Out-of-gamut channels clip per channel,
 * the method DESIGN.md's own hex values were made with (results/V3/contrast.mjs). */
export function oklchToRgb255(L, C, h) {
  return oklchToLinear(L, C, h).map((v) => Math.round(encode(v) * 255));
}

const num = (s) => {
  const t = s.trim();
  return t.endsWith("%") ? parseFloat(t) / 100 : parseFloat(t);
};

/** "#rgb", "#rrggbb" or "oklch(L C H [/ alpha])" to [r, g, b] 0..255. Alpha is ignored. */
export function parseColor(input) {
  const s = String(input).trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) {
    const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
  m = /^oklch\(\s*([^\s/)]+)\s+([^\s/)]+)\s+([^\s/)]+)\s*(?:\/\s*[^)]+)?\)$/i.exec(s);
  if (m) {
    const L = num(m[1]);
    const C = m[2].endsWith("%") ? num(m[2]) * 0.4 : num(m[2]); // 100% chroma is 0.4 in CSS
    const h = parseFloat(m[3].replace(/deg$/i, ""));
    if ([L, C, h].some(Number.isNaN)) throw new Error(`bad oklch: ${s}`);
    return oklchToRgb255(L, C, h);
  }
  throw new Error(`unsupported colour: ${s}`);
}

/** WCAG relative luminance of an 8-bit sRGB triple. */
export function relativeLuminance([r, g, b]) {
  const f = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG contrast ratio, 1 to 21, order of arguments does not matter. */
export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
