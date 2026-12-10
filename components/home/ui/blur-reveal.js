"use client";

// BlurReveal (DESIGN.md Hero, Motion, Reduced motion): the intro line, one span per word. The server renders every word visible; after hydration each
// word rises 6px and loses an 8px blur, staggered so the last word finishes at --dur-5 (1100ms) from the first
// word's start. Web Animations on transform, opacity and filter only, no state, cancelled on unmount.
// Reduced motion: plain text, no animation (data-state="plain").
import { Fragment, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { toMs } from "@/lib/motion/duration";

const RISE_PX = 6;
const BLUR_PX = 8;

export default function BlurReveal({ text, as: Tag = "p", className }) {
  const ref = useRef(null);
  const words = text ? text.split(/\s+/).filter(Boolean) : [];

  // Layout effect: the from-state (fill backwards) lands in the same frame as hydration, before the next paint.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const spans = Array.from(root.querySelectorAll("[data-blur-word]"));
    if (prefersReducedMotion(window) || !spans.length || typeof spans[0].animate !== "function") {
      root.setAttribute("data-state", "plain");
      return undefined;
    }
    const cs = getComputedStyle(document.documentElement);
    const total = toMs(cs.getPropertyValue("--dur-5"), 1100) || 1100;
    const each = toMs(cs.getPropertyValue("--dur-4"), 560) || 560;
    const easing = cs.getPropertyValue("--ease-out").trim() || "ease-out";
    const step = spans.length > 1 ? Math.max(0, (total - each) / (spans.length - 1)) : 0;
    let left = spans.length;
    root.setAttribute("data-state", "playing");
    const anims = spans.map((w, i) => {
      const a = w.animate(
        [
          { opacity: 0, filter: `blur(${BLUR_PX}px)`, transform: `translateY(${RISE_PX}px)` },
          { opacity: 1, filter: "blur(0px)", transform: "translateY(0)" },
        ],
        { duration: each, delay: i * step, easing, fill: "backwards" },
      );
      a.onfinish = () => {
        left -= 1;
        if (left === 0) root.setAttribute("data-state", "done");
      };
      return a;
    });
    return () => {
      for (const a of anims) {
        a.onfinish = null;
        a.cancel();
      }
      root.setAttribute("data-state", "plain");
    };
  }, []);

  if (!words.length) return null;
  return (
    <Tag ref={ref} data-blur-reveal="" data-state="static" className={className}>
      {words.map((w, i) => (
        <Fragment key={i}>
          {i > 0 ? " " : null}
          <span data-blur-word="" className="inline-block">{w}</span>
        </Fragment>
      ))}
    </Tag>
  );
}
