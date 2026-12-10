// V23w interaction proof: the dynamically loaded islands must work on the FIRST click or key after load.
// node tests/ui/interact/V23w.mjs [--base http://localhost:3100]
// Imports lib/tooling/browser.js read-only; /api/chat is never called (fetch is stubbed in the page and the
// stub's call count is asserted at the end of each run). Output only to stdout.
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const url = `${base}/`;
const session = "interact-V23w";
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
  ev(`JSON.stringify({
    loaded: document.querySelector('[data-islands]')?.dataset.loaded ?? null,
    chat: document.querySelector('[data-chat]')?.dataset.state || null,
    chatInput: document.activeElement?.closest?.('[data-chat]') ? true : false,
    palette: !!document.querySelector('[role="dialog"][aria-label="Command palette"]'),
    paletteFocusInput: document.activeElement === document.querySelector('input[role="combobox"]'),
    sheet: !!document.querySelector('dialog[data-readme-sheet][open]'),
    sheetTitle: document.querySelector('dialog[data-readme-sheet][open] h2')?.textContent || null,
    chatValue: document.querySelector('[data-chat] textarea, [data-chat] input')?.value ?? null,
    y: Math.round(scrollY),
    htmlOverflowY: document.documentElement.style.overflowY,
    api: window.__apiCalls || 0,
  })`);

// A fresh load, with the fetch stub installed before any click. Returns after confirming no island has loaded yet.
function fresh(state, viewport, theme, motion) {
  setup(session, { url, viewport, theme, motion });
  ev(`window.__apiCalls = 0; window.fetch = (u, ...r) => { if (String(u).includes('/api/chat')) { window.__apiCalls++; return Promise.reject(new Error('stubbed')); } return Promise.reject(new Error('stubbed')); }; 1`);
  const s = snap();
  check(state, "nothing-loaded-before-first-click", s.loaded === "" && !s.chat && !s.palette && !s.sheet, s.loaded);
}
const settle = (what) => {
  for (let i = 0; i < 40; i++) {
    const s = snap();
    if (what(s)) return s;
    wait(100);
  }
  return snap();
};
const click = (sel) => {
  ab(session, ["scrollintoview", sel]);
  wait(150);
  ab(session, ["click", sel]);
};

function entryPoints(state, viewport, theme) {
  const full = viewport[0] >= 1000;
  fresh(state, viewport, theme, "no-preference");
  click('[data-hero-ask]');
  let s = settle((x) => x.chat === "open");
  check(state, "first-click-hero-ask-opens-chat", s.chat === "open", s);

  fresh(state, viewport, theme, "no-preference");
  ab(session, ["click", '[aria-label="Ask the assistant"]']);
  s = settle((x) => x.chat === "open");
  check(state, "first-click-dock-ask-opens-chat", s.chat === "open", s);

  fresh(state, viewport, theme, "no-preference");
  click('[data-project-card] [data-action="ask"]');
  s = settle((x) => x.chat === "open");
  check(state, "first-click-card-ask-opens-chat", s.chat === "open", s);
  check(state, "card-ask-prefills-the-question", /^What is the .+ project\?$/.test(String(s.chatValue)), s.chatValue);

  fresh(state, viewport, theme, "no-preference");
  click('[data-project-card] [data-action="readme"]');
  s = settle((x) => x.sheet);
  check(state, "first-click-readme-opens-sheet", s.sheet && !!s.sheetTitle, s.sheetTitle);
  ab(session, ["click", "[data-readme-ask]"]);
  s = settle((x) => x.chat === "open");
  check(state, "sheet-ask-opens-chat", s.chat === "open" && !s.sheet, s);

  fresh(state, viewport, theme, "no-preference");
  ab(session, ["press", "Control+k"]);
  s = settle((x) => x.palette && x.paletteFocusInput);
  check(state, "first-ctrl-k-opens-palette", s.palette && s.paletteFocusInput, s);
  ab(session, ["keyboard", "type", "zzzqx unmatched"]);
  wait(120);
  ab(session, ["press", "Enter"]);
  s = settle((x) => x.chat === "open");
  check(state, "palette-ask-row-opens-chat", s.chat === "open" && !s.palette, s);
  check(state, "palette-ask-prefills-text", s.chatValue === "zzzqx unmatched", s.chatValue);

  fresh(state, viewport, theme, "no-preference");
  ev(`document.dispatchEvent(new CustomEvent('palette:open', { bubbles: true, detail: { via: 'keyboard' } })); 1`);
  s = settle((x) => x.palette);
  check(state, "first-palette-open-event-opens-palette", s.palette, s);

  fresh(state, viewport, theme, "no-preference");
  ab(session, ["press", "/"]);
  s = settle((x) => x.palette);
  check(state, "first-slash-opens-palette", s.palette, s);

  // After the load every island is mounted: a second click is handled by the island, not replayed twice.
  s = settle((x) => /chat/.test(x.loaded || "") && /sheet/.test(x.loaded || "") && /palette/.test(x.loaded || ""));
  check(state, "all-islands-idle-preloaded", /chat/.test(s.loaded) && /palette/.test(s.loaded) && /sheet/.test(s.loaded), s.loaded);
  ab(session, ["press", "Escape"]);
  wait(150);
  check(state, "no-api-chat-call", snap().api === 0, snap().api);
  if (full) check(state, "no-h-scroll", ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`));
  else check(state, "no-h-scroll-390", ev(`document.documentElement.scrollWidth <= 390`));
}

function reducedLock(state) {
  fresh(state, [1440, 900], "light", "reduced");
  ev(`window.scrollTo(0, 600); 1`);
  wait(200);
  const base0 = snap().y;
  ab(session, ["mouse", "move", "40", "40"]);
  ab(session, ["mouse", "wheel", "300"]);
  wait(300);
  const moved = snap().y;
  check(state, "control-wheel-scrolls-page-when-no-modal", moved > base0, { base0, moved });

  click('[data-project-card] [data-action="readme"]');
  let s = settle((x) => x.sheet);
  check(state, "sheet-open-locks-native-scroll", s.sheet && s.htmlOverflowY === "hidden", s.htmlOverflowY);
  const before = s.y;
  ab(session, ["mouse", "move", "40", "40"]);
  ab(session, ["mouse", "wheel", "400"]);
  wait(300);
  const after = snap().y;
  check(state, "wheel-over-open-sheet-does-not-move-page", after === before, { before, after });
  ab(session, ["press", "Escape"]);
  wait(300);
  s = snap();
  check(state, "close-restores-inline-overflow", !s.sheet && s.htmlOverflowY === "", s.htmlOverflowY);
  ab(session, ["mouse", "wheel", "300"]);
  wait(300);
  check(state, "wheel-scrolls-again-after-close", snap().y > after, snap().y);

  ab(session, ["press", "Control+k"]);
  s = settle((x) => x.palette);
  const py = s.y;
  ab(session, ["mouse", "move", "40", "40"]);
  ab(session, ["mouse", "wheel", "400"]);
  wait(300);
  check(state, "wheel-over-open-palette-does-not-move-page", snap().y === py && s.htmlOverflowY === "hidden", { py, y: snap().y, o: s.htmlOverflowY });
  ab(session, ["press", "Escape"]);
  wait(200);
  check(state, "palette-close-restores-overflow", snap().htmlOverflowY === "", snap().htmlOverflowY);
}

try {
  entryPoints("d1440-light", [1440, 900], "light");
  entryPoints("m390-dark", [390, 844], "dark");
  reducedLock("d1440-light-reduced");

  // SSR HTML: the islands' markup is absent, the placeholder and the Stack reveal wrapper are present.
  const html = await (await fetch(url)).text();
  check("ssr", "placeholder-present", /data-islands=""/.test(html));
  check("ssr", "no-readme-sheet-markup", !/data-readme-sheet/.test(html));
  check("ssr", "no-palette-markup", !/aria-label="Command palette"/.test(html) && !/role="combobox"/.test(html));
  check("ssr", "no-chat-markup", !/data-chat=/.test(html));
  check("ssr", "stack-content-in-reveal", /<section[^>]*id="stack"[^>]*>\s*<div[^>]*data-reveal=""/.test(html));
  check("ssr", "stack-section-not-wrapped", !/data-reveal=""[^>]*>\s*<section[^>]*id="stack"/.test(html));
} catch (e) {
  console.error(`FAIL run: ${e.message}`);
  fails++;
} finally {
  close(session);
}
console.log(fails ? `${fails} failed (V23w interact)` : "all passed (V23w interact)");
process.exit(fails ? 1 : 0);
