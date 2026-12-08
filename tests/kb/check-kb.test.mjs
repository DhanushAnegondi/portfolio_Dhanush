// Tests for scripts/check-kb.mjs. Run: node --test tests/kb/check-kb.test.mjs
// Each case builds a throwaway fixture tree and runs the real CLI against it with --root.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BANNED_TOKENS, RETIRED_NAMES } from "../../lib/chat/banned.js";
const [B0] = BANNED_TOKENS;
const [RETIRED] = RETIRED_NAMES;

const here = dirname(fileURLToPath(import.meta.url));
const CHECK = join(here, "..", "..", "scripts", "check-kb.mjs");

const GOOD_FM = (slug) =>
  `---\nslug: ${slug}\nkind: experience\nsources:\n  - notes/source/file.md\n---\n`;

const GOOD_PROV =
  "# Provenance\n\n| fact | value | source path | date checked |\n|---|---|---|---|\n" +
  "| role dates | Sept 2025 to present | notes/source/file.md | 2026-11-15 |\n";

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "kbfix-"));
  const base = {
    "kb/profile.md": GOOD_FM("profile") + "Dhanush is a data engineer.\n",
    "kb/PROVENANCE.md": GOOD_PROV,
    "content/experience.md": "Four roles.\n",
  };
  for (const [rel, body] of Object.entries({ ...base, ...files })) {
    if (body === null) continue;
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return root;
}

function run(root) {
  const r = spawnSync(process.execPath, ["--no-warnings", CHECK, "--root", root], { encoding: "utf8" });
  return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
}

function withFixture(files, fn) {
  const root = fixture(files);
  try {
    return fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("a clean fixture passes", () => {
  withFixture({}, (root) => {
    const r = run(root);
    assert.equal(r.code, 0, r.out);
  });
});

test("a planted banned name in kb/ fails and is named", () => {
  withFixture({ "kb/projects/x.md": GOOD_FM("x") + `He led the ${B0} migration.\n` }, (root) => {
    const r = run(root);
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes(B0), r.out);
    assert.match(r.out, /x\.md/);
  });
});

test("every banned name is caught, in kb/ and in content/", () => {
  for (const name of [B0, "Beacon", "MHL", "RateLine", "MDP", `${B0} Money`, "Beacon Home Loans"]) {
    withFixture({ "content/work/a.md": `Worked on ${name} once.\n` }, (root) => {
      const r = run(root);
      assert.equal(r.code, 1, `${name}: ${r.out}`);
      assert.ok(r.out.includes(name), `${name} must be named in the report: ${r.out}`);
    });
  }
});

test("banned names match whole words only (no false hit inside another word)", () => {
  withFixture({ "kb/projects/y.md": GOOD_FM("y") + "The lmdp prefix and an amdpx token are not names.\n" }, (root) => {
    const r = run(root);
    assert.equal(r.code, 0, r.out);
  });
});

test("a kb file with no sources list fails", () => {
  withFixture({ "kb/skills.md": "---\nslug: skills\nkind: skills\n---\nPython.\n" }, (root) => {
    const r = run(root);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /sources/);
    assert.match(r.out, /skills\.md/);
  });
});

test("a kb file with an empty sources list fails", () => {
  withFixture({ "kb/skills.md": "---\nslug: skills\nkind: skills\nsources:\n---\nPython.\n" }, (root) => {
    const r = run(root);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /sources/);
  });
});

test("a kb file with no frontmatter at all fails", () => {
  withFixture({ "kb/skills.md": "Python.\n" }, (root) => {
    const r = run(root);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /frontmatter/);
  });
});

test("a PROVENANCE row without a path fails", () => {
  const prov =
    "| fact | value | source path | date checked |\n|---|---|---|---|\n" +
    "| role dates | Sept 2025 | | 2026-11-15 |\n";
  withFixture({ "kb/PROVENANCE.md": prov }, (root) => {
    const r = run(root);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /PROVENANCE/);
  });
});

test("the retired pseudonym fails anywhere in kb/ or content/", () => {
  withFixture({ "content/experience.md": `Worked at ${RETIRED}.\n` }, (root) => {
    const r = run(root);
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes(RETIRED), r.out);
  });
});

test("paths into the banned source trees fail", () => {
  withFixture({ "kb/projects/z.md": GOOD_FM("z") + "From knowledge_base/mortgage/docs/x.md\n" }, (root) => {
    const r = run(root);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /mortgage/);
  });
});
