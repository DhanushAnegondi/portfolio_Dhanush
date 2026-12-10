// V27-B interaction proof: palette focus on first sight, dock hidden under a modal, results list not a Tab stop.
// node tests/ui/interact/V27-B.mjs [--base http://localhost:3100]
// Imports lib/tooling/browser.js read-only. Output only to stdout.
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const url = `${base}/`;
const session = "interact-V27-B";
const RUNS = 3;
let fails = 0;
const ev = (src) => {
  const d = ab(session, ["eval", "--stdin"], src);
  return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
};
const wait = (ms) => ab(session, ["wait", String(ms)]);
const check = (state, id, ok, info) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}${info !== undefined ? `: ${JSON.stringify(info)}` : ""}`);
};
const snap = () =>
  ev(`JSON.stringify((() => {
    const i = document.querySelector('input[role="combobox"]');
    const a = document.activeElement;
    const dock = document.querySelector('[data-dock]');
    return {
      open: !!document.querySelector('[role="dialog"][aria-label="Command palette"]'),
      firstSight: window.__firstSight ?? null,
      focusIsInput: !!i && a === i,
      activeTag: a && a.tagName + (a.getAttribute('role') ? '[' + a.getAttribute('role') + ']' : ''),
      activeInListbox: !!a && !!a.closest('[role="listbox"]'),
      dockShown: dock ? dock.getClientRects().length > 0 : null,
      activeIsDockLink: !!a && !!a.closest('[data-dock]'),
    };
  })())`);
const settle = (what) => {
  for (let i = 0; i < 40; i++) {
    const s = snap();
    if (what(s)) return s;
    wait(100);
  }
  return snap();
};

function run(state, viewport, theme) {
  setup(session, { url, viewport, theme, motion: "no-preference" });
  // Record the focus at the first mutation that shows the dialog, before any paint can happen.
  ev(`window.__firstSight = null;
    new MutationObserver((_, obs) => {
      if (document.querySelector('[role="dialog"][aria-label="Command palette"]')) {
        window.__firstSight = document.activeElement === document.querySelector('input[role="combobox"]');
        obs.disconnect();
      }
    }).observe(document.documentElement, { childList: true, subtree: true }); 1`);
  const opener = '[data-dock] a[href="#projects"]';
  ev(`document.querySelector('${opener}').focus(); 1`);
  check(state, "dock-visible-at-rest", snap().dockShown === true);
  ab(session, ["press", "Control+k"]);
  let s = settle((x) => x.open && x.focusIsInput);
  check(state, "input-focused-at-first-sight-of-dialog", s.firstSight === true, s.firstSight);
  check(state, "dock-hidden-while-open", s.dockShown === false, s.dockShown);
  ab(session, ["press", "Tab"]);
  s = snap();
  check(state, "tab-from-input-skips-listbox", !s.activeInListbox && s.activeTag === "BUTTON", s.activeTag);
  ab(session, ["press", "Escape"]);
  s = settle((x) => !x.open);
  wait(100);
  s = snap();
  check(state, "dock-visible-after-close", s.dockShown === true, s.dockShown);
  check(state, "focus-returns-to-dock-opener", s.activeIsDockLink, s.activeTag);
}

try {
  for (let n = 1; n <= RUNS; n++) {
    run(`d1440-light#${n}`, [1440, 900], "light");
    run(`m390-dark#${n}`, [390, 844], "dark");
  }
} catch (e) {
  console.error(`FAIL run: ${e.message}`);
  fails++;
} finally {
  close(session);
}
console.log(fails ? `${fails} failed (V27-B interact)` : "all passed (V27-B interact)");
process.exit(fails ? 1 : 0);
