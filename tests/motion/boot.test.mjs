// V9a: motion boot gate. Lenis and GSAP load after first paint, never under reduced motion,
// and a cleanup before the imports land must not create an instance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bootMotion } from "../../lib/motion/boot.js";

function rig({ reduced = false, idle = true } = {}) {
  const imports = [];
  const idleQueue = [];
  const timers = [];
  const win = {
    matchMedia: () => ({ matches: reduced }),
    ...(idle
      ? {
          requestIdleCallback: (fn) => (idleQueue.push(fn), idleQueue.length),
          cancelIdleCallback: (id) => (idleQueue[id - 1] = null),
        }
      : {}),
    setTimeout: (fn) => (timers.push(fn), timers.length),
    clearTimeout: (id) => (timers[id - 1] = null),
    document: { readyState: "complete" },
  };
  const started = [];
  const load = async () => {
    imports.push("load");
    return {
      mount: () => started.push("mount"),
      cleanup: () => started.push("cleanup"),
    };
  };
  return { win, load, imports, idleQueue, timers, started };
}

const flush = () => new Promise((r) => setImmediate(r));

test("nothing is imported before the idle callback", () => {
  const r = rig();
  bootMotion({ win: r.win, load: r.load });
  assert.equal(r.imports.length, 0);
});

test("idle callback loads once and mounts", async () => {
  const r = rig();
  bootMotion({ win: r.win, load: r.load });
  r.idleQueue[0]();
  await flush();
  assert.deepEqual(r.imports, ["load"]);
  assert.deepEqual(r.started, ["mount"]);
});

test("prefers-reduced-motion: reduce never schedules and never imports", async () => {
  const r = rig({ reduced: true });
  bootMotion({ win: r.win, load: r.load });
  assert.equal(r.idleQueue.length, 0);
  assert.equal(r.timers.length, 0);
  await flush();
  assert.equal(r.imports.length, 0);
});

test("cleanup before idle cancels the load", async () => {
  const r = rig();
  const stop = bootMotion({ win: r.win, load: r.load });
  stop();
  assert.equal(r.idleQueue[0], null);
  await flush();
  assert.equal(r.imports.length, 0);
});

test("cleanup while imports are in flight never mounts", async () => {
  const r = rig();
  const stop = bootMotion({ win: r.win, load: r.load });
  r.idleQueue[0]();
  stop();
  await flush();
  assert.deepEqual(r.started, []);
});

test("cleanup after mount runs the controller cleanup", async () => {
  const r = rig();
  const stop = bootMotion({ win: r.win, load: r.load });
  r.idleQueue[0]();
  await flush();
  stop();
  assert.deepEqual(r.started, ["mount", "cleanup"]);
});

test("no requestIdleCallback: falls back to a timer", async () => {
  const r = rig({ idle: false });
  bootMotion({ win: r.win, load: r.load });
  assert.equal(r.timers.length, 1);
  r.timers[0]();
  await flush();
  assert.deepEqual(r.started, ["mount"]);
});
