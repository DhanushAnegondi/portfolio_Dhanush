// V27-A interaction proof: V25-01 (stack tooltips stay inside main), V25-10 (re-measure on resize while open),
// V25-11 (contact links line up with the heading, highlight keeps its inset).
// node tests/ui/interact/V27-A.mjs [--base http://localhost:3100]
// Imports lib/tooling/browser.js read-only; it edits nothing outside results/V27-A.
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const url = `${base}/`;
const session = "interact-V27-A";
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

// V25-01: focus every stack item (after a Tab so the focus is keyboard-visible), read the open tooltip's box.
const stackSweep = () =>
  ev(`(async () => {
    const out = { items: 0, notOpen: [], clipped: [] };
    const main = document.querySelector('main').getBoundingClientRect();
    const cw = document.documentElement.clientWidth;
    const its = [...document.querySelectorAll('[data-stack-item]')];
    out.items = its.length;
    for (const it of its) {
      it.focus();
      await new Promise((r) => setTimeout(r, 450));
      const tip = it.parentElement.querySelector('[role=tooltip]');
      if (tip.dataset.state !== 'open') { out.notOpen.push(it.dataset.name); continue; }
      const t = tip.getBoundingClientRect();
      if (t.left < main.left - 0.5 || t.right > main.right + 0.5 || t.left < 0 || t.right > cw) {
        out.clipped.push({ n: it.dataset.name, l: Math.round(t.left), r: Math.round(t.right), mL: Math.round(main.left), mR: Math.round(main.right) });
      }
    }
    return JSON.stringify(out);
  })()`);

const focusStack = () => ev(`document.querySelector('#stack').scrollIntoView({ block: 'center' }); 1`);

function stackAndContact(state, viewport) {
  setup(session, { url, viewport, theme: "light", motion: "reduced" });
  wait(1500);
  focusStack();
  wait(300);
  ab(session, ["press", "Tab"]); // make the focus ring keyboard-visible
  const s = stackSweep();
  check(state, "stack-48-items", s.items === 48, s.items);
  check(state, "all-48-tooltips-open", s.notOpen.length === 0, s.notOpen);
  check(state, "no-stack-tooltip-clipped-by-main", s.clipped.length === 0, { count: s.clipped.length, sample: s.clipped.slice(0, 3) });

  // V25-11
  ev(`document.querySelector('#contact').scrollIntoView({ block: 'center' }); 1`);
  wait(300);
  const c = ev(`JSON.stringify((() => {
    const textLeft = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().left; };
    const h = document.querySelector('#contact-title').getBoundingClientRect().left;
    const links = [...document.querySelectorAll('[data-social-link]')];
    const hl = links[0].closest('.grid').firstElementChild.getBoundingClientRect().left;
    return { h, text: links.map(textLeft), hl };
  })())`);
  check(state, "first-link-text-aligns-with-heading", Math.abs(c.text[0] - c.h) <= 1, { heading: c.h, text: c.text[0] });
  check(state, "highlight-keeps-inset-left-of-text", c.hl <= c.h - 4, { highlightLeft: c.hl, heading: c.h });
  check(state, "all-links-left-aligned-in-their-slot", c.text.every((x, i, a) => i === 0 || x > a[i - 1]), c.text);
}

stackAndContact("d1440", [1440, 900]);
stackAndContact("m390", [390, 844]);

// V25-10: open at 390, narrow the viewport to 200 while open, the box must follow.
function shrink(label, openSrc, boxSrc) {
  setup(session, { url, viewport: [390, 844], theme: "light", motion: "reduced" });
  wait(1500);
  ab(session, ["press", "Tab"]);
  ev(openSrc);
  wait(500);
  const before = ev(boxSrc);
  check("m390", `${label}-open-before-resize`, before.open === true, before);
  ab(session, ["set", "viewport", "200", "844"]);
  wait(600);
  const after = ev(boxSrc);
  check("w200", `${label}-follows-viewport-narrowing`, after.open === true && after.left >= -0.5 && after.right <= after.cw + 0.5, after);
}
const box = (expr) => `JSON.stringify((() => { const t = ${expr}; const r = t.getBoundingClientRect(); return { open: t.dataset.state === 'open', left: Math.round(r.left), right: Math.round(r.right), cw: document.documentElement.clientWidth }; })())`;
shrink("stack-tooltip",
  `document.querySelector('#stack').scrollIntoView({ block: 'center' }); document.querySelector('[data-stack-item]').focus(); 1`,
  box("document.querySelector('[data-stack-item]').parentElement.querySelector('[role=tooltip]')"));
shrink("hover-card",
  `document.querySelector('#contact').scrollIntoView({ block: 'center' }); document.querySelectorAll('[data-social-link]')[1].focus(); 1`,
  box("document.getElementById(document.querySelectorAll('[data-social-link]')[1].getAttribute('aria-describedby'))"));

close(session);
console.log(`${fails ? "FAILED" : "ok"}: ${fails} failing (V27-A)`);
process.exit(fails ? 1 : 0);
