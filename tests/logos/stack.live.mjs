// V16-1 live check for the Stack grid's keyboard, touch and size rules. Not part of `npm test` (which stays
// offline); run `node tests/logos/stack.live.mjs [base]` against the lead's dev server. puppeteer-core drives
// the installed Chrome because agent-browser cannot emit real touch events (its `tap` is a click alias).
//   1440 (mouse): one Tab stop per group, arrows, Home/End (stop at the ends, no wrap), the tooltip on focus
//   and Escape, the focused item stays the stop, tooltip text shape, item height, a mouse click opens no tap line.
//   V16-2: at 1440 and at 390 without touch, every item whose name is clamped (counted from the text's own line
//   boxes, not from the code under test) shows its full name on hover and on keyboard focus; at 390 with touch
//   the tap line shows it.
//   390 (touch): a tap opens one "Used in" line, a second tap or Escape or a tap elsewhere closes it, only one is
//   open, nothing else moves, it stays inside the viewport, the shared tooltip stays shut.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const base = (process.argv[2] || "http://localhost:3100").replace(/\/$/, "");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(existsSync);
const ITEM = "#stack [data-stack-item]";
const WORK = '#stack [data-group="work"] [data-stack-item]';
const PROJECT = '#stack [data-group="project"] [data-stack-item]';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let fails = 0;
const check = (id, ok, note) => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${id}${note ? `: ${note}` : ""}`); };

// Where focus and the tab stops are right now, and which shared tooltips are open.
const state = (page) => page.evaluate(() => {
  const items = [...document.querySelectorAll("#stack [data-stack-item]")];
  const a = document.activeElement;
  const open = [...document.querySelectorAll("#stack [role=tooltip]")]
    .map((t, i) => [t, i]).filter(([t]) => getComputedStyle(t).visibility === "visible").map(([, i]) => i);
  const stops = (g) => [...document.querySelectorAll(`#stack [data-group="${g}"] [data-stack-item]`)].filter((e) => e.getAttribute("tabindex") !== "-1").length;
  return { active: items.indexOf(a), open, workStops: stops("work"), projectStops: stops("project"), line: document.querySelectorAll("#stack [data-used-in]").length };
});
const focusItem = (page, i) => page.evaluate((n) => document.querySelectorAll("#stack [data-stack-item]")[n].focus(), i);

async function common(page, label) {
  const n = await page.$$eval(ITEM, (e) => e.length);
  check(`${label} items-48`, n === 48, `${n}`);
  const s = await state(page);
  check(`${label} one-tab-stop-per-group`, s.workStops === 1 && s.projectStops === 1, `work ${s.workStops}, project ${s.projectStops}`);
  const items = await page.$$eval(ITEM, (els) => els.map((e) => ({ role: e.tagName, h: e.getBoundingClientRect().height, name: e.textContent.trim(), clamp: getComputedStyle(e.querySelector(":scope > span")).getPropertyValue("-webkit-line-clamp") })));
  check(`${label} items-are-buttons`, items.every((i) => i.role === "BUTTON"));
  const bad = items.filter((i) => i.h < 39.5 || i.h > 51);
  check(`${label} item-height-40-to-50-two-lines`, bad.length === 0, bad.map((b) => `${b.name.slice(0, 20)}=${b.h}`).join("; ") || `min ${Math.min(...items.map((i) => i.h))} max ${Math.max(...items.map((i) => i.h))}`);
  check(`${label} name-clamped-2`, items.every((i) => i.clamp === "2"));
  const tips = await page.$$eval("#stack [role=tooltip]", (els) => els.map((e) => (e.querySelector("[data-tip-where]") || e).textContent));
  const leaked = tips.filter((t) => /[();:.+]/.test(t) || /\bnot?\b/i.test(t) || /\d/.test(t.replaceAll("F1 prediction pipeline", "")));
  check(`${label} tooltip-text-names-only`, tips.length === 48 && leaked.length === 0, leaked.slice(0, 3).join(" | ") || `${tips.length} tooltips`);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(`${label} no-h-scroll`, sw <= 0, `${sw}`);
}

// Which items clamp their name: the text's line boxes (Range rects exist for clamped lines too) number more
// than two. Independent of any attribute the component sets.
const clampedIndexes = (page) => page.evaluate(() => [...document.querySelectorAll("#stack [data-stack-item]")].map((b, i) => {
  const span = b.querySelector(":scope > span");
  const r = document.createRange();
  r.selectNodeContents(span);
  const tops = new Set([...r.getClientRects()].map((q) => Math.round(q.top)));
  return tops.size > 2 ? i : -1;
}).filter((i) => i >= 0));

// Full name visible in the open tooltip: the visible text (innerText skips hidden nodes) holds it, opacity is up,
// and the box sits inside the viewport.
const tipShows = (page, i) => page.evaluate((n) => {
  const b = document.querySelectorAll("#stack [data-stack-item]")[n];
  const tip = b.parentElement.querySelector("[role=tooltip]");
  const cs = getComputedStyle(tip);
  const r = tip.getBoundingClientRect();
  const name = b.textContent.trim();
  const shown = cs.visibility === "visible" && Number(cs.opacity) > 0.95 && r.left >= 0 && r.right <= document.documentElement.clientWidth;
  return { shown, has: tip.innerText.includes(name), name };
}, i);

async function fullNames(page, label) {
  await page.evaluate(() => document.querySelector("#stack").scrollIntoView({ block: "start" }));
  const idx = await clampedIndexes(page);
  check(`${label} clamped-items-found`, idx.length > 0, `${idx.length} clamped`);
  const missKey = [];
  const missHover = [];
  await page.keyboard.press("Shift"); // keyboard modality so focus() matches :focus-visible
  for (const i of idx) {
    await page.evaluate((n) => { const b = document.querySelectorAll("#stack [data-stack-item]")[n]; b.scrollIntoView({ block: "center" }); b.focus(); }, i);
    await wait(650);
    const t = await tipShows(page, i);
    if (!(t.shown && t.has)) missKey.push(t.name);
    await page.keyboard.press("Escape");
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
  }
  check(`${label} clamped-name-in-full-on-keyboard-focus`, idx.length > 0 && missKey.length === 0, `${idx.length - missKey.length}/${idx.length} show it; missing: ${missKey.join(" | ")}`);
  for (const i of idx) {
    const el = (await page.$$(ITEM))[i];
    await el.scrollIntoView();
    await el.hover();
    await wait(650);
    const t = await tipShows(page, i);
    if (!(t.shown && t.has)) missHover.push(t.name);
    await page.mouse.move(2, 2);
    await wait(350);
  }
  check(`${label} clamped-name-in-full-on-hover`, idx.length > 0 && missHover.length === 0, `${idx.length - missHover.length}/${idx.length} show it; missing: ${missHover.join(" | ")}`);
  // The repeated name line is on for exactly the clamped items (display, not the hidden attribute alone).
  const wrong = await page.evaluate((on) => [...document.querySelectorAll("#stack [data-stack-item]")]
    .map((b, i) => ({ name: b.textContent.trim(), shown: getComputedStyle(b.parentElement.querySelector("[data-tip-name]")).display !== "none", want: on.includes(i) }))
    .filter((x) => x.shown !== x.want).map((x) => x.name), idx);
  check(`${label} name-line-shown-for-exactly-the-clamped`, wrong.length === 0, wrong.join(" | ") || `${idx.length} of 48`);
}

async function keyboard(page) {
  await page.evaluate(() => document.querySelector("#stack").scrollIntoView({ block: "start" }));
  await focusItem(page, 0);
  let s = await state(page);
  check("kb start-on-first-item", s.active === 0);

  await page.keyboard.press("ArrowRight"); s = await state(page);
  check("kb ArrowRight-moves-next", s.active === 1 && s.workStops === 1, JSON.stringify(s));
  await page.keyboard.press("ArrowDown"); s = await state(page);
  check("kb ArrowDown-moves-next", s.active === 2, JSON.stringify(s));
  await page.keyboard.press("ArrowLeft"); s = await state(page);
  check("kb ArrowLeft-moves-previous", s.active === 1, JSON.stringify(s));
  await page.keyboard.press("ArrowUp"); s = await state(page);
  check("kb ArrowUp-moves-previous", s.active === 0, JSON.stringify(s));
  await page.keyboard.press("ArrowLeft"); s = await state(page);
  check("kb stop-at-start-no-wrap", s.active === 0, JSON.stringify(s));
  await page.keyboard.press("End"); s = await state(page);
  check("kb End-goes-to-last-of-group", s.active === 29, JSON.stringify(s));
  await page.keyboard.press("ArrowRight"); s = await state(page);
  check("kb stop-at-end-stays-in-group", s.active === 29, JSON.stringify(s));
  await page.keyboard.press("Home"); s = await state(page);
  check("kb Home-goes-to-first", s.active === 0, JSON.stringify(s));
  check("kb still-one-stop-per-group", s.workStops === 1 && s.projectStops === 1, JSON.stringify(s));

  // The tooltip opens on a keyboard move and Escape closes it with focus kept.
  await page.keyboard.press("ArrowRight");
  await wait(700);
  s = await state(page);
  check("kb tooltip-opens-on-arrow-focus", s.open.length === 1 && s.open[0] === 1, JSON.stringify(s));
  await page.keyboard.press("Escape");
  await wait(250);
  s = await state(page);
  check("kb escape-closes-tooltip", s.open.length === 0, JSON.stringify(s));
  check("kb escape-keeps-focus", s.active === 1, JSON.stringify(s));

  // Tab leaves the group: from the work stop (item 1 now) to the first project item, not to item 2.
  await page.keyboard.press("Tab"); s = await state(page);
  check("kb Tab-leaves-group-to-next-group", s.active === 30, JSON.stringify(s));
  // The moved-to item is the stop: Shift+Tab from the project group lands on work item 1, not item 0.
  await page.keyboard.down("Shift"); await page.keyboard.press("Tab"); await page.keyboard.up("Shift");
  s = await state(page);
  check("kb focus-returns-to-the-last-active-item", s.active === 1 && s.workStops === 1, JSON.stringify(s));
  await page.keyboard.press("End");
  await page.keyboard.press("Tab"); s = await state(page);
  check("kb Tab-from-End", s.active === 30, JSON.stringify(s));
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); s = await state(page);
  check("kb second-group-arrows", s.active === 32 && s.projectStops === 1, JSON.stringify(s));
  await page.keyboard.press("End"); s = await state(page);
  check("kb second-group-End", s.active === 47, JSON.stringify(s));

  // A keyboard Enter on a hover device opens no tap line (the tooltip already shows it).
  await page.keyboard.press("Enter"); s = await state(page);
  check("kb Enter-opens-no-tap-line-on-hover-device", s.line === 0, JSON.stringify(s));
}

async function mouse(page) {
  await page.evaluate(() => document.querySelector("#stack").scrollIntoView({ block: "start" }));
  const el = await page.$(ITEM);
  await el.click();
  await wait(150);
  const s = await state(page);
  check("mouse click-opens-no-tap-line", s.line === 0, JSON.stringify(s));
}

async function touch(page) {
  await page.evaluate(() => document.querySelector("#stack").scrollIntoView({ block: "start" }));
  await wait(200);
  const rects = () => page.$$eval(ITEM, (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(","); }));
  const tap = async (i) => { const el = (await page.$$(ITEM))[i]; await el.scrollIntoView(); await el.tap(); await wait(200); };
  const line = () => page.evaluate(() => [...document.querySelectorAll("#stack [data-used-in]")].map((l) => { const r = l.getBoundingClientRect(); return { text: l.textContent, left: r.left, right: r.right, hidden: getComputedStyle(l).visibility }; }));
  // The section's reveal (fade up 12px, V23-1 puts it inside #stack) is still easing for ~400ms after the scroll
  // lands; a baseline taken mid-ease read 0.6px off the settled rects and looked like a tap reflow (V24a-3). Wait
  // until the rects are identical over 300ms, so the baseline is the settled layout and any later move is real.
  let settled = await rects();
  for (let k = 0; k < 20; k++) {
    await wait(300);
    const now = await rects();
    if (now.join("|") === settled.join("|")) break;
    settled = now;
  }
  const before = settled;

  // V16-2: every clamped name is in the tap line in full.
  const idx = await clampedIndexes(page);
  const missTap = [];
  for (const i of idx) {
    await tap(i);
    const t = await page.evaluate((n) => ({ name: document.querySelectorAll("#stack [data-stack-item]")[n].textContent.trim(), line: [...document.querySelectorAll("#stack [data-used-in]")].map((e) => e.textContent).join("") }), i);
    if (!t.line.includes(t.name)) missTap.push(t.name);
    await tap(i);
  }
  check("touch clamped-name-in-full-in-the-line", idx.length > 0 && missTap.length === 0, `${idx.length} clamped; missing: ${missTap.join(" | ")}`);

  await tap(0);
  let l = await line();
  check("touch tap-opens-one-line", l.length === 1 && /Used in: Liberty Mutual, Rocket, Indiana University, Cognizant/.test(l[0].text), JSON.stringify(l));
  check("touch line-inside-viewport", l.length === 1 && l[0].left >= 0 && l[0].right <= 390, JSON.stringify(l));
  const open = await state(page);
  check("touch shared-tooltip-stays-shut", open.open.length === 0, JSON.stringify(open));
  check("touch no-reflow", (await rects()).join("|") === before.join("|"));

  await tap(5);
  l = await line();
  check("touch other-tap-moves-the-single-line", l.length === 1 && /Used in:/.test(l[0].text), JSON.stringify(l));
  const first = l[0]?.text;
  await tap(5);
  check("touch same-tap-closes", (await line()).length === 0);

  await tap(42);
  l = await line();
  check("touch long-name-in-full-in-the-line", l.length === 1 && l[0].text.includes("Machine learning (scikit-learn, LightGBM, XGBoost, SHAP, MLflow)"), JSON.stringify(l));
  check("touch long-name-line-inside-viewport", l.length === 1 && l[0].left >= 0 && l[0].right <= 390, JSON.stringify(l));
  await page.keyboard.press("Escape");
  await wait(150);
  check("touch escape-closes", (await line()).length === 0);

  await tap(3);
  check("touch reopen", (await line()).length === 1 && first !== undefined);
  await page.touchscreen.tap(195, 8); // the very top of the viewport: not an item, not the line
  await wait(200);
  check("touch tap-elsewhere-closes", (await line()).length === 0);
  check("touch still-no-reflow", (await rects()).join("|") === before.join("|"));
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
try {
  for (const mode of ["d1440", "n390", "m390"]) {
    const page = await browser.newPage();
    const touchy = mode === "m390";
    await page.setViewport(touchy ? { width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { width: mode === "n390" ? 390 : 1440, height: mode === "n390" ? 844 : 900 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
    await page.goto(`${base}/`, { waitUntil: "load" });
    await wait(1200);
    console.log(`-- ${mode}`);
    await common(page, mode);
    if (touchy) await touch(page);
    else if (mode === "n390") await fullNames(page, mode);
    else { await keyboard(page); await mouse(page); await fullNames(page, mode); }
    await page.close();
  }
} catch (e) {
  fails++;
  console.log(`FAIL error: ${e.message}`);
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAIL` : "all PASS");
process.exit(fails ? 1 : 0);
