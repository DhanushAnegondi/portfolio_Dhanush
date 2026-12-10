// V23: per-section reveal config (DESIGN.md Motion: "section head and first block fade up 12px once",
// never the h1 or the dock) and its reduced-motion mapping. Expected values are hand-copied from DESIGN.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { REVEALS, revealFor, startsBelowFold } from "../../lib/motion/reveals.js";
import { REDUCED } from "../../lib/motion/reduced.js";

const SECTIONS_WITH_REVEAL = ["experience", "projects", "stack", "contact", "now"];

test("every Reveal section has a config: fade up 12px once, --dur-4, ease-out, top 88%", () => {
  assert.deepEqual(Object.keys(REVEALS).sort(), [...SECTIONS_WITH_REVEAL].sort());
  for (const id of SECTIONS_WITH_REVEAL) {
    const c = revealFor(id, { reduced: false });
    assert.deepEqual(
      c,
      { y: 12, once: true, durToken: "--dur-4", durFallbackMs: 560, ease: "0.23,1,0.32,1", start: "top 88%", startAt: 0.88 },
      id,
    );
  }
});

test("the hero (id top), the dock and unknown ids never reveal", () => {
  for (const id of ["top", "dock", "nope", "", undefined, null]) {
    assert.equal(revealFor(id, { reduced: false }), null, String(id));
  }
});

test("reduced motion returns no reveal for every section", () => {
  for (const id of SECTIONS_WITH_REVEAL) assert.equal(revealFor(id, { reduced: true }), null, id);
});

test("the reveal path follows the reduced map: only reveals:none suppresses", () => {
  assert.equal(REDUCED.reveals, "none");
});

test("configs are frozen", () => {
  assert.ok(Object.isFrozen(REVEALS));
  for (const id of SECTIONS_WITH_REVEAL) assert.ok(Object.isFrozen(REVEALS[id]), id);
});

test("startsBelowFold hides only a block whose top is at or past 88% of the viewport", () => {
  assert.equal(startsBelowFold(792, 900, 0.88), true);
  assert.equal(startsBelowFold(791, 900, 0.88), false);
  assert.equal(startsBelowFold(-40, 900, 0.88), false);
  assert.equal(startsBelowFold(2400, 900, 0.88), true);
});
