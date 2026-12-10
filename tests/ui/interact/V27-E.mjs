// V27-E interaction proof (V25-07, V25-08, V25-16, dock depth, theme parity).
// node tests/ui/interact/V27-E.mjs [--base http://localhost:3100] [--only stack,chat,dock,theme]
//   stack: touch (coarse pointer, puppeteer-core: agent-browser cannot emulate touch) items are >= 44px tall; a fine
//          pointer keeps the 40px floor.
//   chat:  V25-07 a failed send gives the question back in the empty box; V25-08 the focus-restore loop stops when the
//          chat is open again or focus moved elsewhere.
//   dock:  the dock stays hidden until every nested modal has closed (depth counter, like lib/nav/events.js).
//   theme: two toggle clicks always land back on the starting theme, also when they come before React re-rendered
//          (sync, reduced motion) and 40ms apart (view transition path).
// Imports lib/tooling/browser.js read-only. No real /api/chat request: window.fetch is stubbed in the page.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const base = arg("--base", "http://localhost:3100").replace(/\/$/, "");
const only = arg("--only", "stack,chat,dock,theme").split(",");
let fails = 0;
const check = (state, id, ok, info) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}${info !== undefined ? `: ${JSON.stringify(info)}` : ""}`);
};
const mk = (session) => ({
  ev: (src) => {
    const d = ab(session, ["eval", "--stdin"], src);
    return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
  },
  wait: (ms) => ab(session, ["wait", String(ms)]),
});

if (only.includes("stack")) {
  const require = createRequire(import.meta.url);
  const puppeteer = require("puppeteer-core");
  const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(existsSync);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
  try {
    for (const mode of ["touch390", "fine390", "fine1440"]) {
      const page = await browser.newPage();
      const touch = mode === "touch390";
      await page.setViewport(touch ? { width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { width: mode === "fine390" ? 390 : 1440, height: 900 });
      await page.goto(`${base}/`, { waitUntil: "load" });
      await new Promise((r) => setTimeout(r, 1200));
      const r = await page.evaluate(() => ({
        coarse: matchMedia("(pointer: coarse)").matches,
        hs: [...document.querySelectorAll("#stack [data-stack-item]")].map((e) => e.getBoundingClientRect().height),
      }));
      const min = Math.min(...r.hs);
      check(mode, "items-found", r.hs.length === 48, r.hs.length);
      check(mode, "pointer-emulation-as-intended", r.coarse === touch, r.coarse);
      if (touch) check(mode, "touch-items-at-least-44px", min >= 43.99, { min });
      else check(mode, "fine-pointer-keeps-40px-floor", min >= 39.5 && min < 44, { min });
      await page.close();
    }
  } catch (e) {
    fails++;
    console.log(`FAIL stack run: ${e.message}`);
  } finally {
    await browser.close();
  }
}

if (only.includes("chat")) {
  const session = "interact-V27E-chat";
  const { ev, wait } = mk(session);
  const INSTALL = `(() => {
    window.__calls = []; window.__status = 503;
    const real = window.fetch.bind(window);
    window.fetch = async (u, init) => {
      if (!String(u).includes('/api/chat')) return real(u, init);
      window.__calls.push(JSON.parse(init.body));
      const ok = window.__status === 200;
      const body = ok ? { reply: 'Mock reply.', suggestions: [], sig: 'v1.mock', remaining: 2 } : { error: 'The assistant is unavailable right now.' };
      return { status: window.__status, json: async () => body };
    };
    return 1;
  })()`;
  const snap = () => ev(`JSON.stringify((() => {
    const d = document.querySelector('[data-chat]');
    const i = d && d.querySelector('input[type="text"]');
    const a = document.activeElement;
    return { open: !!d && d.dataset.state === 'open', mounted: !!d, value: i ? i.value : null,
      focusIsInput: !!i && a === i,
      active: a && (a.tagName + (a.dataset && a.dataset.probeFocus !== undefined ? '[probe-focus]' : '') + (a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : '')),
      calls: (window.__calls || []).length };
  })())`);
  const settleOpen = () => { for (let i = 0; i < 20 && !snap().open; i++) wait(50); wait(380); };
  const openDock = `document.dispatchEvent(new CustomEvent('assistant:open', { detail: { source: 'dock' }, bubbles: true })); 1`;
  const esc = `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1`;
  try {
    // V25-07 at desktop
    setup(session, { url: `${base}/probe?chat=1&dock=1`, viewport: [1440, 900], theme: "light", motion: "no-preference" });
    ev(`localStorage.removeItem('pf-chat-remaining'); 1`);
    ev(INSTALL);
    ev(openDock);
    settleOpen();
    ab(session, ["keyboard", "type", "what does he build"]);
    wait(150);
    ab(session, ["press", "Enter"]);
    wait(300);
    let s = snap();
    check("d1440", "failed-send-puts-question-back-in-box", s.value === "what does he build" && s.calls === 1, { value: s.value, calls: s.calls });
    ev(`window.__status = 200; document.querySelector('[data-turn="error"] button').click(); 1`);
    wait(300);
    s = snap();
    check("d1440", "retry-sends-once-and-box-is-empty-after", s.calls === 2 && s.value === "", { value: s.value, calls: s.calls });
    ev(`localStorage.removeItem('pf-chat-remaining'); 1`);

    // V25-08 at phone: the dock is invisible while the input has focus, so the first focus-restore try fails
    // and the rAF loop is what runs next.
    const ASK = `[data-dock] button[aria-label="Ask the assistant"]`;
    for (const scenario of ["reopen", "moved", "plain", "doubleclose"]) {
      setup(session, { url: `${base}/probe?chat=1&dock=1`, viewport: [390, 844], theme: "light", motion: "no-preference" });
      ev(`localStorage.removeItem('pf-chat-remaining'); 1`);
      ev(INSTALL);
      ev(`document.querySelector('${ASK}').focus(); 1`);
      ab(session, ["press", "Enter"]);
      settleOpen();
      s = snap();
      check(`m390-${scenario}`, "opened-from-dock-input-focused", s.open && s.focusIsInput, s.active);
      if (scenario === "reopen") {
        ev(`${esc.replace(/; 1$/, ";")} ${openDock}`);
        wait(400);
        s = snap();
        check("m390-reopen", "quick-reopen-keeps-focus-in-the-input", s.mounted && s.focusIsInput, s.active);
      } else if (scenario === "moved") {
        ev(`${esc.replace(/; 1$/, ";")} document.querySelector('[data-probe-focus]').focus(); 1`);
        wait(400);
        s = snap();
        check("m390-moved", "focus-moved-elsewhere-is-not-stolen-back", /\[probe-focus\]/.test(s.active || ""), s.active);
      } else if (scenario === "doubleclose") {
        // Close, reopen at once (focus is still in the closing panel's input), close again: the opener must still
        // be the dock Ask button, not the input inside the panel that is unmounting.
        ev(`${esc.replace(/; 1$/, ";")} ${openDock}`);
        wait(100);
        ab(session, ["press", "Escape"]);
        wait(1200);
        s = snap();
        check("m390-doubleclose", "double-close-returns-focus-to-the-dock-opener", /\[Ask the assistant\]/.test(s.active || ""), s.active);
      } else {
        // Control: a plain close still returns focus to the opener.
        ab(session, ["press", "Escape"]);
        wait(500);
        s = snap();
        check("m390-plain", "plain-close-still-returns-focus-to-opener", /\[Ask the assistant\]/.test(s.active || ""), s.active);
      }
      ev(`localStorage.removeItem('pf-chat-remaining'); 1`);
    }
  } catch (e) {
    fails++;
    console.log(`FAIL chat run: ${e.message}`);
  } finally {
    close(session);
  }
}

if (only.includes("dock")) {
  const session = "interact-V27E-dock";
  const { ev, wait } = mk(session);
  try {
    setup(session, { url: `${base}/`, viewport: [1440, 900], theme: "light", motion: "no-preference" });
    wait(500);
    const shown = () => ev(`JSON.stringify(getComputedStyle(document.querySelector('[data-dock-wrap]')).display !== 'none')`);
    const fire = (n) => { ev(`document.dispatchEvent(new CustomEvent('${n}', { bubbles: true })); 1`); wait(120); };
    check("d1440", "dock-visible-at-rest", shown() === true);
    fire("modal:open");
    check("d1440", "hidden-under-one-modal", shown() === false);
    fire("modal:open");
    fire("modal:close");
    check("d1440", "still-hidden-while-the-outer-modal-is-open", shown() === false);
    fire("modal:close");
    check("d1440", "back-after-the-last-modal-closes", shown() === true);
    fire("modal:close");
    fire("modal:open");
    check("d1440", "extra-close-does-not-go-negative", shown() === false);
    fire("modal:close");
    check("d1440", "visible-again-and-balanced", shown() === true);
  } catch (e) {
    fails++;
    console.log(`FAIL dock run: ${e.message}`);
  } finally {
    close(session);
  }
}

if (only.includes("theme")) {
  for (const [label, motion, gap] of [["reduced-sync", "reduced", 0], ["motion-40ms", "no-preference", 40]]) {
    const session = `interact-V27E-theme-${label}`;
    const { ev, wait } = mk(session);
    try {
      setup(session, { url: `${base}/`, viewport: [1440, 900], theme: "light", motion });
      wait(600);
      const th = () => ev(`JSON.stringify(document.documentElement.getAttribute('data-theme'))`);
      for (let run = 1; run <= 3; run++) {
        const t0 = th();
        ev(`(async () => {
          const b = document.querySelector('[aria-label="Toggle theme"]');
          b.click();
          if (${gap}) await new Promise((r) => setTimeout(r, ${gap}));
          b.click();
          return 1;
        })()`);
        wait(900);
        const t1 = th();
        check(label, `two clicks ${gap}ms apart land back on the start theme (run ${run})`, t1 === t0, { t0, t1 });
        const stored = ev(`JSON.stringify(localStorage.getItem('theme'))`);
        check(label, `storage agrees with the page (run ${run})`, stored === t1, { stored, t1 });
      }
    } catch (e) {
      fails++;
      console.log(`FAIL theme ${label} run: ${e.message}`);
    } finally {
      close(session);
    }
  }
}

console.log(fails ? `${fails} failed (V27-E interact)` : "all passed (V27-E interact)");
process.exit(fails ? 1 : 0);
