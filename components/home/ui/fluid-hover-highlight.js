"use client";

// A slot mover for equal-width rows (DESIGN.md "Dock (D08)", Motion). One absolutely positioned layer
// the width of a single slot, moved between slots by translateX only (spring tuned to settle in
// --dur-2, bounce 0) and faded by opacity. `index` -1 fades it out where it stands. Coming from hidden it jumps to its
// slot before fading in, so it never swoops across from where it last was. Reduced motion: instant.
// Needs a `relative` parent whose children are `count` equal slots. LazyMotion `m` only.
import { useState } from "react";
import { m } from "motion/react";
import { cn } from "@/lib/ui/cn";

const SPRING = { type: "spring", duration: 0.2, bounce: 0 };
const INSTANT = { duration: 0 };

export function FluidHoverHighlight({ count, index, reduced = false, className, children }) {
  const shown = index >= 0;
  // slot: last shown index (kept while hidden). jump: this change is hidden -> shown, so teleport, not swoop.
  const [st, setSt] = useState({ shown, slot: shown ? index : 0, jump: false });
  if (st.shown !== shown || (shown && st.slot !== index)) {
    setSt({ shown, slot: shown ? index : st.slot, jump: shown && !st.shown });
  }
  const move = reduced ? INSTANT : SPRING;
  return (
    <m.span
      aria-hidden="true"
      initial={false}
      animate={{ x: `${st.slot * 100}%`, opacity: shown ? 1 : 0 }}
      transition={{ x: st.jump ? INSTANT : move, opacity: move }}
      style={{ width: `${100 / count}%` }}
      className={cn("pointer-events-none absolute inset-y-0 left-0", className)}
    >
      {children}
    </m.span>
  );
}
