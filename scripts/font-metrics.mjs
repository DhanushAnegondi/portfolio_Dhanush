// Derives the metric overrides for the two local fallback faces in app/(v3)/v3.css (G2-F, G2-G, G2-H, DESIGN.md "Type").
//   node scripts/font-metrics.mjs [--base http://localhost:3100] [--write] [--css] [--table]
//   --css prints the @font-face blocks for app/(v3)/v3.css; --write saves tests/design/font-fallback.metrics.json;
//   --table prints, per band, the live fallback family's width over the real face's on the band's sample (needs the
//   generated block already in v3.css).
// Method (D71: display optional, a plain fallback, no glyph classes, no kerning scale):
//   - ascent, descent, lineGap, unitsPerEm: read from the real font files' hhea, OS/2 and head tables. The
//     woff2 files are the ones the page itself loads (found through the resource timing list), fetched from
//     the lead's dev server. WOFF2 keeps head, hhea, OS/2 and name untransformed inside one brotli stream.
//   - size-adjust, sans: one fallback face per weight band (100-450, 451-530, 531-1000), each fitted on a
//     representative multi-paragraph sample at its own weight, not on a few words (a 2-word sample over-fitted):
//       100-450 at 400: the hero title line and intro (read from the page) plus the summary of every
//         content/work/*.md and every bullet of content/experience.md.
//       451-530: every distinct h2 (24px, 520), h3 (17px, 500) and button or link label (500) on the page; the
//         headings dominate the sum, the labels (Ask, Email, Highlights) are a few characters each.
//       531-1000: the h1 name at 560, plus any h2 that renders at 531 or above.
//     Width = canvas measureText at 100px, summed per item at the item's own weight, the real face loaded at that
//     weight over a test face built from the same local() source the CSS uses. Real Flex grows with weight
//     (about 1.5% over Arial at 400, 6% at 560). Both Arial and Arial Bold are measured per band for the record; the face is fixed per band (the two
//     lighter bands over Arial, the heavy one over Arial Bold, because Chrome adds no bold to a local() regular face
//     whose descriptor range reaches 600).
//   - size-adjust, mono: width of the hero sentence at weight 400, one band.
//   - override = metric / unitsPerEm / sizeAdjust, the formula Next uses for its own generated fallbacks.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { ab } from "../lib/tooling/browser.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// The 63 known table tags of the WOFF2 table directory, by index.
const TAGS = ["cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca", "prep", "CFF ", "VORG", "EBDT", "EBLC", "gasp", "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS", "GSUB", "EBSC", "JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL", "SVG ", "sbix", "acnt", "avar", "bdat", "bloc", "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar", "gvar", "hsty", "just", "lcar", "mort", "morx", "opbd", "prop", "trak", "Zapf", "Silf", "Glat", "Gloc", "Feat", "Sill"];

// Pure: the tables head, hhea, OS/2 and name of a woff2 buffer, as { family, unitsPerEm, hhea, typo, win, useTypo }.
export function readWoff2(buf) {
  if (buf.toString("latin1", 0, 4) !== "wOF2") throw new Error("not a woff2 file");
  const numTables = buf.readUInt16BE(12);
  const compressed = buf.readUInt32BE(20);
  let p = 48;
  const base128 = () => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const b = buf[p++];
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw new Error("bad UIntBase128");
  };
  const dir = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[p++];
    const idx = flags & 0x3f;
    const ver = flags >> 6;
    let tag;
    if (idx === 63) { tag = buf.toString("latin1", p, p + 4); p += 4; } else tag = TAGS[idx];
    const orig = base128();
    const transformed = tag === "glyf" || tag === "loca" ? ver === 0 : ver !== 0;
    const length = transformed ? base128() : orig;
    dir.push({ tag, length });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(p, p + compressed));
  const tables = {};
  let off = 0;
  for (const t of dir) { tables[t.tag] = data.subarray(off, off + t.length); off += t.length; }
  const { head, hhea, name } = tables;
  const os2 = tables["OS/2"];
  return {
    family: familyName(name),
    unitsPerEm: head.readUInt16BE(18),
    hhea: { ascent: hhea.readInt16BE(4), descent: hhea.readInt16BE(6), lineGap: hhea.readInt16BE(8) },
    typo: { ascent: os2.readInt16BE(68), descent: os2.readInt16BE(70), lineGap: os2.readInt16BE(72) },
    win: { ascent: os2.readUInt16BE(74), descent: os2.readUInt16BE(76) },
    useTypo: (os2.readUInt16BE(62) & 0x80) !== 0,
  };
}

function familyName(name) {
  const count = name.readUInt16BE(2);
  const strings = name.readUInt16BE(4);
  for (const wanted of [1, 16]) {
    for (let i = 0; i < count; i++) {
      const r = 6 + i * 12;
      if (name.readUInt16BE(r + 6) !== wanted || name.readUInt16BE(r) !== 3) continue;
      const len = name.readUInt16BE(r + 8);
      const start = strings + name.readUInt16BE(r + 10);
      return Buffer.from(name.subarray(start, start + len)).swap16().toString("utf16le");
    }
  }
  return "";
}

const pct = (n) => Math.round(n * 10000) / 100; // 0.9052 -> 90.52
const heroSentence = () => {
  const md = fs.readFileSync(path.join(root, "content", "home.md"), "utf8");
  const m = md.match(/## Hero sentence\r?\n([^\r\n]+)/);
  if (!m) throw new Error("hero sentence not found in content/home.md");
  return m[1].trim();
};

// Pure: the override block for one face. metrics from readWoff2, sizeAdjust as a ratio.
export function overrides(font, sizeAdjust) {
  const m = font.useTypo ? font.typo : font.hhea;
  const u = font.unitsPerEm;
  return {
    sizeAdjust: pct(sizeAdjust),
    ascent: pct(Math.abs(m.ascent) / u / sizeAdjust),
    descent: pct(Math.abs(m.descent) / u / sizeAdjust),
    lineGap: pct(Math.abs(m.lineGap) / u / sizeAdjust),
  };
}

// Pure: weight band descriptors for the distinct weights in use. Band edges sit at the integer midpoint between
// neighbouring weights; the first band starts at 100 and the last ends at 1000, so every weight has a face.
export function bandRanges(weights) {
  const w = [...new Set(weights)].sort((a, b) => a - b);
  return w.map((x, i) => {
    const lo = i === 0 ? 100 : Math.floor((w[i - 1] + x) / 2) + 1;
    const hi = i === w.length - 1 ? 1000 : Math.floor((x + w[i + 1]) / 2);
    return { weight: x, range: `${lo} ${hi}` };
  });
}

const SANS_SRC = {
  regular: ["Arial", "Helvetica", "Liberation Sans"],
  // The heavy band falls back to regular Arial last (D71), after the Bold files.
  bold: ["Arial Bold", "Helvetica Bold", "Liberation Sans Bold", "Arial"],
};
const MONO_SRC = ["Courier New", "Liberation Mono"];
const BANDS = [
  { range: "100 450", face: "regular", test: (w) => w <= 450 },
  { range: "451 530", face: "regular", test: (w) => w > 450 && w <= 530 },
  { range: "531 1000", face: "bold", test: (w) => w > 530 },
];

// Pure: markdown inline marks off a line of content text.
export const plain = (t) => t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]+/g, "").replace(/\s+/g, " ").trim();

// Reads the 400-band text that is not on the page above the fold: work summaries and experience bullets.
function contentTexts() {
  const out = [];
  const dir = path.join(root, "content", "work");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".md")).sort()) {
    const m = fs.readFileSync(path.join(dir, f), "utf8").match(/^summary:\s*(.+)$/m);
    if (m) out.push(plain(m[1].replace(/^["']|["']$/g, "")));
  }
  for (const line of fs.readFileSync(path.join(root, "content", "experience.md"), "utf8").split(/\r?\n/)) {
    if (/^- /.test(line)) out.push(plain(line.slice(2)));
  }
  return out;
}

// In the page: the text and computed weight of the hero title and intro, and of every heading and control label
// at weight 451 or more. Distinct (text, weight) pairs only.
function pageItems() {
  const txt = (e) => e.textContent.replace(/\s+/g, " ").trim();
  const items = [];
  for (const sel of ["#top h1 + p", "#top [data-blur-reveal]"]) {
    const e = document.querySelector(sel);
    items.push({ text: txt(e), weight: parseFloat(getComputedStyle(e).fontWeight), body: true });
  }
  const seen = new Set();
  for (const e of document.querySelectorAll("h1,h2,h3,button,a[href^='mailto:'],[data-hero-ask]")) {
    const t = txt(e);
    const w = parseFloat(getComputedStyle(e).fontWeight);
    const k = t + "|" + w;
    if (!t || w <= 450 || seen.has(k)) continue;
    seen.add(k);
    items.push({ text: t, weight: w, tag: e.tagName });
  }
  return JSON.stringify(items);
}

// In the page: per band, the summed canvas widths at 100px of the real face and of a test face built from the same
// local() source the CSS uses, over the band's items, each at its own weight.
async function inPage({ bands, src }) {
  const c = document.createElement("canvas").getContext("2d");
  const out = [];
  let n = 0;
  const width = (fam, weight, t) => { c.font = weight + ' 100px "' + fam + '"'; return c.measureText(t).width; };
  for (const b of bands) {
    const cand = {};
    for (const [name, list] of Object.entries(src)) {
      const fam = "g2h-test-" + n++;
      const f = new FontFace(fam, list.map((x) => 'local("' + x + '")').join(","), { weight: b.range });
      await f.load();
      document.fonts.add(f);
      cand[name] = { fam, sum: 0 };
    }
    let real = 0;
    for (const it of b.items) {
      await document.fonts.load(it.weight + ' 100px "Google Sans Flex"', it.text);
      if (!document.fonts.check(it.weight + ' 100px "Google Sans Flex"', it.text)) throw new Error("Google Sans Flex not loaded at weight " + it.weight);
      real += width("Google Sans Flex", it.weight, it.text);
      for (const v of Object.values(cand)) v.sum += width(v.fam, it.weight, it.text);
    }
    out.push({ real, cand: Object.fromEntries(Object.entries(cand).map(([k, v]) => [k, v.sum])) });
  }
  return JSON.stringify(out);
}

// In the page: per band, the width of the sample set in the live fallback family over the real face's, each item at
// its own weight. The fallback family is whatever v3.css declares.
async function liveRatio({ bands, family }) {
  const c = document.createElement("canvas").getContext("2d");
  const width = (fam, weight, t) => { c.font = weight + ' 100px "' + fam + '"'; return c.measureText(t).width; };
  const out = [];
  for (const b of bands) {
    let real = 0;
    let fb = 0;
    const each = [];
    for (const it of b.items) {
      await document.fonts.load(it.weight + ' 100px "Google Sans Flex"', it.text);
      await document.fonts.load(it.weight + ' 100px "' + family + '"', it.text);
      const r = width("Google Sans Flex", it.weight, it.text);
      const f = width(family, it.weight, it.text);
      real += r;
      fb += f;
      each.push(f / r);
    }
    out.push({ real, fb, min: Math.min(...each), max: Math.max(...each) });
  }
  return JSON.stringify(out);
}

const cssNum = (n) => `${n}%`;
// Pure: the @font-face block of one band, as written into app/(v3)/v3.css. band: { weight?, local, sizeAdjust, ascent, descent, lineGap }.
export function faceCss(family, band) {
  const lines = [`  font-family: "${family}";`, `  src: ${band.local.map((x) => `local("${x}")`).join(", ")};`];
  if (band.weight) lines.push(`  font-weight: ${band.weight};`);
  lines.push(`  size-adjust: ${cssNum(band.sizeAdjust)};`, `  ascent-override: ${cssNum(band.ascent)};`, `  descent-override: ${cssNum(band.descent)};`, `  line-gap-override: ${cssNum(band.lineGap)};`);
  return `@font-face {\n${lines.join("\n")}\n}`;
}

async function main() {
  const argv = process.argv.slice(2);
  const base = (argv.includes("--base") ? argv[argv.indexOf("--base") + 1] : "http://localhost:3100").replace(/\/$/, "");
  const session = "g2h-metrics";
  const sentence = heroSentence();
  const run = (src) => { const d = ab(session, ["eval", "--stdin"], src); return typeof d.result === "string" ? JSON.parse(d.result) : d.result; };
  try {
    try { ab(session, ["open", `${base}/v3`]); } catch { ab(session, ["open", `${base}/v3`]); }
    ab(session, ["wait", "--load", "load"]);
    ab(session, ["wait", "800"]);
    const urls = run(`JSON.stringify(performance.getEntriesByType("resource").map(e=>e.name).filter(n=>/\\/_next\\/static\\/media\\/.*\\.woff2/.test(n)))`);
    const fonts = {};
    for (const u of urls) {
      const f = readWoff2(Buffer.from(await (await fetch(u)).arrayBuffer()));
      fonts[f.family] = f;
    }
    const fontOf = (real) => {
      const font = Object.entries(fonts).find(([n]) => n.startsWith(real))?.[1];
      if (!font) throw new Error(`no woff2 for ${real} among ${urls.join(", ")}`);
      return font;
    };

    // Samples per band: page items plus, for the body band, the content files at weight 400.
    const items = run(`(${pageItems.toString()})()`);
    const bands = BANDS.map((b) => ({ range: b.range, face: b.face, items: items.filter((i) => b.test(i.weight)) }));
    bands[0].items.push(...contentTexts().map((text) => ({ text, weight: 400 })));
    if (argv.includes("--table")) {
      const live = run(`(${liveRatio.toString()})(${JSON.stringify({ bands, family: "Google Sans Flex Fallback" })})`);
      console.log("band | items | chars | real 100px | fallback 100px | fallback / real | worst single item (min, max)");
      bands.forEach((b, i) => {
        const chars = b.items.reduce((a, x) => a + [...x.text].length, 0);
        console.log(`${b.range} | ${b.items.length} | ${chars} | ${live[i].real.toFixed(1)} | ${live[i].fb.toFixed(1)} | ${(live[i].fb / live[i].real * 100).toFixed(2)}% | ${(live[i].min * 100).toFixed(2)}%, ${(live[i].max * 100).toFixed(2)}%`);
      });
      return;
    }
    const measured = run(`(${inPage.toString()})(${JSON.stringify({ bands, src: SANS_SRC })})`);
    const flexFont = fontOf("Google Sans Flex");
    const flexBands = bands.map((b, i) => {
      const m = measured[i];
      const ratios = Object.fromEntries(Object.entries(m.cand).map(([k, v]) => [k, m.real / v]));
      const face = b.face; // D71: fixed per band; 100-450 and 451-530 over Arial, 531-1000 over Arial Bold
      return { weight: b.range, face, local: SANS_SRC[face], items: b.items.length, chars: b.items.reduce((a, x) => a + [...x.text].length, 0), ratios, ...overrides(flexFont, ratios[face]) };
    });

    // Mono: the hero sentence at 400, one band, as in G2-F.
    const mw = run(`(async()=>{const s=${JSON.stringify(sentence)};await document.fonts.load('400 100px "Google Sans Code"',s);await document.fonts.ready;` +
      `const c=document.createElement("canvas").getContext("2d");c.font='400 100px "Google Sans Code"';const a=c.measureText(s).width;` +
      `c.font='400 100px "Courier New"';const b=c.measureText(s).width;` +
      `return JSON.stringify({real:a,fallback:b,loaded:document.fonts.check('400 100px "Google Sans Code"')})})()`);
    if (!mw.loaded) throw new Error("Google Sans Code not loaded in the page");
    const codeFont = fontOf("Google Sans Code");
    const result = {
      flex: { family: "Google Sans Flex Fallback", unitsPerEm: flexFont.unitsPerEm, hhea: flexFont.hhea, typo: flexFont.typo, useTypoMetrics: flexFont.useTypo, bands: flexBands },
      code: { family: "Google Sans Code Fallback", unitsPerEm: codeFont.unitsPerEm, hhea: codeFont.hhea, typo: codeFont.typo, useTypoMetrics: codeFont.useTypo, bands: [{ weight: null, face: "regular", local: MONO_SRC, ...overrides(codeFont, mw.real / mw.fallback) }] },
    };
    if (argv.includes("--css")) {
      console.log([...result.flex.bands.map((b) => faceCss(result.flex.family, b)), ...result.code.bands.map((b) => faceCss(result.code.family, b))].join("\n\n"));
      return;
    }
    console.log(JSON.stringify(result, null, 2));
    if (argv.includes("--write")) {
      const slim = {};
      for (const [k, v] of Object.entries(result)) {
        slim[k] = { family: v.family, bands: v.bands.map((b) => ({ weight: b.weight, face: b.face, sizeAdjust: b.sizeAdjust, ascent: b.ascent, descent: b.descent, lineGap: b.lineGap })) };
      }
      fs.writeFileSync(path.join(root, "tests", "design", "font-fallback.metrics.json"), JSON.stringify(slim, null, 2) + "\n");
      console.log("wrote tests/design/font-fallback.metrics.json");
    }
  } finally {
    try { ab(session, ["close"]); } catch { /* already closed */ }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
