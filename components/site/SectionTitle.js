"use client";

import { useRef } from "react";
import { useInView } from "motion/react";
import SplitFlapText from "@/components/SplitFlapText";

// Section heading (owner pick 2026-11-16): React Bits SplitFlapText. The board starts blank and
// flips to the title once, when the heading scrolls into view. Under prefers-reduced-motion the
// component sets the tiles at once. The h2 carries the real text for assistive tech; with
// scripting off the plain copy shows and the board is hidden (see the noscript rule in
// app/page.js).
export default function SectionTitle({ children: title, id }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });

  return (
    <h2 ref={ref} id={id} className="flap-title max-w-none">
      <span className="flap-plain sr-only">{title}</span>
      <span aria-hidden="true" className="flap-board block" style={{ visibility: seen ? "visible" : "hidden" }}>
        <SplitFlapText
          text={seen ? title : ""}
          padTo={title.length}
          align="left"
          intro={false}
          loop={false}
          flipDuration={0.1}
          stagger={0.05}
          flipsPerChar={6}
          charset="abcdefghijklmnopqrstuvwxyz"
          tileColor="var(--color-paper-3)"
          textColor="var(--color-ink)"
          tileRadius="var(--radius-chip)"
          gap={3}
          fontSize="var(--text-flap)"
          depth={0.35}
          glare={0}
        />
      </span>
    </h2>
  );
}
