"use client";

// AsciiField (O1-B): the faint, decorative character field behind the hero name. A monospace grid that "types"
// in row by row, then slowly swaps whole words in place (never a single stray character). The edges fade out. Decorative only: aria-hidden, pointer-events none, no claims.
// Logic (grid, token stream, typing order, reduced-motion decision) is in lib/hero/ascii.js. Draws at most
// ~24 fps, DPR capped at 2, pauses off screen and when the tab is hidden. Reduced motion: one static full frame, followed live
// when the setting changes. Forced colours: the canvas is hidden (it would sit behind system-coloured text).
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { CELL, gridSize, buildGlyphs, startTyping, nextCells, retypeCells, retypeToken, fieldWeight, shouldAnimate } from "@/lib/hero/ascii";

const SEED = 20;
const FRAME_MS = 1000 / 24;
const ALPHA = 0.22; // the --fg-subtle role at low alpha (about 0.18 to 0.25)
const RETYPE_EVERY_MS = 420;

export default function AsciiField() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let reduced = !shouldAnimate(prefersReducedMotion(window));
    wrap.setAttribute("data-mode", reduced ? "static" : "typing");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let cols = 0;
    let rows = 0;
    let glyphs = [];
    let typing = startTyping(0, 0);
    let ink = "";
    let raf = 0;
    let last = 0;
    let lastRetype = 0;
    let visible = true;
    let resizeTimer = 0;
    let retypeSeed = SEED;

    const readInk = () => {
      ink = getComputedStyle(document.documentElement).getPropertyValue("--fg-subtle").trim();
    };

    const drawCell = (index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = col * CELL.w;
      const y = row * CELL.h;
      ctx.clearRect(x, y, CELL.w, CELL.h);
      const g = glyphs[index];
      if (!g || g === " ") return;
      ctx.globalAlpha = ALPHA * fieldWeight(col, row, cols, rows);
      ctx.fillText(g, x + CELL.w / 2, y + CELL.h / 2);
    };

    const setupContext = () => {
      const cs = getComputedStyle(canvas);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = ink || "currentColor";
    };

    const paintTyped = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setupContext();
      for (let i = 0; i < typing.typed; i += 1) drawCell(i);
    };

    const frame = (now) => {
      raf = 0;
      if (reduced || !visible || document.hidden) return;
      raf = requestAnimationFrame(frame);
      if (now - last < FRAME_MS) return;
      last = now;
      if (typing.typed < cols * rows) {
        const r = nextCells(typing, Math.max(8, Math.ceil(cols * 0.6)));
        typing = r.state;
        for (const c of r.cells) drawCell(c.index);
      } else if (now - lastRetype > RETYPE_EVERY_MS) {
        lastRetype = now;
        retypeSeed += 1;
        const [i] = retypeCells(cols * rows, 1, retypeSeed);
        const r = retypeToken(glyphs, cols, i, retypeSeed);
        if (r) {
          for (let k = 0; k < r.text.length; k += 1) {
            glyphs[r.start + k] = r.text[k];
            drawCell(r.start + k);
          }
        }
      }
    };

    const start = () => {
      if (!raf && !reduced && visible && !document.hidden) raf = requestAnimationFrame(frame);
    };

    const layout = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const g = gridSize(w, h);
      if (!g.cols || !g.rows) return;
      const typedBefore = typing.typed;
      cols = g.cols;
      rows = g.rows;
      canvas.width = Math.ceil(cols * CELL.w * dpr);
      canvas.height = Math.ceil(rows * CELL.h * dpr);
      canvas.style.width = `${cols * CELL.w}px`;
      canvas.style.height = `${rows * CELL.h}px`;
      // Shown only once it has its final box: a visible 300x150 default box growing to the grid moved its
      // left edge (mx-auto) and cost CLS 0.09 at 1440 (O1 UI review). Appearing from display:none is not a shift.
      canvas.classList.replace("hidden", "block");
      glyphs = buildGlyphs(cols, rows, SEED);
      readInk();
      typing = { cols, rows, typed: reduced ? cols * rows : Math.min(typedBefore, cols * rows) };
      paintTyped();
      start();
    };

    layout();

    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(layout, 120);
    });
    ro.observe(wrap);

    const io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) start();
    });
    io.observe(wrap);

    const onVis = () => {
      if (!document.hidden) start();
    };
    document.addEventListener("visibilitychange", onVis);

    // The reduced-motion setting can change mid-visit: on, stop the loop and paint the full field; off, type again.
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      reduced = !shouldAnimate(prefersReducedMotion(window));
      wrap.setAttribute("data-mode", reduced ? "static" : "typing");
      if (!cols) return;
      if (reduced) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        typing = { cols, rows, typed: cols * rows };
      } else {
        typing = startTyping(cols, rows);
      }
      paintTyped();
      start();
    };
    mq.addEventListener("change", onMotion);

    // Theme change: re-read the role colour and repaint what is typed so far.
    const mo = new MutationObserver(() => {
      const before = ink;
      readInk();
      if (ink !== before && cols) paintTyped();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq.removeEventListener("change", onMotion);
    };
  }, []);

  return (
    <div ref={wrapRef} aria-hidden="true" data-ascii-field="" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <canvas ref={canvasRef} className="mx-auto hidden font-mono text-mono forced-colors:hidden" />
    </div>
  );
}
