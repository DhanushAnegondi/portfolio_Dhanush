// O1-B: the hero ASCII field logic (lib/hero/ascii.js). Expected values are worked by hand from the brief:
// cell 10 x 16 CSS px, typing runs row by row, left to right; reduced motion draws the full field once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CELL, gridSize, tokenStream, buildGlyphs, startTyping, nextCells, retypeCells, shouldAnimate } from "../../lib/hero/ascii.js";
import * as ascii from "../../lib/hero/ascii.js";

test("cell is 10 x 16", () => {
  assert.deepEqual({ w: CELL.w, h: CELL.h }, { w: 10, h: 16 });
});

test("gridSize rounds up so the field covers the box", () => {
  assert.deepEqual(gridSize(1440, 640), { cols: 144, rows: 40 });
  assert.deepEqual(gridSize(390, 500), { cols: 39, rows: 32 }); // 500 / 16 = 31.25 -> 32
  assert.deepEqual(gridSize(391, 16), { cols: 40, rows: 1 });
  assert.deepEqual(gridSize(100, 100, { w: 20, h: 25 }), { cols: 5, rows: 4 });
});

test("gridSize is empty for a zero, negative or non-finite box", () => {
  assert.deepEqual(gridSize(0, 100), { cols: 0, rows: 0 });
  assert.deepEqual(gridSize(100, -5), { cols: 0, rows: 0 });
  assert.deepEqual(gridSize(NaN, 100), { cols: 0, rows: 0 });
});

test("tokenStream is never empty and is deterministic per seed", () => {
  const a = tokenStream(7, 200);
  const b = tokenStream(7, 200);
  const c = tokenStream(8, 200);
  assert.equal(a.length >= 200, true);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(tokenStream(1, 0).length > 0, true);
});

test("tokenStream carries only decorative code-like tokens", () => {
  const s = tokenStream(3, 4000);
  for (const t of ["SELECT", "FROM", "JOIN", "=>", "|>", "::"]) assert.equal(s.includes(t), true, t);
  assert.equal(/[\r\n\t]/.test(s), false);
});

test("buildGlyphs fills cols * rows single characters, deterministic", () => {
  const g = buildGlyphs(12, 5, 42);
  assert.equal(g.length, 60);
  assert.equal(g.every((c) => typeof c === "string" && c.length === 1), true);
  assert.deepEqual(g, buildGlyphs(12, 5, 42));
  assert.equal(g.some((c) => c !== " "), true);
  assert.deepEqual(buildGlyphs(0, 5, 1), []);
});

test("nextCells types left to right, row by row", () => {
  let st = startTyping(4, 3); // 12 cells
  let r = nextCells(st, 5);
  assert.deepEqual(r.cells.map((c) => [c.col, c.row]), [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1]]);
  assert.deepEqual(r.cells.map((c) => c.index), [0, 1, 2, 3, 4]);
  assert.equal(r.done, false);
  r = nextCells(r.state, 5);
  assert.deepEqual(r.cells.map((c) => c.index), [5, 6, 7, 8, 9]);
  assert.deepEqual(r.cells.slice(0, 3).map((c) => [c.col, c.row]), [[1, 1], [2, 1], [3, 1]]);
  r = nextCells(r.state, 5); // only 2 left
  assert.deepEqual(r.cells.map((c) => c.index), [10, 11]);
  assert.equal(r.done, true);
  assert.deepEqual(nextCells(r.state, 5).cells, []);
});

test("nextCells does not mutate the state it is given", () => {
  const st = startTyping(4, 3);
  nextCells(st, 6);
  assert.equal(st.typed, 0);
});

test("retypeCells picks k valid indices, deterministic per seed", () => {
  const a = retypeCells(10, 3, 9);
  assert.equal(a.length, 3);
  assert.equal(a.every((i) => Number.isInteger(i) && i >= 0 && i < 10), true);
  assert.deepEqual(a, retypeCells(10, 3, 9));
  assert.deepEqual(retypeCells(0, 3, 9), []);
});

test("reduced motion decides: static full field, no animation", () => {
  assert.equal(shouldAnimate(true), false);
  assert.equal(shouldAnimate(false), true);
});

// O1-G1: all four edges fade to transparent over the outer 18% (both axes), the radial dimming behind the name stays.
test("fieldWeight is transparent at every edge and corner", () => {
  const w = (c, r) => ascii.fieldWeight(c, r, 100, 40);
  assert.equal(w(0, 20) < 0.01, true); // x = 0.005: left edge
  assert.equal(w(99, 20) < 0.01, true); // right edge
  assert.equal(w(50, 0) < 0.02, true); // y = 0.0125: smooth(0.069) = 0.014, top edge
  assert.equal(w(50, 39) < 0.02, true); // bottom edge
  assert.equal(w(0, 0) < 0.001, true); // corner
});

test("fieldWeight is full strength away from edges and name, dimmed behind the name", () => {
  assert.equal(ascii.fieldWeight(19, 20, 100, 40), 1); // x 0.195 and y 0.5125: past the 18% band, off the name
  assert.equal(ascii.fieldWeight(80, 30, 100, 40), 1);
  const behind = ascii.fieldWeight(49, 17, 100, 40); // x 0.495, y 0.4375: the centre of the dim
  assert.equal(behind > 0.35 && behind < 0.4, true);
});

test("fieldWeight rises monotonically from the edge to the 18% line", () => {
  let prev = -1;
  for (let c = 0; c <= 18; c += 1) {
    const v = ascii.fieldWeight(c, 20, 100, 40);
    assert.equal(v >= prev, true, `col ${c}`);
    prev = v;
  }
});

// O1-G1: a slow re-type swaps a whole token for another whole token of the same length, so no typo-like word appears.
test("retypeToken replaces a whole run with a real token of the same length, nothing else changes", () => {
  const glyphs = [..."SELECT FROM ON ;  "];
  const r = ascii.retypeToken(glyphs, 18, 3, 5); // index 3 sits inside SELECT
  assert.equal(r.start, 0);
  assert.equal(r.text.length, 6);
  assert.equal(ascii.WORDS.includes(r.text), true);
  assert.notEqual(r.text, "SELECT");
  assert.deepEqual(glyphs.slice(r.start + 6), [..." FROM ON ;  "]); // input is not mutated
  assert.equal(glyphs.join(""), "SELECT FROM ON ;  ");
});

test("retypeToken on a space or with no same-length token returns null", () => {
  assert.equal(ascii.retypeToken([..."SELECT FROM"], 11, 6, 1), null); // a space
  assert.equal(ascii.retypeToken([..."ABCDEFGHIJ KL"], 13, 2, 1), null); // 10 letters: no token that long
});

test("retypeToken stays inside its row", () => {
  const g = [..."ON AS ON AS ON AS"]; // cols 6: row 1 is idx 6..11, "ON AS "
  const r = ascii.retypeToken(g, 6, 9, 2); // idx 9 is the A of the AS in row 1
  assert.equal(r.start, 9);
  assert.equal(r.text.length, 2);
});

test("many re-types leave only real tokens (the last run of a row may be cut by the edge)", () => {
  const cols = 60;
  const rows = 6;
  const glyphs = buildGlyphs(cols, rows, 11);
  for (let i = 0; i < 400; i += 1) {
    const at = retypeCells(cols * rows, 1, 1000 + i)[0];
    const r = ascii.retypeToken(glyphs, cols, at, 5000 + i);
    if (r) for (let k = 0; k < r.text.length; k += 1) glyphs[r.start + k] = r.text[k];
  }
  for (let row = 0; row < rows; row += 1) {
    const runs = glyphs.slice(row * cols, row * cols + cols).join("").split(" ").filter(Boolean);
    runs.pop(); // the end of a row may cut a token
    for (const run of runs) assert.equal(ascii.WORDS.includes(run), true, `row ${row}: ${run}`);
  }
});

// O1-K1: AsciiField.js follows the reduced-motion query live and hides under forced colours (read from source).
import { readFileSync } from "node:fs";
const fieldSrc = () => readFileSync(new URL("../../components/home/AsciiField.js", import.meta.url), "utf8");

test("AsciiField subscribes to the reduced-motion media query change and removes the listener on unmount", () => {
  const s = fieldSrc();
  assert.match(s, /matchMedia\(["']\(prefers-reduced-motion: reduce\)["']\)/);
  assert.match(s, /addEventListener\("change"/);
  assert.match(s, /removeEventListener\("change"/);
});

test("AsciiField canvas is hidden in forced-colors mode", () => {
  assert.match(fieldSrc(), /forced-colors:hidden/);
});
