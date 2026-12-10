"use client";

// The dither character, Form B (DESIGN.md Character, Hero Composition B). The pure engine is lib/dither;
// this file only wires it to the DOM: one 64x64 buffer, thresholded once, painted through an offscreen
// canvas and scaled with smoothing off onto a canvas whose backing store is CSS size x devicePixelRatio.
//
// Gaze target: `target` is a selector string, a ref, or a function returning an element, a point
// {x, y} in viewport px, or null (V13b uses the function form for the pointer and tap follow rules).
// Default: the first [data-gaze-target]. `size` overrides the responsive 192/256 box (a multiple of 64).
//
// Counters for tests: data-frames = rAF-loop frames drawn (flat while off screen, hidden, or reduced);
// data-draws = static repaints (theme-change, resize, reduced-motion frames).
import { useEffect, useRef } from "react";
import {
  createCharacter, createFrame, drawFrame, restPose, gazeVector, paintRGBA,
  paletteSources, resolvePalette, posterSVG, HOLD_MS, RISE_MS,
} from "@/lib/dither";
import { EVENTS } from "@/lib/nav/events";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { bytesEqual } from "@/lib/motion/bytes-equal";

const POSTER = (size) => posterSVG(drawFrame(createFrame(), restPose()), { size });

// Polarity rule (DESIGN.md Character, Colour): the bore and pupils take the darker of --fg and --bg.
// Light theme: dark = --fg. Dark theme (data-theme, or the system fallback with no data-theme): dark = --bg.
const CSS = `
.dither-ch{--ch-dark:var(--fg);--ch-light:var(--bg);position:relative;flex:none;width:192px;height:192px}
@media (min-width:768px){.dither-ch{width:256px;height:256px}}
[data-theme="dark"] .dither-ch{--ch-dark:var(--bg);--ch-light:var(--fg)}
@media (prefers-color-scheme:dark){:root:not([data-theme]) .dither-ch{--ch-dark:var(--bg);--ch-light:var(--fg)}}
.dither-ch-btn{position:relative;display:block;width:100%;height:100%;margin:0;padding:0;border:0;background:transparent;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.dither-ch-btn svg,.dither-ch-btn canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
.dither-ch-btn canvas{image-rendering:pixelated}
.dither-ch-btn[data-ready] svg{visibility:hidden}
.dither-ch-live{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;

// 1x1 canvas round trip: resolves oklch and keywords to sRGB. An unparsable string leaves the sentinel.
function makeProbe() {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  const sentinels = [[1, 2, 3, "#010203"], [252, 253, 254, "#fcfdfe"]];
  return (css) => {
    for (const [r, g, b, hex] of sentinels) {
      x.clearRect(0, 0, 1, 1);
      x.fillStyle = hex;
      x.fillStyle = css;
      x.fillRect(0, 0, 1, 1);
      const d = x.getImageData(0, 0, 1, 1).data;
      if (d[0] !== r || d[1] !== g || d[2] !== b) return [d[0], d[1], d[2]];
    }
    return null;
  };
}

export default function DitherCharacter({ target = "[data-gaze-target]", size, className }) {
  const btnRef = useRef(null);
  const canvasRef = useRef(null);
  const liveRef = useRef(null);
  const targetRef = useRef(target);
  useEffect(() => { targetRef.current = target; }, [target]);

  useEffect(() => {
    const btn = btnRef.current;
    const canvas = canvasRef.current;
    const live = liveRef.current;
    if (!btn || !canvas || !live) return undefined;
    const ctx = canvas.getContext("2d");
    const buf = document.createElement("canvas");
    buf.width = buf.height = 64;
    const bctx = buf.getContext("2d");
    if (!ctx || !bctx) return undefined;

    const image = bctx.createImageData(64, 64);
    const frame = createFrame();
    const probe = makeProbe();
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const forcedMq = window.matchMedia("(forced-colors: active)");
    let reduced = prefersReducedMotion(window);
    const ch = createCharacter({ now: () => performance.now(), reduced });

    let palette = null;
    let pose = restPose();
    let raf = 0;
    let inView = false; // the first IntersectionObserver callback decides; no loop before it
    let frames = 0;
    let draws = 0;
    let holdTimer = 0;
    let sayTimer = 0;
    let clearTimer = 0;

    // Re-reads the palette; true when the resolved colours differ from the last read (a first read always does).
    const readPalette = () => {
      const cs = getComputedStyle(btn);
      const next = resolvePalette(paletteSources(forcedMq.matches, (n) => cs.getPropertyValue(n)), probe);
      const changed = !palette || !bytesEqual(palette.bytes, next.bytes);
      palette = next;
      return changed;
    };

    const fit = () => {
      const css = btn.offsetWidth;
      if (!css) return false;
      const px = Math.max(64, Math.round(css * (window.devicePixelRatio || 1)));
      if (canvas.width === px && canvas.height === px) return false;
      canvas.width = px;
      canvas.height = px;
      return true;
    };

    // Pure render: layers from the pose, then the scale-up. No state is read besides the palette.
    const paint = (p) => {
      drawFrame(frame, p);
      paintRGBA(frame, palette, image.data);
      bctx.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
    };

    const targetPoint = () => {
      const t = targetRef.current;
      let v = null;
      if (typeof t === "string") v = document.querySelector(t);
      else if (typeof t === "function") v = t();
      else if (t && "current" in t) v = t.current;
      if (!v) return null;
      if (typeof v.getBoundingClientRect === "function") {
        const r = v.getBoundingClientRect();
        return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      }
      return Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: v.x, y: v.y } : null;
    };
    const gaze = () => gazeVector(canvas.getBoundingClientRect(), targetPoint());

    // One static frame aimed at the target (reduced motion), also the redraw on resize, theme and hello.
    const drawStatic = () => {
      pose = ch.tick(gaze());
      paint(pose);
      draws += 1;
      btn.setAttribute("data-draws", String(draws));
    };
    const repaint = () => {
      if (reduced) { drawStatic(); return; }
      paint(pose);
      draws += 1;
      btn.setAttribute("data-draws", String(draws));
    };

    const running = () => !reduced && inView && !document.hidden;
    const loop = () => {
      raf = 0;
      if (!running()) return;
      pose = ch.tick(gaze());
      paint(pose);
      frames += 1;
      btn.setAttribute("data-frames", String(frames));
      raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      if (running()) { if (!raf) raf = requestAnimationFrame(loop); }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    };

    const say = () => {
      clearTimeout(sayTimer);
      clearTimeout(clearTimer);
      const set = () => { live.textContent = "hello!"; };
      if (live.textContent === "") set();
      else { live.textContent = ""; sayTimer = setTimeout(set, 50); } // re-announce a repeated press
      clearTimer = setTimeout(() => { live.textContent = ""; }, RISE_MS + HOLD_MS + 100);
    };

    const onClick = () => {
      ch.press();
      say();
      if (reduced) {
        drawStatic();
        clearTimeout(holdTimer);
        holdTimer = setTimeout(drawStatic, HOLD_MS + 30);
      }
    };
    const onEnter = (e) => { if (e.pointerType === "mouse" || e.pointerType === "pen") ch.setHover(true); };
    const onLeave = () => ch.setHover(false);
    const onFocus = () => { let v = false; try { v = btn.matches(":focus-visible"); } catch { /* old engine */ } ch.setFocus(v); };
    const onBlur = () => ch.setFocus(false);

    // The palette is read once per theme: the colours come from data-theme (v3.css), so a read happens when the
    // theme-change event fires or data-theme takes a new value, never on a class toggle (Lenis, scroll lock) and
    // never twice for one switch (the toggle already read it; next-themes then re-writes the same value).
    let seenTheme = document.documentElement.getAttribute("data-theme");
    const onTheme = () => { seenTheme = document.documentElement.getAttribute("data-theme"); readPalette(); repaint(); };
    const onHtmlMutation = () => {
      const t = document.documentElement.getAttribute("data-theme");
      if (t === seenTheme) return;
      seenTheme = t;
      if (readPalette()) repaint();
    };
    const onResize = () => { if (fit()) repaint(); };
    const onMotion = () => {
      reduced = rm.matches;
      ch.setReduced(reduced);
      if (reduced) { sync(); drawStatic(); } else sync();
    };

    readPalette();
    fit();
    if (reduced) drawStatic(); else { paint(pose); }
    btn.setAttribute("data-ready", "");

    const io = typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
        const last = entries[entries.length - 1];
        inView = last.isIntersecting;
        sync();
      })
      : null;
    if (io) io.observe(btn); else { inView = true; sync(); }
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(btn);

    btn.addEventListener("click", onClick);
    btn.addEventListener("pointerenter", onEnter);
    btn.addEventListener("pointerleave", onLeave);
    btn.addEventListener("focus", onFocus);
    btn.addEventListener("blur", onBlur);
    document.addEventListener(EVENTS.THEME_CHANGE, onTheme);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("resize", onResize);
    rm.addEventListener("change", onMotion);
    forcedMq.addEventListener("change", onTheme);
    // theme-change is not fired for a system colour-scheme flip with no explicit choice. The scheme query and the
    // data-theme mutations on <html> cover every other path, so the paper always matches --bg.
    const schemeMq = window.matchMedia("(prefers-color-scheme: dark)");
    schemeMq.addEventListener("change", onTheme);
    const mo = typeof MutationObserver === "function" ? new MutationObserver(onHtmlMutation) : null;
    if (mo) mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(holdTimer);
      clearTimeout(sayTimer);
      clearTimeout(clearTimer);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      btn.removeEventListener("click", onClick);
      btn.removeEventListener("pointerenter", onEnter);
      btn.removeEventListener("pointerleave", onLeave);
      btn.removeEventListener("focus", onFocus);
      btn.removeEventListener("blur", onBlur);
      document.removeEventListener(EVENTS.THEME_CHANGE, onTheme);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("resize", onResize);
      rm.removeEventListener("change", onMotion);
      forcedMq.removeEventListener("change", onTheme);
      schemeMq.removeEventListener("change", onTheme);
      if (mo) mo.disconnect();
    };
  }, []);

  const box = size ? { width: size, height: size } : undefined;
  return (
    <div className={className ? `dither-ch ${className}` : "dither-ch"} style={box}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <button ref={btnRef} type="button" aria-label="Say hello" className="dither-ch-btn" data-dither-char="" data-frames="0">
        <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: POSTER(size || 256) }} />
        <canvas ref={canvasRef} width="64" height="64" aria-hidden="true" />
      </button>
      <span ref={liveRef} className="dither-ch-live" data-dither-live="" aria-live="polite" />
    </div>
  );
}
