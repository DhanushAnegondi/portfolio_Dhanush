// V7c: pure core of the repo-tree extractor. Run: node --test tests/trees/
// Rows come from entries {path, type: "dir"|"file"}; depth 1 is top level, depth 2 is one level below a dir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shapeTree, MAX_ROWS } from "../../lib/trees/core.js";

const d = (path) => ({ path, type: "dir" });
const f = (path) => ({ path, type: "file" });
const names = (rows) => rows.map((r) => r.path);

test("depth cap 2: entries three levels down are dropped", () => {
  const rows = shapeTree([d("src"), d("src/app"), f("src/app/main.py"), f("src/util.py")]);
  assert.deepEqual(names(rows), ["src", "src/app", "src/util.py"]);
  assert.ok(rows.every((r) => r.depth <= 2));
});

test("a child whose parent is absent or is a file is dropped", () => {
  const rows = shapeTree([f("notes"), f("notes/x.md"), f("orphan/x.md"), f("README.md")]);
  assert.deepEqual(names(rows), ["notes", "README.md"]);
});

test("row cap: 12 rows then one final more row stating how many are hidden", () => {
  const files = Array.from({ length: 15 }, (_, i) => f(`f${String(i + 1).padStart(2, "0")}.txt`));
  const rows = shapeTree(files);
  assert.equal(MAX_ROWS, 12);
  assert.equal(rows.length, 13);
  assert.deepEqual(rows[12], { type: "more", name: "+3 more", hidden: 3, depth: 1, path: null });
  assert.equal(rows[11].path, "f12.txt");
});

test("exactly 12 rows: no more row", () => {
  const rows = shapeTree(Array.from({ length: 12 }, (_, i) => f(`f${String(i).padStart(2, "0")}`)));
  assert.equal(rows.length, 12);
  assert.ok(rows.every((r) => r.type !== "more"));
});

test("13 rows: 12 shown, more row says 1", () => {
  const rows = shapeTree(Array.from({ length: 13 }, (_, i) => f(`f${String(i).padStart(2, "0")}`)));
  assert.equal(rows.length, 13);
  assert.equal(rows[12].hidden, 1);
});

test("children get a per-dir budget of 2, not the whole cap", () => {
  // T = a, z.md (2). B = 10. a has 12 children, gets min(2,12,10) = 2. Rows: a, a/c00, a/c01, z.md = 4.
  // Depth<=2 entries = 2 + 12 = 14; hidden = 14 - 4 = 10.
  const entries = [d("a"), ...Array.from({ length: 12 }, (_, i) => f(`a/c${String(i).padStart(2, "0")}`)), f("z.md")];
  const rows = shapeTree(entries);
  assert.deepEqual(names(rows.slice(0, 4)), ["a", "a/c00", "a/c01", "z.md"]);
  assert.equal(rows.length, 5);
  assert.equal(rows[4].hidden, 10);
});

test("(a) 13 top-level entries: first 12 only, no children, hidden counts the rest", () => {
  // T = 2 dirs (d0, d1) + 11 files = 13 >= 12. Rows = first 12 of T (d0, d1, f00..f09), no children.
  // Depth<=2 entries = 13 + 6 children (3 each) = 19; shown 12; hidden = 7.
  const entries = [
    d("d0"), f("d0/a"), f("d0/b"), f("d0/c"),
    d("d1"), f("d1/a"), f("d1/b"), f("d1/c"),
    ...Array.from({ length: 11 }, (_, i) => f(`f${String(i).padStart(2, "0")}`)),
  ];
  const rows = shapeTree(entries);
  assert.equal(rows.length, 13);
  assert.ok(rows.slice(0, 12).every((r) => r.depth === 1));
  assert.equal(rows[11].path, "f09");
  assert.equal(rows[12].hidden, 7);
});

test("(b) 5 top-level, 3 dirs of 5 children: each dir shows 2, 11 rows, hidden 9", () => {
  // T = a, b, c (dirs), x.md, y.md = 5. B = 7. a:2 (B 5), b:2 (B 3), c:2 (B 1). Rows = 5 + 6 = 11.
  // Depth<=2 entries = 5 + 15 = 20; hidden = 20 - 11 = 9.
  const kids = (p) => Array.from({ length: 5 }, (_, i) => f(`${p}/k${i}`));
  const rows = shapeTree([d("a"), ...kids("a"), d("b"), ...kids("b"), d("c"), ...kids("c"), f("x.md"), f("y.md")]);
  assert.deepEqual(names(rows.slice(0, 11)), ["a", "a/k0", "a/k1", "b", "b/k0", "b/k1", "c", "c/k0", "c/k1", "x.md", "y.md"]);
  assert.equal(rows.length, 12);
  assert.deepEqual(rows[11], { type: "more", name: "+9 more", hidden: 9, depth: 1, path: null });
});

test("(c) budget runs out mid-way: 10 top-level, 3 dirs; first dir 2, second 0", () => {
  // T = a, b, c (dirs) + 7 files = 10. B = 2. a gets min(2,5,2) = 2 (B 0); b and c get 0.
  // Rows = 10 + 2 = 12. Depth<=2 entries = 10 + 15 = 25; hidden = 25 - 12 = 13.
  const kids = (p) => Array.from({ length: 5 }, (_, i) => f(`${p}/k${i}`));
  const files = Array.from({ length: 7 }, (_, i) => f(`f${i}`));
  const rows = shapeTree([d("a"), ...kids("a"), d("b"), ...kids("b"), d("c"), ...kids("c"), ...files]);
  assert.deepEqual(names(rows.slice(0, 5)), ["a", "a/k0", "a/k1", "b", "c"]);
  assert.equal(rows.filter((r) => r.path?.startsWith("b/") || r.path?.startsWith("c/")).length, 0);
  assert.equal(rows.length, 13);
  assert.equal(rows[12].hidden, 13);
});

test("(d) nothing hidden: no more row", () => {
  // T = src, README.md (2). B = 10. src has 2 children, gets 2. Rows = 4 = all 4 entries; hidden 0.
  const rows = shapeTree([d("src"), f("src/a.py"), f("src/b.py"), f("README.md")]);
  assert.equal(rows.length, 4);
  assert.ok(rows.every((r) => r.type !== "more"));
});

test("dropped entries do not count as hidden", () => {
  const files = [...Array.from({ length: 12 }, (_, i) => f(`f${String(i).padStart(2, "0")}`)), f(".env"), f(".gitignore")];
  const rows = shapeTree(files);
  assert.equal(rows.length, 12);
});

test("sort: dirs first, then files, alphabetical and case-insensitive within each", () => {
  const rows = shapeTree([f("b.md"), d("z"), f("A.md"), d("Y"), d("m"), f("c.md")]);
  assert.deepEqual(names(rows), ["m", "Y", "z", "A.md", "b.md", "c.md"]);
});

test("children sort the same way, directly under their parent", () => {
  // src has 4 children but shows 2 (the first two sorted: dirs first). Hidden = 6 - 4 = 2.
  const rows = shapeTree([d("src"), f("src/b.py"), d("src/zeta"), f("src/a.py"), d("src/alpha"), f("top.md")]);
  assert.deepEqual(names(rows.slice(0, 4)), ["src", "src/alpha", "src/zeta", "top.md"]);
  assert.deepEqual(rows.slice(0, 4).map((r) => r.depth), [1, 2, 2, 1]);
  assert.equal(rows[4].hidden, 2);
});

test("dotfiles and dotdirs dropped, .github kept", () => {
  const rows = shapeTree([d(".github"), d(".claude"), f(".env"), f(".gitignore"), d("src"), f(".github/CODEOWNERS"), f("src/.hidden"), d(".github/workflows")]);
  assert.deepEqual(names(rows), [".github", ".github/workflows", ".github/CODEOWNERS", "src"]);
});

test("a dotdir's children are dropped with it", () => {
  const rows = shapeTree([d(".claude"), f(".claude/settings.json"), f("README.md")]);
  assert.deepEqual(names(rows), ["README.md"]);
});

test("input is not mutated and a repeated path appears once", () => {
  const input = [f("b"), f("a"), f("a")];
  const copy = JSON.parse(JSON.stringify(input));
  const rows = shapeTree(input);
  assert.deepEqual(input, copy);
  assert.deepEqual(names(rows), ["a", "b"]);
});

test("empty input gives no rows", () => {
  assert.deepEqual(shapeTree([]), []);
});

test("every row has the stated shape", () => {
  const rows = shapeTree([d("src"), f("src/x.py"), f("README.md")]);
  for (const r of rows) {
    assert.deepEqual(Object.keys(r).sort(), ["depth", "name", "path", "type"]);
    assert.ok(["dir", "file"].includes(r.type));
  }
  assert.equal(rows[1].name, "x.py");
});
