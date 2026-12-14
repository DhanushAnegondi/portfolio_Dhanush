import { test } from "node:test";
import assert from "node:assert/strict";
import { createPacer, STEP_HOLD_MS } from "../../lib/chat-ui/pace.js";

// A manual clock: timers fire in time order when the clock is advanced.
function clock() {
  let t = 0;
  let id = 0;
  const timers = new Map();
  return {
    now: () => t,
    setTimer: (fn, ms) => { timers.set(++id, { at: t + ms, fn }); return id; },
    clearTimer: (i) => timers.delete(i),
    pending: () => timers.size,
    advance(ms) {
      const end = t + ms;
      for (;;) {
        const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        timers.delete(next[0]);
        t = next[1].at;
        next[1].fn();
      }
      t = end;
    },
  };
}
const make = () => {
  const c = clock();
  const got = [];
  const p = createPacer({ now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, deliver: (e) => got.push([c.now(), e]) });
  return { c, got, p };
};

test("the hold is 350 ms", () => assert.equal(STEP_HOLD_MS, 350));

test("the first event waits for the reading step to have been visible 350 ms", () => {
  const { c, got, p } = make();
  p.push("search");
  c.advance(349);
  assert.deepEqual(got, []);
  c.advance(1);
  assert.deepEqual(got, [[350, "search"]]);
});

test("an event that arrives after a long gap is shown at once", () => {
  const { c, got, p } = make();
  c.advance(2000);
  p.push("search");
  assert.deepEqual(got, [[2000, "search"]]);
});

test("a burst is shown in order, 350 ms apart, none dropped", () => {
  const { c, got, p } = make();
  c.advance(1000);
  p.push("a");
  p.push("b");
  p.push("c");
  c.advance(2000);
  assert.deepEqual(got, [[1000, "a"], [1350, "b"], [1700, "c"]]);
});

test("idle() resolves only after the queue is shown and the last step has been held 350 ms", async () => {
  const { c, p } = make();
  c.advance(1000);
  p.push("a");
  p.push("b");
  let done = false;
  p.idle().then(() => { done = true; });
  c.advance(349);
  await Promise.resolve();
  assert.equal(done, false, "b not yet shown");
  c.advance(1); // b shown at 1350
  await Promise.resolve();
  assert.equal(done, false, "b has not been held yet");
  c.advance(349);
  await Promise.resolve();
  assert.equal(done, false);
  c.advance(1); // 1700
  await Promise.resolve();
  assert.equal(done, true);
});

test("idle() with nothing queued and a long-visible step resolves at once", async () => {
  const { c, p } = make();
  c.advance(5000);
  let done = false;
  p.idle().then(() => { done = true; });
  await Promise.resolve();
  assert.equal(done, true);
});

test("cancel drops queued events, clears the timer and resolves waiters", async () => {
  const { c, got, p } = make();
  p.push("a");
  let done = false;
  p.idle().then(() => { done = true; });
  p.cancel();
  c.advance(5000);
  await Promise.resolve();
  assert.deepEqual(got, []);
  assert.equal(c.pending(), 0);
  assert.equal(done, true);
});
