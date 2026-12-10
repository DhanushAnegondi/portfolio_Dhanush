"use client";

// Section reveal: fade up 12px once (DESIGN.md Motion). The server renders the content visible; the
// hidden start state is applied only after hydration, and only to a block still below the fold, so the
// h1 and anything above the fold are never opacity 0. Reduced motion: no animation, no hidden state.
// Never wrap the h1, the dock or anything above the fold.
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { toMs } from "@/lib/motion/duration";
import { revealFor, startsBelowFold } from "@/lib/motion/reveals";

// The section this block belongs to: its own <section id>, or the one it wraps (the Stack block).
const sectionId = (el) => (el.closest("section[id]") || el.querySelector(":scope > section[id]"))?.id;

export default function Reveal({ as: Tag = "div", className, children, ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const cfg = revealFor(sectionId(el), { reduced: prefersReducedMotion(window) });
    if (!cfg || !startsBelowFold(el.getBoundingClientRect().top, window.innerHeight, cfg.startAt)) return undefined;

    let ctx = null;
    let dead = false;
    Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("gsap/CustomEase")]).then(
      ([{ gsap }, { ScrollTrigger }, { CustomEase }]) => {
        if (dead || !ref.current) return;
        gsap.registerPlugin(ScrollTrigger, CustomEase);
        const ease = CustomEase.get("v3out") || CustomEase.create("v3out", cfg.ease);
        const dur = toMs(getComputedStyle(document.documentElement).getPropertyValue(cfg.durToken), cfg.durFallbackMs) / 1000;
        ctx = gsap.context(() => {
          const target = ref.current;
          if (!target) return;
          gsap.set(target, { opacity: 0, y: cfg.y });
          ScrollTrigger.create({
            trigger: target,
            start: cfg.start,
            once: cfg.once,
            onEnter: () => gsap.to(target, { opacity: 1, y: 0, duration: dur, ease, clearProps: "transform,opacity" }),
          });
        });
      },
    );

    return () => {
      dead = true;
      ctx?.revert();
    };
  }, []);

  return (
    <Tag ref={ref} data-reveal="" className={className} {...rest}>
      {children}
    </Tag>
  );
}
