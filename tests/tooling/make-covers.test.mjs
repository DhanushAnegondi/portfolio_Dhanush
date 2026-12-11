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

test("coverBox: a 3120x2122 diagram into 1280x800 keeps the full width and the top 1950 rows", async () => {
  const { coverBox } = await mod();
  // 16:10 region at full width: 3120 * 800 / 1280 = 1950 rows
  assert.deepEqual(coverBox(3120, 2122), { left: 0, top: 0, width: 3120, height: 1950 });
});

test("coverBox: a diagram wider than 16:10 is kept whole (no crop, the cover pads it instead)", async () => {
  const { coverBox } = await mod();
  // 2680x1282: 2680 * 0.625 = 1675 rows wanted, only 1282 exist. 2000x1200: 1250 wanted, 1200 exist.
  assert.deepEqual(coverBox(2680, 1282), { left: 0, top: 0, width: 2680, height: 1282 });
  assert.deepEqual(coverBox(2000, 1200), { left: 0, top: 0, width: 2000, height: 1200 });
  // other ratios: 400x100 into 840x128 -> 400 * 128 / 840 = 60.9 -> 60 rows
  assert.deepEqual(coverBox(400, 100, 840, 128), { left: 0, top: 0, width: 400, height: 60 });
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

test("writeCover: a synthetic 3000x2000 image becomes 1280x800 webp anchored top (full width, top rows)", async () => {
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
    assert.deepEqual([info.width, info.height, info.format], [1280, 800, "webp"]);
    assert.ok(info.size < 80 * 1024, String(info.size));
    const { data } = await sharp(join(dir, "w", "cover.webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * 1280 + x) * 3, (y * 1280 + x) * 3 + 3)];
    const [r0, , b0] = px(10, 10);
    const [r1, , b1] = px(1270, 790);
    assert.ok(r0 > 200 && b0 < 60, `top-left should be red: ${px(10, 10)}`);
    assert.ok(r1 < 60 && b1 > 200, `bottom-right should be blue: ${px(1270, 790)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("writeCover: a wide 2000x1000 image is shown whole, centred, padded with its own corner colour", async () => {
  const { writeCover } = await mod();
  const dir = mkdtempSync(join(tmpdir(), "covers-"));
  try {
    mkdirSync(join(dir, "w"));
    // blue ground, a red band across the middle (rows 400..600)
    const band = await sharp({ create: { width: 2000, height: 200, channels: 3, background: { r: 255, g: 0, b: 0 } } }).png().toBuffer();
    await sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r: 0, g: 0, b: 255 } } })
      .composite([{ input: band, left: 0, top: 400 }])
      .png()
      .toFile(join(dir, "w", "in.png"));
    const info = await writeCover(join(dir, "w", "in.png"), join(dir, "w", "cover.webp"));
    assert.deepEqual([info.width, info.height], [1280, 800]);
    const { data } = await sharp(join(dir, "w", "cover.webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * 1280 + x) * 3, (y * 1280 + x) * 3 + 3)];
    // image is 1280x640 centred: rows 80..720. Row 5 is padding (blue), row 400 is the red band.
    assert.ok(px(640, 5)[2] > 200 && px(640, 5)[0] < 60, `padding should be blue: ${px(640, 5)}`);
    assert.ok(px(640, 400)[0] > 200 && px(640, 400)[2] < 60, `centre should be red: ${px(640, 400)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("coverBox: every real diagram keeps its full width at the default size", async () => {
  const { coverBox } = await mod();
  // natural sizes read from the PNGs: streaming 2680x1282, ride-lab 2800x2302, cdc 3120x2122, weatherwise 2000x1200
  for (const [w, h] of [[2680, 1282], [2800, 2302], [3120, 2122], [2000, 1200]]) {
    assert.equal(coverBox(w, h).width, w, `${w}x${h}`);
  }
});
