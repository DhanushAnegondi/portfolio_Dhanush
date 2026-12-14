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

function dockClicks(st) {
  // G4-A: clicking a dock link leaves THAT link current (and the hash set) once the scroll settles, Contact included
  // (it is short and sits above Now, so the scroll-driven band alone would pick Now).
  for (const id of IDS) {
    try {
      ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
      ab(session, ["click", `[data-dock] a[href="#${id}"]`]);
      wait(st.endsWith("reduced") ? 300 : 1900);
      const r = ev(J(`return { hash: location.hash, cur: ${current} };`));
      out(r.hash === "#" + id && r.cur.length === 1 && r.cur[0] === "#" + id, st, `click-current-${id}`, `hash ${r.hash}, aria-current = ${JSON.stringify(r.cur)}`);
    } catch (e) { out(false, st, `click-current-${id}`, e.message); }
  }
}

function paletteJump(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
    ab(session, ["press", "Control+k"]); wait(300);
    ab(session, ["keyboard", "type", "contact"]); wait(300);
    ab(session, ["press", "Enter"]); wait(st.endsWith("reduced") ? 400 : 2000);
    const r = ev(J(`return { hash: location.hash, cur: ${current} };`));
    out(r.hash === "#contact" && r.cur.length === 1 && r.cur[0] === "#contact", st, "palette-jump-current-contact", `hash ${r.hash}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "palette-jump-current-contact", e.message); }
}

// G4-A2: a jump intent must not outlive keyboard focus moving into another section (stale dock after Shift+Tab / Tab).
function focusSection(st, jumpId, key, presses, id) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); document.activeElement && document.activeElement.blur(); return 1;`)); wait(300);
    ab(session, ["click", `[data-dock] a[href="#${jumpId}"]`]);
    wait(st.endsWith("reduced") ? 300 : 1900);
    for (let i = 0; i < presses; i++) { ab(session, ["press", key]); wait(60); }
    wait(700);
    const r = ev(J(`const a = document.activeElement; const s = a && a.closest ? a.closest("section[id]") : null;
      return { sec: s ? s.id : null, inDock: !!(a && a.closest && a.closest("[data-dock]")), cur: ${current} };`));
    const dockIds = IDS.map((x) => "#" + x);
    const want = r.sec && IDS.includes(r.sec) ? "#" + r.sec : null;
    const left = r.sec !== jumpId && !r.inDock;
    const ok = left && (want ? r.cur.length === 1 && r.cur[0] === want : !r.cur.includes("#" + jumpId));
    out(ok, st, id, `after ${jumpId} click + ${presses}x ${key}: focus in ${r.sec ?? (r.inDock ? "dock" : "none")}, aria-current = ${JSON.stringify(r.cur)}${dockIds.length ? "" : ""}`);
  } catch (e) { out(false, st, id, e.message); }
}

function focusProgrammatic(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); document.activeElement && document.activeElement.blur(); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']);
    wait(st.endsWith("reduced") ? 300 : 1900);
    ev(J(`const b = document.querySelector("#projects a, #projects button"); b.focus(); return 1;`)); wait(900);
    const r = ev(J(`return { cur: ${current} };`));
    out(r.cur.length === 1 && r.cur[0] === "#projects", st, "focus-into-projects-after-contact", `aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "focus-into-projects-after-contact", e.message); }
}

function focusKeeps(st) {
  // Must NOT release: focus staying inside the target section, and palette Escape (focus restore) after a jump.
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); document.activeElement && document.activeElement.blur(); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']);
    wait(st.endsWith("reduced") ? 300 : 1900);
    ev(J(`const b = document.querySelector("#contact a, #contact button"); if (b) b.focus({ preventScroll: true }); return 1;`)); wait(600);
    const a = ev(J(`return { cur: ${current} };`));
    out(a.cur.length === 1 && a.cur[0] === "#contact", st, "focus-inside-target-keeps-intent", `aria-current = ${JSON.stringify(a.cur)}`);
    ab(session, ["press", "Control+k"]); wait(300);
    ab(session, ["press", "Escape"]); wait(600);
    const b = ev(J(`return { cur: ${current} };`));
    out(b.cur.length === 1 && b.cur[0] === "#contact", st, "palette-escape-keeps-intent", `aria-current = ${JSON.stringify(b.cur)}`);
  } catch (e) { out(false, st, "focus-keeps", e.message); }
}

// G4-A3: a modal closing returns focus to its opener inside another section; that must not hijack the palette jump.
function focusRestoreKeepsJump(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); document.activeElement && document.activeElement.blur();
      const b = document.querySelector("#experience a, #experience button"); if (b) b.focus({ preventScroll: true }); return 1;`)); wait(300);
    ab(session, ["press", "Control+k"]); wait(300);
    ab(session, ["keyboard", "type", "stack"]); wait(300);
    ab(session, ["press", "Enter"]); wait(2200);
    const r = ev(J(`const a = document.activeElement; const s = a && a.closest ? a.closest("section[id]") : null;
      return { sec: s ? s.id : null, cur: ${current} };`));
    out(r.sec === "experience" && r.cur.length === 1 && r.cur[0] === "#stack", st, "palette-jump-with-focus-elsewhere-keeps-target",
      `focus in ${r.sec}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "palette-jump-with-focus-elsewhere-keeps-target", e.message); }
}

// G4-A3: the palette closes (focus returns to its opener in another section) AFTER a jump intent is set. The Enter flow above
// closes first and jumps second, so it cannot reach the guard; here the jump fires while the palette is open, then Escape closes it.
function focusRestoreGuard(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); document.activeElement && document.activeElement.blur();
      const b = document.querySelector("#experience a, #experience button"); if (b) b.focus({ preventScroll: true }); return 1;`)); wait(300);
    ab(session, ["press", "Control+k"]); wait(300);
    ev(J(`window.dispatchEvent(new CustomEvent("nav:jump", { detail: { id: "stack" } })); return 1;`)); wait(300);
    ab(session, ["press", "Escape"]); wait(900);
    const r = ev(J(`const a = document.activeElement; const s = a && a.closest ? a.closest("section[id]") : null;
      return { sec: s ? s.id : null, cur: ${current} };`));
    out(r.sec === "experience" && r.cur.length === 1 && r.cur[0] === "#stack", st, "modal-close-focus-restore-keeps-jump",
      `focus in ${r.sec}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "modal-close-focus-restore-keeps-jump", e.message); }
}

// G4-A3: focus entering a dock section sets the dock to that section, both ways (Contact is short and sits above Now).
function focusBackIntoContact(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); document.activeElement && document.activeElement.blur(); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']);
    wait(st.endsWith("reduced") ? 300 : 1900);
    const inSec = `(() => { const a = document.activeElement; const s = a && a.closest ? a.closest("section[id]") : null; return s ? s.id : null; })()`;
    // The click leaves focus on the dock link; start from a link inside the target so Tab walks Contact then Now.
    ev(J(`const b = document.querySelector("#contact a, #contact button"); if (b) b.focus({ preventScroll: true }); return 1;`)); wait(300);
    let sec = null;
    for (let i = 0; i < 15 && sec !== "now"; i++) { ab(session, ["press", "Tab"]); wait(60); sec = ev(J(`return ${inSec};`)); }
    wait(500);
    const mid = ev(J(`return ${current};`));
    for (let i = 0; i < 15 && sec !== "contact"; i++) { ab(session, ["press", "Shift+Tab"]); wait(60); sec = ev(J(`return ${inSec};`)); }
    wait(700);
    const r = ev(J(`return { sec: ${inSec}, cur: ${current} };`));
    out(r.sec === "contact" && r.cur.length === 1 && r.cur[0] === "#contact", st, "focus-back-into-contact-follows",
      `Tab to now (aria-current ${JSON.stringify(mid)}), Shift+Tab back: focus in ${r.sec}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "focus-back-into-contact-follows", e.message); }
}

function focusChecks(st) {
  focusSection(st, "contact", "Shift+Tab", 12, "focus-shift-tab-after-contact");
  focusSection(st, "experience", "Tab", 40, "focus-tab-into-projects-after-experience");
  focusProgrammatic(st);
  focusKeeps(st);
  focusRestoreKeepsJump(st);
  focusRestoreGuard(st);
  if (st.startsWith("d1440")) focusBackIntoContact(st);
}

// G4-A4: Contact is short and sits above Now, so the band alone picks Now whenever Contact is scrolled to the top (scroll-padding line).
// The state itself must decide: a section resting at that line is current, however it got there (jump, tap, back, deep link).
const settle = (st) => (st.endsWith("reduced") ? 400 : 1900);
const hashOf = (id) => `return { hash: location.hash, y: scrollY, top: document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top, cur: ${current} };`;

// A wheel after a jump hands the dock back to the band (the intent is released): up ~500px from Contact is no longer Contact.
function contactThenWheel(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']); wait(settle(st));
    const before = ev(J(hashOf("contact")));
    ab(session, ["mouse", "move", "200", "400"]);
    ab(session, ["mouse", "wheel", "-500"]); wait(1500);
    const r = ev(J(`const o = (() => { ${hashOf("contact")} })();
      const band = innerHeight / 2; const vis = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return b.top <= band && b.bottom >= band; };
      return { ...o, inBand: ["experience", "projects", "stack", "contact", "now"].filter(vis) };`));
    const want = r.inBand.length ? "#" + r.inBand[r.inBand.length - 1] : null;
    out(before.cur[0] === "#contact" && r.top > 300 && r.cur.length === 1 && r.cur[0] !== "#contact" && (!want || r.cur[0] === want), st, "contact-then-wheel-hands-back",
      `after jump ${JSON.stringify(before.cur)} top ${before.top.toFixed(0)}; after wheel -500: contact top ${r.top.toFixed(0)}, band holds ${JSON.stringify(r.inBand)}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "contact-then-wheel-hands-back", e.message); }
}

// G4-A5: the release must not re-read the anchor on pre-scroll geometry. A small wheel (or PageDown) after a Contact jump hands the dock
// to the band (Now fills the screen) within 300 ms, long before scrollend.
function contactThenInput(st, id, input) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']); wait(2500);
    const before = ev(J(hashOf("contact")));
    ab(session, ["mouse", "move", "200", "400"]);
    const t0 = Date.now();
    input(); // no wait: the read below is the first look after the input
    const r = ev(J(`const o = (() => { ${hashOf("contact")} })();
      const band = innerHeight / 2; const vis = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return b.top <= band && b.bottom >= band; };
      return { ...o, inBand: ["experience", "projects", "stack", "contact", "now"].filter(vis) };`));
    const ms = Date.now() - t0;
    out(before.cur[0] === "#contact" && r.inBand.includes("now") && r.cur.length === 1 && r.cur[0] === "#now" && ms <= 300, st, id,
      `after jump ${JSON.stringify(before.cur)}; ${ms} ms after the input: band holds ${JSON.stringify(r.inBand)}, aria-current = ${JSON.stringify(r.cur)} (want #now)`);
  } catch (e) { out(false, st, id, e.message); }
}
function contactThenWheelFast(st) {
  const dy = st.startsWith("m390") ? "200" : "60";
  contactThenInput(st, "contact-then-wheel-current-fast", () => ab(session, ["mouse", "wheel", dy]));
  if (st === "d1440-light") contactThenInput(st, "contact-then-pagedown-current-fast", () => ab(session, ["press", "PageDown"]));
}

// A phone tap is not a scroll: tapping the Contact heading after a Contact jump leaves Contact current.
function contactThenTap(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']); wait(settle(st));
    ab(session, ["tap", "#contact h2"]); wait(700);
    const r = ev(J(hashOf("contact")));
    out(r.cur.length === 1 && r.cur[0] === "#contact", st, "contact-then-tap-keeps", `tap on the Contact heading: contact top ${r.top.toFixed(0)}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "contact-then-tap-keeps", e.message); }
}

// History: Contact, then Projects, then Back lands on Contact (scroll restoration); the state, not a release, must say Contact.
function backToContact(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']); wait(settle(st));
    ab(session, ["click", '[data-dock] a[href="#projects"]']); wait(settle(st));
    ev(J(`history.back(); return 1;`)); wait(settle(st));
    const r = ev(J(hashOf("contact")));
    out(r.hash === "#contact" && Math.abs(r.top - 40) <= 3 && r.cur.length === 1 && r.cur[0] === "#contact", st, "back-to-contact-current",
      `after back: hash ${r.hash}, contact top ${r.top.toFixed(0)}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "back-to-contact-current", e.message); }
}

// Layout above the target moves after the browser restored the scroll (a deep link does this on slow loads): Back still lands on Contact,
// now below the scroll-padding line, and the hash (the URL names it) keeps Contact current.
function backAfterLayoutShift(st) {
  try {
    ev(J(`window.scrollTo({ top: 0, behavior: "instant" }); return 1;`)); wait(300);
    ab(session, ["click", '[data-dock] a[href="#contact"]']); wait(settle(st));
    ab(session, ["click", '[data-dock] a[href="#projects"]']); wait(settle(st));
    ev(J(`const d = document.createElement("div"); d.id = "v12-shim"; d.style.height = "100px"; document.querySelector("main").prepend(d); history.back(); return 1;`)); wait(settle(st));
    const r = ev(J(`const o = (() => { ${hashOf("contact")} })(); document.getElementById("v12-shim")?.remove(); return o;`));
    out(r.hash === "#contact" && r.top > 60 && r.cur.length === 1 && r.cur[0] === "#contact", st, "back-after-layout-shift-current",
      `after back with 100px added above: hash ${r.hash}, contact top ${r.top.toFixed(0)}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "back-after-layout-shift-current", e.message); }
}

// No event, no hash: scroll so Contact rests on the scroll-padding line. The state alone must say Contact (Now holds the band).
function restsAtLine(st) {
  try {
    // A fresh document (no intent left from earlier checks), then Stack first (a different current), so a gap in the band
    // cannot leave Contact current by memory.
    ab(session, ["open", "about:blank"]); ab(session, ["open", url]); ab(session, ["wait", "--load", "load"]); wait(900);
    ev(J(`history.replaceState(null, "", location.pathname + location.search);
      window.scrollTo({ top: scrollY + document.getElementById("stack").getBoundingClientRect().top, behavior: "instant" }); return 1;`)); wait(900);
    ev(J(`const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      window.scrollTo({ top: scrollY + document.getElementById("contact").getBoundingClientRect().top - pad, behavior: "instant" }); return 1;`)); wait(900);
    const r = ev(J(hashOf("contact")));
    out(r.hash === "" && Math.abs(r.top - 40) <= 2 && r.cur.length === 1 && r.cur[0] === "#contact", st, "rests-at-line-no-hash-current", `no hash, contact top ${r.top.toFixed(0)}, aria-current = ${JSON.stringify(r.cur)}`);
  } catch (e) { out(false, st, "rests-at-line-no-hash-current", e.message); }
}

// Deep link: a fresh load of /#contact, then a reload of it, has no jump event; the page lands on Contact at the line.
function deepLinkContact(st) {
  try {
    ab(session, ["open", "about:blank"]);
    ab(session, ["open", url + "#contact"]); ab(session, ["wait", "--load", "load"]); wait(1800);
    const a = ev(J(hashOf("contact")));
    out(a.hash === "#contact" && a.cur.length === 1 && a.cur[0] === "#contact", st, "deep-link-contact-current", `load /#contact: contact top ${a.top.toFixed(0)}, aria-current = ${JSON.stringify(a.cur)}`);
    ab(session, ["reload"]); ab(session, ["wait", "--load", "load"]); wait(1800);
    const b = ev(J(hashOf("contact")));
    out(b.hash === "#contact" && b.cur.length === 1 && b.cur[0] === "#contact", st, "reload-contact-current", `reload /#contact: contact top ${b.top.toFixed(0)}, aria-current = ${JSON.stringify(b.cur)}`);
  } catch (e) { out(false, st, "deep-link-contact-current", e.message); }
}

function contactState(st, { tap = false } = {}) {
  contactThenWheel(st);
  if (!st.endsWith("reduced")) contactThenWheelFast(st); // reduced: the scroll is instant, there is no window to catch
  if (tap) contactThenTap(st);
  backToContact(st);
  if (!st.endsWith("reduced")) backAfterLayoutShift(st); // reduced: the instant scroll runs before pushState saves the entry, so Back has no Contact position to restore
  restsAtLine(st);
  deepLinkContact(st);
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
  // --only-contact: just the G4-A4 checks (mutation runs); the full suite is the default.
  const onlyContact = process.argv.includes("--only-contact");
  setup(session, phone);
  if (onlyContact) contactState("m390-dark", { tap: true });
  else { scrollStates("m390-dark"); anchorClick("m390-dark", false); dockClicks("m390-dark"); paletteJump("m390-dark"); focusChecks("m390-dark"); chatFocus("m390-dark", true); askAndTheme("m390-dark"); contactState("m390-dark", { tap: true }); }
  setup(session, desk);
  if (onlyContact) contactState("d1440-light");
  else { scrollStates("d1440-light"); anchorClick("d1440-light", false); dockClicks("d1440-light"); paletteJump("d1440-light"); focusChecks("d1440-light"); contactState("d1440-light"); chatFocus("d1440-light", false); tabWalk("d1440-light"); fps("d1440-light"); }
  setup(session, red);
  if (onlyContact) contactState("d1440-light-reduced");
  else { scrollStates("d1440-light-reduced"); anchorClick("d1440-light-reduced", true); dockClicks("d1440-light-reduced"); paletteJump("d1440-light-reduced"); contactState("d1440-light-reduced"); setup(session, phone); tabWalk("m390-dark"); }
} catch (e) {
  failed++; console.log(`FAIL capture: ${e.message}`);
} finally {
  close(session);
}
console.log(failed ? `${failed} failed (V12 interact)` : "all passed (V12 interact)");
process.exit(failed ? 1 : 0);
