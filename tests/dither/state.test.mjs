// V11: character state machine on an injected clock (idle > hover > hello (1.6s hold) > idle), blink, easing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCharacter } from "../../lib/dither/state.js";

const clock = (t = 0) => ({ t, now() { return this.t; } });
const make = (opts = {}) => { const c = clock(); return { c, ch: createCharacter({ now: () => c.now(), rand: () => 0, ...opts }) }; };

test("idle > hover > idle by pointer; focus-visible also counts as hover", () => {
  const { ch } = make();
  assert.equal(ch.state(), "idle");
  ch.setHover(true);
  assert.equal(ch.state(), "hover");
  ch.setHover(false);
  assert.equal(ch.state(), "idle");
  ch.setFocus(true);
  assert.equal(ch.state(), "hover");
  ch.setHover(true); ch.setFocus(false);
  assert.equal(ch.state(), "hover", "pointer still over");
});

test("press: hello for a 200ms rise plus the 1.6s hold, then idle", () => {
  const { c, ch } = make();
  ch.setHover(true);
  ch.press();
  assert.equal(ch.state(), "hello");
  c.t = 1799; assert.equal(ch.state(), "hello");
  c.t = 1800; assert.equal(ch.state(), "hover", "hello clears in one frame; the pointer is still over");
  ch.setHover(false);
  assert.equal(ch.state(), "idle");
});

test("hello then idle with no hover: idle at exactly 1800ms", () => {
  const { c, ch } = make();
  ch.press();
  c.t = 1799; assert.equal(ch.state(), "hello");
  c.t = 1800; assert.equal(ch.state(), "idle");
});

test("a press during hello restarts the hold", () => {
  const { c, ch } = make();
  ch.press();
  c.t = 1000; ch.press();
  c.t = 2599; assert.equal(ch.state(), "hello");
  c.t = 2600; assert.equal(ch.state(), "idle");
});

test("bubble progress: null outside hello, 0 at press, ~0.966 at 100ms, 1 from 200ms to the clear", () => {
  const { c, ch } = make();
  assert.equal(ch.tick({ gx: 0, gy: 0 }).bubble, null);
  ch.press();
  assert.equal(ch.tick({ gx: 0, gy: 0 }).bubble, 0);
  c.t = 100;
  const mid = ch.tick({ gx: 0, gy: 0 }).bubble;
  assert.ok(Math.abs(mid - 0.966) < 0.01, `${mid}`);
  c.t = 200; assert.equal(ch.tick({ gx: 0, gy: 0 }).bubble, 1);
  c.t = 1799; assert.equal(ch.tick({ gx: 0, gy: 0 }).bubble, 1);
  c.t = 1800; assert.equal(ch.tick({ gx: 0, gy: 0 }).bubble, null);
});

test("reduced motion: bubble in place at once, same 1.6s hold", () => {
  const { c, ch } = make({ reduced: true });
  ch.press();
  assert.equal(ch.tick({ gx: 0, gy: 0 }).bubble, 1);
  c.t = 1599; assert.equal(ch.state(), "hello");
  c.t = 1600; assert.equal(ch.state(), "idle");
  assert.equal(ch.tick({ gx: 0, gy: 0 }).bubble, null);
});

test("blink: shut for 120ms after a gap of 2.5s (rand 0), then the next gap runs from the end", () => {
  const { c, ch } = make();
  const shutAt = (t) => { c.t = t; return ch.tick({ gx: 0, gy: 0 }).shut; };
  assert.equal(shutAt(0), false);
  assert.equal(shutAt(2499), false);
  assert.equal(shutAt(2500), true);
  assert.equal(shutAt(2619), true);
  assert.equal(shutAt(2620), false);
  assert.equal(shutAt(5119), false, "next gap 2500ms from 2620");
  assert.equal(shutAt(5120), true);
});

test("blink gap stays in [2.5s, 6s) for any random draw", () => {
  const { c, ch } = make({ rand: () => 0.999999999 });
  ch.tick({ gx: 0, gy: 0 });
  c.t = 5999; assert.equal(ch.tick({ gx: 0, gy: 0 }).shut, false, "gap is below 6000");
  c.t = 6000; assert.equal(ch.tick({ gx: 0, gy: 0 }).shut, true, "latest start is just under 6000");
  c.t = 6119; assert.equal(ch.tick({ gx: 0, gy: 0 }).shut, true);
  c.t = 6120; assert.equal(ch.tick({ gx: 0, gy: 0 }).shut, false);
});

test("reduced motion: no blink, no bob, no lean, gaze snaps to the target", () => {
  const { c, ch } = make({ reduced: true });
  ch.setHover(true);
  for (let t = 0; t < 20000; t += 100) {
    c.t = t;
    const p = ch.tick({ gx: -1, gy: 0.5 });
    assert.equal(p.shut, false);
    assert.equal(p.bob, 0);
    assert.equal(p.lx, 0);
    assert.equal(p.ly, 0);
    assert.equal(p.gx, -1);
    assert.equal(p.gy, 0.5);
    assert.deepEqual([p.ox, p.oy], [-1, 1]);
  }
});

test("gaze: first tick snaps, then eases 1 - 1/e per 55ms", () => {
  const { c, ch } = make();
  let p = ch.tick({ gx: 0, gy: 0 });
  assert.equal(p.gx, 0);
  c.t = 55;
  p = ch.tick({ gx: 1, gy: 0 });
  assert.ok(Math.abs(p.gx - 0.6321205588) < 1e-9);
  assert.equal(p.ox, 1, "R(0.632) = 1");
});

test("lean: f eases toward 1 while hovered, lx = R(2 f gx); returns to 0 after leaving", () => {
  const { c, ch } = make();
  ch.tick({ gx: 1, gy: 0 });
  assert.equal(ch.tick({ gx: 1, gy: 0 }).lx, 0, "no lean when idle");
  ch.setHover(true);
  let p;
  for (let t = 16; t <= 1000; t += 16) { c.t = t; p = ch.tick({ gx: 1, gy: 0 }); }
  assert.ok(p.f > 0.99);
  assert.equal(p.lx, 2);
  ch.setHover(false);
  for (let t = 1016; t <= 2000; t += 16) { c.t = t; p = ch.tick({ gx: 1, gy: 0 }); }
  assert.equal(p.lx, 0);
});

test("pose at a given clock is deterministic: same script, same pose", () => {
  const run = () => {
    const { c, ch } = make({ rand: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })() });
    const out = [];
    ch.setHover(true);
    for (let t = 0; t < 8000; t += 16) { c.t = t; if (t === 3200) ch.press(); out.push(JSON.stringify(ch.tick({ gx: Math.sin(t / 900), gy: Math.cos(t / 700) / 2 }))); }
    return out.join("|");
  };
  assert.equal(run(), run());
});
