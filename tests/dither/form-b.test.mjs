// V11: Form B, the pipe mouth (DESIGN.md Character, Form B). Expectations are hand-derived from the spec text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { PAPER, INK, DARK, LIGHT, N, createFrame, drawFrame, pipeLayers, restPose, bubbleCurve, idleBob } from "../../lib/dither/form-b.js";

const at = (f, x, y) => f[y * N + x];
const frameOf = (pose) => { const f = createFrame(); drawFrame(f, pose); return f; };
const rest = () => frameOf(restPose());
const sha = (b) => createHash("sha256").update(b).digest("hex");

test("codes and buffer size", () => {
  assert.equal(N, 64);
  assert.deepEqual([PAPER, INK, DARK, LIGHT], [0, 1, 2, 3]);
  assert.equal(createFrame().length, 4096);
});

test("determinism: same pose gives identical bytes, and drawing never leaks state between poses", () => {
  const busy = { ...restPose(), ox: 1, oy: -1, lx: 2, ly: 1, bob: -1, shut: true, bubble: 0.4 };
  const a = frameOf(busy), b = frameOf(busy);
  assert.equal(sha(a), sha(b));
  const before = sha(rest());
  drawFrame(createFrame(), busy);
  assert.equal(sha(rest()), before, "a busy pose in between does not change the rest frame");
  const reuse = createFrame();
  drawFrame(reuse, busy);
  drawFrame(reuse, restPose());
  assert.equal(sha(reuse), before, "a reused buffer is fully overwritten");
});

test("output holds only the four codes", () => {
  for (const pose of [restPose(), { ...restPose(), bubble: 1 }, { ...restPose(), shut: true, bubble: 0.3 }]) {
    for (const v of frameOf(pose)) assert.ok(v >= 0 && v <= 3);
  }
});

test("rows 0-19 are paper at rest, and nothing is drawn at x 60-63", () => {
  const f = rest();
  for (let y = 0; y < 20; y++) for (let x = 0; x < 64; x++) assert.equal(at(f, x, y), PAPER, `(${x},${y})`);
  for (let y = 0; y < 64; y++) for (let x = 60; x < 64; x++) assert.equal(at(f, x, y), PAPER, `(${x},${y})`);
});

test("eight bolts: 2x2 ink blocks at the listed top-left pixels", () => {
  const bolts = [[56, 37], [51, 48], [39, 52], [27, 48], [22, 37], [27, 26], [39, 22], [51, 26]];
  const f = rest();
  for (const [bx, by] of bolts) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) assert.equal(at(f, bx + dx, by + dy), INK, `bolt ${bx},${by}`);
});

test("flange edge is a 2px ink crescent at the lower left; face outline closes the right side", () => {
  const f = rest();
  assert.equal(at(f, 18, 40), INK);
  assert.equal(at(f, 19, 40), INK);
  assert.equal(at(f, 59, 37), INK, "rightmost face pixel is outline");
  assert.equal(at(f, 60, 37), PAPER, "ground beyond the flange");
});

test("pipe layers: k values hand-derived from the shading rules", () => {
  const { k } = pipeLayers();
  assert.equal(k[28 * N + 50], 14, "face, upper right: 11 + 3 cos(0.049) -> 14");
  assert.equal(k[48 * N + 30], 8, "face, lower left: 11 + 3 cos(~pi) -> 8");
  assert.equal(k[40 * N + 18], 0, "flange edge");
  assert.equal(k[37 * N + 59], 0, "face outline");
  assert.equal(k[60 * N + 5], 5, "body, t = 29: R(5 - 2 (-0.462) - 3 * 29 / 64) = 5");
  assert.equal(k[62 * N + 0], 5, "body pixel on the left buffer edge is not outlined: off-buffer counts as pipe");
  assert.equal(k[10 * N + 10], -1, "ground");
  assert.equal(k[19 * N + 40], -1, "row 19 is ground");
});

test("face pixels dither by the Bayer rule: (50,28) is paper, and every k=14 face pixel is ink only where B >= 14", () => {
  const f = rest();
  assert.equal(at(f, 50, 28), PAPER, "B[0][2] = 2 < 14");
  const { k } = pipeLayers();
  let checked = 0;
  for (let y = 21; y < 54; y++) for (let x = 21; x < 58; x++) {
    if (k[y * N + x] !== 14) continue;
    if (((x + 0.5 - 40) / 14) ** 2 + ((y + 0.5 - 39) / 12) ** 2 <= 1) continue; // bore is never dithered
    const b = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][y % 4][x % 4];
    const v = at(f, x, y);
    if (v === PAPER || v === INK) { assert.equal(v, b <= 13 ? PAPER : INK, `(${x},${y})`); checked++; }
  }
  assert.ok(checked > 20, `only ${checked} k=14 pixels checked`);
});

test("bore: interior dark, rim ink, centre between the eyes is dark (bore ellipse c (40,39) r (14,12))", () => {
  const f = rest();
  const inBore = (x, y) => ((x + 0.5 - 40) / 14) ** 2 + ((y + 0.5 - 39) / 12) ** 2 <= 1;
  const eye = (x, y) => [30, 43].some((ex) => x >= ex && x < ex + 7 && y >= 34 && y < 43);
  let rim = 0, interior = 0;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    if (!inBore(x, y)) continue;
    const isRim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inBore(x + dx, y + dy));
    if (isRim) { assert.equal(at(f, x, y), INK, `rim ${x},${y}`); rim++; }
    else if (!eye(x, y)) { assert.equal(at(f, x, y), DARK, `interior ${x},${y}`); interior++; }
  }
  assert.ok(rim > 50 && interior > 200);
  assert.equal(at(f, 40, 39), DARK);
});

test("eyes at rest: 7x9 bitmaps at (30,34) and (43,34); whites light, pupils dark, corners bore", () => {
  const f = rest();
  const EYE = ["..XXX..", ".XXXXX.", "XXXXXXX", "XXXXXXX", "XXXXXXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX.."];
  for (const ex of [30, 43]) for (let r = 0; r < 9; r++) for (let c = 0; c < 7; c++) {
    const pupil = c >= 2 && c <= 4 && r >= 3 && r <= 5;
    const want = EYE[r][c] !== "X" ? DARK : pupil ? DARK : LIGHT;
    assert.equal(at(f, ex + c, 34 + r), want, `eye ${ex} col ${c} row ${r}`);
  }
});

test("pupil offsets move the 3x3 block; both eyes share one offset", () => {
  const f = frameOf({ ...restPose(), ox: -1, oy: 2 });
  for (const ex of [30, 43]) {
    assert.equal(at(f, ex + 1, 34 + 5), DARK, "pupil top-left (col 1, row 5)");
    assert.equal(at(f, ex + 3, 34 + 7), DARK, "pupil bottom-right (col 3, row 7)");
    assert.equal(at(f, ex + 4, 34 + 6), LIGHT, "former pupil column is white now");
    assert.equal(at(f, ex + 3, 34 + 3), LIGHT, "former pupil row is white now");
  }
});

test("eye pair moves with lean and bob: top-left (30 + lx, 34 + ly + bob)", () => {
  const f = frameOf({ ...restPose(), lx: 2, ly: 1, bob: -1 });
  // left eye top-left = (32, 34); its row 2 col 0 is white at (32, 36)
  assert.equal(at(f, 32, 36), LIGHT);
  assert.equal(at(f, 30, 36), DARK, "old column is bore now");
  assert.equal(at(f, 45 + 3, 34 + 1 + (-1) + 0), LIGHT, "right eye top row middle at (45, 34): col 3 row 0 -> (48, 34)");
});

test("every eye pixel stays inside the bore and off its rim for all lx, ly, bob", () => {
  const EYE = ["..XXX..", ".XXXXX.", "XXXXXXX", "XXXXXXX", "XXXXXXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX.."];
  const inBore = (x, y) => ((x + 0.5 - 40) / 14) ** 2 + ((y + 0.5 - 39) / 12) ** 2 <= 1;
  for (let lx = -2; lx <= 2; lx++) for (let ly = -1; ly <= 1; ly++) for (const bob of [0, -1]) for (const ex of [30, 43]) {
    for (let r = 0; r < 9; r++) for (let c = 0; c < 7; c++) {
      if (EYE[r][c] !== "X") continue;
      const x = ex + lx + c, y = 34 + ly + bob + r;
      const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inBore(x + dx, y + dy));
      assert.ok(inBore(x, y) && !rim, `lx ${lx} ly ${ly} bob ${bob} eye ${ex} px ${x},${y}`);
    }
  }
});

test("blink: a shut eye draws only its row 4 as a 7px light slit", () => {
  const f = frameOf({ ...restPose(), shut: true });
  for (const ex of [30, 43]) for (let r = 0; r < 9; r++) for (let c = 0; c < 7; c++) {
    assert.equal(at(f, ex + c, 34 + r), r === 4 ? LIGHT : DARK, `col ${c} row ${r}`);
  }
});

// Bubble expectation built from the spec's words, not from the module. o = ink, f = paper fill, . = not drawn.
const GLYPHS = {
  h: ["X....", "X....", "X.XX.", "XX..X", "X...X", "X...X", "X...X"],
  e: [".....", ".....", ".XXX.", "X...X", "XXXXX", "X....", ".XXX."],
  l: [".XX..", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
  o: [".....", ".....", ".XXX.", "X...X", "X...X", "X...X", ".XXX."],
};
function bubbleRows() {
  const rows = [];
  rows[2] = "." + "o".repeat(33) + ".";
  for (const y of [3, 4, 12, 13]) rows[y] = "o" + "f".repeat(33) + "o";
  for (let y = 5; y <= 11; y++) {
    const text = [...("hello")].map((ch) => GLYPHS[ch][y - 5].replace(/X/g, "o").replace(/\./g, "f")).join("f");
    rows[y] = "o" + "ff" + text + "ff" + "o";
  }
  rows[14] = "." + "o".repeat(5) + "fff" + "o".repeat(25) + ".";
  rows[15] = ".".repeat(5) + "o" + "fff" + "o" + ".".repeat(25);
  rows[16] = ".".repeat(5) + "offo" + ".".repeat(26);
  rows[17] = ".".repeat(5) + "ofo" + ".".repeat(27);
  rows[18] = ".".repeat(5) + "oo" + ".".repeat(28);
  return rows;
}

test("hello bubble in place (progress 1): every pixel of x 28-62, y 2-18 matches the spec, nothing else changes", () => {
  const rows = bubbleRows();
  for (let y = 2; y <= 18; y++) assert.equal(rows[y].length, 35, `row ${y} width`);
  const f = frameOf({ ...restPose(), bubble: 1 });
  const base = rest();
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const ch = x >= 28 && x <= 62 && y >= 2 && y <= 18 ? rows[y][x - 28] : ".";
    const want = ch === "o" ? INK : ch === "f" ? PAPER : at(base, x, y);
    assert.equal(at(f, x, y), want, `(${x},${y}) '${ch}'`);
  }
  assert.equal(at(f, 34, 18), INK, "tail tip");
  assert.equal(at(f, 34, 20), at(base, 34, 20), "one row clear of the flange (y 20)");
});

test("bubble rising: progress 0 puts the tip at y 36 inside the bore, 0.9 scale, nearest neighbour", () => {
  const f = frameOf({ ...restPose(), bubble: 0 }), base = rest();
  assert.equal(at(f, 34, 36), INK, "tail tip pixel");
  assert.equal(at(f, 34, 35), PAPER, "tail fill one row above the tip: source (34, 17)");
  assert.equal(at(f, 33, 35), INK, "tail outline, source (33, 17)");
  for (let y = 0; y < 22; y++) for (let x = 0; x < 64; x++) assert.equal(at(f, x, y), at(base, x, y), `nothing above the bubble top, (${x},${y})`);
  for (let x = 30; x <= 58; x++) assert.equal(at(f, x, 22), INK, `top outline row 22 at x ${x}: source y 2, 0.9 scale about the tip`);
});

test("bubble curve: --ease-out cubic-bezier(0.23, 1, 0.32, 1), 0 at 0, 1 at 1, ~0.966 at 0.5", () => {
  assert.equal(bubbleCurve(0), 0);
  assert.equal(bubbleCurve(1), 1);
  assert.equal(bubbleCurve(2), 1);
  assert.ok(Math.abs(bubbleCurve(0.5) - 0.966) < 0.01, `${bubbleCurve(0.5)}`);
  let prev = 0;
  for (let i = 1; i <= 100; i++) { const v = bubbleCurve(i / 100); assert.ok(v >= prev); prev = v; }
});

test("idle bob: -R((1 + sin(2 pi t / 3200)) / 2), 3.2s cycle", () => {
  assert.equal(idleBob(800), -1, "sin = 1");
  assert.equal(idleBob(2400), 0, "sin = -1");
  assert.equal(idleBob(800 + 3200), -1);
  assert.equal(idleBob(2400 + 6400), 0);
});
