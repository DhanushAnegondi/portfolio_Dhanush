// W12: source of the Experience Copilot architecture diagram (light and dark PNG), drawn as SVG and rasterised with sharp.
// Nodes and names are the ones kb/projects/rag-learning.md states: documents ingested with provenance markers into
// Chroma; a LangGraph state machine (acyclic) of question, retrieve, grade, decide; enough relevant chunks go to
// generate, too few go to a query rewrite first; generate carries the persona, length and tone controls. No numbers.
// Output: public/work/experience-copilot/architecture.png and architecture-dark.png (2560x1600), then run
// node scripts/make-covers.mjs for the 1280x800 webp covers.   Run: node scripts/make-experience-copilot-diagram.mjs
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const T = {
  light: { bg: "#fbfcfe", grid: "#e9edf3", tile: "#ffffff", tileEdge: "#d9dee7", ink: "#1b2230", sub: "#6a7385", line: "#1f6fe0", dash: "#5b6475", box: "#f4f8fe", boxEdge: "#8fbdf3", boxInk: "#1f6fe0" },
  dark: { bg: "#0d1117", grid: "#171d27", tile: "#ffffff", tileEdge: "#2a3342", ink: "#eef2f8", sub: "#98a2b5", line: "#5aa0ff", dash: "#98a2b5", box: "#101a2b", boxEdge: "#2d5a96", boxInk: "#7db4ff" },
};
const SANS = "Segoe UI, Helvetica, Arial, sans-serif";
const MONO = "Consolas, Menlo, monospace";
const TILE_INK = "#1b2230";

// 48px glyphs inside a 96px tile, stroke only, centred on (0,0).
const G = {
  docs: '<path d="M-14 -20h20l10 10v30h-30z M6 -20v10h10 M-8 0h16 M-8 8h16"/>',
  ingest: '<path d="M-20 -6h22 M-6 -18l12 12-12 12 M12 -18v24h8"/>',
  db: '<ellipse cx="0" cy="-14" rx="16" ry="6"/><path d="M-16 -14v26c0 3.5 7 6 16 6s16-2.5 16-6v-26 M-16 -1c0 3.5 7 6 16 6s16-2.5 16-6"/>',
  q: '<circle cx="0" cy="0" r="18"/><path d="M-6 -6c0-8 12-8 12 0c0 5-6 5-6 11 M0 14v.1"/>',
  search: '<circle cx="-4" cy="-4" r="14"/><path d="M6 6l14 14"/>',
  grade: '<path d="M-18 -14h18 M-18 0h18 M-18 14h18 M6 -14l5 5 9-10 M6 0l5 5 9-10"/><path d="M6 14h14"/>',
  decide: '<path d="M-20 0h14 M-6 0l14-14h12 M-6 0l14 14h12 M16 -18l4 4-4 4 M16 10l4 4-4 4"/>',
  rewrite: '<path d="M-18 -12h26 M-18 0h16 M-18 12h12 M4 14l4-12 18-18 8 8-18 18z" transform="scale(.8)"/>',
  gen: '<path d="M-18 -16h36v26h-18l-10 10v-10h-8z M-10 -6h20 M-10 2h12"/>',
};

function tile(x, y, glyph, label, sub, t) {
  return `<g transform="translate(${x} ${y})">
    <rect x="-48" y="-48" width="96" height="96" rx="20" fill="${t.tile}" stroke="${t.tileEdge}" stroke-width="2"/>
    <g fill="none" stroke="${TILE_INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
    <text y="78" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="24" fill="${t.ink}">${label}</text>
    <text y="102" text-anchor="middle" font-family="${MONO}" font-size="18" fill="${t.sub}">${sub}</text></g>`;
}
function arrow(d, t, dash = false) {
  return `<path d="${d}" fill="none" stroke="${dash ? t.dash : t.line}" stroke-width="3" ${dash ? 'stroke-dasharray="8 7"' : ""} marker-end="url(#a${dash ? "d" : "l"})"/>`;
}
function label(x, y, s, t, anchor = "middle") {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${MONO}" font-size="19" fill="${t.line}">${s}</text>`;
}

export function svg(mode) {
  const t = T[mode];
  const R1 = 140, R2 = 440, R3 = 655;
  const xs = { docs: 110, ingest: 340, db: 570, q: 110, ret: 340, grade: 570, decide: 800, gen: 1080, rw: 800 };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
  <defs>
    <pattern id="g" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="${t.grid}" stroke-width="1"/></pattern>
    <marker id="al" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto"><path d="M0 0L10 5L0 10z" fill="${t.line}"/></marker>
    <marker id="ad" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto"><path d="M0 0L10 5L0 10z" fill="${t.dash}"/></marker>
  </defs>
  <rect width="1280" height="800" fill="${t.bg}"/><rect width="1280" height="800" fill="url(#g)"/>
  <rect x="40" y="290" width="1200" height="500" rx="24" fill="${t.box}" fill-opacity="0.55" stroke="${t.boxEdge}" stroke-width="2"/>
  <text x="1212" y="332" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="22" fill="${t.boxInk}">LangGraph state machine</text>
  <text x="1212" y="358" text-anchor="end" font-family="${MONO}" font-size="17" fill="${t.sub}">acyclic by design, so it always terminates</text>
  ${tile(xs.docs, R1, G.docs, "Your documents", "personal corpus", t)}
  ${tile(xs.ingest, R1, G.ingest, "Ingest", "provenance markers", t)}
  ${tile(xs.db, R1, G.db, "Chroma", "vector store", t)}
  ${arrow(`M${xs.docs + 52} ${R1}H${xs.ingest - 54}`, t)}
  ${arrow(`M${xs.ingest + 52} ${R1}H${xs.db - 54}`, t)}
  ${arrow(`M${xs.db} ${R1 + 112}V${R2 - 110}H${xs.ret}V${R2 - 54}`, t, true)}
  ${label((xs.db + xs.ret) / 2, R2 - 120, "chunks", t)}
  ${tile(xs.q, R2, G.q, "Question", "about the person", t)}
  ${tile(xs.ret, R2, G.search, "Retrieve", "from Chroma", t)}
  ${tile(xs.grade, R2, G.grade, "Grade", "relevance per chunk", t)}
  ${tile(xs.decide, R2, G.decide, "Decide", "enough relevant?", t)}
  ${tile(xs.gen, R2, G.gen, "Generate", "length + tone", t)}
  ${tile(xs.rw, R3, G.rewrite, "Rewrite query", "weak retrieval", t)}
  ${arrow(`M${xs.q + 52} ${R2}H${xs.ret - 54}`, t)}
  ${arrow(`M${xs.ret + 52} ${R2}H${xs.grade - 54}`, t)}
  ${arrow(`M${xs.grade + 52} ${R2}H${xs.decide - 54}`, t)}
  ${arrow(`M${xs.decide + 52} ${R2}H${xs.gen - 54}`, t)}
  ${label((xs.decide + xs.gen) / 2, R2 - 14, "yes", t)}
  ${arrow(`M${xs.decide} ${R2 + 112}V${R3 - 54}`, t)}
  ${label(xs.decide + 14, (R2 + R3) / 2 + 52, "too few", t, "start")}
  ${arrow(`M${xs.rw + 52} ${R3}H${xs.gen}V${R2 + 114}`, t)}
  ${label((xs.rw + xs.gen) / 2 + 20, R3 - 14, "then generate", t)}
</svg>`;
}

async function main() {
  const sharp = createRequire(import.meta.url)("sharp");
  const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "work", "experience-copilot");
  mkdirSync(out, { recursive: true });
  for (const [mode, name] of [["light", "architecture.png"], ["dark", "architecture-dark.png"]]) {
    await sharp(Buffer.from(svg(mode)), { density: 96 }).resize(2560, 1600).png({ compressionLevel: 9, palette: true }).toFile(join(out, name));
    console.log(`public/work/experience-copilot/${name}`);
  }
}
if (process.argv[1] && import.meta.url === new URL(`file:///${process.argv[1].replace(/\\/g, "/")}`).href) await main();
