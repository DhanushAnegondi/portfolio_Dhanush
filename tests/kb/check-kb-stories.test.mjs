// v4 W2: scripts/check-kb.mjs validates kb/stories/**. Run: node --test tests/kb/check-kb-stories.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BANNED_TOKENS } from "../../lib/chat/banned.js";
const [B0] = BANNED_TOKENS;

const here = dirname(fileURLToPath(import.meta.url));
const CHECK = join(here, "..", "..", "scripts", "check-kb.mjs");
const ROLES = ["current-role", "rocket-cdm", "indiana-university-hubmap", "cognizant-etrade", "projects"];
const SECTIONS = ["Summary", "How it worked", "Result", "Details"];

function storyText({ slug = "rocket-cdm-slack", kind = "story", role = "rocket-cdm", drop = [], sections = SECTIONS, body = "Text.", sources = "  - notes/source/file.md" } = {}) {
  const fm = { slug, kind, role, title: "Slack assistant", tags: "[rag, slack]" };
  const lines = Object.entries(fm).filter(([k]) => !drop.includes(k)).map(([k, v]) => `${k}: ${v}`);
  if (!drop.includes("sources")) lines.push("sources:", sources);
  return `---\n${lines.join("\n")}\n---\n# Slack assistant\n${sections.map((s) => `## ${s}\n${body}\n`).join("")}`;
}

function run(files) {
  const root = mkdtempSync(join(tmpdir(), "kbstory-"));
  const base = {
    "kb/profile.md": "---\nslug: profile\nkind: profile\nsources:\n  - notes/source/file.md\n---\nA data engineer.\n",
    "content/experience.md": "Four roles.\n",
  };
  try {
    for (const [rel, body] of Object.entries({ ...base, ...files })) {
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

const S = "kb/stories/rocket-cdm/slack.md";

test("a well-formed story passes, for every allowed role", () => {
  for (const role of ROLES) {
    const r = run({ [S]: storyText({ role, slug: `${role}-topic` }) });
    assert.equal(r.code, 0, `${role}: ${r.out}`);
  }
  const project = run({ [S]: storyText({ kind: "project", role: "projects", slug: "projects-x" }) });
  assert.equal(project.code, 0, project.out);
});

test("each of the 6 frontmatter keys is required and named in the report", () => {
  for (const key of ["slug", "kind", "role", "title", "tags", "sources"]) {
    const r = run({ [S]: storyText({ drop: [key] }) });
    assert.equal(r.code, 1, `${key}: ${r.out}`);
    assert.match(r.out, new RegExp(`slack\\.md.*${key}`), `${key} must be named: ${r.out}`);
  }
});

test("each of the 4 sections is required and named", () => {
  for (const missing of SECTIONS) {
    const r = run({ [S]: storyText({ sections: SECTIONS.filter((s) => s !== missing) }) });
    assert.equal(r.code, 1, `${missing}: ${r.out}`);
    assert.ok(r.out.includes(`"${missing}"`) || r.out.includes(`## ${missing}`), r.out);
  }
});

test("a role outside the allowed set fails; so does a kind that is not story or project", () => {
  const role = run({ [S]: storyText({ role: "someone-else" }) });
  assert.equal(role.code, 1, role.out);
  assert.match(role.out, /role/);
  const kind = run({ [S]: storyText({ kind: "essay" }) });
  assert.equal(kind.code, 1, kind.out);
  assert.match(kind.out, /kind/);
});

test("two stories with one slug fail and both files are named", () => {
  const r = run({ [S]: storyText({ slug: "same" }), "kb/stories/projects/other.md": storyText({ slug: "same", role: "projects" }) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /duplicate slug "same"/);
  assert.match(r.out, /slack\.md/);
  assert.match(r.out, /other\.md/);
});

test("a slug that is not kebab-case fails", () => {
  const r = run({ [S]: storyText({ slug: "Not Kebab" }) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /slug/);
});

test("a banned name in a story fails and is named", () => {
  const r = run({ [S]: storyText({ body: `He led the ${B0} migration.` }) });
  assert.equal(r.code, 1, r.out);
  assert.ok(r.out.includes(B0), r.out);
});

test("stories are the only files held to the story rules", () => {
  const r = run({ "kb/projects/p.md": "---\nslug: p\nkind: project\nsources:\n  - a.md\n---\nNo sections here.\n" });
  assert.equal(r.code, 0, r.out);
});

test("empty tags fail", () => {
  const text = storyText().replace("tags: [rag, slack]", "tags: []");
  const r = run({ [S]: text });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /tags/);
});
