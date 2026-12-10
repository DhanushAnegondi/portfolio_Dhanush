// V27-A (V25-01): popover bounds are main's box cut to the viewport, less EDGE; the shift keeps a box inside them.
// Expected values are worked by hand from the numbers in each case.
import test from "node:test";
import assert from "node:assert/strict";
import { edgeBounds, edgeShift } from "../../lib/ui/edge-fit.js";

test("bounds are main's box inset by the edge when main sits inside the viewport", () => {
  // main 100..1340 in a 1440 viewport, edge 16: 116..1324, room 1208
  assert.deepEqual(edgeBounds({ mainLeft: 100, mainRight: 1340, clientWidth: 1440, edge: 16 }), { lo: 116, hi: 1324 });
});

test("bounds are cut to the viewport when main is wider than it", () => {
  // main 0..1000 in an 800 viewport: hi is 800 - 16
  assert.deepEqual(edgeBounds({ mainLeft: 0, mainRight: 1000, clientWidth: 800, edge: 16 }), { lo: 16, hi: 784 });
  // main starting left of the viewport: lo is 0 + 16
  assert.deepEqual(edgeBounds({ mainLeft: -50, mainRight: 400, clientWidth: 390, edge: 16 }), { lo: 16, hi: 374 });
});

test("with no main the viewport alone bounds it", () => {
  assert.deepEqual(edgeBounds({ clientWidth: 390, edge: 16 }), { lo: 16, hi: 374 });
});

test("shift is 0 when the box already fits", () => {
  // centre 600, width 200: 500..700 inside 116..1324
  assert.equal(edgeShift({ center: 600, width: 200, lo: 116, hi: 1324 }), 0);
});

test("shift pushes a box right off the left bound", () => {
  // centre 110, width 200: left 10, so 116 - 10 = 106
  assert.equal(edgeShift({ center: 110, width: 200, lo: 116, hi: 1324 }), 106);
});

test("shift pulls a box left off the right bound", () => {
  // centre 1330, width 200: right 1430, so 1324 - 1430 = -106
  assert.equal(edgeShift({ center: 1330, width: 200, lo: 116, hi: 1324 }), -106);
});
