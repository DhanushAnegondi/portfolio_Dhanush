// G2-A: CSS duration tokens come back from getComputedStyle as "0.56s", ".56s" or "560ms".
// Expected values are hand-derived from the unit (1s = 1000ms), not from the implementation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { toMs } from "../../lib/motion/duration.js";

test("milliseconds pass through", () => {
  assert.equal(toMs("560ms"), 560);
  assert.equal(toMs("120ms"), 120);
});

test("seconds convert to ms, including a bare leading dot", () => {
  assert.equal(toMs("0.56s"), 560);
  assert.equal(toMs(".56s"), 560);
  assert.equal(toMs("1.1s"), 1100);
  assert.equal(toMs("0.2s"), 200);
});

test("zero is a real value, not a fallback", () => {
  assert.equal(toMs("0s", 999), 0);
  assert.equal(toMs("0ms", 999), 0);
});

test("whitespace is trimmed", () => {
  assert.equal(toMs("  560ms "), 560);
  assert.equal(toMs(" .56s\n"), 560);
});

test("unparsable input returns the fallback (default 0)", () => {
  assert.equal(toMs("", 560), 560);
  assert.equal(toMs("   ", 560), 560);
  assert.equal(toMs("var(--dur-4)", 560), 560);
  assert.equal(toMs("fast", 7), 7);
  assert.equal(toMs(undefined, 3), 3);
  assert.equal(toMs(null), 0);
  assert.equal(toMs("-1s", 560), 560);
});
