"use client";

// Section reveal: fade up 12px once (DESIGN.md Motion). The server renders the content visible; the
// hidden start state is applied only after hydration, and only to a block still below the fold, so the
// h1 and anything above the fold are never opacity 0. Reduced motion: no animation, no hidden state.
// Never wrap the h1, the dock or anything above the fold.
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { toMs } from "@/lib/motion/duration";

const RISE_PX = 12;
const START = "top 88%";

export default function Reveal({ as: Tag = "div", className, children, ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion(window)) return undefined;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.88) return undefined;

    let ctx = null;
    let dead = false;
    Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("gsap/CustomEase")]).then(
      ([{ gsap }, { ScrollTrigger }, { CustomEase }]) => {
        if (dead || !ref.current) return;
        gsap.registerPlugin(ScrollTrigger, CustomEase);
        const ease = CustomEase.get("v3out") || CustomEase.create("v3out", "0.23,1,0.32,1");
        const dur = toMs(getComputedStyle(document.documentElement).getPropertyValue("--dur-4"), 560) / 1000;
        ctx = gsap.context(() => {
          const target = ref.current;
          if (!target) return;
          gsap.set(target, { opacity: 0, y: RISE_PX });
          ScrollTrigger.create({
            trigger: target,
            start: START,
            once: true,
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
