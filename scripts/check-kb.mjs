#!/usr/bin/env node
// Gate for kb/ and content/ (skill: grounded-kb). Exit 1 on any of:
//   - a banned name or banned source-tree path in kb/ or content/
//   - the retired pseudonym (see lib/chat/banned.js) in kb/ or content/
//   - a kb/*.md file (except PROVENANCE.md) without a non-empty `sources:` frontmatter list
//   - a kb/stories/**/*.md file (the retrieval corpus) without the 6 frontmatter keys (slug, kind, role, title, tags,
//     sources), with a kind outside story|project, a role outside the allowed set, a slug that is not kebab-case or
//     is used twice, empty tags, or without the 4 sections (Summary, How it worked, Result, Details)
//   - a PROVENANCE.md table row without a source path
//   - in content/work/*.md: a frontmatter `reading` that is not a verbatim substring of its Evidence row's
//     Measured cell, or unbalanced [-old-] / [+new+] markers in a Measured cell
// Usage: node scripts/check-kb.mjs [--root <dir>]   (default: the repo root)
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { KB_BANNED_NAMES, RETIRED_NAMES, CONFIDENTIAL_NAMES } from "../lib/chat/banned.js";

// Names come from lib/chat/banned.js (stored encoded there); whole words, any case.
const BANNED_NAMES = KB_BANNED_NAMES;
const RETIRED = RETIRED_NAMES;
// Source trees that may never be cited (grounded-kb, EXPERIENCE-SCOPE.md section 2).
const BANNED_PATHS = [
  /knowledge_base[\\/]+mortgage/i,
  /explorations[\\/]+(assets[\\/]+|_state[\\/]+)?mortgage/i,
  /website[\\/]+src[\\/]+pages[\\/]+mortgage/i,
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (s) => new RegExp(`(?<![A-Za-z0-9_])${escape(s)}(?![A-Za-z0-9_])`, "i");
const NAME_RES = [...BANNED_NAMES, ...RETIRED].map((n) => [n, wordRe(n)]);
// kb/NOTES.md and kb/PROVENANCE.md are gitignored and local-only; they are where the confidential current employer
// and client are recorded, so only those names are exempt there. Every other name is still checked in them.
const LOCAL_ONLY = new Set(["kb/NOTES.md", "kb/PROVENANCE.md"]);
const CONFIDENTIAL = new Set(CONFIDENTIAL_NAMES);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const abs = join(dir, entry);
    if (statSync(abs).isDirectory()) walk(abs, out);
    else if (/\.(md|mdx|txt|json|js|mjs)$/i.test(entry)) out.push(abs);
  }
  return out;
}

const read = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");

function scanNames(file, text, rel, errors) {
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    for (const [name, re] of NAME_RES) {
      if (LOCAL_ONLY.has(rel) && CONFIDENTIAL.has(name)) continue;
      if (re.test(line)) errors.push(`${rel}:${i + 1}: banned name "${name}"`);
    }
    for (const re of BANNED_PATHS) {
      if (re.test(line)) errors.push(`${rel}:${i + 1}: path into a banned mortgage tree (matches ${re})`);
    }
  });
}

// Frontmatter: leading --- block that contains `sources:` followed by at least one "- item".
function checkSources(text, rel, errors) {
  if (!text.startsWith("---\n")) {
    errors.push(`${rel}: missing frontmatter block (needs slug, kind, sources:)`);
    return;
  }
  const end = text.indexOf("\n---", 4);
  if (end === -1) {
    errors.push(`${rel}: unterminated frontmatter block`);
    return;
  }
  const fm = text.slice(4, end).split("\n");
  const at = fm.findIndex((l) => /^sources:\s*$/.test(l));
  if (at === -1) {
    errors.push(`${rel}: frontmatter has no "sources:" list`);
    return;
  }
  let items = 0;
  for (const l of fm.slice(at + 1)) {
    if (/^\s+-\s+\S/.test(l)) items++;
    else if (/^\S/.test(l)) break;
  }
  if (items === 0) errors.push(`${rel}: "sources:" list is empty`);
}

// PROVENANCE rows: | fact | value | source path | date checked |. The path cell must be non-empty
// and look like a path (a slash, a backslash, or a file extension).
function checkProvenance(text, rel, errors) {
  const looksLikePath = (c) => /[\\/]/.test(c) || /\.[A-Za-z0-9]{1,6}\b/.test(c);
  text.split("\n").forEach((line, i) => {
    if (!line.trim().startsWith("|")) return;
    const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) return; // separator row
    if (/^fact$/i.test(cells[0])) return; // header row
    if (cells.length < 4) {
      errors.push(`${rel}:${i + 1}: PROVENANCE row has fewer than 4 cells`);
      return;
    }
    const src = cells[2];
    if (!src || !looksLikePath(src)) errors.push(`${rel}:${i + 1}: PROVENANCE row without a source path`);
  });
}

// Evidence table: rows of "| Claim | Measured | Proof |" under "## Evidence". Row numbers are 1-based.
function evidenceRows(text) {
  const lines = text.split("\n");
  const at = lines.findIndex((l) => /^##\s+Evidence\s*$/.test(l));
  if (at === -1) return [];
  const rows = [];
  for (const l of lines.slice(at + 1)) {
    if (/^##\s/.test(l)) break;
    if (!l.trim().startsWith("|")) continue;
    const cells = l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    if (/^claim$/i.test(cells[0])) continue;
    rows.push(cells);
  }
  return rows;
}

function checkMarkers(cell, where, errors) {
  let state = null; // "old" | "new" | null
  for (const m of cell.matchAll(/\[-|-\]|\[\+|\+\]/g)) {
    const t = m[0];
    if (t === "[-" && state === null) state = "old";
    else if (t === "-]" && state === "old") state = null;
    else if (t === "[+" && state === null) state = "new";
    else if (t === "+]" && state === "new") state = null;
    else {
      errors.push(`${where}: unbalanced diff marker "${t}"`);
      return;
    }
  }
  if (state) errors.push(`${where}: unclosed diff marker`);
}

function checkEvidence(text, rel, errors) {
  const rows = evidenceRows(text);
  rows.forEach((cells, i) => checkMarkers(cells[1] || "", `${rel}: evidence row ${i + 1} marker check`, errors));
  const fm = text.startsWith("---\n") ? text.slice(4, text.indexOf("\n---", 4)) : "";
  const m = fm.match(/^reading:\s*\{\s*value:\s*"((?:[^"\\]|\\.)*)"\s*,\s*row:\s*(\d+)\s*\}\s*$/m);
  if (!m) return;
  const value = m[1].replace(/\\(.)/g, "$1");
  const n = Number(m[2]);
  const cells = rows[n - 1];
  if (!cells) {
    errors.push(`${rel}: reading names row ${n}, but the Evidence table has ${rows.length} rows`);
    return;
  }
  const measured = cells[1] || "";
  const plain = measured.replace(/\[-|-\]|\[\+|\+\]/g, "");
  if (!measured.includes(value) && !plain.includes(value)) {
    errors.push(`${rel}: reading value "${value}" is not a verbatim substring of row ${n}'s Measured cell`);
  }
}

// kb/stories/**: the retrieval corpus (docs/v4/SPEC.md "KB layout"). `slugs` maps slug -> first file, for duplicates.
const STORY_ROLES = new Set(["current-role", "rocket-cdm", "indiana-university-hubmap", "cognizant-etrade", "projects"]);
const STORY_KINDS = new Set(["story", "project"]);
const STORY_KEYS = ["slug", "kind", "role", "title", "tags", "sources"];
const STORY_SECTIONS = ["Summary", "How it worked", "Result", "Details"];

function checkStory(text, rel, errors, slugs) {
  if (!text.startsWith("---\n")) return; // checkSources already reported the missing frontmatter
  const end = text.indexOf("\n---", 4);
  if (end === -1) return;
  const fm = {};
  for (const l of text.slice(4, end).split("\n")) {
    const m = l.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (m) fm[m[1]] = m[2].trim();
  }
  for (const k of STORY_KEYS) if (!(k in fm)) errors.push(`${rel}: story frontmatter is missing "${k}"`);
  const value = (k) => String(fm[k] ?? "").replace(/^["']|["']$/g, "");
  if ("kind" in fm && !STORY_KINDS.has(value("kind"))) errors.push(`${rel}: kind "${value("kind")}" is not story or project`);
  if ("role" in fm && !STORY_ROLES.has(value("role"))) errors.push(`${rel}: role "${value("role")}" is not one of ${[...STORY_ROLES].join(", ")}`);
  if ("title" in fm && !value("title")) errors.push(`${rel}: title is empty`);
  if ("tags" in fm) {
    const m = fm.tags.match(/^\[(.*)\]$/);
    if (!m || !m[1].split(",").some((t) => t.trim())) errors.push(`${rel}: tags must be a non-empty [list] such as [rag, slack]`);
  }
  if ("slug" in fm) {
    const slug = value("slug");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) errors.push(`${rel}: slug "${slug}" is not kebab-case`);
    else if (slugs.has(slug)) errors.push(`${rel}: duplicate slug "${slug}" (also in ${slugs.get(slug)})`);
    else slugs.set(slug, rel);
  }
  const body = text.slice(end + 4);
  for (const name of STORY_SECTIONS) {
    if (!new RegExp(`^## ${name}\\s*$`, "m").test(body)) errors.push(`${rel}: missing section "## ${name}"`);
  }
}

export function checkKb(root) {
  const errors = [];
  const storySlugs = new Map();
  const kbDir = join(root, "kb");
  const contentDir = join(root, "content");

  for (const file of walk(kbDir)) {
    const rel = relative(root, file).split(sep).join("/");
    const text = read(file);
    scanNames(file, text, rel, errors);
    if (!rel.endsWith(".md")) continue;
    if (rel === "kb/PROVENANCE.md") checkProvenance(text, rel, errors);
    else checkSources(text, rel, errors);
    if (rel.startsWith("kb/stories/")) checkStory(text, rel, errors, storySlugs);
  }
  for (const file of walk(contentDir)) {
    const rel = relative(root, file).split(sep).join("/");
    const text = read(file);
    scanNames(file, text, rel, errors);
    if (/^content\/work\/.+\.md$/.test(rel)) checkEvidence(text, rel, errors);
  }
  return errors;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const i = process.argv.indexOf("--root");
  const root = i > -1 ? process.argv[i + 1] : join(dirname(fileURLToPath(import.meta.url)), "..");
  const errors = checkKb(root);
  if (errors.length) {
    console.error(`check-kb: ${errors.length} problem(s)`);
    for (const e of errors) console.error("  " + e);
    process.exit(1);
  }
  const kbFiles = walk(join(root, "kb")).length;
  const contentFiles = walk(join(root, "content")).length;
  console.log(`check-kb: OK (${kbFiles} kb files, ${contentFiles} content files)`);
}
