// V27-D: the pure parts of scripts/make-covers.mjs and one real run on a synthetic image. Expected values are
// hand-derived: cover is object-cover object-left-top, so the source region is as wide as the scale allows and
// anchored at the top left.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const sharp = createRequire(import.meta.url)("sharp");
sharp.cache(false); // Windows: a cached file handle blocks rmSync of the temp dir
const mod = () => import("../../scripts/make-covers.mjs");

test("coverBox: a 3120x2122 diagram into 960x256 keeps the full width and the top 832 rows", async () => {
  const { coverBox } = await mod();
  // scale = max(960/3120, 256/2122) = 0.30769; rows = 256 / 0.30769 = 832
  assert.deepEqual(coverBox(3120, 2122), { left: 0, top: 0, width: 3120, height: 832 });
});

test("coverBox: a tall slot ratio crops the sides instead (height limits the scale)", async () => {
  const { coverBox } = await mod();
  // 400x100 into 840x128 (aspect 6.56): scale = max(2.1, 1.28) = 2.1 -> 400 wide, 60.9 -> 60 rows
  assert.deepEqual(coverBox(400, 100, 840, 128), { left: 0, top: 0, width: 400, height: 60 });
  // 1000x100 into 100x100: scale = max(0.1, 1) = 1 -> 100 wide, 100 rows
  assert.deepEqual(coverBox(1000, 100, 100, 100), { left: 0, top: 0, width: 100, height: 100 });
});

test("coverFiles: light next to the diagram, dark as cover-dark, none without an image", async () => {
  const { coverFiles } = await mod();
  assert.deepEqual(coverFiles({ images: [{ src: "/work/a/x.png", dark: "/work/a/x-dark.png" }, { src: "/work/a/y.png", dark: null }] }), [
    { from: "/work/a/x.png", to: "/work/a/cover.webp" },
    { from: "/work/a/x-dark.png", to: "/work/a/cover-dark.webp" },
  ]);
  assert.deepEqual(coverFiles({ images: [{ src: "/work/b/p.png", dark: null }] }), [{ from: "/work/b/p.png", to: "/work/b/cover.webp" }]);
  assert.deepEqual(coverFiles({ images: [] }), []);
});

test("writeCover: a synthetic 3000x2000 image becomes 960x256 webp anchored top-left (full width, top rows)", async () => {
  const { writeCover } = await mod();
  const dir = mkdtempSync(join(tmpdir(), "covers-"));
  try {
    mkdirSync(join(dir, "w"));
    // blue everywhere, a red 600x100 block at the top left
    const red = await sharp({ create: { width: 600, height: 100, channels: 3, background: { r: 255, g: 0, b: 0 } } }).png().toBuffer();
    await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 0, g: 0, b: 255 } } })
      .composite([{ input: red, left: 0, top: 0 }])
      .png()
      .toFile(join(dir, "w", "in.png"));
    const info = await writeCover(join(dir, "w", "in.png"), join(dir, "w", "cover.webp"));
    assert.ok(existsSync(join(dir, "w", "cover.webp")));
    assert.deepEqual([info.width, info.height, info.format], [960, 256, "webp"]);
    assert.ok(info.size < 40 * 1024, String(info.size));
    const { data } = await sharp(join(dir, "w", "cover.webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * 960 + x) * 3, (y * 960 + x) * 3 + 3)];
    const [r0, , b0] = px(10, 10);
    const [r1, , b1] = px(900, 250);
    assert.ok(r0 > 200 && b0 < 60, `top-left should be red: ${px(10, 10)}`);
    assert.ok(r1 < 60 && b1 > 200, `bottom-right should be blue: ${px(900, 250)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("coverBox: every real diagram keeps its full width at the default size (cover ratio 3.75 covers the 240x64 slot at 320)", async () => {
  const { coverBox } = await mod();
  // natural sizes read from the PNGs: streaming 2680x1282, ride-lab 2800x2302 and 2520x1575, cdc 3120x2122, weatherwise 2000x1200
  for (const [w, h] of [[2680, 1282], [2800, 2302], [3120, 2122], [2000, 1200]]) {
    assert.equal(coverBox(w, h).width, w, `${w}x${h}`);
  }
});
