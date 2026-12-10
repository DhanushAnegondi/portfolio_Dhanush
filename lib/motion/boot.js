// Loads Lenis and GSAP after first paint and never under reduced motion. `load` resolves to a
// controller ({ mount, cleanup }). Returns a cancel function safe to call at any stage.
import { prefersReducedMotion } from "./reduced.js";

export function bootMotion({ win, load }) {
  if (prefersReducedMotion(win)) return () => {};
  let cancelled = false;
  let controller = null;

  const run = async () => {
    const c = await load();
    if (cancelled) return;
    controller = c;
    c.mount();
  };

  let cancelSchedule;
  if (typeof win.requestIdleCallback === "function") {
    const id = win.requestIdleCallback(run, { timeout: 2000 });
    cancelSchedule = () => win.cancelIdleCallback?.(id);
  } else {
    const id = win.setTimeout(run, 200);
    cancelSchedule = () => win.clearTimeout(id);
  }

  return () => {
    cancelled = true;
    cancelSchedule();
    controller?.cleanup();
    controller = null;
  };
}
