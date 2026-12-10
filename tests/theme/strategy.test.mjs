// V9a, reworked V27-C (V25-03): theme switch strategy with fakes. No flushSync: the new theme is written to
// <html> directly inside the view-transition callback (the browser snapshots old and new), next-themes gets a
// batched setTheme for storage and React state, and theme-change fires once the DOM holds the new theme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createThemeSwitch } from "../../lib/theme/strategy.js";

function rig({ vt = true, reduced = false, deferVt = false } = {}) {
  const log = [];
  const doc = new EventTarget();
  doc.addEventListener("theme-change", (e) => log.push("event:" + e.detail.theme));
  const root = {
    setAttribute: (n, v) => log.push(`attr:${n}=${v}`),
    style: { set colorScheme(v) { log.push("scheme:" + v); } },
  };
  doc.documentElement = root;
  let pending = null;
  if (vt) {
    doc.startViewTransition = (cb) => {
      log.push("vt:start");
      if (deferVt) pending = cb;
      else cb();
      return { finished: Promise.resolve() };
    };
  }
  const setTheme = (t) => log.push("setTheme:" + t);
  const sw = createThemeSwitch({ document: doc, setTheme, prefersReduced: () => reduced });
  return { sw, log, runPending: () => pending && pending() };
}

const body = (t) => [`attr:data-theme=${t}`, `scheme:${t}`, `setTheme:${t}`, `event:${t}`];

test("with view transitions: the DOM write, setTheme and theme-change all run inside the callback", () => {
  const r = rig();
  r.sw("dark");
  assert.deepEqual(r.log, ["vt:start", ...body("dark")]);
});

test("with a deferred callback nothing changes until the browser runs it", () => {
  const r = rig({ deferVt: true });
  r.sw("light");
  assert.deepEqual(r.log, ["vt:start"]);
  r.runPending();
  assert.deepEqual(r.log.slice(1), body("light"));
});

test("without startViewTransition: direct switch, event still fires", () => {
  const r = rig({ vt: false });
  r.sw("dark");
  assert.deepEqual(r.log, body("dark"));
});

test("reduced motion: no view transition even when supported", () => {
  const r = rig({ reduced: true });
  r.sw("light");
  assert.ok(!r.log.includes("vt:start"));
  assert.deepEqual(r.log, body("light"));
});

test("no synchronous React flush is requested (flushSync is gone from the contract)", () => {
  const src = readFileSync(new URL("../../lib/theme/strategy.js", import.meta.url), "utf8");
  assert.ok(!/flushSync/.test(src));
});

test("theme-change bubbles", () => {
  const doc = new EventTarget();
  doc.documentElement = { setAttribute() {}, style: {} };
  let ev;
  doc.addEventListener("theme-change", (e) => (ev = e));
  createThemeSwitch({ document: doc, setTheme: () => {}, prefersReduced: () => true })("dark");
  assert.equal(ev.bubbles, true);
  assert.deepEqual(ev.detail, { theme: "dark" });
});
