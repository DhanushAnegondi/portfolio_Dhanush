// V7c: committed tree JSON. Each of the six D53 slugs has a file, with the stated shape and no blocked name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { scanTreeJson } from "../../lib/trees/scan.js";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "content", "trees");
const SLUGS = ["streaming-platform", "ride-lab", "pipeline-patterns-cdc", "weatherwise", "f1-prediction-pipeline", "minilake"];

for (const slug of SLUGS) {
  test(`content/trees/${slug}.json: shape, caps and scan`, () => {
    const file = join(DIR, `${slug}.json`);
    assert.ok(existsSync(file), "tree file missing (no tree means no reveal)");
    const text = readFileSync(file, "utf8");
    const j = JSON.parse(text);
    assert.equal(j.slug, slug);
    assert.equal(typeof j.repo, "string");
    assert.equal(typeof j.private, "boolean");
    assert.ok(!Number.isNaN(Date.parse(j.generatedAt)));
    assert.ok(Array.isArray(j.rows) && j.rows.length > 0 && j.rows.length <= 13);
    const more = j.rows.filter((r) => r.type === "more");
    assert.ok(more.length <= 1);
    if (more.length) assert.equal(j.rows.at(-1).type, "more");
    for (const r of j.rows) assert.ok(r.depth >= 1 && r.depth <= 2);
    for (const r of j.rows.filter((x) => x.type !== "more")) assert.ok(r.path.split("/").every((s) => !s.startsWith(".") || s === ".github"), "dotfile row");
    const res = scanTreeJson(text);
    assert.equal(res.filterHit, false, "name filter hit");
    assert.equal(res.rawHit, false, "raw banned-name hit");
  });
}
