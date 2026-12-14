// V6c: tooltip state machine (DESIGN.md Motion: 400ms first wait, 600ms instant window after a close;
// Accessibility SC 1.4.13: dismissible with Escape, hoverable, persistent). Fake clock, no timers.
import test from "node:test";
import assert from "node:assert/strict";
import {
  createTooltipMachine,
  createTooltipGroup,
  TOOLTIP_DELAY,
  SKIP_WINDOW,
  CLOSE_GRACE,
} from "../../lib/ui/tooltip-machine.js";

function fakeClock() {
  let t = 0;
  let id = 0;
  const timers = new Map();
  return {
    now: () => t,
    setTimeout(fn, ms) { timers.set(++id, { at: t + ms, fn }); return id; },
    clearTimeout(h) { timers.delete(h); },
    tick(ms) {
      const end = t + ms;
      for (;;) {
        const due = [...timers].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        t = due[1].at;
        due[1].fn();
      }
      t = end;
    },
    pending: () => timers.size,
  };
}
const mouse = { pointerType: "mouse" };

test("the spec numbers are 400, 600 and 100", () => {
  assert.equal(TOOLTIP_DELAY, 400);
  assert.equal(SKIP_WINDOW, 600);
  assert.equal(CLOSE_GRACE, 100);
});

test("hover opens after the 400ms delay, not before", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.pointerEnterTrigger(mouse);
  c.tick(399);
  assert.equal(m.snapshot().open, false);
  c.tick(1);
  assert.equal(m.snapshot().open, true);
});

test("keyboard focus opens at once; focus without :focus-visible does not; pointer hover keeps the delay", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.focus({ visible: false });
  c.tick(5000);
  assert.equal(m.snapshot().open, false);
  m.focus({ visible: true });
  assert.equal(m.snapshot().open, true);
  assert.equal(c.pending(), 0);
  m.blur();
  const h = createTooltipMachine({ clock: c });
  h.pointerEnterTrigger(mouse);
  assert.equal(h.snapshot().open, false);
});

test("after Escape, focus-visible on a new focus opens at once again", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.focus({ visible: true });
  m.escape();
  assert.equal(m.snapshot().open, false);
  m.blur();
  m.focus({ visible: true });
  assert.equal(m.snapshot().open, true);
});

test("hoverable: moving trigger to tooltip inside the grace keeps it open, and it stays open indefinitely", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.pointerEnterTrigger(mouse);
  c.tick(400);
  m.pointerLeaveTrigger();
  c.tick(CLOSE_GRACE - 1);
  m.pointerEnterTooltip();
  c.tick(60000);
  assert.equal(m.snapshot().open, true);
  m.pointerLeaveTooltip();
  c.tick(CLOSE_GRACE - 1);
  assert.equal(m.snapshot().open, true);
  c.tick(1);
  assert.equal(m.snapshot().open, false);
});

test("leaving both closes after exactly the grace", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.pointerEnterTrigger(mouse);
  c.tick(400);
  m.pointerLeaveTrigger();
  c.tick(99);
  assert.equal(m.snapshot().open, true);
  c.tick(1);
  assert.equal(m.snapshot().open, false);
});

test("a hover shorter than the delay never opens", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.pointerEnterTrigger(mouse);
  c.tick(200);
  m.pointerLeaveTrigger();
  c.tick(5000);
  assert.equal(m.snapshot().open, false);
});

test("Escape closes at once, focus stays, and it does not reopen until a new enter or focus", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.focus({ visible: true });
  m.pointerEnterTrigger(mouse);
  c.tick(400);
  assert.equal(m.snapshot().open, true);
  m.escape();
  assert.equal(m.snapshot().open, false);
  assert.equal(m.snapshot().focused, true);
  c.tick(5000);
  assert.equal(m.snapshot().open, false);
  m.pointerLeaveTrigger();
  m.pointerEnterTrigger(mouse);
  c.tick(400);
  assert.equal(m.snapshot().open, true);
});

test("Escape while the delay is pending cancels the open", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.pointerEnterTrigger(mouse);
  c.tick(200);
  m.escape();
  c.tick(5000);
  assert.equal(m.snapshot().open, false);
});

test("touch never opens, however long; a later mouse hover still works", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.pointerEnterTrigger({ pointerType: "touch" });
  c.tick(60000);
  assert.equal(m.snapshot().open, false);
  assert.equal(c.pending(), 0);
  m.pointerLeaveTrigger();
  m.pointerEnterTrigger(mouse);
  c.tick(400);
  assert.equal(m.snapshot().open, true);
});

test("blur closes at once when nothing is hovered, and not while the pointer is on the trigger", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  m.focus({ visible: true });
  c.tick(400);
  m.blur();
  assert.equal(m.snapshot().open, false);
  m.focus({ visible: true });
  m.pointerEnterTrigger(mouse);
  c.tick(400);
  m.blur();
  assert.equal(m.snapshot().open, true);
});

test("after one closes, the next in the group opens instantly for 600ms, then waits 400 again", () => {
  const c = fakeClock();
  const group = createTooltipGroup();
  const a = createTooltipMachine({ clock: c, group });
  const b = createTooltipMachine({ clock: c, group });
  a.pointerEnterTrigger(mouse);
  c.tick(400);
  a.pointerLeaveTrigger();
  c.tick(CLOSE_GRACE);
  assert.equal(a.snapshot().open, false);
  c.tick(SKIP_WINDOW - 1);
  b.pointerEnterTrigger(mouse);
  assert.equal(b.snapshot().open, true);
  b.pointerLeaveTrigger();
  c.tick(CLOSE_GRACE + SKIP_WINDOW + 1);
  a.pointerEnterTrigger(mouse);
  c.tick(399);
  assert.equal(a.snapshot().open, false);
  c.tick(1);
  assert.equal(a.snapshot().open, true);
});

test("subscribers hear each change once; destroy cancels pending timers", () => {
  const c = fakeClock();
  const m = createTooltipMachine({ clock: c });
  const seen = [];
  const off = m.subscribe((s) => seen.push(s.open));
  m.pointerEnterTrigger(mouse);
  c.tick(400);
  m.escape();
  assert.deepEqual(seen, [true, false]);
  off();
  m.pointerLeaveTrigger();
  m.pointerEnterTrigger(mouse);
  m.destroy();
  assert.equal(c.pending(), 0);
});
