// Evidence-table checks in scripts/check-kb.mjs (T1b): the frontmatter `reading` must be a verbatim
// substring of its row's Measured cell, and [-old-] / [+new+] markers must be balanced.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CHECK = join(here, "..", "..", "scripts", "check-kb.mjs");

const KB_FM = "---\nslug: profile\nkind: profile\nsources:\n  - notes/source/file.md\n---\nx\n";
const PROV = "| fact | value | source path | date checked |\n|---|---|---|---|\n| a | b | notes/f.md | 2026-11-15 |\n";

function page(frontExtra, rows) {
  return (
    `---\nslug: demo\ntitle: Demo\n${frontExtra}---\n\n# Demo\n\n## Evidence\n\n` +
    "| Claim | Measured | Proof |\n|---|---|---|\n" +
    rows.map((r) => `| ${r[0]} | ${r[1]} | ${r[2]} |`).join("\n") +
    "\n\nStatus line.\n"
  );
}

function run(files) {
  const root = mkdtempSync(join(tmpdir(), "kbev-"));
  try {
    const all = { "kb/profile.md": KB_FM, "kb/PROVENANCE.md": PROV, ...files };
    for (const [rel, body] of Object.entries(all)) {
      const abs = join(root, rel);
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, body);
    }
    const r = spawnSync(process.execPath, ["--no-warnings", CHECK, "--root", root], { encoding: "utf8" });
    return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const ROWS = [
  ["Loses nothing", "15,636 frames, 0 lost (run 2026-11-04)", "`a.md`"],
  ["Compaction", "silver: [-960 files (13.9 KiB average)-] to [+5 files (1.7 MiB)+] while it kept writing", "`b.md`"],
];

test("a valid reading and balanced markers pass", () => {
  const r = run({ "content/work/demo.md": page('reading: { value: "15,636 frames", row: 1 }\n', ROWS) });
  assert.equal(r.code, 0, r.out);
});

test("a case study with no reading and no markers passes", () => {
  const r = run({ "content/work/demo.md": page("", [ROWS[0]]) });
  assert.equal(r.code, 0, r.out);
});

test("a reading that is not a substring of its row fails and names the page", () => {
  const r = run({ "content/work/demo.md": page('reading: { value: "15,000 frames", row: 1 }\n', ROWS) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /reading/);
  assert.match(r.out, /demo\.md/);
});

test("a reading that matches a different row fails", () => {
  const r = run({ "content/work/demo.md": page('reading: { value: "15,636 frames", row: 2 }\n', ROWS) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /reading/);
});

test("a reading row out of range fails", () => {
  const r = run({ "content/work/demo.md": page('reading: { value: "15,636 frames", row: 9 }\n', ROWS) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /row 9/);
});

test("an unclosed [- marker fails", () => {
  const rows = [["x", "silver: [-960 files to [+5 files+]", "`b.md`"]];
  const r = run({ "content/work/demo.md": page("", rows) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /marker/);
});

test("a stray +] closer fails", () => {
  const rows = [["x", "silver: 960 files to 5 files+]", "`b.md`"]];
  const r = run({ "content/work/demo.md": page("", rows) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /marker/);
});

test("an old marker without a new one on the same row is allowed only when balanced", () => {
  const rows = [["x", "silver: [-960 files-] gone", "`b.md`"]];
  const r = run({ "content/work/demo.md": page("", rows) });
  assert.equal(r.code, 0, r.out);
});
