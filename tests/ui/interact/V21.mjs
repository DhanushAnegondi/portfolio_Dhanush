// V21 interaction proof (the checks runner has no key or click actions, so these run here).
// node tests/ui/interact/V21.mjs [--base http://localhost:3100]
// Imports lib/tooling/browser.js read-only (ab, setup, close); it edits nothing outside results/V21.
// Shots or other output, if any, go to results/V21/.
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = (process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100");
const url = `${base}/v3/probe`;
const session = "interact-V21";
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
    const d = document.querySelector('[role="dialog"][aria-label="Command palette"]');
    const i = document.querySelector('input[role="combobox"]');
    const a = document.activeElement;
    const ad = i && i.getAttribute('aria-activedescendant');
    return {
      open: !!d, via: document.querySelector('[data-palette]')?.dataset.via || null,
      focusIsInput: a === i, focusInDialog: !!d && d.contains(a),
      activeTag: a && (a.tagName + (a.dataset && a.dataset.probeFocus !== undefined ? '[data-probe-focus]' : '')),
      stopped: document.documentElement.classList.contains('lenis-stopped'),
      lenis: document.documentElement.classList.contains('lenis'),
      options: [...document.querySelectorAll('[role="option"]')].map(o => o.innerText.replace(/\\n/g, ' | ')),
      activeText: ad ? document.getElementById(ad)?.innerText.split('\\n')[0] : null,
      groups: [...document.querySelectorAll('[role="group"]')].map(g => g.firstElementChild.innerText),
      value: i ? i.value : null,
      scrollY: Math.round(window.scrollY),
    };
  })())`);

function run(state, viewport, theme, motion) {
  setup(session, { url, viewport, theme, motion });
  // Lenis loads after first paint; wait for its class unless reduced motion keeps it off.
  if (motion !== "reduced") {
    for (let i = 0; i < 20 && !snap().lenis; i++) wait(250);
  }
  ev(`document.addEventListener('assistant:open', (e) => { window.__ask = e.detail; }); window.__res0 = performance.getEntriesByType('resource').length; 1`);
  const full = viewport[0] >= 1000;
  let s = snap();
  check(state, "closed-at-rest", !s.open);
  if (motion !== "reduced") check(state, "lenis-running-before-open", s.lenis && !s.stopped);

  ev(`document.querySelector('[data-probe-focus]').focus(); 1`); // the opener
  ab(session, ["press", "Control+k"]);
  wait(150);
  s = snap();
  check(state, "ctrl-k-opens", s.open);
  check(state, "keyboard-open-has-no-fade", s.via === "key");
  check(state, "focus-in-input", s.focusIsInput);
  check(state, "groups-at-rest", JSON.stringify(s.groups) === JSON.stringify(["Sections", "Projects", "Links"]), s.groups);
  if (motion !== "reduced") check(state, "lenis-stopped-while-open", s.stopped);

  ab(session, ["keyboard", "type", "stream"]);
  wait(120);
  s = snap();
  check(state, "query-filters", s.options.length === 2 && /^Streaming platform/.test(s.options[0]) && /^Ask the assistant about 'stream'/.test(s.options[1]), s.options);
  ab(session, ["press", "ArrowDown"]);
  s = snap();
  check(state, "arrow-down-moves-active", /^Ask the assistant/.test(s.activeText || ""), s.activeText);
  ab(session, ["press", "ArrowDown"]);
  s = snap();
  check(state, "arrow-down-wraps", /^Streaming/.test(s.activeText || ""), s.activeText);

  ab(session, ["press", "Tab"]);
  s = snap();
  check(state, "tab-stays-in-dialog", s.focusInDialog && !s.focusIsInput, s.activeTag);
  ab(session, ["press", "Tab"]);
  s = snap();
  check(state, "tab-wraps-to-input", s.focusIsInput);
  ab(session, ["press", "Shift+Tab"]);
  s = snap();
  check(state, "shift-tab-wraps-to-last", s.focusInDialog && !s.focusIsInput, s.activeTag);

  ab(session, ["press", "Escape"]);
  wait(150);
  s = snap();
  check(state, "escape-closes", !s.open);
  check(state, "focus-returns-to-opener", /\[data-probe-focus\]/.test(s.activeTag || ""), s.activeTag);
  if (motion !== "reduced") check(state, "lenis-restarted", !s.stopped);

  // "/" is ignored in a field, opens elsewhere, and the footer button turns it off per browser.
  ev(`document.getElementById('probe-email').focus(); 1`);
  ab(session, ["press", "/"]);
  s = snap();
  check(state, "slash-ignored-in-input", !s.open);
  ev(`document.activeElement.blur(); 1`);
  ab(session, ["press", "/"]);
  wait(120);
  s = snap();
  check(state, "slash-opens-from-body", s.open && s.focusIsInput && s.value === "", s.value);
  ev(`[...document.querySelectorAll('[role="dialog"] button')].find(b => /Turn off/.test(b.innerText)).click(); 1`);
  wait(80);
  check(state, "toggle-label-flips", ev(`JSON.stringify([...document.querySelectorAll('[role="dialog"] button')].map(b => b.innerText))`).join() === "Turn on / shortcut", null);
  check(state, "toggle-stored", ev(`JSON.stringify(localStorage.getItem('palette:slash'))`) === "off");
  ab(session, ["press", "Escape"]);
  wait(100);
  ev(`document.activeElement.blur(); 1`);
  ab(session, ["press", "/"]);
  s = snap();
  check(state, "slash-ignored-when-off", !s.open);
  ab(session, ["press", "Control+k"]);
  wait(100);
  s = snap();
  check(state, "ctrl-k-still-opens-when-off", s.open);
  ev(`[...document.querySelectorAll('[role="dialog"] button')].find(b => /Turn on/.test(b.innerText)).click(); 1`);
  check(state, "toggle-back-on", ev(`JSON.stringify(localStorage.getItem('palette:slash'))`) === "on");
  ab(session, ["press", "Escape"]);
  wait(100);

  // Enter on a section scrolls with the dock offset (scroll-padding-top) and closes.
  ab(session, ["press", "Control+k"]);
  wait(100);
  ab(session, ["keyboard", "type", "contact"]);
  wait(100);
  ab(session, ["press", "Enter"]);
  wait(motion === "reduced" ? 300 : 1900);
  s = snap();
  const t = ev(`JSON.stringify({ top: Math.round(document.getElementById('contact').getBoundingClientRect().top), pad: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop), y: Math.round(scrollY), hash: location.hash })`);
  check(state, "enter-closes", !s.open);
  check(state, "enter-scrolls-with-offset", Math.abs(t.top - t.pad) <= 3 && t.y > 0, t);
  check(state, "enter-sets-hash", t.hash === "#contact", t.hash);
  if (motion !== "reduced") check(state, "lenis-running-after-scroll", !snap().stopped);

  // Ask row emits assistant:open with the typed text.
  ab(session, ["press", "Control+k"]);
  wait(100);
  ab(session, ["keyboard", "type", "what does he build"]);
  wait(100);
  ab(session, ["press", "ArrowUp"]);
  ab(session, ["press", "Enter"]);
  wait(150);
  check(state, "ask-emits-assistant-open", JSON.stringify(ev(`JSON.stringify(window.__ask || null)`)) === JSON.stringify({ source: "palette", text: "what does he build" }), ev(`JSON.stringify(window.__ask || null)`));

  // Pointer open (palette:open event) fades in over --dur-1; reduced motion has no fade.
  ev(`document.dispatchEvent(new CustomEvent('palette:open', { bubbles: true })); 1`);
  wait(40);
  const tr = ev(`JSON.stringify((() => { const p = document.querySelector('[data-palette]'); return p ? { via: p.dataset.via, dur: getComputedStyle(p).transitionDuration, prop: getComputedStyle(p).transitionProperty } : null; })())`);
  check(state, "pointer-open-fade", tr && tr.via === "pointer" && (motion === "reduced" ? tr.dur === "0s" : tr.dur === "0.12s" && tr.prop === "opacity"), tr);
  wait(300);
  check(state, "pointer-open-ends-opaque", ev(`JSON.stringify(getComputedStyle(document.querySelector('[data-palette]')).opacity)`) === "1");

  // Click on the scrim closes; focus returns.
  ev(`document.querySelector('[data-palette-scrim]').click(); 1`);
  wait(100);
  check(state, "scrim-click-closes", !snap().open);

  // No external request: every resource entry is same-origin and the palette adds no image request.
  ab(session, ["press", "Control+k"]);
  wait(150);
  const net = ev(`JSON.stringify({ external: performance.getEntriesByType('resource').filter(r => new URL(r.name).origin !== location.origin).map(r => r.name), imgs: document.querySelectorAll('[data-palette] img, [data-palette] link[rel~="icon"]').length })`);
  check(state, "no-external-request", net.external.length === 0 && net.imgs === 0, net);
  ab(session, ["press", "Escape"]);
  if (full) check(state, "scroll-width-fits", ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`));
  else check(state, "no-h-scroll-390", ev(`document.documentElement.scrollWidth <= 390`));
}

try {
  run("d1440-light", [1440, 900], "light", "no-preference");
  run("m390-dark", [390, 844], "dark", "no-preference");
  run("d1440-light-reduced", [1440, 900], "light", "reduced");
} catch (e) {
  console.error(`FAIL run: ${e.message}`);
  fails++;
} finally {
  close(session);
}
console.log(fails ? `${fails} failed (V21 interact)` : "all passed (V21 interact)");
process.exit(fails ? 1 : 0);
