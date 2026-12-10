// V21: palette rows. Expectations are hand-written from DESIGN.md "Command palette (D15)": rows are
// sections, projects, GitHub, LinkedIn, email; the "Ask the assistant" row is added by the filter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRows } from "../../lib/palette/index.js";

const sections = [
  { id: "top", label: "Home" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
];
const projects = [
  { slug: "alpha-pipe", title: "Alpha pipeline", kind: "Data platform" },
  { slug: "beta-lake", title: "Beta lakehouse", kind: "Lakehouse" },
];
const links = [
  { id: "email", label: "Email", href: "mailto:a@example.test", text: "a@example.test" },
  { id: "linkedin", label: "LinkedIn", href: "https://example.test/in/a", text: "example.test/in/a" },
  { id: "github", label: "GitHub", href: "https://example.test/a", text: "example.test/a" },
];

test("rows come out in the order sections, projects, links", () => {
  const rows = buildRows({ sections, projects, links });
  assert.deepEqual(
    rows.map((r) => r.label),
    ["Home", "Experience", "Projects", "Alpha pipeline", "Beta lakehouse", "GitHub", "LinkedIn", "Email"],
  );
});

test("each row carries a group, a kind and an action", () => {
  const rows = buildRows({ sections, projects, links });
  const by = (label) => rows.find((r) => r.label === label);
  assert.equal(by("Experience").group, "Sections");
  assert.deepEqual(by("Experience").action, { type: "section", id: "experience" });
  assert.equal(by("Alpha pipeline").group, "Projects");
  assert.equal(by("Alpha pipeline").kind, "Data platform");
  assert.deepEqual(by("Alpha pipeline").action, { type: "project", slug: "alpha-pipe" });
  assert.equal(by("GitHub").group, "Links");
  assert.deepEqual(by("GitHub").action, { type: "link", href: "https://example.test/a" });
  assert.deepEqual(by("Email").action, { type: "link", href: "mailto:a@example.test" });
});

test("row ids are unique", () => {
  const rows = buildRows({ sections, projects, links });
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
});

test("a link with no href is left out, a project with no kind still gets a kind word", () => {
  const rows = buildRows({
    sections: [],
    projects: [{ slug: "x", title: "X", kind: null }],
    links: [{ id: "email", label: "Email", href: null, text: null }],
  });
  assert.deepEqual(rows.map((r) => r.label), ["X"]);
  assert.equal(rows[0].kind, "Project");
});

test("missing inputs build an empty list", () => {
  assert.deepEqual(buildRows({}), []);
});
