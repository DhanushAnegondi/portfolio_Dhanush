// V16 DOM check, live: drives the lead's dev server through agent-browser (not part of `npm test`, which
// stays offline; run `node tests/logos/tooltip.live.mjs [base]`). The "where used" tooltip must be
// reachable by keyboard, hoverable, persistent while hovered and dismissible with Escape (SC 1.4.13).
import { ab, close } from "../../lib/tooling/browser.js";

const base = (process.argv[2] || "http://localhost:3100").replace(/\/$/, "");
const session = "verify-V16-tooltip";
const ITEM = "#stack [data-stack-item]";
const results = [];
const check = (id, ok, note) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${id}${note ? `: ${note}` : ""}`); };
const js = (src) => {
  const d = ab(session, ["eval", "--stdin"], src);
  return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
};
// One snapshot of every tooltip in the section: which are open, plus where focus is.
const state = () => js(`JSON.stringify((() => {
  const tips = [...document.querySelectorAll('#stack [role=tooltip]')];
  const open = tips.map((t, i) => [t, i]).filter(([t]) => getComputedStyle(t).visibility === 'visible' && t.dataset.state === 'open').map(([, i]) => i);
  const a = document.activeElement;
  return { open, tips: tips.length, active: a && a.matches('#stack [data-stack-item]') ? [...document.querySelectorAll('#stack [data-stack-item]')].indexOf(a) : -1 };
})())`);

try {
  try { ab(session, ["open", `${base}/v3`]); } catch { ab(session, ["open", `${base}/v3`]); }
  ab(session, ["set", "viewport", process.argv[3] || "1440", "900"]); // width: 1440 (default) or 390
  ab(session, ["wait", "--load", "load"]);
  ab(session, ["wait", "600"]);
  const n = js(`document.querySelectorAll('${ITEM}').length`);
  check("items-present", n > 0, `${n} items`);
  if (n === 0) throw new Error("no stack items");

  js(`document.querySelector('${ITEM}').scrollIntoView({ block: 'center' })`);
  ab(session, ["wait", "300"]);

  // Hover: open after the 400ms delay.
  ab(session, ["hover", ITEM]);
  ab(session, ["wait", "700"]);
  let s = state();
  check("hover-opens", s.open.length === 1 && s.open[0] === 0, JSON.stringify(s));

  // Hoverable and persistent: the pointer moves onto the tooltip; it is still open after the grace period.
  ab(session, ["hover", "#stack [role=tooltip][data-state=open]"]);
  ab(session, ["wait", "500"]);
  s = state();
  check("hoverable-and-persistent", s.open.length === 1 && s.open[0] === 0, JSON.stringify(s));

  // Escape dismisses while the pointer still rests on it.
  ab(session, ["press", "Escape"]);
  ab(session, ["wait", "300"]);
  s = state();
  check("escape-dismisses-hovered", s.open.length === 0, JSON.stringify(s));

  // Pointer leaves: nothing open.
  ab(session, ["hover", "#stack h2"]);
  ab(session, ["wait", "400"]);
  check("closed-after-leave", state().open.length === 0);

  // Keyboard: focus item 0 from script, ArrowRight to item 1 (roving tabindex, V16-1; keyboard modality),
  // the tooltip of item 1 opens.
  js(`document.querySelector('${ITEM}').focus()`);
  ab(session, ["press", "ArrowRight"]);
  ab(session, ["wait", "700"]);
  s = state();
  check("arrow-reaches-next-item", s.active === 1, JSON.stringify(s));
  check("focus-opens-tooltip", s.open.length === 1 && s.open[0] === 1, JSON.stringify(s));
  ab(session, ["press", "Escape"]);
  ab(session, ["wait", "300"]);
  s = state();
  check("escape-dismisses-focus", s.open.length === 0, JSON.stringify(s));
  check("escape-keeps-focus", s.active === 1, JSON.stringify(s));
} catch (e) {
  console.log(`FAIL error: ${e.message}`);
  results.push(false);
} finally {
  close(session);
}
process.exit(results.length && results.every(Boolean) ? 0 : 1);
