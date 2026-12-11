// O1-D: card cover derivatives. The project card paints the first diagram into a box of fixed 16:10 aspect, full card
// width (about 420 px at 1024 and up, 310 at 390). The cover is 1280x800: 2x the widest slot at DPR 2, so never
// upscaled. Crop rule, decided by looking at the four diagrams (2.09, 1.22, 1.47 and 1.67 wide-to-tall): keep the full
// width and take the top 16:10 of it. Tall diagrams (ride-lab, cdc) show their top pipeline; diagrams wider than
// 16:10 (streaming platform, weatherwise) are kept whole and centred, padded with their own corner colour, so no node
// is cut off at the sides. The box has the same aspect, so the card can use object-cover without a second crop.
// Written as webp, light and dark, so the page never loads the 200-735 KB diagram PNGs for a card. Output sits beside
// each diagram: public/work/<slug>/cover.webp and cover-dark.webp, named by coverPath() in lib/home/content.js.
// Run after a diagram changes: node scripts/make-covers.mjs   (sharp ships with next; nothing to install)
import { createRequire } from "node:module";
import { statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getProjects, coverPath } from "../lib/home/content.js";

export const COVER_W = 1280;
export const COVER_H = 800;
const QUALITY = 80;
const LIMIT = 80 * 1024; // D31 allows 200 KB; the target is 80 KB

// Pure: the source region kept. Full width, top rows up to the output aspect; a source shorter than that keeps all rows.
export function coverBox(natW, natH, outW = COVER_W, outH = COVER_H) {
  return { left: 0, top: 0, width: natW, height: Math.min(natH, Math.floor((natW * outH) / outW)) };
}

// Pure: the {from, to} pairs for one project entry; only the first diagram is a cover.
export function coverFiles(project) {
  const first = (project.images || [])[0];
  if (!first) return [];
  const out = [{ from: first.src, to: coverPath(first.src) }];
  if (first.dark) out.push({ from: first.dark, to: coverPath(first.src, true) });
  return out;
}

// Impure: crop, fit, write. A region shorter than the output aspect is centred and padded with the diagram's own
// corner pixel. Returns sharp's output info plus the file size.
export async function writeCover(fromFile, toFile) {
  const sharp = createRequire(import.meta.url)("sharp");
  const { width, height } = await sharp(fromFile).metadata();
  const corner = await sharp(fromFile).extract({ left: 2, top: 2, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  const background = { r: corner[0], g: corner[1], b: corner[2] };
  const info = await sharp(fromFile)
    .extract(coverBox(width, height))
    .resize(COVER_W, COVER_H, { fit: "contain", position: "centre", background })
    .webp({ quality: QUALITY, effort: 6 })
    .toFile(toFile);
  return { ...info, size: statSync(toFile).size };
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  let bad = 0;
  for (const p of getProjects()) {
    for (const { from, to } of coverFiles(p)) {
      const info = await writeCover(join(root, "public", from), join(root, "public", to));
      const flag = info.size > LIMIT ? " OVER 80 KB" : "";
      if (info.size > LIMIT) bad++;
      console.log(`${to}  ${info.width}x${info.height}  ${info.size} bytes${flag}`);
    }
  }
  if (bad) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
