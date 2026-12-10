// V27-D2 interaction proof, review findings on V27-D: (1) the card cover shows the same region the diagram showed
// (full width, top anchored) at every slot width and is never upscaled; (2) after a theme toggle the newly visible
// cover is already loaded in the first frame.
// node tests/ui/interact/V27-D2.mjs [--base http://localhost:3100]
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const url = `${base}/`;
const session = "interact-V27-D2";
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

// Slot widths measured on the page: 240 at 320, 280 at 360, 310 at 390, 300 at 768, 420 at 1024 and 1440.
// DPR the cover must hold at: 3 on phones, 2 on desktop.
const CASES = [
  { w: 320, dpr: 3, slot: 240 },
  { w: 390, dpr: 3, slot: 310 },
  { w: 768, dpr: 2, slot: 300 },
  { w: 1440, dpr: 2, slot: 420 },
];

// Finding 2 runs first so the browser cache is cold for the covers: toggle the theme on a settled page; the newly visible covers must be complete in the first frame.
for (const [w, from] of [[1440, "light"], [390, "dark"]]) {
  const state = `${w}-toggle-from-${from}`;
  const to = from === "light" ? "dark" : "light";
  setup(session, { url, viewport: [w, 900], theme: from, motion: "reduced" });
  wait(3000); // settled, no scrolling: the hidden variant must have loaded on its own
  const t = ev(`(async () => {
    const root = document.documentElement;
    root.setAttribute('data-theme', '${to}');
    root.classList.toggle('dark', '${to}' === 'dark');
    await new Promise((r) => requestAnimationFrame(r));
    const imgs = [...document.querySelectorAll('[data-cover="image"] img')].filter((i) => getComputedStyle(i).display !== 'none');
    return JSON.stringify(imgs.map((i) => ({ src: i.currentSrc.split('/work/')[1] || i.getAttribute('src'), complete: i.complete, nw: i.naturalWidth })));
  })()`);
  check(state, "four-visible-after-toggle", t.length === 4, t.length);
  check(state, "toggled-covers-complete-in-first-frame", t.length > 0 && t.every((i) => i.complete && i.nw > 0), t);
  check(state, "toggled-covers-are-the-theme-variant", t.length > 0 && t.every((i) => (to === "dark") === /cover-dark\.webp$/.test(i.src || "")), t.map((i) => i.src));
}

for (const c of CASES) {
  for (const theme of ["light", "dark"]) {
    const state = `${c.w}-${theme}`;
    setup(session, { url, viewport: [c.w, 900], theme, motion: "reduced" });
    wait(800);
    const s = ev(`(async () => {
      const h = document.documentElement.scrollHeight;
      for (let y = 0; y <= h; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
      await new Promise((r) => setTimeout(r, 1200));
      const imgs = [...document.querySelectorAll('[data-cover="image"] img')].filter((i) => getComputedStyle(i).display !== 'none');
      return JSON.stringify(imgs.map((i) => {
        const r = i.getBoundingClientRect();
        const cs = getComputedStyle(i);
        const nw = i.naturalWidth, nh = i.naturalHeight;
        const scale = Math.max(r.width / nw, r.height / nh);
        return { src: i.currentSrc.split('/work/')[1], slotW: Math.round(r.width), slotH: Math.round(r.height), nw, nh, pos: cs.objectPosition, fit: cs.objectFit,
          shownFrac: Math.min(1, r.width / (nw * scale)) };
      }));
    })()`);
    check(state, "four-covers", s.length === 4, s.length);
    check(state, "slot-width-as-measured", s.length > 0 && s.every((i) => Math.abs(i.slotW - c.slot) <= 1), s.map((i) => i.slotW));
    check(state, "shows-full-diagram-width", s.length > 0 && s.every((i) => i.shownFrac >= 0.999), s.map((i) => [i.src, i.shownFrac.toFixed(3)]));
    check(state, "anchored-top-left", s.length > 0 && s.every((i) => i.fit === "cover" && i.pos === "0% 0%"), s.map((i) => i.pos));
    check(state, "not-upscaled-at-dpr", s.length > 0 && s.every((i) => i.nw >= i.slotW * c.dpr), { dpr: c.dpr, need: c.slot * c.dpr, have: s.map((i) => i.nw) });
  }
}

close(session);
console.log(`${fails ? "FAILED" : "ok"}: ${fails} failing (V27-D2)`);
process.exit(fails ? 1 : 0);
