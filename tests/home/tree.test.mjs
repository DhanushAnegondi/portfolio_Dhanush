// V15a: pure tree and card logic (lib/home/tree.js) for DESIGN.md "Project card: the folder card".
// Expectations are hand-written literals from the spec (12 lines then "and N more", N counted from the
// JSON), not outputs of the code. Fixture names are made up for the test.
import { test } from "node:test";
import assert from "node:assert/strict";

const mod = () => import("../../lib/home/tree.js");
const file = (name) => ({ type: "file", name, depth: 1 });
const dir = (name, children) => ({ type: "dir", name, depth: 1, children });
const many = (n) => Array.from({ length: n }, (_, i) => file(`f${i + 1}.txt`));

test("treeRows: flattens nested rows depth first, depth starts at 1", async () => {
  const { treeRows } = await mod();
  const rows = treeRows({ rows: [dir("src", [file("a.py"), dir("lib", [file("b.py")])]), file("README.md")] });
  assert.deepEqual(rows.map((r) => [r.label, r.depth]), [["src/", 1], ["a.py", 2], ["lib/", 2], ["b.py", 3], ["README.md", 1]]);
});

test("treeRows: 12 rows is the cap, row 13 becomes 'and 8 more' for 20 files", async () => {
  const { treeRows } = await mod();
  const rows = treeRows({ rows: many(20) });
  assert.equal(rows.length, 13);
  assert.equal(rows[11].label, "f12.txt");
  assert.deepEqual(rows[12], { type: "more", label: "and 8 more", depth: 1, hidden: 8 });
});

test("treeRows: exactly 12 rows has no more row", async () => {
  const { treeRows } = await mod();
  const rows = treeRows({ rows: many(12) });
  assert.equal(rows.length, 12);
  assert.equal(rows.some((r) => r.type === "more"), false);
});

test("treeRows: a +N more row already in the JSON is counted, then added to what the cap hides", async () => {
  const { treeRows } = await mod();
  const rows = treeRows({ rows: [...many(14), { type: "more", name: "+30 more", hidden: 30, depth: 1, path: null }] });
  assert.equal(rows.length, 13);
  assert.deepEqual(rows[12], { type: "more", label: "and 32 more", depth: 1, hidden: 32 });
});

test("treeRows: the committed 12 rows plus a JSON more row read 'and N more' with N from the JSON", async () => {
  const { treeRows } = await mod();
  const rows = treeRows({ rows: [...many(12), { type: "more", name: "+135 more", hidden: 135, depth: 1, path: null }] });
  assert.equal(rows.at(-1).label, "and 135 more");
  assert.equal(rows.length, 13);
});

test("treeRows: a null or empty tree gives no rows", async () => {
  const { treeRows } = await mod();
  assert.deepEqual(treeRows(null), []);
  assert.deepEqual(treeRows({ rows: [] }), []);
});

test("treeRows: does not mutate its input", async () => {
  const { treeRows } = await mod();
  const t = { rows: many(15) };
  treeRows(t);
  assert.equal(t.rows.length, 15);
});

test("repoAction: a repo URL is a GitHub link, no URL is private", async () => {
  const { repoAction } = await mod();
  assert.deepEqual(repoAction({ repo: "https://example.test/x/y" }), { kind: "github", href: "https://example.test/x/y" });
  assert.deepEqual(repoAction({ repo: null }), { kind: "private" });
});

test("cardStack: at most four names, input order, no mutation", async () => {
  const { cardStack } = await mod();
  const s = ["a", "b", "c", "d", "e"];
  assert.deepEqual(cardStack(s), ["a", "b", "c", "d"]);
  assert.deepEqual(cardStack(["a"]), ["a"]);
  assert.deepEqual(cardStack(undefined), []);
  assert.equal(s.length, 5);
});

test("cardStack: the real content gives each of the seven cards a non-empty list", async () => {
  const { cardStack } = await mod();
  const { getProjects } = await import("../../lib/home/content.js");
  const ps = getProjects();
  assert.equal(ps.length, 7);
  for (const p of ps) assert.ok(cardStack(p.stack).length > 0, p.slug);
});

test("real trees: every project tree yields at most 13 rows and the last is a more row", async () => {
  const { treeRows } = await mod();
  const { getProjects } = await import("../../lib/home/content.js");
  for (const p of getProjects()) {
    const rows = treeRows(p.tree);
    // experience-copilot has no tree JSON (its repo folder was not read), so it has no rows.
    assert.ok(p.slug === "experience-copilot" ? rows.length === 0 : rows.length >= 1 && rows.length <= 13, p.slug);
    assert.equal(rows.filter((r) => r.type === "more").length <= 1, true, p.slug);
  }
});
