// Derives the metric overrides for the two local fallback faces in app/(v3)/v3.css (G2-F, DESIGN.md "Type").
//   node scripts/font-metrics.mjs [--base http://localhost:3100] [--write]
// Method (one per number, nothing guessed):
//   - ascent, descent, lineGap, unitsPerEm: read from the real font files' hhea, OS/2 and head tables. The
//     woff2 files are the ones the page itself loads (found through the resource timing list), fetched from
//     the lead's dev server. WOFF2 keeps head, hhea, OS/2 and name untransformed inside one brotli stream.
//   - size-adjust: width of the hero sentence (content/home.md) with the real face over the local fallback
//     face, canvas measureText at one size, real face loaded (document.fonts.load).
//   - override = metric / unitsPerEm / sizeAdjust, the formula Next uses for its own generated fallbacks.
// --write saves tests/design/font-fallback.metrics.json, the numbers the offline test compares v3.css to.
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

const FACES = [
  { key: "flex", real: "Google Sans Flex", fallback: "Google Sans Flex Fallback", local: ["Arial", "Helvetica", "Liberation Sans"], measureAgainst: "Arial" },
  { key: "code", real: "Google Sans Code", fallback: "Google Sans Code Fallback", local: ["Courier New", "Liberation Mono"], measureAgainst: "Courier New" },
];

async function main() {
  const argv = process.argv.slice(2);
  const base = (argv.includes("--base") ? argv[argv.indexOf("--base") + 1] : "http://localhost:3100").replace(/\/$/, "");
  const session = "g2f-metrics";
  const sample = heroSentence();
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
    const widths = run(`(async()=>{const s=${JSON.stringify(sample)};const out={};` +
      `for(const [real,fb] of ${JSON.stringify(FACES.map((f) => [f.real, f.measureAgainst]))}){` +
      `await document.fonts.load('400 100px "'+real+'"', s);await document.fonts.ready;` +
      `const c=document.createElement("canvas").getContext("2d");` +
      `c.font='400 100px "'+real+'"';const a=c.measureText(s).width;` +
      `c.font='400 100px "'+fb+'"';const b=c.measureText(s).width;` +
      `out[real]={real:a,fallback:b,loaded:document.fonts.check('400 100px "'+real+'"')}}return JSON.stringify(out)})()`);
    const result = { sample, faces: {} };
    for (const f of FACES) {
      const font = Object.entries(fonts).find(([n]) => n.startsWith(f.real))?.[1];
      if (!font) throw new Error(`no woff2 for ${f.real} among ${urls.join(", ")}`);
      const w = widths[f.real];
      if (!w.loaded) throw new Error(`${f.real} not loaded in the page`);
      const o = overrides(font, w.real / w.fallback);
      result.faces[f.key] = { family: f.fallback, local: f.local, measuredAgainst: f.measureAgainst, unitsPerEm: font.unitsPerEm, hhea: font.hhea, typo: font.typo, win: font.win, useTypoMetrics: font.useTypo, widthReal100px: w.real, widthFallback100px: w.fallback, ...o };
    }
    console.log(JSON.stringify(result, null, 2));
    if (argv.includes("--write")) {
      const slim = {};
      for (const [k, v] of Object.entries(result.faces)) slim[k] = { family: v.family, sizeAdjust: v.sizeAdjust, ascent: v.ascent, descent: v.descent, lineGap: v.lineGap };
      fs.writeFileSync(path.join(root, "tests", "design", "font-fallback.metrics.json"), JSON.stringify(slim, null, 2) + "\n");
      console.log("wrote tests/design/font-fallback.metrics.json");
    }
  } finally {
    try { ab(session, ["close"]); } catch { /* already closed */ }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
