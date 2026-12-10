// V9a: theme switch strategy with fakes. Order of calls is the contract: flushSync(setTheme) must
// run inside the view-transition callback, and theme-change fires after the DOM has the new theme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createThemeSwitch } from "../../lib/theme/strategy.js";

function rig({ vt = true, reduced = false, deferVt = false } = {}) {
  const log = [];
  const doc = new EventTarget();
  doc.addEventListener("theme-change", (e) => log.push("event:" + e.detail.theme));
  let pending = null;
  if (vt) {
    doc.startViewTransition = (cb) => {
      log.push("vt:start");
      if (deferVt) pending = cb;
      else cb();
      return { finished: Promise.resolve() };
    };
  }
  const flushSync = (fn) => {
    log.push("flushSync:begin");
    fn();
    log.push("flushSync:end");
  };
  const setTheme = (t) => log.push("setTheme:" + t);
  const sw = createThemeSwitch({ document: doc, flushSync, setTheme, prefersReduced: () => reduced });
  return { sw, log, runPending: () => pending && pending() };
}

test("with view transitions: flushSync(setTheme) runs inside the callback, then theme-change", () => {
  const r = rig();
  r.sw("dark");
  assert.deepEqual(r.log, [
    "vt:start",
    "flushSync:begin",
    "setTheme:dark",
    "flushSync:end",
    "event:dark",
  ]);
});

test("with a deferred callback nothing changes until the browser runs it", () => {
  const r = rig({ deferVt: true });
  r.sw("light");
  assert.deepEqual(r.log, ["vt:start"]);
  r.runPending();
  assert.deepEqual(r.log.slice(1), ["flushSync:begin", "setTheme:light", "flushSync:end", "event:light"]);
});

test("without startViewTransition: direct switch, event still fires", () => {
  const r = rig({ vt: false });
  r.sw("dark");
  assert.deepEqual(r.log, ["flushSync:begin", "setTheme:dark", "flushSync:end", "event:dark"]);
});

test("reduced motion: no view transition even when supported", () => {
  const r = rig({ reduced: true });
  r.sw("light");
  assert.ok(!r.log.includes("vt:start"));
  assert.deepEqual(r.log, ["flushSync:begin", "setTheme:light", "flushSync:end", "event:light"]);
});

test("theme-change bubbles", () => {
  const doc = new EventTarget();
  let ev;
  doc.addEventListener("theme-change", (e) => (ev = e));
  createThemeSwitch({
    document: doc,
    flushSync: (f) => f(),
    setTheme: () => {},
    prefersReduced: () => true,
  })("dark");
  assert.equal(ev.bubbles, true);
  assert.deepEqual(ev.detail, { theme: "dark" });
});
