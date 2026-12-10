// V27-D: getProjects exposes the card-size cover derivatives (V25-02). Expected values are hand-derived literals:
// the four projects with diagrams have cover.webp, and cover-dark.webp where the work file lists a dark diagram.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const home = () => import("../../lib/home/content.js");
const sharp = createRequire(import.meta.url)("sharp");

test("getProjects: cover paths are card-size webp beside the diagrams, null without a diagram", async () => {
  const p = Object.fromEntries((await home()).getProjects().map((x) => [x.slug, x]));
  assert.equal(p["streaming-platform"].cover, "/work/streaming-platform/cover.webp");
  assert.equal(p["streaming-platform"].coverDark, "/work/streaming-platform/cover-dark.webp");
  assert.equal(p["ride-lab"].cover, "/work/ride-lab/cover.webp");
  assert.equal(p["ride-lab"].coverDark, "/work/ride-lab/cover-dark.webp");
  assert.equal(p["pipeline-patterns-cdc"].cover, "/work/pipeline-patterns-cdc/cover.webp");
  assert.equal(p["weatherwise"].coverDark, "/work/weatherwise/cover-dark.webp");
  assert.equal(p["f1-prediction-pipeline"].cover, null);
  assert.equal(p["f1-prediction-pipeline"].coverDark, null);
  assert.equal(p["minilake"].cover, null);
});

test("getProjects: image and images still name the full diagrams (the README sheet and diagram readers)", async () => {
  const p = Object.fromEntries((await home()).getProjects().map((x) => [x.slug, x]));
  assert.equal(p["ride-lab"].image, "/work/ride-lab/architecture.png");
  assert.equal(p["ride-lab"].images.length, 2);
});

test("covers: each file exists, is 960x256 (full width for the narrowest 240x64 slot, 3.75:1) and is under 40 KB (D31 is 200 KB; the target is 40)", async () => {
  const list = (await home()).getProjects().flatMap((x) => [x.cover, x.coverDark]).filter(Boolean);
  assert.equal(list.length, 8);
  for (const c of list) {
    const f = join(ROOT, "public", c);
    assert.ok(existsSync(f), c);
    assert.ok(statSync(f).size < 40 * 1024, `${c} is ${statSync(f).size} bytes`);
    const m = await sharp(f).metadata();
    assert.deepEqual([m.format, m.width, m.height], ["webp", 960, 256], c);
  }
});
