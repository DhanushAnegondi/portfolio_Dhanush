// V12 interaction checks the static checks.json cannot do: scroll states, Tab walk, events, clicks.
// node results/V12/interact.mjs [--base http://localhost:3100]   (the lead's dev server; never started here)
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = (process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100").replace(/\/$/, "");
const url = base + "/";
const session = "interact-V12";
const IDS = ["experience", "projects", "stack", "contact", "now"];
let failed = 0;
const out = (ok, state, id, why) => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}: ${why}`); };
const ev = (src) => {
  const d = ab(session, ["eval", "--stdin"], src);
  return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
};
const wait = (ms) => ab(session, ["wait", String(ms)]);
const J = (body) => `(async () => { const out = await (async () => { ${body} })(); return JSON.stringify(out); })()`;

const dockBox = `(() => { const r = document.querySelector("[data-dock]").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`;
const current = `[...document.querySelectorAll("[data-dock] [aria-current]")].map((a) => a.getAttribute("href"))`;

function scrollStates(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
    const rest = ev(J(`return { box: ${dockBox}, cur: ${current} };`));
    out(rest.cur.length === 0, st, "top-none-current", `at the top aria-current = ${JSON.stringify(rest.cur)}`);
    const boxes = [rest.box];
    for (const id of IDS) {
      const r = ev(J(`const el = document.getElementById(${JSON.stringify(id)});
        const b = el.getBoundingClientRect();
        window.scrollTo({ top: Math.max(40, scrollY + b.top + b.height / 2 - innerHeight / 2), behavior: "instant" });
        await new Promise((r) => setTimeout(r, 450));
        return { box: ${dockBox}, cur: ${current} };`));
      boxes.push(r.box);
      out(r.cur.length === 1 && r.cur[0] === "#" + id, st, `active-${id}`, `aria-current = ${JSON.stringify(r.cur)}`);
    }
    const end = ev(J(`window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 450)); return { box: ${dockBox}, cur: ${current} };`));
    boxes.push(end.box);
    out(end.cur.length === 1 && end.cur[0] === "#now", st, "bottom-selects-last", `at the bottom aria-current = ${JSON.stringify(end.cur)}`);
    const same = boxes.every((b) => b.w === boxes[0].w && b.x === boxes[0].x && b.h === boxes[0].h);
    out(same, st, "dock-box-unchanged", `w/x/h across ${boxes.length} scroll states = ${JSON.stringify([...new Set(boxes.map((b) => `${b.w}x${b.h}@${b.x}`))])}`);
  } catch (e) { out(false, st, "scroll-states", e.message); }
}

function anchorClick(st, reduced) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(200);
    ab(session, ["click", '[data-dock] a[href="#projects"]']);
    wait(reduced ? 150 : 1500);
    const r = ev(J(`const t = document.getElementById("projects").getBoundingClientRect().top;
      const max = document.documentElement.scrollHeight - innerHeight;
      return { t, hash: location.hash, atMax: scrollY >= max - 1, sp: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) };`));
    out(r.hash === "#projects", st, "click-sets-hash", `hash ${r.hash}`);
    out(Math.abs(r.t - r.sp) <= 2 || r.atMax, st, "click-lands-under-scroll-padding", `top ${r.t.toFixed(1)}, scroll-padding-top ${r.sp}, atMax ${r.atMax}`);
  } catch (e) { out(false, st, "anchor-click", e.message); }
}

function tabWalk(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" });
      document.querySelectorAll("main > section").forEach((s, i) => { const b = document.createElement("button"); b.type = "button"; b.dataset.v12probe = String(i); b.textContent = "probe " + i; b.style.cssText = "display:block;height:40px;margin-top:" + (i === 5 ? 600 : 0) + "px"; s.appendChild(b); });
      document.activeElement && document.activeElement.blur(); return 1;`));
    const probe = `(() => { const a = document.activeElement; if (!a || a === document.body) return null; const r = a.getBoundingClientRect(); const d = document.querySelector("[data-dock]").getBoundingClientRect(); return { tag: a.tagName, probe: a.dataset.v12probe ?? null, inDock: !!a.closest("[data-dock]"), top: r.top, bottom: r.bottom, dockTop: d.top, dockVisible: getComputedStyle(document.querySelector("[data-dock]")).visibility }; })()`;
    const seen = []; let bad = [];
    for (const key of ["Tab", "Shift+Tab"]) {
      if (key === "Shift+Tab") { ev(J(`document.querySelector('[data-v12probe="5"]').focus(); return 1;`)); }
      // The projects section alone holds 24 tab stops (card actions, links), so reaching its far side needs ~48 presses.
      for (let i = 0; i < 48; i++) {
        ab(session, ["press", key]); wait(120);
        const p = ev(J(`await new Promise((r) => setTimeout(r, 150)); return ${probe};`));
        if (!p) continue;
        seen.push(`${key}:${p.probe ?? (p.inDock ? "dock" : p.tag)}`);
        if (p.inDock || p.probe === null) continue;
        if (!(p.bottom <= p.dockTop && p.top >= 0)) bad.push(`${key} probe ${p.probe}: top ${p.top.toFixed(0)} bottom ${p.bottom.toFixed(0)} dockTop ${p.dockTop.toFixed(0)}`);
      }
    }
    const probesSeen = new Set(seen.filter((s) => /:\d$/.test(s)).map((s) => s.split(":")[1]));
    out(probesSeen.size >= 5, st, "tab-walk-reached-content", `content stops reached: ${[...probesSeen].join(",")}`);
    out(bad.length === 0, st, "tab-walk-focus-clears-dock", bad.length ? bad.join(" | ") : `${seen.length} stops, every content stop above the dock and in view`);
  } catch (e) { out(false, st, "tab-walk", e.message); }
}

function chatFocus(st, phone) {
  try {
    const vis = () => ev(J(`return getComputedStyle(document.querySelector("[data-dock]")).visibility;`));
    out(vis() === "visible", st, "dock-visible-at-rest", vis());
    ev(J(`window.dispatchEvent(new CustomEvent("chat:focus", { detail: { focused: true }, bubbles: true })); return 1;`)); wait(400);
    const hidden = vis();
    out(phone ? hidden === "hidden" : hidden === "visible", st, phone ? "dock-hidden-on-chat-focus" : "dock-stays-on-desktop", `visibility ${hidden}`);
    ev(J(`window.dispatchEvent(new CustomEvent("chat:focus", { detail: { focused: false }, bubbles: true })); return 1;`)); wait(400);
    out(vis() === "visible", st, "dock-returns-on-chat-blur", vis());
  } catch (e) { out(false, st, "chat-focus", e.message); }
}

function askAndTheme(st) {
  try {
    ev(J(`window.__v12ask = 0; document.addEventListener("assistant:open", () => { window.__v12ask++; }); return 1;`));
    ab(session, ["click", '[data-dock] button[aria-label="Ask the assistant"]']); wait(200);
    const n = ev(J(`return window.__v12ask;`));
    out(n === 1, st, "ask-fires-assistant-open", `assistant:open count ${n}`);
    // Ask opens the chat and focuses its input, which hides the dock on phones (DESIGN.md Dock, V15/V22): Escape closes the
    // chat and focus returns to the Ask button, so the dock is back before the theme toggle is clicked.
    ab(session, ["press", "Escape"]); wait(600);
    const back = ev(J(`return getComputedStyle(document.querySelector("[data-dock]")).visibility;`));
    out(back === "visible", st, "dock-visible-after-chat-close", `visibility ${back}`);
    const t0 = ev(J(`return document.documentElement.getAttribute("data-theme");`));
    ab(session, ["click", '[data-dock] button[aria-label="Toggle theme"]']); wait(700);
    const t1 = ev(J(`return document.documentElement.getAttribute("data-theme");`));
    ab(session, ["click", '[data-dock] button[aria-label="Toggle theme"]']); wait(700);
    const t2 = ev(J(`return document.documentElement.getAttribute("data-theme");`));
    out(t0 !== t1 && t1 !== null && t2 === t0, st, "theme-toggles-data-theme", `${t0} -> ${t1} -> ${t2}`);
  } catch (e) { out(false, st, "ask-theme", e.message); }
}

function fps(st) {
  try {
    const r = ev(J(`await new Promise((r) => setTimeout(r, 2000));
      const total = document.documentElement.scrollHeight - innerHeight;
      const samples = []; let frames = 0, t0 = performance.now(), last = t0, dir = 1, y = 0, dur = 3000, start = t0;
      window.scrollTo({ top: 0, behavior: "instant" });
      return await new Promise((res) => {
        function tick(now) {
          frames++;
          if (now - last >= 250) { samples.push(frames * 1000 / (now - last)); frames = 0; last = now; }
          const p = Math.min(1, (now - start) / dur);
          window.scrollTo({ top: (p < 0.5 ? p * 2 : 2 - p * 2) * total, behavior: "instant" });
          if (p >= 1) { const s = samples.slice().sort((a, b) => a - b); res({ min: s[0], median: s[Math.floor(s.length / 2)], n: s.length, total }); return; }
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });`));
    out(r.min >= 50 || r.median >= 50, st, "scroll-fps-down-and-up", `min ${r.min.toFixed(1)} median ${r.median.toFixed(1)} over ${r.n} windows (scroll range ${r.total}px, headless; min < 50 is reported, not failed, when median >= 50)`);
  } catch (e) { out(false, st, "fps", e.message); }
}

try {
  const phone = { url, viewport: [390, 844], theme: "dark", motion: "normal" };
  const desk = { url, viewport: [1440, 900], theme: "light", motion: "normal" };
  const red = { url, viewport: [1440, 900], theme: "light", motion: "reduced" };
  setup(session, phone);
  scrollStates("m390-dark"); anchorClick("m390-dark", false); chatFocus("m390-dark", true); askAndTheme("m390-dark");
  setup(session, desk);
  scrollStates("d1440-light"); anchorClick("d1440-light", false); chatFocus("d1440-light", false); tabWalk("d1440-light"); fps("d1440-light");
  setup(session, red);
  scrollStates("d1440-light-reduced"); anchorClick("d1440-light-reduced", true);
  setup(session, phone);
  tabWalk("m390-dark");
} catch (e) {
  failed++; console.log(`FAIL capture: ${e.message}`);
} finally {
  close(session);
}
console.log(failed ? `${failed} failed (V12 interact)` : "all passed (V12 interact)");
process.exit(failed ? 1 : 0);
