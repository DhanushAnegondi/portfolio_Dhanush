// Skills roster lock (V1a). Same verdict locally and in CI: git-ignored paths (the script-installed
// .claude/skills/hallmark/) are excluded from every scan; its absence is allowed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BANNED_NAMES, BANNED_TOKENS, RETIRED_NAMES } from "../../lib/chat/banned.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const skillsDir = path.join(root, ".claude", "skills");
const rd = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const lock = rd("skills-lock.json").skills;
const allow = rd("tests/tooling/skills.allowlist.json");
const expected = rd("tests/tooling/skills.expected.json");
const notices = fs.readFileSync(path.join(skillsDir, "THIRD_PARTY_NOTICES.md"), "utf8");

// Walk with lstat (never follows links), then drop what git ignores.
function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.lstatSync(p);
    out.push({ p, st });
    if (st.isDirectory()) walk(p, out);
  }
  return out;
}
function ignoredSet(paths) {
  if (!paths.length) return new Set();
  const r = spawnSync("git", ["check-ignore", "-z", "--stdin"], {
    cwd: root,
    input: paths.map((p) => path.relative(root, p).split(path.sep).join("/")).join("\0"),
    encoding: "utf8",
  });
  assert.ok(r.status === 0 || r.status === 1, `git check-ignore failed: ${r.stderr}`);
  return new Set(r.stdout.split("\0").filter(Boolean).map((p) => path.join(root, p)));
}
const entries = walk(skillsDir);
const ign = ignoredSet(entries.map((e) => e.p));
const isIgnored = (p) => {
  for (let q = p; q.length > skillsDir.length; q = path.dirname(q)) if (ign.has(q)) return true;
  return false;
};
const tracked = entries.filter((e) => !isIgnored(e.p));
const folders = tracked
  .filter((e) => e.st.isDirectory() && path.dirname(e.p) === skillsDir)
  .map((e) => path.basename(e.p));
const localAllowed = new Set(Object.keys(allow.local));
const vendoredNoLock = allow.vendoredWithoutLock;

test("1 every lock entry has a folder", () => {
  const missing = Object.keys(lock).filter((n) => !fs.existsSync(path.join(skillsDir, n)));
  assert.deepEqual(missing, [], `lock entries without a folder under .claude/skills: ${missing}`);
});

test("2 every non-ignored folder has a lock entry or an allowlist line", () => {
  const orphan = folders.filter((n) => !lock[n] && !localAllowed.has(n) && !vendoredNoLock[n]);
  assert.deepEqual(orphan, [], `folders with no lock entry and no allowlist line: ${orphan}`);
});

test("3 removed sources and names are gone, required names present", () => {
  const badSrc = Object.entries(lock)
    .filter(([, v]) => ["pbakaus/impeccable", "vercel-labs/agent-skills"].includes(v.source))
    .map(([n, v]) => `${n} (${v.source})`);
  assert.deepEqual(badSrc, [], `lock entries from removed sources: ${badSrc}`);
  const stillThere = expected.removed.filter(
    (n) => lock[n] || fs.existsSync(path.join(skillsDir, n)) || localAllowed.has(n) || vendoredNoLock[n],
  );
  assert.deepEqual(stillThere, [], `removed skills still present (folder, lock or allowlist): ${stillThere}`);
  const lacking = expected.required.filter(
    (n) => !fs.existsSync(path.join(skillsDir, n)) || !(lock[n] || localAllowed.has(n) || vendoredNoLock[n]),
  );
  assert.deepEqual(lacking, [], `required skills missing a folder or a lock/allowlist entry: ${lacking}`);
});

test("4 notices have a section per lock source and none for an empty source", () => {
  const sections = [...notices.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1]);
  const sources = new Set([
    ...Object.values(lock).map((v) => v.source),
    ...Object.values(vendoredNoLock).map((v) => v.source),
  ]);
  const noSection = [...sources].filter((s) => !sections.includes(s));
  assert.deepEqual(noSection, [], `sources without a notices section: ${noSection}`);
  const extra = sections.filter((s) => !sources.has(s));
  assert.deepEqual(extra, [], `notices sections for a source with zero entries: ${extra}`);
});

test("5 SKILL.md name equals folder name", () => {
  const bad = [];
  for (const f of folders) {
    const file = path.join(skillsDir, f, "SKILL.md");
    if (!fs.existsSync(file)) { bad.push(`${f}: no SKILL.md`); continue; }
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, "utf8"));
    const name = fm && /^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m.exec(fm[1]);
    if (!name || name[1] !== f) bad.push(`${f}: name=${name ? name[1] : "(none)"}`);
  }
  assert.deepEqual(bad, [], `frontmatter name mismatch: ${bad}`);
});

test("6 no symlink under .claude/skills", () => {
  const links = tracked.filter((e) => e.st.isSymbolicLink()).map((e) => path.relative(root, e.p));
  assert.deepEqual(links, [], `symlinks: ${links}`);
});

// ---- 7: absolute local paths and banned names ----
const BIN = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".woff", ".woff2", ".ttf", ".otf", ".zip", ".gz", ".mp4", ".mp3", ".wasm"]);
const PATHS = [
  [/(?<![A-Za-z0-9])[A-Za-z]:[\\/][A-Za-z0-9._-]/, "drive-letter local path"],
  [/(?<![\w.:/-])\/Users\/[A-Za-z0-9._-]+/, "/Users/<name> path"],
  [/(?<![\w.:/-])\/home\/[A-Za-z0-9._-]+/, "/home/<name> path"],
  [/(?<![\w.:/-])\/(root|mnt\/[a-z])\//, "/root or /mnt/<drive> path"],
];
// Variants of a name: spaced, hyphen, underscore, camelCase, joined, lower, upper (case-insensitive match).
function variants(name) {
  const words = name.split(/\s+/);
  const sep = (s) => words.join(s);
  const camel = words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join("");
  return [...new Set([name, sep(" "), sep("-"), sep("_"), sep(""), camel])];
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const bannedAll = [...new Set([...BANNED_NAMES, ...BANNED_TOKENS, ...RETIRED_NAMES])];
function bannedHits(text) {
  const hits = [];
  for (const n of bannedAll) {
    for (const v of variants(n)) {
      // Short acronyms need non-alphanumeric edges, or they match inside ordinary words.
      const re = new RegExp(v.replace(/\s/g, "").length <= 3 ? `(?<![A-Za-z0-9])${esc(v)}(?![A-Za-z0-9])` : esc(v), "i");
      if (re.test(text)) { hits.push("banned name (variant of entry " + bannedAll.indexOf(n) + ")"); break; }
    }
  }
  return hits;
}
export const _scan = (text) => [...PATHS.filter(([re]) => re.test(text)).map(([, l]) => l), ...bannedHits(text)];

test("7 no absolute local path and no banned name in skill files", () => {
  const found = [];
  for (const e of tracked) {
    if (!e.st.isFile() || BIN.has(path.extname(e.p).toLowerCase())) continue;
    const buf = fs.readFileSync(e.p);
    if (buf.includes(0)) continue;
    // An exemption removes exactly its own text from exactly its own file; the rest of the file is still scanned.
    let text = buf.toString("utf8");
    for (const x of allow.pathExemptions ?? []) if (path.resolve(root, x.file) === path.resolve(e.p)) text = text.split(x.text).join("");
    const hits = _scan(text);
    if (hits.length) found.push(`${path.relative(root, e.p)}: ${hits.join("; ")}`);
  }
  assert.deepEqual(found, [], `forbidden content:\n${found.join("\n")}`);
});
