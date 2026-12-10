// V20 interaction proof (verify-ui has no hover-with-delay, keyboard or touch step, so this drives
// agent-browser directly through lib/tooling/browser.js). node tests/ui/interact/V20.mjs [--base URL]
import { ab, close } from "../../../lib/tooling/browser.js";
const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const url = `${base}/v3`;
const S = "v20-interact";
const wait = (ms) => ab(S, ["wait", String(ms)]);
const states = () => {
  const d = ab(S, ["eval", "--stdin"], `JSON.stringify([...document.querySelectorAll('#contact [data-hovercard]')].map(e=>e.dataset.state))`);
  return JSON.parse(typeof d.result === "string" ? d.result : JSON.stringify(d.result));
};
const results = [];
const check = (id, pass, note) => { results.push(pass); console.log(`${pass ? "PASS" : "FAIL"} ${id}: ${note}`); };
const GH = '#contact a[href*="github.com"]';
const MAIL = '#contact a[href^="mailto:"]';
const open = (i) => states()[i] === "open";
try {
  try { ab(S, ["open", url]); } catch { ab(S, ["open", url]); }
  ab(S, ["set", "viewport", "1440", "900"]);
  ab(S, ["open", url]);
  ab(S, ["wait", "--load", "load"]); wait(600);
  ab(S, ["scrollintoview", GH]); wait(400);
  ab(S, ["mouse", "move", "5", "5"]); wait(200);
  check("closed-at-rest", states().every((s) => s === "closed"), JSON.stringify(states()));
  ab(S, ["hover", GH]); wait(150);
  check("hover-waits-delay", !open(1), `at 150ms ${states()[1]}`);
  wait(450);
  check("hover-opens-after-400ms", open(1), `at 600ms ${states()[1]}`);
  ab(S, ["hover", "#hovercard-github"]); wait(350);
  check("stays-while-over-card", open(1), `350ms over the card ${states()[1]}`);
  ab(S, ["press", "Escape"]); wait(100);
  check("escape-closes", !open(1), states()[1]);
  ab(S, ["mouse", "move", "5", "5"]); wait(300);
  ab(S, ["hover", GH]); wait(600);
  ab(S, ["mouse", "move", "5", "5"]); wait(300);
  check("pointer-leave-closes", !open(1), states()[1]);
  // keyboard: Tab sets keyboard modality, then focus the link
  ab(S, ["press", "Tab"]);
  ab(S, ["focus", MAIL]); wait(80);
  check("focus-opens-immediately", open(0), `80ms after focus ${states()[0]}`);
  ab(S, ["press", "Escape"]); wait(100);
  check("escape-closes-focused", !open(0), states()[0]);
  ab(S, ["press", "Tab"]); wait(150);
  check("blur-closes-and-next-opens", !open(0) && open(1), JSON.stringify(states()));
  // touch
  ab(S, ["set", "device", "iPhone 12"]);
  ab(S, ["open", url]); ab(S, ["wait", "--load", "load"]); wait(600);
  ab(S, ["scrollintoview", GH]); wait(300);
  const href = ab(S, ["eval", "--stdin"], `document.querySelector('${MAIL}').getAttribute('href')`);
  check("touch-link-real-href", String(href.result).startsWith("mailto:"), String(href.result));
  try { ab(S, ["tap", MAIL]); } catch (e) { console.log("tap note:", e.message.slice(0, 120)); }
  wait(700);
  check("touch-tap-no-card", states().every((s) => s === "closed"), JSON.stringify(states()));
} finally { close(S); }
const bad = results.filter((r) => !r).length;
console.log(`${results.length - bad} passed, ${bad} failed (V20 interaction)`);
process.exit(bad ? 1 : 0);
