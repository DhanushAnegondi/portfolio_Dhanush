// Tests for scripts/build-kb.mjs. Run: node --test tests/kb/build-kb.test.mjs
// The compiled KB goes into the chatbot prompt, so it must carry no local file paths,
// no frontmatter source lists, and none of the site-only files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..", "..");
const { buildKbText } = await import(pathToFileURL(join(ROOT, "scripts", "build-kb.mjs")).href);

// Built at runtime so no absolute local path is written in this file.
const F = "F" + ":";
const D = "D" + ":\\Projects";
const DRIVE = /(?<![A-Za-z0-9])[A-Za-z]:[\\/]/;

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "kbbuild-"));
  for (const [rel, body] of Object.entries(files)) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return root;
}

test("frontmatter sources and drive-letter paths never reach KB_TEXT", () => {
  const root = fixture({
    "kb/profile.md":
      `---\nslug: profile\nkind: profile\nsources:\n  - notes/relative-source.md\n  - ${F}/Personal/x/data.js\n  - ${D}\\y.md\n---\n` +
      `He works in Los Angeles (see ${F}/Personal/x/data.js and ${D}\\y.md). Code: https://github.com/a/b\n`,
    "kb/PROVENANCE.md": `| a | b | ${F}/p/q.md | d |\n`,
    "kb/NOTES.md": `---\nslug: notes\nkind: notes\nsources:\n  - ${F}/n.md\n---\nPrivate note.\n`,
    "kb/projects/_featured.md": `---\nslug: f\nkind: f\nsources:\n  - ${F}/f.md\n---\nSite only.\n`,
  });
  try {
    const { text, files } = buildKbText(root);
    assert.doesNotMatch(text, DRIVE, "drive-letter path leaked into KB_TEXT");
    assert.doesNotMatch(text, /sources:/, "sources block leaked into KB_TEXT");
    assert.doesNotMatch(text, /relative-source/, "a sources list item survived");
    assert.match(text, /Los Angeles/);
    assert.match(text, /https:\/\/github\.com\/a\/b/, "URL was mangled by the path strip");
    assert.deepEqual(files, ["kb/profile.md"], "PROVENANCE, NOTES and _featured must be excluded");
    assert.doesNotMatch(text, /Private note|Site only/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the real compiled KB has no drive-letter path, backslash path or sources block", () => {
  const { text } = buildKbText(ROOT);
  const m = text.match(DRIVE);
  assert.equal(m, null, `drive-letter path in KB_TEXT near: ${m && text.slice(m.index - 40, m.index + 60)}`);
  assert.doesNotMatch(text, /^sources:/m);
  assert.doesNotMatch(text, /MASTER_PROFILE|resume-grade/i, "private source-quality notes belong in kb/NOTES.md");
  for (const url of [
    "https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction",
    "https://github.com/DhanushAnegondi/F1_Prediction_pipeline",
    "https://github.com/DhanushAnegondi/RAG_Learning",
  ]) {
    assert.ok(text.includes(url), `URL missing from KB_TEXT: ${url}`);
  }
});
