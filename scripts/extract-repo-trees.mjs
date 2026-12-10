#!/usr/bin/env node
// Reads each featured repo's top-level structure with `gh api` (non-recursive) and writes
// content/trees/<slug>.json (V7c, D23, D53). Never guesses a structure: a failed read writes nothing.
// Usage: node scripts/extract-repo-trees.mjs            fetch, shape, write, then scan
//        node scripts/extract-repo-trees.mjs --scan-only  scan the committed files only
// Output prints counts only, never entry names (a dropped entry could be a banned name).
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { shapeTree, isKeptPath, MAX_ROWS } from "../lib/trees/core.js";
import { scanTreeJson } from "../lib/trees/scan.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "content", "trees");
const OWNER = "DhanushAnegondi";

// D53. `path` is the project folder inside a shared repo; `ref` overrides the default branch.
export const TARGETS = [
  { slug: "streaming-platform", repo: "streaming-platform" },
  { slug: "ride-lab", repo: "uber_data_model" },
  { slug: "pipeline-patterns-cdc", repo: "pipeline_patterns", path: "CDC_Pipeline" },
  { slug: "weatherwise", repo: "RAG_Learning", ref: "add/weather-prediction", path: "weather-prediction" },
  { slug: "f1-prediction-pipeline", repo: "F1_Prediction_pipeline" },
  { slug: "minilake", repo: "minilake" },
];

const gh = (endpoint) => JSON.parse(execFileSync("gh", ["api", endpoint], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));
const asEntries = (tree, prefix = "") =>
  tree.tree
    .filter((t) => t.type === "tree" || t.type === "blob")
    .map((t) => ({ path: `${prefix}${t.path}`, type: t.type === "tree" ? "dir" : "file", sha: t.sha }));

function readTarget(t) {
  const info = gh(`repos/${OWNER}/${t.repo}`);
  const ref = t.ref ?? info.default_branch;
  if (!ref) throw new Error(`${t.slug}: no default branch`);
  const commit = gh(`repos/${OWNER}/${t.repo}/git/ref/heads/${ref}`).object.sha;
  let treeSha = gh(`repos/${OWNER}/${t.repo}/git/commits/${commit}`).tree.sha;
  for (const seg of (t.path ?? "").split("/").filter(Boolean)) {
    const hit = gh(`repos/${OWNER}/${t.repo}/git/trees/${treeSha}`).tree.find((x) => x.type === "tree" && x.path === seg);
    if (!hit) throw new Error(`${t.slug}: folder ${t.path} not found`);
    treeSha = hit.sha;
  }
  const top = asEntries(gh(`repos/${OWNER}/${t.repo}/git/trees/${treeSha}`));
  // One level below, only for dirs that survive the filter, capped: rows stop at MAX_ROWS anyway.
  const dirs = top.filter((e) => e.type === "dir" && isKeptPath(e.path)).slice(0, MAX_ROWS);
  const below = dirs.flatMap((e) => asEntries(gh(`repos/${OWNER}/${t.repo}/git/trees/${e.sha}`), `${e.path}/`));
  return { entries: [...top, ...below].map(({ path, type }) => ({ path, type })), isPrivate: info.private === true };
}

function scanAll() {
  let bad = 0;
  for (const f of readdirSync(OUT).filter((x) => x.endsWith(".json")).sort()) {
    const r = scanTreeJson(readFileSync(join(OUT, f), "utf8"));
    const hit = r.filterHit || r.rawHit;
    if (hit) bad++;
    console.log(`${f}: ${hit ? "hit" : "clean"}`);
  }
  console.log(bad ? `scan: ${bad} file(s) with a hit` : "scan: clean");
  return bad;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  mkdirSync(OUT, { recursive: true });
  if (!process.argv.includes("--scan-only")) {
    const generatedAt = new Date().toISOString();
    for (const t of TARGETS) {
      const { entries, isPrivate } = readTarget(t);
      const rows = shapeTree(entries);
      if (!rows.length) throw new Error(`${t.slug}: no rows after filtering`);
      const doc = { slug: t.slug, repo: t.repo, ...(t.path ? { path: t.path } : {}), private: isPrivate, rows, generatedAt };
      writeFileSync(join(OUT, `${t.slug}.json`), JSON.stringify(doc, null, 2) + "\n");
      console.log(`${t.slug}: ${entries.length} entries read, ${rows.length} rows written, private=${isPrivate}`);
    }
  }
  process.exit(scanAll() ? 1 : 0);
}
