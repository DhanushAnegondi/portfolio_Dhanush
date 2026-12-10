// V9a: Lenis + GSAP lifecycle with fakes. StrictMode runs mount, cleanup, mount; the controller
// must leave exactly one live instance and one ticker callback, and clean all of it up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createLenisController } from "../../lib/motion/lenis-lifecycle.js";

function rig() {
  const log = [];
  const instances = [];
  class FakeLenis {
    constructor(opts) {
      this.opts = opts;
      this.destroyed = false;
      this.handlers = [];
      this.rafCalls = [];
      instances.push(this);
    }
    on(name, fn) {
      this.handlers.push([name, fn]);
      return () => log.push("off:" + name);
    }
    raf(t) {
      this.rafCalls.push(t);
    }
    resize() {
      log.push("lenis.resize");
    }
    destroy() {
      this.destroyed = true;
      log.push("lenis.destroy");
    }
  }
  const ticker = {
    cbs: [],
    add(cb) {
      this.cbs.push(cb);
    },
    remove(cb) {
      this.cbs = this.cbs.filter((c) => c !== cb);
      log.push("ticker.remove");
    },
    lagSmoothing(...a) {
      log.push("lag:" + a.join(","));
    },
  };
  const gsap = { ticker };
  const ScrollTrigger = {
    update: () => {},
    refresh: () => log.push("st.refresh"),
  };
  const observers = [];
  class FakeRO {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      this.disconnected = false;
      observers.push(this);
    }
    observe(el) {
      this.targets.push(el);
    }
    disconnect() {
      this.disconnected = true;
      log.push("ro.disconnect");
    }
  }
  const main = { tag: "main" };
  const ctl = createLenisController({
    Lenis: FakeLenis,
    gsap,
    ScrollTrigger,
    ResizeObserver: FakeRO,
    getMain: () => main,
  });
  return { ctl, log, instances, gsap, ticker, observers, main, ScrollTrigger };
}

test("double mount gives one instance and one ticker callback", () => {
  const r = rig();
  const a = r.ctl.mount();
  const b = r.ctl.mount();
  assert.equal(a, b);
  assert.equal(r.instances.length, 1);
  assert.equal(r.ticker.cbs.length, 1);
  assert.equal(r.observers.length, 1);
});

test("StrictMode mount, cleanup, mount leaves one live instance", () => {
  const r = rig();
  r.ctl.mount();
  r.ctl.cleanup();
  r.ctl.mount();
  assert.equal(r.instances.length, 2);
  assert.equal(r.instances.filter((i) => !i.destroyed).length, 1);
  assert.equal(r.ticker.cbs.length, 1);
  assert.equal(r.ctl.get(), r.instances[1]);
});

test("cleanup destroys Lenis, removes the exact ticker callback, disconnects the observer", () => {
  const r = rig();
  r.ctl.mount();
  const cb = r.ticker.cbs[0];
  r.ctl.cleanup();
  assert.equal(r.instances[0].destroyed, true);
  assert.equal(r.ticker.cbs.includes(cb), false);
  assert.equal(r.ticker.cbs.length, 0);
  assert.equal(r.observers[0].disconnected, true);
  assert.ok(r.log.includes("off:scroll"), "scroll subscription removed");
  assert.equal(r.ctl.get(), null);
  r.ctl.cleanup(); // second cleanup is a no-op
  assert.equal(r.log.filter((l) => l === "lenis.destroy").length, 1);
});

test("ticker callback feeds Lenis in ms and Lenis drives ScrollTrigger.update", () => {
  const r = rig();
  r.ctl.mount();
  r.ticker.cbs[0](1.5); // gsap time is seconds
  assert.deepEqual(r.instances[0].rafCalls, [1500]);
  assert.equal(r.instances[0].opts.autoRaf, false);
  assert.ok(r.log.includes("lag:0"), "lag smoothing off so Lenis and ScrollTrigger share one clock");
  const scroll = r.instances[0].handlers.find(([n]) => n === "scroll");
  assert.equal(scroll[1], r.ScrollTrigger.update);
});

test("ResizeObserver on main calls lenis.resize then ScrollTrigger.refresh", () => {
  const r = rig();
  r.ctl.mount();
  assert.deepEqual(r.observers[0].targets, [r.main]);
  r.log.length = 0;
  r.observers[0].cb([]);
  assert.deepEqual(r.log, ["lenis.resize", "st.refresh"]);
});

test("missing main: no observer, no throw", () => {
  const r = rig();
  const ctl = createLenisController({
    Lenis: class {
      constructor() {}
      on() {
        return () => {};
      }
      destroy() {}
    },
    gsap: r.gsap,
    ScrollTrigger: r.ScrollTrigger,
    ResizeObserver: class {
      constructor() {
        throw new Error("should not be built");
      }
    },
    getMain: () => null,
  });
  ctl.mount();
  ctl.cleanup();
});
