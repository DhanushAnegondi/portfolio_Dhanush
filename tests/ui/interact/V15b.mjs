// V15b interaction checks. verify-ui's runner only reads static page state (no click or key steps), so the
// dynamic behaviour is driven here with the same agent-browser driver (lib/tooling/browser.js), real clicks
// and key presses, and a real document listener that records assistant:open, modal:open and modal:close.
// Usage: node tests/ui/interact/V15b.mjs [--mutate-note]  (no --base flag; fixed base http://localhost:3100, lead dev server). Shots go to results/V15b/shots.
import { ab, setup, close } from "../../../lib/tooling/browser.js";
import fs from "node:fs";

const URL = "http://localhost:3100/v3";
const STATES = [
  { name: "d1440-light", viewport: [1440, 900], theme: "light", motion: "no-preference" },
  { name: "d1440-dark", viewport: [1440, 900], theme: "dark", motion: "no-preference" },
  { name: "m390-light", viewport: [390, 844], theme: "light", motion: "no-preference" },
  { name: "m390-dark", viewport: [390, 844], theme: "dark", motion: "no-preference" },
  { name: "d1440-light-reduced", viewport: [1440, 900], theme: "light", motion: "reduced" },
];
const SLUG = "ride-lab";
const README = `#projects [data-slug="${SLUG}"] button[data-action="readme"]`;
const shotDir = "results/V15b/shots";
fs.mkdirSync(shotDir, { recursive: true });

let fails = 0;
const say = (state, id, pass, why) => {
  if (!pass) fails += 1;
  console.log(`${pass ? "PASS" : "FAIL"} [${state}] ${id}: ${why}`);
};
const ev = (s, src) => {
  const d = ab(s, ["eval", "--stdin"], src);
  if (typeof d.result !== "string") return d.result;
  try { return JSON.parse(d.result); } catch { return d.result; }
};
const snap = (s) =>
  ev(s, `JSON.stringify((() => {
    const d = document.querySelector("dialog[data-readme-sheet]");
    const a = document.activeElement;
    const lab = d && document.getElementById(d.getAttribute("aria-labelledby") || "x");
    const cb = d && d.querySelector("[data-readme-close]");
    const body = d && d.querySelector("[data-readme-body]");
    const r = cb && cb.getBoundingClientRect();
    const dr = d && d.getBoundingClientRect();
    return {
      open: !!d && d.open,
      sheets: document.querySelectorAll("dialog[data-readme-sheet]").length,
      display: d && getComputedStyle(d).display,
      closeLabel: cb && cb.getAttribute("aria-label"),
      role: d && d.getAttribute("role"),
      modal: d && d.getAttribute("aria-modal"),
      label: lab && lab.textContent,
      focusIn: !!d && d.contains(a),
      activeSlugBtn: a && a.closest && a.closest("[data-project-card]") ? a.closest("[data-project-card]").dataset.slug + ":" + (a.dataset.action || "") : null,
      lenisStopped: document.documentElement.classList.contains("lenis-stopped"),
      lenisPresent: document.documentElement.classList.contains("lenis"),
      closeW: r && Math.round(r.width), closeH: r && Math.round(r.height),
      bodyPrevent: body && body.hasAttribute("data-lenis-prevent"),
      bodyScrollable: body && getComputedStyle(body).overflowY,
      transitionDuration: d && getComputedStyle(d).transitionDuration,
      transitionProperty: d && getComputedStyle(d).transitionProperty,
      rect: dr && { x: Math.round(dr.x), y: Math.round(dr.y), w: Math.round(dr.width), h: Math.round(dr.height) },
      vw: innerWidth, vh: innerHeight,
      text: d ? d.innerText : "",
      treeRows: d ? d.querySelectorAll("[data-tree-row]").length : 0,
      treeHidden: d && d.querySelector("[data-tree]") ? d.querySelector("[data-tree]").getAttribute("aria-hidden") : "none",
      ev: window.__ev || [],
    };
  })())`);
const wait = (s, ms = 900) => ab(s, ["wait", String(ms)]);

for (const st of STATES) {
  const s = `v15b-${st.name}`;
  try {
    setup(s, { url: URL, viewport: st.viewport, theme: st.theme, motion: st.motion });
    wait(s, 800);
    ev(s, `(() => { window.__ev = [];
      document.addEventListener("assistant:open", (e) => window.__ev.push({ n: "assistant:open", d: e.detail }));
      window.addEventListener("modal:open", () => window.__ev.push({ n: "modal:open" }));
      window.addEventListener("modal:close", () => window.__ev.push({ n: "modal:close" }));
      return "ok"; })()`);
    const reduced = st.motion === "reduced";

    // Pointer open.
    ab(s, ["click", README]);
    wait(s);
    let o = snap(s);
    say(st.name, "opens-dialog", o.open && o.role === "dialog" && o.modal === "true", `open=${o.open} role=${o.role} aria-modal=${o.modal}`);
    say(st.name, "labelled-by-title", o.label === "ride_lab", `aria-labelledby text ${JSON.stringify(o.label)}`);
    say(st.name, "focus-inside", o.focusIn, `focus inside dialog: ${o.focusIn}`);
    say(st.name, "one-sheet", o.sheets === 1, `dialog[data-readme-sheet] count ${o.sheets}`);
    say(st.name, "close-label", o.closeLabel === "Close README", `close aria-label ${JSON.stringify(o.closeLabel)}`);
    say(st.name, "close-40", o.closeW >= 40 && o.closeH >= 40, `close button ${o.closeW}x${o.closeH}`);
    say(st.name, "body-lenis-prevent", o.bodyPrevent === true && o.bodyScrollable === "auto", `data-lenis-prevent=${o.bodyPrevent} overflow-y=${o.bodyScrollable}`);
    say(st.name, "tree-readable", o.treeRows > 0 && o.treeHidden == null, `${o.treeRows} tree rows, aria-hidden=${o.treeHidden}`);
    say(st.name, "events-modal-open", o.ev.some((e) => e.n === "modal:open"), `events ${JSON.stringify(o.ev.map((e) => e.n))}`);
    if (!reduced) {
      say(st.name, "lenis-stopped", o.lenisPresent && o.lenisStopped, `html.lenis=${o.lenisPresent} html.lenis-stopped=${o.lenisStopped}`);
      say(st.name, "pointer-motion-on", /opacity/.test(o.transitionProperty) && o.transitionDuration !== "0s", `transition ${o.transitionProperty} ${o.transitionDuration}`);
    } else {
      say(st.name, "reduced-opacity-only", o.transitionProperty === "opacity", `transition-property ${o.transitionProperty}`);
    }
    if (st.viewport[0] >= 768) {
      const cx = Math.abs(o.rect.x + o.rect.w / 2 - o.vw / 2) <= 1;
      say(st.name, "desktop-centred-704", cx && o.rect.w === 704, `rect ${JSON.stringify(o.rect)} in ${o.vw}x${o.vh}`);
    } else {
      say(st.name, "phone-bottom-sheet", o.rect.w === o.vw && Math.abs(o.rect.y + o.rect.h - o.vh) <= 1 && o.rect.h <= Math.round(o.vh * 0.85) + 1, `rect ${JSON.stringify(o.rect)} in ${o.vw}x${o.vh}`);
    }
    ab(s, ["screenshot", `${shotDir}/sheet-${st.name}.png`]);

    // Tab trap: more presses than the dialog has focusables; focus must never leave.
    let inside = true;
    for (let i = 0; i < 14; i += 1) {
      ab(s, ["press", "Tab"]);
      if (!snap(s).focusIn) inside = false;
    }
    ab(s, ["press", "Shift+Tab"]);
    if (!snap(s).focusIn) inside = false;
    say(st.name, "tab-trapped", inside, `focus stayed inside over 14 Tab and 1 Shift+Tab`);

    // Escape closes, focus returns to the README button, Lenis restarts.
    ab(s, ["press", "Escape"]);
    wait(s, 300);
    o = snap(s);
    say(st.name, "escape-closes", !o.open, `open=${o.open}`);
    say(st.name, "closed-display-none", o.display === "none", `closed sheet display=${o.display}`);
    say(st.name, "focus-returns", o.activeSlugBtn === `${SLUG}:readme`, `active ${o.activeSlugBtn}`);
    say(st.name, "events-modal-close", o.ev.filter((e) => e.n === "modal:close").length === 1, `events ${JSON.stringify(o.ev.map((e) => e.n))}`);
    if (!reduced) say(st.name, "lenis-restarted", !o.lenisStopped, `html.lenis-stopped=${o.lenisStopped}`);

    // Keyboard open: Enter on the focused README button opens with no motion; the close button closes.
    ab(s, ["press", "Enter"]);
    wait(s, 300);
    o = snap(s);
    say(st.name, "keyboard-opens", o.open && o.focusIn, `open=${o.open} focusIn=${o.focusIn}`);
    say(st.name, "keyboard-no-motion", o.transitionDuration === "0s" || o.transitionProperty === "none", `transition ${o.transitionProperty} ${o.transitionDuration}`);
    ab(s, ["click", "dialog[data-readme-sheet] [data-readme-close]"]);
    wait(s, 300);
    o = snap(s);
    say(st.name, "close-button-closes", !o.open && o.activeSlugBtn === `${SLUG}:readme`, `open=${o.open} active ${o.activeSlugBtn}`);
    say(st.name, "modal-balanced", o.ev.filter((e) => e.n === "modal:open").length === o.ev.filter((e) => e.n === "modal:close").length, `events ${JSON.stringify(o.ev.map((e) => e.n))}`);

    // Ask: emits assistant:open with the project, closes the sheet.
    ab(s, ["click", README]);
    wait(s);
    ab(s, ["click", "dialog[data-readme-sheet] [data-readme-ask]"]);
    wait(s, 300);
    o = snap(s);
    const ask = o.ev.filter((e) => e.n === "assistant:open");
    say(st.name, "ask-fires-assistant-open", ask.length === 1 && ask[0].d && ask[0].d.source === "project-card" && ask[0].d.project === SLUG, `assistant:open ${JSON.stringify(ask)}`);
    say(st.name, "ask-closes-sheet", !o.open, `open=${o.open}`);
  } catch (e) {
    fails += 1;
    console.log(`FAIL [${st.name}] run: ${e.message.slice(0, 300)}`);
  } finally {
    close(s);
  }
}
console.log(fails ? `\n${fails} FAIL` : "\nALL PASS");
process.exit(fails ? 1 : 0);
