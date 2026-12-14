// V27-D: getProjects exposes the card-size cover derivatives (V25-02). Expected values are hand-derived literals:
// the four projects with diagrams have cover.webp, and cover-dark.webp where the work file lists a dark diagram.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync, readFileSync } from "node:fs";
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
  assert.equal(p["experience-copilot"].cover, "/work/experience-copilot/cover.webp", "W12: the AI card has a diagram cover, not the monogram");
  assert.equal(p["experience-copilot"].coverDark, "/work/experience-copilot/cover-dark.webp");
});

test("getProjects: image and images still name the full diagrams (the README sheet and diagram readers)", async () => {
  const p = Object.fromEntries((await home()).getProjects().map((x) => [x.slug, x]));
  assert.equal(p["ride-lab"].image, "/work/ride-lab/architecture.png");
  assert.equal(p["ride-lab"].images.length, 2);
});

test("covers: each file exists, is 1280x800 (16:10, 2x the widest card slot at DPR 2) and is under 80 KB (D31 is 200 KB; the target is 80)", async () => {
  const list = (await home()).getProjects().flatMap((x) => [x.cover, x.coverDark]).filter(Boolean);
  assert.equal(list.length, 10);
  for (const c of list) {
    const f = join(ROOT, "public", c);
    assert.ok(existsSync(f), c);
    assert.ok(statSync(f).size < 80 * 1024, `${c} is ${statSync(f).size} bytes`);
    const m = await sharp(f).metadata();
    assert.deepEqual([m.format, m.width, m.height], ["webp", 1280, 800], c);
  }
});

test("W12 layout: an odd card count makes the first card span both columns (no orphan on the last row)", async () => {
  const n = (await home()).getProjects().length;
  const src = readFileSync(join(ROOT, "components/home/sections/Projects.js"), "utf8");
  assert.equal(n % 2, 1, "seven cards: the case the rule exists for");
  assert.match(src, /length % 2 === 1/, "featured only when the count is odd");
  assert.match(src, /md:col-span-2/, "the featured card spans the two columns");
  const card = readFileSync(join(ROOT, "components/home/ProjectCard.js"), "utf8");
  assert.match(card, /featured/, "the card has a wide layout");
});
