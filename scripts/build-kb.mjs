#!/usr/bin/env node
// Compile kb/ into the chatbot's knowledge: lib/kb.generated.js
//   KB_TEXT    core + every story file (claim check and integrity hash)
//   KB_CORE    profile, experience, projects, skills and other files, without kb/stories (the cached system prompt)
//   KB_CHUNKS  kb/stories/**/*.md split at "## " headings: [{id, slug, role, title, tags, text}] (retrieval)
//   KB_HASH    sha256 hex of KB_TEXT;   PROJECT_NAMES  for the profile gate
// No kb/stories directory -> KB_CHUNKS is [] and KB_CORE equals KB_TEXT.
// Excludes kb/PROVENANCE.md, kb/NOTES.md and kb/projects/_featured.md (traceability and site-only notes).
// Strips frontmatter `sources:` lists and any absolute local path (drive letter) from the output.
// Order is stable: profile, experience/*, projects/*, skills, then anything else, then kb/stories/**, each sorted by path.
// Usage: node scripts/build-kb.mjs [--root <dir>] [--out <file>]
import { readdirSync, readFileSync, writeFileSync, statSync, mkdirSync } from "node:fs";
import { join, relative, dirname, sep } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const EXCLUDE = new Set(["kb/PROVENANCE.md", "kb/NOTES.md", "kb/projects/_featured.md"]);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir).sort()) {
    const abs = join(dir, entry);
    if (statSync(abs).isDirectory()) walk(abs, out);
    else if (entry.endsWith(".md")) out.push(abs);
  }
  return out;
}

const isStory = (rel) => rel.startsWith("kb/stories/");

function rank(rel) {
  if (rel === "kb/profile.md") return 0;
  if (rel.startsWith("kb/experience/")) return 1;
  if (rel.startsWith("kb/projects/")) return 2;
  if (rel === "kb/skills.md") return 3;
  if (isStory(rel)) return 5; // after everything else, so KB_TEXT is exactly the core followed by the stories
  return 4;
}

// Drop the `sources:` list from frontmatter, then any leftover drive-letter or backslash path.
export function cleanForPrompt(raw) {
  let t = raw.replace(/\r\n/g, "\n");
  if (t.startsWith("---\n")) {
    const end = t.indexOf("\n---", 4);
    if (end !== -1) {
      const kept = [];
      let inSources = false;
      for (const l of t.slice(4, end).split("\n")) {
        if (/^sources:\s*$/.test(l)) { inSources = true; continue; }
        if (inSources && /^\s+-\s/.test(l)) continue;
        inSources = false;
        kept.push(l);
      }
      t = "---\n" + kept.join("\n") + t.slice(end);
    }
  }
  return t.replace(/(?<![A-Za-z0-9])[A-Za-z]:[\\/][^\s`,;)]*/g, "");
}

// Frontmatter of a cleaned story file -> { fm: {key: value}, body }. Values are the raw text after "key:"; `tags` is
// an inline list "[a, b]" and comes back as an array.
function splitStory(text) {
  if (!text.startsWith("---\n")) return { fm: {}, body: text };
  const end = text.indexOf("\n---", 4);
  if (end === -1) return { fm: {}, body: text };
  const fm = {};
  for (const l of text.slice(4, end).split("\n")) {
    const m = l.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (m) fm[m[1]] = m[2].trim();
  }
  const rest = text.slice(end + 4);
  return { fm, body: rest.slice(rest.indexOf("\n") + 1) };
}

const unquote = (v) => String(v ?? "").trim().replace(/^["']|["']$/g, "");
const parseTags = (v) =>
  String(v ?? "")
    .trim()
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map(unquote)
    .filter(Boolean);
const sectionId = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// One story file (already cleaned by cleanForPrompt) -> its chunks, one per "## " section. The H1 is not a chunk.
// Each chunk's text starts with the title and the tags, so a section still says what it belongs to.
export function chunkStory(cleaned, rel) {
  const { fm, body } = splitStory(cleaned);
  const slug = unquote(fm.slug) || rel.split("/").pop().replace(/\.md$/, "");
  const title = unquote(fm.title) || (body.match(/^# (.+)$/m) ?? [])[1]?.trim() || slug;
  const tags = parseTags(fm.tags);
  const role = unquote(fm.role);
  const parts = body.split(/^(?=## )/m).filter((p) => p.startsWith("## "));
  const seen = new Map();
  return parts.map((part) => {
    const heading = part.split("\n")[0].slice(3).trim();
    const base = sectionId(heading) || "section";
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return {
      id: `${slug}#${n ? `${base}-${n + 1}` : base}`,
      slug,
      role,
      title,
      tags,
      text: `${title}\ntags: ${tags.join(", ")}\n${part.trimEnd()}`,
    };
  });
}

export function buildKbText(root) {
  const files = walk(join(root, "kb"))
    .map((abs) => ({ abs, rel: relative(root, abs).split(sep).join("/") }))
    .filter((f) => !EXCLUDE.has(f.rel))
    .sort((a, b) => rank(a.rel) - rank(b.rel) || (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  const cleaned = files.map((f) => cleanForPrompt(readFileSync(f.abs, "utf8")));
  const parts = files.map((f, i) => `=== FILE: ${f.rel} ===\n${cleaned[i].trimEnd()}\n`);
  const core = parts.filter((_, i) => !isStory(files[i].rel)).join("\n");
  const chunks = files.flatMap((f, i) => (isStory(f.rel) ? chunkStory(cleaned[i], f.rel) : []));
  return { text: parts.join("\n"), core, chunks, files: files.map((f) => f.rel) };
}

// Project names for the profile gate (T4h), derived from the sources, never typed by hand:
//   content/work/*.md  -> frontmatter slug and title
//   kb/projects/*.md   -> frontmatter slug, and the H1 split into its names (repo and sub-project names such as
//                         RAG_Learning, corrective-rag, experience-copilot, pipeline_patterns, CDC_Pipeline).
// A parenthetical is dropped unless it is a short single name (QuickBite). Order is stable, de-duplicated by case.
export function buildProjectNames(root) {
  const names = [];
  const add = (n) => {
    n = n?.trim();
    if (n && n.length <= 40 && !/[;\n]/.test(n) && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
  };
  const read = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  const fm = (text, key) => (text.match(new RegExp(`^${key}:\\s*(.+)$`, "m")) ?? [])[1]?.trim().replace(/^["']|["']$/g, "");
  const mdIn = (dir) => {
    try {
      return readdirSync(join(root, dir)).filter((f) => f.endsWith(".md") && !f.startsWith("_")).sort();
    } catch {
      return [];
    }
  };
  for (const f of mdIn("content/work")) {
    const t = read(join(root, "content/work", f));
    add(fm(t, "slug"));
    add(fm(t, "title"));
  }
  for (const f of mdIn("kb/projects")) {
    const t = read(join(root, "kb/projects", f));
    add(fm(t, "slug"));
    const h1 = (t.match(/^# (.+)$/m) ?? [])[1] ?? "";
    for (const piece of h1.split(/[:,]| and /)) {
      add(piece.replace(/\s*\(.*?\)/g, ""));
      for (const m of piece.matchAll(/\(([^()]*)\)/g)) if (/^\S+$/.test(m[1].trim())) add(m[1]);
    }
  }
  return names;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : dflt;
  };
  const root = arg("--root", join(dirname(fileURLToPath(import.meta.url)), ".."));
  const out = arg("--out", join(root, "lib", "kb.generated.js"));
  const { text, core, chunks, files } = buildKbText(root);
  const hash = createHash("sha256").update(text, "utf8").digest("hex");
  const js =
    "// Generated by scripts/build-kb.mjs from kb/. Do not edit.\n" +
    `export const KB_TEXT = ${JSON.stringify(text)};\n` +
    `export const KB_CORE = ${JSON.stringify(core)};\n` +
    `export const KB_CHUNKS = ${JSON.stringify(chunks)};\n` +
    `export const KB_HASH = ${JSON.stringify(hash)};\n` +
    `export const PROJECT_NAMES = ${JSON.stringify(buildProjectNames(root))};\n`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, js);
  console.log(`build-kb: ${files.length} files`);
  for (const f of files) console.log(`  ${f}`);
  console.log(`chars: ${text.length} (core ${core.length}, stories ${text.length - core.length}); chunks: ${chunks.length}`);
  if (core.length > 70000) console.warn(`WARN: core is ${core.length} chars, over the 70,000 budget (docs/v4/SPEC.md)`);
  if (text.length - core.length > 300000) console.warn(`WARN: story corpus is over the 300,000 char budget`);
  console.log(`approx tokens (chars/4): ${Math.round(text.length / 4)}`);
  console.log(`KB_HASH: ${hash}`);
  console.log(`wrote ${relative(root, out).split(sep).join("/")}`);
}
