// V9a: reduced-motion map. Expected values are the DESIGN.md "Reduced motion" table, hand-copied.
import { test } from "node:test";
import assert from "node:assert/strict";
import { REDUCED, prefersReducedMotion } from "../../lib/motion/reduced.js";

test("map equals the DESIGN.md reduced column", () => {
  assert.deepEqual(REDUCED, {
    lenis: "off",
    reveals: "none",
    blurReveal: "plain-text",
    character: "static-frame",
    dockIndicator: "instant",
    cardFolder: "opacity-swap",
    timelineDisclosure: "instant",
    listFade: "static",
    themeSwitch: "instant",
    hoverCardChat: "instant",
    palette: "instant",
  });
});

test("no reduced entry keeps motion", () => {
  for (const [k, v] of Object.entries(REDUCED)) {
    assert.ok(!/spring|stagger|tilt|crossfade|rise|inertial/.test(v), `${k} still moves: ${v}`);
  }
});

test("prefersReducedMotion reads the media query, and is false without matchMedia", () => {
  const seen = [];
  const win = (matches) => ({
    matchMedia: (q) => {
      seen.push(q);
      return { matches };
    },
  });
  assert.equal(prefersReducedMotion(win(true)), true);
  assert.equal(prefersReducedMotion(win(false)), false);
  assert.equal(seen[0], "(prefers-reduced-motion: reduce)");
  assert.equal(prefersReducedMotion({}), false);
  assert.equal(prefersReducedMotion(undefined), false);
});

test("every reduced value is one of the no-motion words (hand-copied from the DESIGN.md Reduced column)", () => {
  const NO_MOTION = ["off", "none", "plain-text", "static-frame", "instant", "opacity-swap", "static"];
  for (const [k, v] of Object.entries(REDUCED)) assert.ok(NO_MOTION.includes(v), `${k}: ${v}`);
});
