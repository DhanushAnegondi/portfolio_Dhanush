// V14 interaction checks the static checks.json cannot do: keyboard disclosure, hover and focus colour,
// sticky pill pinning on real scroll, animation by pointer vs keyboard vs reduced motion.
// node results/V14/interact.mjs [--base http://localhost:3100]   (the lead's dev server; never started here)
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = (process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100").replace(/\/$/, "");
const url = base + "/";
const session = "interact-V14";
let failed = 0;
const out = (ok, state, id, why) => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}: ${why}`); };
const ev = (src) => {
  const d = ab(session, ["eval", "--stdin"], src);
  return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
};
const wait = (ms) => ab(session, ["wait", String(ms)]);
const J = (body) => `(async () => { const out = await (async () => { ${body} })(); return JSON.stringify(out); })()`;

const BTN = `document.querySelectorAll("#experience button[aria-expanded]")`;
const st = (i) => `(() => { const b = ${BTN}[${i}]; const d = document.getElementById(b.getAttribute("aria-controls")); const r = d.getBoundingClientRect();
  return { exp: b.getAttribute("aria-expanded"), hidden: d.hidden, h: r.height, text: d.innerText, anims: d.getAnimations().length }; })()`;

function keyboard(s) {
  try {
    ev(J(`const b = ${BTN}[0]; b.scrollIntoView({ block: "center", behavior: "instant" }); b.focus(); return 1;`)); wait(200);
    const r0 = ev(J(`return ${st(0)};`));
    out(r0.exp === "false" && r0.hidden, s, "collapsed-at-rest", JSON.stringify({ exp: r0.exp, hidden: r0.hidden }));
    ab(session, ["press", "Enter"]); wait(150);
    const r1 = ev(J(`return ${st(0)};`));
    out(r1.exp === "true" && !r1.hidden && r1.h > 0, s, "enter-opens", `aria-expanded ${r1.exp}, hidden ${r1.hidden}, height ${r1.h}`);
    out(r1.text.includes("claims-domain PySpark ingestion"), s, "enter-reveals-role-detail", JSON.stringify(r1.text.slice(0, 60)));
    out(r1.anims === 0, s, "keyboard-open-has-no-animation", `animations on body ${r1.anims}`);
    ab(session, ["press", "Space"]); wait(150);
    const r2 = ev(J(`return ${st(0)};`));
    out(r2.exp === "false" && r2.hidden, s, "space-closes", JSON.stringify({ exp: r2.exp, hidden: r2.hidden }));
    ab(session, ["press", "Space"]); wait(150);
    const r3 = ev(J(`return ${st(0)};`));
    out(r3.exp === "true" && !r3.hidden, s, "space-opens", JSON.stringify({ exp: r3.exp, hidden: r3.hidden }));
    const chev = ev(J(`const b = ${BTN}[0]; return getComputedStyle(b.querySelector("svg")).transform;`));
    out(chev !== "none" && /matrix/.test(chev), s, "chevron-rotated-open", chev);
  } catch (e) { out(false, s, "keyboard", e.message); }
}

function pointerAnim(s, reduced) {
  try {
    // A real mouse click (event.detail 1) on the third disclosure.
    ev(J(`const b = ${BTN}[2]; b.scrollIntoView({ block: "center", behavior: "instant" }); b.dataset.v14 = "1"; return 1;`)); wait(200);
    ev(J(`window.__v14anim = 0; const o = Element.prototype.animate; Element.prototype.animate = function (...a) { window.__v14anim++; return o.apply(this, a); }; return 1;`));
    ab(session, ["click", "#experience button[data-v14]"]);
    wait(100);
    const r = ev(J(`return { ...${st(2)}, anims: window.__v14anim };`));
    out(r.exp === "true" && !r.hidden, s, "mouse-click-opens", JSON.stringify({ exp: r.exp, hidden: r.hidden }));
    out(reduced ? r.anims === 0 : r.anims >= 1, s, reduced ? "reduced-no-animation" : "pointer-open-fades-in", `Element.animate calls after the click ${r.anims}`);
  } catch (e) { out(false, s, "pointer-anim", e.message); }
}

function colour(s) {
  try {
    // O1-E: marks are in colour at rest (owner correction 6), so the filter is "none" at rest, on focus and on hover.
    // The first entry with a real mark image is found in the DOM, not by a fixed index.
    const idx = ev(J(`return [...document.querySelectorAll("#experience [data-entry]")].findIndex((e) => e.querySelector("[data-mark] img"));`));
    out(idx >= 0, s, "a-real-mark-entry-exists", idx);
    const filt = `(() => { const e = document.querySelectorAll("#experience [data-entry]")[${idx}]; return getComputedStyle(e.querySelector("[data-mark] img")).filter; })()`;
    const none = (v) => v === "none";
    ev(J(`const e = document.querySelectorAll("#experience [data-entry]")[${idx}]; e.scrollIntoView({ block: "center", behavior: "instant" }); e.querySelector("button")?.blur(); document.activeElement?.blur(); return 1;`)); ab(session, ["mouse", "move", "2", "2"]); wait(400);
    out(none(ev(J(`return ${filt};`))), s, "colour-at-rest", ev(J(`return ${filt};`)));
    ev(J(`document.querySelectorAll("#experience [data-entry]")[${idx}].querySelector("button").focus(); return 1;`)); wait(350);
    const foc = ev(J(`return ${filt};`));
    out(none(foc), s, "colour-on-focus-within", foc);
    ev(J(`document.activeElement.blur(); return 1;`)); wait(350);
    const back = ev(J(`return ${filt};`));
    out(none(back), s, "colour-after-blur", back);
    ev(J(`document.querySelectorAll("#experience [data-entry]")[${idx}].setAttribute("data-v14e", "1"); return 1;`));
    ab(session, ["hover", "#experience [data-v14e]"]); wait(350);
    const hov = ev(J(`return ${filt};`));
    out(none(hov), s, "colour-on-entry-hover", hov);
  } catch (e) { out(false, s, "colour", e.message); }
}

function sticky(s) {
  try {
    // Pill 1 (2024): scroll so its group is mid-viewport, the pill must pin at 8px from the top.
    const r = ev(J(`const g = document.querySelectorAll("#experience [data-year-pill]")[1].parentElement;
      const b = g.getBoundingClientRect();
      window.scrollTo({ top: scrollY + b.top + 10, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 400));
      const p = document.querySelectorAll("#experience [data-year-pill]")[1].getBoundingClientRect();
      const gr = g.getBoundingClientRect();
      return { top: p.top, gtop: gr.top, gbottom: gr.bottom };`));
    out(Math.abs(r.top - 8) <= 1 && r.gtop < 8, s, "pill-pinned-8px", `pill top ${r.top}, group top ${r.gtop}, group bottom ${r.gbottom}`);
  } catch (e) { out(false, s, "sticky", e.message); }
}

try {
  const desk = { url, viewport: [1440, 900], theme: "light", motion: "normal" };
  const red = { url, viewport: [1440, 900], theme: "light", motion: "reduced" };
  const phone = { url, viewport: [390, 844], theme: "dark", motion: "normal" };
  setup(session, desk);
  keyboard("d1440-light"); pointerAnim("d1440-light", false); colour("d1440-light"); sticky("d1440-light");
  setup(session, red);
  keyboard("d1440-light-reduced"); pointerAnim("d1440-light-reduced", true);
  setup(session, phone);
  keyboard("m390-dark"); sticky("m390-dark");
} catch (e) {
  failed++; console.log(`FAIL capture: ${e.message}`);
} finally {
  close(session);
}
console.log(failed ? `${failed} failed (V14 interact)` : "all passed (V14 interact)");
process.exit(failed ? 1 : 0);
