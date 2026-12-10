// V23 interaction proof (the checks runner has no click or timing actions, so these run here).
// node tests/ui/interact/V23.mjs [--base http://localhost:3100] [--only repaint,dock,fps]
// Imports lib/tooling/browser.js read-only (ab, setup, close); it edits nothing outside results/V23.
//   repaint: DitherCharacter repaints on a real theme change but not on <html> class toggles (Lenis,
//            lenis-stopped). Counted as real CanvasRenderingContext2D.putImageData calls, in reduced motion
//            where the rAF loop is off, so every paint is a static repaint.
//   dock:    click each dock item at 1440, sample scrollY every frame, report ms until it stops changing.
//   fps:     scripted wheel scroll over the full page, down then up, rAF frame deltas, p50 / p5 / min fps.
import { writeFileSync, mkdirSync } from "node:fs";
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const base = arg("--base", "http://localhost:3100");
const only = arg("--only", "repaint,dock,fps").split(",");
const url = `${base}/v3`;
const out = {};
let fails = 0;
mkdirSync("results/V23", { recursive: true });

const mk = (session) => {
  const ev = (src) => {
    const d = ab(session, ["eval", "--stdin"], src);
    return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
  };
  return { ev, wait: (ms) => ab(session, ["wait", String(ms)]) };
};
const check = (state, id, ok, info) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}${info !== undefined ? `: ${JSON.stringify(info)}` : ""}`);
};

// ---------- repaint ----------
if (only.includes("repaint")) {
  const session = "interact-V23-repaint";
  const { ev, wait } = mk(session);
  setup(session, { url, viewport: [1440, 900], theme: "dark", motion: "reduced" });
  ev(`(() => {
    window.__puts = 0;
    const p = CanvasRenderingContext2D.prototype.putImageData;
    CanvasRenderingContext2D.prototype.putImageData = function (...a) { window.__puts++; return p.apply(this, a); };
    return "1";
  })()`);
  wait(300);
  const n = () => ev(`JSON.stringify(window.__puts)`);
  const flip = (js) => { ev(`${js}; "1"`); wait(150); };
  const html = "document.documentElement";
  const before = n();
  for (let i = 0; i < 4; i++) {
    flip(`${html}.classList.add("lenis-stopped")`);
    flip(`${html}.classList.remove("lenis-stopped")`);
    flip(`${html}.classList.add("lenis-scrolling")`);
    flip(`${html}.classList.remove("lenis-scrolling")`);
  }
  const afterClasses = n();
  check("repaint", "16 html class toggles repaint 0 times", afterClasses === before, { before, afterClasses });
  const theme0 = ev(`JSON.stringify(document.documentElement.getAttribute("data-theme"))`);
  const other = theme0 === "dark" ? "light" : "dark";
  flip(`${html}.setAttribute("data-theme", "${other}")`);
  const afterTheme = n();
  check("repaint", "a data-theme flip repaints", afterTheme > afterClasses, { theme0, other, afterClasses, afterTheme });
  flip(`${html}.setAttribute("data-theme", "${theme0}")`);
  const back = n();
  check("repaint", "flipping back repaints again", back > afterTheme, { afterTheme, back });
  out.repaint = { before, afterClasses, afterTheme, back };
  close(session);
}

// ---------- dock settle ----------
if (only.includes("dock")) {
  const session = "interact-V23-dock";
  const { ev, wait } = mk(session);
  setup(session, { url, viewport: [1440, 900], theme: "light", motion: "no-preference" });
  for (let i = 0; i < 20 && !ev(`JSON.stringify(document.documentElement.classList.contains("lenis"))`); i++) wait(250);
  // The first five start from the top; the last three start where the previous jump ended (upward and short hops).
  const order = [["experience", true], ["projects", true], ["stack", true], ["contact", true], ["now", true], ["experience", false], ["now", false], ["projects", false]];
  const runs = [];
  for (const [id, reset] of order) {
    if (reset) { ev(`window.scrollTo(0, 0); "1"`); wait(600); } else wait(300);
    const r = ev(`new Promise((resolve) => {
      const a = document.querySelector('[data-dock] a[href="#${id}"]');
      const el = document.getElementById("${id}");
      const y0 = window.scrollY;
      const t0 = performance.now();
      let last = y0, lastChange = t0, y = y0;
      a.click();
      const tick = (now) => {
        y = window.scrollY;
        if (Math.abs(y - last) >= 0.5) { last = y; lastChange = now; }
        if (now - lastChange > 400 || now - t0 > 4000) {
          const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
          resolve(JSON.stringify({
            id: "${id}", from: Math.round(y0), to: Math.round(y), settleMs: Math.round(lastChange - t0),
            topOffsetVsPad: Math.round(el.getBoundingClientRect().top - pad),
            maxScroll: document.documentElement.scrollHeight - innerHeight,
          }));
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    })`);
    runs.push(r);
  }
  for (const r of runs) console.log(JSON.stringify(r));
  const worst = Math.max(...runs.map((r) => r.settleMs));
  check("dock", "every dock jump settles within 1100 ms", worst <= 1100, { worst, each: runs.map((r) => [r.id, r.settleMs]) });
  const offs = runs.filter((r) => !(r.id === "now" && r.to >= r.maxScroll - 1));
  check("dock", "every landed section top is within 1px of the scroll-padding line (Now at page bottom excepted)", offs.every((r) => Math.abs(r.topOffsetVsPad) <= 1), offs.map((r) => [r.id, r.topOffsetVsPad]));
  out.dock = runs;
  close(session);
}

// ---------- fps ----------
if (only.includes("fps")) {
  const session = "interact-V23-fps";
  const { ev, wait } = mk(session);
  setup(session, { url, viewport: [1440, 900], theme: "light", motion: "no-preference" });
  for (let i = 0; i < 20 && !ev(`JSON.stringify(document.documentElement.classList.contains("lenis"))`); i++) wait(250);
  wait(2000); // settle
  const pass = (dir) => ev(`new Promise((resolve) => {
    const dir = ${dir};
    const deltas = [];
    let prev = performance.now();
    const t0 = prev;
    const max = () => document.documentElement.scrollHeight - innerHeight;
    const tick = (now) => {
      deltas.push(now - prev); prev = now;
      const y = window.scrollY;
      const done = dir > 0 ? y >= max() - 2 : y <= 2;
      if (!done && now - t0 < 12000) {
        document.dispatchEvent(new WheelEvent("wheel", { deltaY: dir * 40, bubbles: true, cancelable: true }));
      }
      if (done || now - t0 >= 12000) {
        deltas.shift();
        const fps = deltas.map((d) => 1000 / d).sort((a, b) => a - b);
        const q = (p) => fps[Math.min(fps.length - 1, Math.floor(p * fps.length))];
        resolve(JSON.stringify({ dir, frames: fps.length, ms: Math.round(now - t0), reachedEnd: done, p50: +q(0.5).toFixed(1), p5: +q(0.05).toFixed(1), min: +fps[0].toFixed(1), worstDeltaMs: +Math.max(...deltas).toFixed(1) }));
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })`);
  const passes = [];
  for (let i = 0; i < 3; i++) {
    passes.push(pass(1));
    wait(1200);
    passes.push(pass(-1));
    wait(1200);
  }
  for (const p of passes) console.log(JSON.stringify(p));
  const down = passes.filter((p) => p.dir > 0);
  const up = passes.filter((p) => p.dir < 0);
  const med = (a) => a.map((x) => x).sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const sum = (set) => ({ p50: med(set.map((p) => p.p50)), p5: med(set.map((p) => p.p5)), min: Math.min(...set.map((p) => p.min)) });
  out.fps = { down: sum(down), up: sum(up), passes };
  check("fps", "p50 >= 55 down and up at 1440", out.fps.down.p50 >= 55 && out.fps.up.p50 >= 55, { down: out.fps.down, up: out.fps.up });
  check("fps", "p5 >= 50 down and up (plan: 50+)", out.fps.down.p5 >= 50 && out.fps.up.p5 >= 50, { down: out.fps.down.p5, up: out.fps.up.p5 });
  close(session);
}

writeFileSync("results/V23/interact.json", JSON.stringify(out, null, 2));
process.exit(fails ? 1 : 0);
