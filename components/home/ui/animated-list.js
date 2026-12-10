"use client";

// animated-list (DESIGN.md Motion, M-list): children rise 8px and fade in one after another, once, when
// the list scrolls into view. Opacity and transform only, 40ms apart, never blocking interaction.
// The server renders every row visible. The hidden start state is applied after hydration and only to a
// list still below the fold, so nothing above the fold is ever opacity 0. Reduced motion: static, nothing
// is hidden or moved. IntersectionObserver, no scroll listeners. `data-motion` reports the path taken.
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { toMs } from "@/lib/motion/duration";

const RISE_PX = 8;
const STAGGER_MS = 40;
const EASE_FALLBACK = "cubic-bezier(0.23, 1, 0.32, 1)"; // = --ease-out; used only if the token is unreadable

export default function AnimatedList({ as: Tag = "ul", className, children, ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const reduced = prefersReducedMotion(window);
    el.dataset.motion = reduced ? "reduced" : "full";
    if (reduced || typeof el.animate !== "function" || typeof IntersectionObserver === "undefined") return undefined;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.88) return undefined;

    const rows = Array.from(el.children);
    const rootStyle = getComputedStyle(document.documentElement);
    const duration = toMs(rootStyle.getPropertyValue("--dur-2"), 200);
    const easing = rootStyle.getPropertyValue("--ease-out").trim() || EASE_FALLBACK;
    if (!duration) return undefined;
    rows.forEach((row) => {
      row.style.opacity = "0";
    });
    const anims = [];
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        rows.forEach((row, i) => {
          row.style.opacity = "";
          anims.push(
            row.animate(
              [
                { opacity: 0, transform: `translateY(${RISE_PX}px)` },
                { opacity: 1, transform: "translateY(0)" },
              ],
              { duration, delay: i * STAGGER_MS, easing, fill: "backwards" },
            ),
          );
        });
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);

    return () => {
      io.disconnect();
      anims.forEach((a) => a.cancel());
      rows.forEach((row) => {
        row.style.opacity = "";
      });
    };
  }, []);

  return (
    <Tag ref={ref} data-animated-list="" data-motion="full" className={className} {...rest}>
      {children}
    </Tag>
  );
}
