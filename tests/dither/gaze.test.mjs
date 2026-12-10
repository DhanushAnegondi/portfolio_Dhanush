// V11: gaze vector, rounding R, pupil offsets, lean, easing (DESIGN.md Character Shared contract, Form B; Hero Composition B).
import { test } from "node:test";
import assert from "node:assert/strict";
import { R, gazeVector, pupilOffset, leanOffset, easeToward } from "../../lib/dither/gaze.js";

// Hand-listed from DESIGN.md: |ox| <= 1, |oy| <= 2, |ox| + |oy| <= 2.
const ELEVEN = ["0,0", "-1,0", "1,0", "0,-1", "0,1", "-1,-1", "-1,1", "1,-1", "1,1", "0,-2", "0,2"];

test("R rounds half away from zero and never returns -0", () => {
  assert.equal(R(0.5), 1);
  assert.equal(R(-0.5), -1);
  assert.equal(R(1.5), 2);
  assert.equal(R(-1.5), -2);
  assert.equal(R(2.5), 3);
  assert.equal(R(0.49), 0);
  assert.ok(Object.is(R(-0.2), 0), "-0.2 rounds to +0");
  assert.ok(Object.is(R(0), 0));
});

test("pupil offset: R rule, per-axis clamp, and the sum-3 corner rule", () => {
  assert.deepEqual(pupilOffset(0.5, 0), { ox: 1, oy: 0 });
  assert.deepEqual(pupilOffset(-0.5, 0), { ox: -1, oy: 0 });
  assert.deepEqual(pupilOffset(0, 0.25), { ox: 0, oy: 1 }, "2 * 0.25 = 0.5 rounds away to 1");
  assert.deepEqual(pupilOffset(0, -0.25), { ox: 0, oy: -1 });
  assert.deepEqual(pupilOffset(0.49, 0.2), { ox: 0, oy: 0 });
  assert.deepEqual(pupilOffset(1, 1), { ox: 1, oy: 1 }, "(1,2) sums to 3, oy moves toward 0");
  assert.deepEqual(pupilOffset(-1, -1), { ox: -1, oy: -1 });
  assert.deepEqual(pupilOffset(0.3, 1), { ox: 0, oy: 2 });
  assert.deepEqual(pupilOffset(5, -9), { ox: 1, oy: -1 }, "out-of-range input clamps then applies the corner rule");
});

test("every gaze in the unit disk lands on one of the eleven positions, and all eleven are reachable", () => {
  const seen = new Set();
  for (let i = -100; i <= 100; i++) {
    for (let j = -100; j <= 100; j++) {
      const gx = i / 100, gy = j / 100;
      if (gx * gx + gy * gy > 1) continue;
      const { ox, oy } = pupilOffset(gx, gy);
      seen.add(`${ox},${oy}`);
    }
  }
  assert.deepEqual([...seen].sort(), [...ELEVEN].sort());
});

// 7x9 eye (spec). Pupil = 3x3 on columns 2+ox..4+ox, rows 3+oy..5+oy.
const EYE = ["..XXX..", ".XXXXX.", "XXXXXXX", "XXXXXXX", "XXXXXXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX.."];
const white = (c, r) => c >= 0 && c < 7 && r >= 0 && r < 9 && EYE[r][c] === "X";

test("pupil never leaves the eye and keeps eye white on every side, for all eleven offsets", () => {
  for (const key of ELEVEN) {
    const [ox, oy] = key.split(",").map(Number);
    for (let r = 3 + oy; r <= 5 + oy; r++) for (let c = 2 + ox; c <= 4 + ox; c++) assert.ok(white(c, r), `pupil px ${c},${r} at ${key}`);
    for (let k = 0; k < 3; k++) {
      assert.ok(white(2 + ox + k, 2 + oy), `above ${key}`);
      assert.ok(white(2 + ox + k, 6 + oy), `below ${key}`);
      assert.ok(white(1 + ox, 3 + oy + k), `left ${key}`);
      assert.ok(white(5 + ox, 3 + oy + k), `right ${key}`);
    }
  }
});

test("lean: lx = R(2 f gx) in -2..2, ly = R(f gy) in -1..1", () => {
  assert.deepEqual(leanOffset(1, 1, 1), { lx: 2, ly: 1 });
  assert.deepEqual(leanOffset(1, -1, -1), { lx: -2, ly: -1 });
  assert.deepEqual(leanOffset(1, 0.25, 0.5), { lx: 1, ly: 1 }, "R(0.5)=1 both");
  assert.deepEqual(leanOffset(0, 1, 1), { lx: 0, ly: 0 }, "f = 0 means no lean");
  assert.deepEqual(leanOffset(0.5, 0.5, 0.4), { lx: 1, ly: 0 });
  assert.deepEqual(leanOffset(1, 9, 9), { lx: 2, ly: 1 }, "clamped");
});

// Canvas rect left 100, top 200, width 256 (s = 4): origin = (100 + 160, 200 + 154) = (260, 354).
const rect = { left: 100, top: 200, width: 256 };

test("gaze vector: unit length at 100px or more, proportional inside 100px, zero at the origin", () => {
  assert.deepEqual(gazeVector(rect, { x: 560, y: 354 }), { gx: 1, gy: 0 });
  assert.deepEqual(gazeVector(rect, { x: 260, y: 304 }), { gx: 0, gy: -0.5 });
  const g = gazeVector(rect, { x: 290, y: 394 }); // d = (30, 40), |d| = 50 -> 0.5 * (0.6, 0.8)
  assert.ok(Math.abs(g.gx - 0.3) < 1e-12 && Math.abs(g.gy - 0.4) < 1e-12);
  const far = gazeVector(rect, { x: 260 + 3000, y: 354 + 4000 });
  assert.ok(Math.abs(far.gx - 0.6) < 1e-12 && Math.abs(far.gy - 0.8) < 1e-12);
  assert.deepEqual(gazeVector(rect, { x: 260, y: 354 }), { gx: 0, gy: 0 });
});

test("gaze vector: no target or a zero-width rect gives 0, and the scale follows the rect width", () => {
  assert.deepEqual(gazeVector(rect, null), { gx: 0, gy: 0 });
  assert.deepEqual(gazeVector({ left: 0, top: 0, width: 0 }, { x: 50, y: 50 }), { gx: 0, gy: 0 });
  // 192px canvas: s = 3, origin = (120, 115.5)
  assert.deepEqual(gazeVector({ left: 0, top: 0, width: 192 }, { x: 220, y: 115.5 }), { gx: 1, gy: 0 });
});

test("easeToward: one 55ms step closes 1 - 1/e of the gap; dt 0 holds; about 90% in 120ms", () => {
  assert.ok(Math.abs(easeToward(0, 1, 55) - 0.6321205588) < 1e-9);
  assert.equal(easeToward(0.3, 1, 0), 0.3);
  const ninety = easeToward(0, 1, 120);
  assert.ok(ninety > 0.88 && ninety < 0.91, `${ninety}`);
  assert.equal(easeToward(2, 2, 16), 2);
});
