// V11: 4x4 Bayer threshold (DESIGN.md Character, Shared contract). Run: node --test "tests/dither/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { BAYER, threshold, isPaper } from "../../lib/dither/bayer.js";

test("Bayer 4x4 matrix equals the DESIGN.md literal", () => {
  assert.deepEqual(
    BAYER.map((r) => [...r]),
    [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]],
  );
});

test("threshold T(x,y) = (B[y mod 4][x mod 4] + 0.5) / 16, tiled", () => {
  assert.equal(threshold(0, 0), 0.5 / 16);
  assert.equal(threshold(1, 0), 8.5 / 16);
  assert.equal(threshold(0, 1), 12.5 / 16);
  assert.equal(threshold(3, 3), 5.5 / 16);
  assert.equal(threshold(4, 4), 0.5 / 16, "x and y wrap at 4");
  assert.equal(threshold(63, 62), (BAYER[2][3] + 0.5) / 16);
});

test("k/16 draws exactly k paper pixels in every 4x4 cell, for all 17 levels", () => {
  for (let k = 0; k <= 16; k++) {
    for (let ty = 0; ty < 64; ty += 4) {
      for (let tx = 0; tx < 64; tx += 4) {
        let paper = 0;
        for (let y = ty; y < ty + 4; y++) for (let x = tx; x < tx + 4; x++) if (isPaper(k, x, y)) paper++;
        assert.equal(paper, k, `k=${k} tile (${tx},${ty})`);
      }
    }
  }
});

test("50% gray (k=8) over the 64x64 buffer is exactly half ink", () => {
  let ink = 0;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (!isPaper(8, x, y)) ink++;
  assert.equal(ink, 2048);
});

test("hand-derived cells: k=1 paints only the B=0 cell; k=3 adds B=1 and B=2", () => {
  assert.equal(isPaper(1, 0, 0), true);
  assert.equal(isPaper(1, 1, 0), false);
  assert.equal(isPaper(2, 2, 0), false, "B=2 needs k>=3");
  assert.equal(isPaper(3, 2, 0), true);
  assert.equal(isPaper(0, 0, 0), false, "k=0 is all ink");
  assert.equal(isPaper(16, 0, 3), true, "k=16 is all paper, even the B=15 cell");
});
