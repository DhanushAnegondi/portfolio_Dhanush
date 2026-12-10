// V27-D, V27-D2 (V25-02): card-size cover derivatives. The project card paints the first diagram into a slot 64 high
// that is 240 wide at a 320 phone, 310 at 390, 420 from 1024 up, with object-cover object-top-left: the diagram's
// full width, top rows. The cover is the full-width top region at 960x256 (3.75:1, the narrowest slot), so every
// slot shows the same region the PNG showed and wider slots only trim the bottom. 960 px is 3x the 310 slot at
// 390 and 2x the 420 slot, so it is never upscaled at DPR 3 on phones or DPR 2 on desktop. Written as webp, light
// and dark, so the page never loads the 200-735 KB diagram PNGs for a card. Output sits beside each diagram:
// public/work/<slug>/cover.webp and cover-dark.webp, named by coverPath() in lib/home/content.js.
// Run after a diagram changes: node scripts/make-covers.mjs   (sharp ships with next; nothing to install)
import { createRequire } from "node:module";
import { statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getProjects, coverPath } from "../lib/home/content.js";

export const COVER_W = 960;
export const COVER_H = 256;
const QUALITY = 80;
const LIMIT = 40 * 1024; // D31 allows 200 KB; the target is 40 KB

// Pure: the source region object-cover object-left-top shows. scale = max(w/W, h/H); the region is
// (w/scale) by (h/scale) from the top left, clamped to the source.
export function coverBox(natW, natH, outW = COVER_W, outH = COVER_H) {
  const scale = Math.max(outW / natW, outH / natH);
  return { left: 0, top: 0, width: Math.min(natW, Math.floor(outW / scale)), height: Math.min(natH, Math.floor(outH / scale)) };
}

// Pure: the {from, to} pairs for one project entry; only the first diagram is a cover.
export function coverFiles(project) {
  const first = (project.images || [])[0];
  if (!first) return [];
  const out = [{ from: first.src, to: coverPath(first.src) }];
  if (first.dark) out.push({ from: first.dark, to: coverPath(first.src, true) });
  return out;
}

// Impure: crop, resize, write. Returns sharp's output info plus the file size.
export async function writeCover(fromFile, toFile) {
  const sharp = createRequire(import.meta.url)("sharp");
  const { width, height } = await sharp(fromFile).metadata();
  const info = await sharp(fromFile)
    .extract(coverBox(width, height))
    .resize(COVER_W, COVER_H)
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
      const flag = info.size > LIMIT ? " OVER 40 KB" : "";
      if (info.size > LIMIT) bad++;
      console.log(`${to}  ${info.width}x${info.height}  ${info.size} bytes${flag}`);
    }
  }
  if (bad) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
