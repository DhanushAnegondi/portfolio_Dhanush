// V27-C interaction proof (V25-03, theme toggle INP). INP itself is too noisy on a dev server for a hard gate,
// so this asserts the structural cause: a toggle does not force extra style recalcs and does not flush React
// synchronously, and theme correctness still holds.
// node tests/ui/interact/V27-C.mjs [--base http://localhost:3100] [--only calls,theme]
//   calls: getComputedStyle calls made on the hero field canvas (its repaint reads the palette): <html> class toggles = 0,
//          one toggle click = exactly 1, a bare data-theme flip (system-style path) = exactly 1.
//   theme: both directions flip data-theme, repaint the hero field, keep localStorage.theme, run a view
//          transition once per toggle (none under reduced motion), no mixed frame (theme-change sees the new theme).
import { mkdirSync, writeFileSync } from "node:fs";
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const base = arg("--base", "http://localhost:3100");
const only = arg("--only", "calls,theme").split(",");
const url = `${base}/`;
const out = {};
let fails = 0;
mkdirSync("results/V27-C", { recursive: true });

const mk = (session) => {
  const ev = (src) => {
    const d = ab(session, ["eval", "--stdin"], src);
    return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
  };
  return { ev, wait: (ms) => ab(session, ["wait", String(ms)]) };
};
const check = (state, id, ok, info) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}${info !== undefined ? `: ${JSON.stringify(info)}` : ""}`);
};
const INSTRUMENT = `(() => {
  window.__gcs = 0; window.__ft = 0; window.__vt = 0; window.__seen = [];
  const ft = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (...a) { window.__ft++; return ft.apply(this, a); };
  const g = window.getComputedStyle;
  window.getComputedStyle = function (el, ...r) {
    if (el && el.matches && el.matches("[data-ascii-field] canvas")) window.__gcs++;
    return g.call(this, el, ...r);
  };
  if (document.startViewTransition) {
    const s = document.startViewTransition.bind(document);
    document.startViewTransition = (cb) => { window.__vt++; return s(cb); };
  }
  document.addEventListener("theme-change", (e) => window.__seen.push([e.detail.theme, document.documentElement.getAttribute("data-theme")]));
  return "1";
})()`;
const html = "document.documentElement";
const read = (ev, k) => ev(`JSON.stringify(${k})`);

if (only.includes("calls")) {
  const session = "interact-V27C-calls";
  const { ev, wait } = mk(session);
  setup(session, { url, viewport: [1440, 900], theme: "dark", motion: "reduced" });
  ev(INSTRUMENT);
  wait(400);
  const n = () => read(ev, "window.__gcs");
  const flip = (js) => { ev(`${js}; "1"`); wait(250); };
  const c0 = n();
  for (let i = 0; i < 3; i++) {
    flip(`${html}.classList.add("lenis-stopped")`);
    flip(`${html}.classList.remove("lenis-stopped")`);
  }
  const c1 = n();
  check("calls", "6 <html> class toggles repaint the field 0 times", c1 === c0, { c0, c1 });
  flip(`document.querySelector('[aria-label="Toggle theme"]').click()`);
  const c2 = n();
  check("calls", "one toggle click repaints the field exactly once", c2 - c1 === 1, { reads: c2 - c1 });
  const t = read(ev, `${html}.getAttribute("data-theme")`);
  flip(`${html}.setAttribute("data-theme", "${t === "dark" ? "light" : "dark"}")`);
  const c3 = n();
  check("calls", "a bare data-theme flip (system path) repaints the field exactly once", c3 - c2 === 1, { reads: c3 - c2 });
  flip(`${html}.setAttribute("data-theme", "${t === "dark" ? "light" : "dark"}")`);
  check("calls", "re-writing the same data-theme repaints 0 times", n() === c3, { reads: n() - c3 });
  out.calls = { c0, c1, c2, c3 };
  close(session);
}

if (only.includes("theme")) {
  for (const motion of ["no-preference", "reduced"]) {
    const session = `interact-V27C-theme-${motion}`;
    const { ev, wait } = mk(session);
    setup(session, { url, viewport: [390, 844], theme: "light", motion });
    ev(INSTRUMENT);
    wait(500);
    const draws = () => +read(ev, "window.__ft");
    const stored = () => read(ev, `localStorage.getItem("theme")`);
    const tog = () => { ev(`document.querySelector('[aria-label="Toggle theme"]').click(); "1"`); wait(900); };
    const d0 = draws();
    const th0 = read(ev, `${html}.getAttribute("data-theme")`);
    tog();
    const th1 = read(ev, `${html}.getAttribute("data-theme")`);
    const d1 = draws();
    tog();
    const th2 = read(ev, `${html}.getAttribute("data-theme")`);
    const d2 = draws();
    check(motion, "toggle flips data-theme both ways", th1 !== th0 && th2 === th0, { th0, th1, th2 });
    check(motion, "the field repaints after each toggle", d1 > d0 && d2 > d1, { d0, d1, d2 });
    check(motion, "localStorage.theme follows (next-themes storage unchanged)", stored() === th2, { stored: stored(), th2 });
    const seen = read(ev, "window.__seen");
    check(motion, "theme-change fires after the DOM holds the new theme (no mixed frame)", seen.length >= 2 && seen.every(([a, b]) => a === b), seen);
    const vt = read(ev, "window.__vt");
    const supported = read(ev, `typeof document.startViewTransition === "function"`);
    check(motion, motion === "reduced" ? "no view transition under reduced motion" : "a view transition runs once per toggle (where supported)", motion === "reduced" ? vt === 0 : (supported ? vt === 2 : vt === 0), { vt, supported });
    out[`theme-${motion}`] = { th0, th1, th2, d0, d1, d2, vt, seen };
    close(session);
  }
}

writeFileSync("results/V27-C/interact.json", JSON.stringify(out, null, 2));
process.exit(fails ? 1 : 0);
