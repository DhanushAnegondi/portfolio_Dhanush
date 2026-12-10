"use client";

// fade-through (D16): the transition for a real content change. The old content fades and blurs out
// (one duration step faster than the entry), the new content fades in. Opacity and filter only.
// Reduced motion: the swap is instant, nothing animates (DESIGN.md Reduced motion). `id` names the
// content; children change under the same id swap in place. Server renders the content as is.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { toMs } from "@/lib/motion/duration";

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
const HIDDEN = { opacity: 0, filter: "blur(4px)" };
const SHOWN = { opacity: 1, filter: "blur(0px)" };

function tokenMs(name, fallback) {
  return toMs(getComputedStyle(document.documentElement).getPropertyValue(name), fallback);
}

export default function FadeThrough({ id, children, className }) {
  const ref = useRef(null);
  const outRef = useRef(null);
  const [shown, setShown] = useState({ id, node: children });

  useEffect(() => {
    const el = ref.current;
    if (el) el.dataset.motion = prefersReducedMotion(window) ? "reduced" : "full";
  }, []);

  // Phase 1: a new id starts the exit, then swaps the node. Same id renders the live children as is.
  useEffect(() => {
    if (shown.id === id) return undefined;
    const el = ref.current;
    const swap = () => {
      if (!dead) setShown({ id, node: children });
    };
    let dead = false;
    if (!el || prefersReducedMotion(window) || typeof el.animate !== "function") {
      Promise.resolve().then(swap);
    } else {
      el.dataset.animating = "1";
      const out = el.animate([SHOWN, HIDDEN], { duration: tokenMs("--dur-1", 120), easing: EASE, fill: "forwards" });
      outRef.current = out;
      out.finished.then(swap).catch(() => {});
    }
    return () => {
      dead = true;
    };
  }, [id, children, shown.id]);

  // Phase 2: before paint, drop the exit and fade the new content in.
  useLayoutEffect(() => {
    const out = outRef.current;
    const el = ref.current;
    if (!out || !el) return undefined;
    outRef.current = null;
    out.cancel();
    const inn = el.animate([HIDDEN, SHOWN], { duration: tokenMs("--dur-2", 200), easing: EASE });
    const done = () => {
      el.dataset.animating = "0";
    };
    inn.finished.then(done).catch(done);
    return () => inn.cancel();
  }, [shown.id]);

  return (
    <div ref={ref} data-fade-through="" data-animating="0" className={className}>
      {shown.id === id ? children : shown.node}
    </div>
  );
}
