// V27-D interaction proof: V25-02 (cards load small covers, not the diagram PNGs), V25-14 (hover classes on the
// card are real generated CSS), V25-12 (a palette project row lands on its card, smooth and reduced motion).
// node tests/ui/interact/V27-D.mjs [--base http://localhost:3100]
// Imports lib/tooling/browser.js read-only; it edits nothing outside results/V27-D.
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const url = `${base}/`;
const session = "interact-V27-D";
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

// V25-02 + V25-14: one pass per theme at 1440.
function covers(theme) {
  const state = `d1440-${theme}`;
  setup(session, { url, viewport: [1440, 900], theme, motion: "reduced" });
  wait(1200);
  const s = ev(`(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y <= h; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 150)); }
    await new Promise((r) => setTimeout(r, 1500));
    const imgs = [...document.querySelectorAll('[data-cover="image"] img')].filter((i) => getComputedStyle(i).display !== 'none');
    const work = performance.getEntriesByType('resource').filter((r) => r.name.includes('/work/'));
    return JSON.stringify({
      shown: imgs.map((i) => ({ src: i.currentSrc.replace(location.origin, ''), nat: i.naturalWidth + 'x' + i.naturalHeight, w: i.getAttribute('width'), h: i.getAttribute('height'), loading: i.loading, decoding: i.decoding })),
      sizes: work.map((r) => ({ url: r.name.replace(location.origin, ''), bytes: Math.max(r.encodedBodySize, r.decodedBodySize, r.transferSize) })),
    });
  })()`);
  check(state, "four-cover-images-shown", s.shown.length === 4, s.shown.length);
  check(state, "shown-are-webp-covers", s.shown.length > 0 && s.shown.every((i) => new RegExp(`/cover${theme === "dark" ? "-dark" : ""}\\.webp$`).test(i.src)), s.shown.map((i) => i.src));
  check(state, "natural-size-is-slot-sized", s.shown.length > 0 && s.shown.every((i) => parseInt(i.nat, 10) <= 1000), s.shown.map((i) => i.nat));
  check(state, "explicit-width-height-attrs", s.shown.length > 0 && s.shown.every((i) => +i.w > 0 && +i.h > 0), s.shown.map((i) => i.w + "x" + i.h));
  check(state, "async-decode-kept", s.shown.length > 0 && s.shown.every((i) => i.decoding === "async"));
  const biggest = Math.max(0, ...s.sizes.map((r) => r.bytes));
  check(state, "no-work-image-over-200KB", s.sizes.length > 0 && biggest < 200 * 1024, { biggest, n: s.sizes.length });
  return s;
}
covers("light");
covers("dark");

// V25-14: every generated-class candidate with a hover media variant on the card has a stylesheet rule.
{
  const state = "d1440-light";
  setup(session, { url, viewport: [1440, 900], theme: "light", motion: "reduced" });
  wait(1200);
  const r = ev(`JSON.stringify((() => {
    const sel = [];
    const walk = (rules) => { for (const x of rules) { if (x.selectorText) sel.push(x.selectorText); if (x.cssRules) walk(x.cssRules); } };
    for (const s of document.styleSheets) { try { walk(s.cssRules); } catch {} }
    const els = [...document.querySelectorAll('[data-project-card] > button, [data-action="private"]')];
    const wanted = new Set();
    for (const e of els) for (const c of e.classList) if (c.includes('hover:hover')) wanted.add(c);
    const missing = [...wanted].filter((c) => !sel.some((t) => t.includes(CSS.escape(c))));
    return { wanted: [...wanted], missing };
  })())`);
  check(state, "hover-variant-classes-found", r.wanted.length >= 2, r.wanted);
  check(state, "hover-classes-have-css-rules", r.wanted.length >= 2 && r.missing.length === 0, r.missing);
}

// V25-12: Ctrl+K, type, Enter on a project row; the card must land just under the sticky top padding.
function palette(state, viewport, motion) {
  setup(session, { url, viewport, theme: "light", motion });
  wait(1500);
  const card = `document.querySelector('[data-project-card][data-slug="ride-lab"]')`;
  const hasId = ev(`JSON.stringify({ id: ${card}.id, mt: getComputedStyle(${card}).scrollMarginTop })`);
  check(state, "card-has-anchor-id", hasId.id === "project-ride-lab", hasId);
  check(state, "card-has-scroll-margin", parseFloat(hasId.mt) > 0, hasId.mt);
  ab(session, ["press", "Control+k"]);
  wait(500);
  ab(session, ["keyboard", "type", "ride"]);
  wait(200);
  ab(session, ["press", "Enter"]);
  wait(motion === "reduced" ? 600 : 2600);
  const s = ev(`JSON.stringify({ hash: location.hash, y: Math.round(scrollY), top: Math.round(${card}.getBoundingClientRect().top), bottom: Math.round(${card}.getBoundingClientRect().bottom), vh: innerHeight, pad: getComputedStyle(document.documentElement).scrollPaddingTop })`);
  check(state, "hash-is-the-card", s.hash === "#project-ride-lab", s.hash);
  check(state, "card-top-just-under-padding", s.top >= 30 && s.top <= 90, s);
  check(state, "card-tab-visible", s.top >= 0 && s.top < s.vh, s);
}
palette("d1440-smooth", [1440, 900], "no-preference");
palette("d1440-reduced", [1440, 900], "reduced");
palette("m390-smooth", [390, 844], "no-preference");
palette("m390-reduced", [390, 844], "reduced");

close(session);
console.log(`${fails ? "FAILED" : "ok"}: ${fails} failing (V27-D)`);
process.exit(fails ? 1 : 0);
