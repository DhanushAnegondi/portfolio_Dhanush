// O1-G2 interaction proof of the owner corrections the static checks cannot reach:
// (1) calendar tooltip text on hover of a non-zero cell equals "<count> contributions on <Mon D, YYYY>", built here from that cell's
//     own data-date and data-count; (2) a project card does not move on hover (no transform on the card or its cover);
// (3) no text node on the page contains either confidential name (fold-compare against CONFIDENTIAL_NAMES from lib/chat/banned.js).
// node tests/ui/interact/O1-G2.mjs [--base http://localhost:3100] [--mutate]   (--mutate expects a wrong tooltip text: the RED run)
import { ab, setup, close } from "../../../lib/tooling/browser.js";
import { CONFIDENTIAL_NAMES } from "../../../lib/chat/banned.js";
import { foldedMatcher } from "../../../lib/text/fold.js";

const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const mutate = process.argv.includes("--mutate");
const url = `${base}/`;
const session = "interact-O1-G2";
let fails = 0;
const ev = (src) => {
  const d = ab(session, ["eval", "--stdin"], src);
  const r = d?.result ?? d?.data?.result;
  return typeof r === "string" && /^[[{"\d]|^true$|^false$|^null$/.test(r) ? JSON.parse(r) : r;
};
const wait = (ms) => ab(session, ["wait", String(ms)]);
const check = (state, id, ok, info) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}${info !== undefined ? `: ${JSON.stringify(info)}` : ""}`);
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Independent of lib/calendar.js: the expected label is spelled out from the cell's attributes.
const expected = (date, count) => {
  const [y, m, d] = date.split("-").map(Number);
  return `${count} ${count === 1 ? "contribution" : "contributions"} on ${MONTHS[m - 1]} ${d}, ${y}${mutate ? "!" : ""}`;
};
const matcher = foldedMatcher(CONFIDENTIAL_NAMES);

try {
  for (const [state, viewport, theme] of [["d1440-light", [1440, 900], "light"], ["m390-dark", [390, 844], "dark"]]) {
    setup(session, { url, viewport, theme, motion: "reduced" });
    wait(1200);

    // (3) every text node, plus alt, aria-label, title and the document title.
    const texts = ev(`(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) out.push(w.currentNode.nodeValue);
      document.querySelectorAll("[alt],[aria-label],[title]").forEach((e) => out.push(e.getAttribute("alt") || "", e.getAttribute("aria-label") || "", e.getAttribute("title") || ""));
      out.push(document.title); return JSON.stringify(out); })()`);
    const hit = texts.filter((t) => matcher(t));
    check(state, "no-confidential-name-in-text", texts.length > 50 && hit.length === 0, { nodes: texts.length, hits: hit.length });
    check(state, "document-title", ev(`document.title`) === "Dhanush Anegondi, AI Data Engineer", ev(`document.title`));

    // (1) calendar tooltip.
    const cell = ev(`(() => { const c = [...document.querySelectorAll("[data-cell]")].filter((e) => Number(e.dataset.count) > 0).pop();
      c.scrollIntoView({ block: "center", behavior: "instant" }); c.setAttribute("data-o1g2", ""); return JSON.stringify({ date: c.dataset.date, count: Number(c.dataset.count) }); })()`);
    wait(300);
    ab(session, ["hover", "[data-o1g2]"]);
    wait(300);
    const tip = ev(`(() => { const t = document.querySelector("[data-calendar-tip]"); return JSON.stringify({ text: t.textContent, hidden: t.hidden }); })()`);
    check(state, "tooltip-text-from-cell-attributes", !tip.hidden && tip.text === expected(cell.date, cell.count), { cell, tip });

    // (2) card hover: no transform on the card or anything in it except the private-repo tooltip (its closed scale 0.98 is its own enter state).
    const before = ev(`(() => { const c = document.querySelector("[data-project-card]"); c.scrollIntoView({ block: "center", behavior: "instant" }); c.setAttribute("data-o1g2c", "");
      const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y, w: r.width, h: r.height }); })()`);
    wait(300);
    const rest = ev(`(() => { const c = document.querySelector("[data-o1g2c]"); const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y, w: r.width, h: r.height }); })()`);
    ab(session, ["hover", "[data-o1g2c] [data-cover]"]);
    wait(500);
    const hov = ev(`(() => { const c = document.querySelector("[data-o1g2c]"); const r = c.getBoundingClientRect();
      const tf = [c, ...c.querySelectorAll("*:not([role=tooltip], [role=tooltip] *)")].map((e) => getComputedStyle(e).transform).filter((t) => t !== "none");
      return JSON.stringify({ rect: { x: r.x, y: r.y, w: r.width, h: r.height }, transforms: tf }); })()`);
    check(state, "card-hover-no-transform", hov.transforms.length === 0, hov.transforms);
    check(state, "card-hover-does-not-move", JSON.stringify(hov.rect) === JSON.stringify(rest) && before.w === rest.w, { rest, hover: hov.rect });
  }
} catch (e) {
  fails++; console.log(`FAIL capture: ${e.message}`);
} finally {
  close(session);
}
console.log(fails ? `FAILED: ${fails} failing (O1-G2)` : "ok: 0 failing (O1-G2)");
process.exit(fails ? 1 : 0);
