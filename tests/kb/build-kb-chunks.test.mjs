// v4 W2: scripts/build-kb.mjs emits KB_CORE (prompt), KB_CHUNKS (retrieval) and KB_TEXT (core + stories).
// Run: node --test tests/kb/build-kb-chunks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..", "..");
const SCRIPT = join(ROOT, "scripts", "build-kb.mjs");
const { buildKbText } = await import(pathToFileURL(SCRIPT).href);

const F = "F" + ":"; // no absolute path is written in this file
const DRIVE = /(?<![A-Za-z0-9])[A-Za-z]:[\\/]/;

const story = (slug, role, title, tags, extra = "") =>
  `---\nslug: ${slug}\nkind: story\nrole: ${role}\ntitle: ${title}\ntags: [${tags.join(", ")}]\nsources:\n  - ${F}/Foundation/stories/${slug}.md\n---\n` +
  `# ${title}\n## Summary\nSummary text of ${slug}. ${extra}\n## How it worked\nHow text of ${slug}.\n## Result\nResult text of ${slug}: 18,500 events.\n## Details\n- Why? -> Because ${slug}.\n`;

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "kbchunks-"));
  for (const [rel, body] of Object.entries(files)) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return root;
}
const withRoot = (files, fn) => {
  const root = fixture(files);
  try {
    return fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const CORE = {
  "kb/profile.md": `---\nslug: profile\nkind: profile\nsources:\n  - ${F}/p.md\n---\nHe is a data engineer in Los Angeles.\n`,
  "kb/skills.md": "---\nslug: skills\nkind: skills\nsources:\n  - s.md\n---\nPython, SQL.\n",
  "kb/experience/a.md": "---\nslug: a\nkind: experience\nsources:\n  - a.md\n---\nRole A text.\n",
};
const STORIES = {
  "kb/stories/current-role/triage.md": story("current-role-triage", "current-role", "Incident triage assistant", ["llm", "triage", "on-call"]),
  "kb/stories/rocket-cdm/slack.md": story("rocket-cdm-slack", "rocket-cdm", "Slack RAG assistant", ["rag", "slack"]),
};

test("KB_CHUNKS: one chunk per ## section, with the documented fields", () => {
  withRoot({ ...CORE, ...STORIES }, (root) => {
    const { chunks } = buildKbText(root);
    assert.equal(chunks.length, 8, "2 files x 4 sections; the H1 is not a chunk");
    const first = chunks[0];
    assert.deepEqual(Object.keys(first).sort(), ["id", "role", "slug", "tags", "text", "title"]);
    assert.equal(first.slug, "current-role-triage");
    assert.equal(first.role, "current-role");
    assert.equal(first.title, "Incident triage assistant");
    assert.deepEqual(first.tags, ["llm", "triage", "on-call"]);
    assert.equal(first.text, "Incident triage assistant\ntags: llm, triage, on-call\n## Summary\nSummary text of current-role-triage.");
    assert.deepEqual(chunks.slice(0, 4).map((c) => c.text.split("\n")[2]), ["## Summary", "## How it worked", "## Result", "## Details"]);
    assert.equal(new Set(chunks.map((c) => c.id)).size, 8, "ids are unique");
    assert.ok(chunks[2].text.includes("18,500 events"), "numbers are kept exactly");
  });
});

test("frontmatter sources and drive paths never reach KB_CHUNKS, KB_CORE or KB_TEXT", () => {
  withRoot({ ...CORE, ...STORIES }, (root) => {
    const { chunks, core, text } = buildKbText(root);
    for (const s of [JSON.stringify(chunks), core, text]) {
      assert.doesNotMatch(s, DRIVE);
      assert.doesNotMatch(s, /sources:/);
      assert.doesNotMatch(s, /Foundation/);
    }
  });
});

test("KB_CORE is the text minus kb/stories; KB_TEXT is the core followed by every story file", () => {
  withRoot({ ...CORE, ...STORIES, "kb/zzz-late.md": "---\nslug: z\nkind: x\nsources:\n  - z.md\n---\nLate file.\n" }, (root) => {
    const { core, text, files } = buildKbText(root);
    assert.ok(!core.includes("kb/stories/"), "no story file in the core");
    assert.ok(!core.includes("Incident triage assistant"));
    assert.ok(core.includes("Role A text.") && core.includes("Late file."));
    assert.ok(text.startsWith(core + "\n"), "KB_TEXT starts with the core");
    const tail = text.slice(core.length);
    assert.ok(tail.indexOf("=== FILE: kb/stories/current-role/triage.md ===") < tail.indexOf("=== FILE: kb/stories/rocket-cdm/slack.md ==="));
    assert.ok(tail.includes("Result text of rocket-cdm-slack"), "claim check sees the whole corpus");
    assert.ok(files.includes("kb/stories/rocket-cdm/slack.md"));
  });
});

test("no kb/stories directory: chunks are [] and the core equals the text", () => {
  withRoot(CORE, (root) => {
    const { chunks, core, text } = buildKbText(root);
    assert.deepEqual(chunks, []);
    assert.equal(core, text);
    assert.ok(text.includes("Los Angeles"));
  });
});

test("the CLI writes KB_TEXT, KB_CORE, KB_CHUNKS, KB_HASH and PROJECT_NAMES", async () => {
  await withRootAsync({ ...CORE, ...STORIES }, async (root) => {
    const out = join(root, "out", "kb.generated.js");
    const r = spawnSync(process.execPath, ["--no-warnings", SCRIPT, "--root", root, "--out", out], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const mod = await import(pathToFileURL(out).href);
    const built = buildKbText(root);
    assert.equal(mod.KB_TEXT, built.text);
    assert.equal(mod.KB_CORE, built.core);
    assert.deepEqual(mod.KB_CHUNKS, built.chunks);
    assert.equal(mod.KB_HASH, createHash("sha256").update(mod.KB_TEXT, "utf8").digest("hex"), "the hash covers KB_TEXT");
    assert.ok(Array.isArray(mod.PROJECT_NAMES));
  });
});

async function withRootAsync(files, fn) {
  const root = fixture(files);
  try {
    return await fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("the real tree: KB_TEXT starts with KB_CORE and chunk ids are unique", () => {
  const { text, core, chunks } = buildKbText(ROOT);
  assert.ok(text.startsWith(core));
  assert.equal(new Set(chunks.map((c) => c.id)).size, chunks.length);
  for (const c of chunks) assert.ok(c.slug && c.role && c.title && c.text.startsWith(c.title), c.id);
});
