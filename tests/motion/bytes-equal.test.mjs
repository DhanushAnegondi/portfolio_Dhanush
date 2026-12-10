// V23: the dither character repaints on an <html> class or data-theme mutation only when the palette bytes changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bytesEqual } from "../../lib/motion/bytes-equal.js";

test("equal contents are equal, whatever the container", () => {
  assert.equal(bytesEqual(new Uint8ClampedArray([1, 2, 3, 255]), new Uint8ClampedArray([1, 2, 3, 255])), true);
  assert.equal(bytesEqual([], []), true);
});

test("one differing byte, or a different length, is a change", () => {
  assert.equal(bytesEqual(new Uint8ClampedArray([1, 2, 3, 255]), new Uint8ClampedArray([1, 2, 4, 255])), false);
  assert.equal(bytesEqual(new Uint8ClampedArray([1, 2, 3]), new Uint8ClampedArray([1, 2, 3, 255])), false);
});

test("a missing side is a change (first read always counts)", () => {
  assert.equal(bytesEqual(null, new Uint8ClampedArray([1])), false);
  assert.equal(bytesEqual(new Uint8ClampedArray([1]), undefined), false);
});
