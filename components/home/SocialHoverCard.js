"use client";

// Contact links with hover cards (V20; DESIGN.md "Hover card", "Contact", Accessibility SC 1.4.13).
// SocialLinks is a row of equal slots, one per link, with the FluidHoverHighlight following the hovered or
// keyboard-focused link. SocialHoverCard is one slot: the link, plus a card that is always in the DOM
// (role="tooltip", linked by aria-describedby, hidden with visibility while closed) so the link never
// dangles. Timing is lib/ui/tooltip-machine.js with its own group per card (so a second card still waits
// 400ms): 400ms hover, hoverable (pointer on the card keeps it open, 100ms grace), Escape and blur close.
// Keyboard focus opens at once: the machine opens inside its skip window, so a focus-visible focus marks
// the group as just closed first. The card is descriptive only: it holds no link and never takes focus.
// Touch: the machine ignores touch pointers and a tap is not :focus-visible, so a tap goes to the link.
// Raised layer: --bg, hairline, --elev, --r-3, padding 12, z 60. Opacity and transform only, origin at
// the trigger, 0.98 to 1, 200ms in and 120ms out from the --dur tokens (0ms under reduced motion).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { FluidHoverHighlight } from "@/components/home/ui/fluid-hover-highlight";
import { createTooltipMachine, createTooltipGroup } from "@/lib/ui/tooltip-machine";
import { cn } from "@/lib/ui/cn";
import { edgeBounds, edgeShift } from "@/lib/ui/edge-fit";

const EDGE = 16; // keep the card this far inside the viewport

// Own group per card, so a second card still waits 400ms. `closedAt` is set from event handlers only.
const makeKit = () => {
  const group = createTooltipGroup();
  return { group, machine: createTooltipMachine({ group }) };
};
const setClosedAt = (group, t) => { group.closedAt = t; };

function SocialHoverCard({ item, onHover, onFocusVisible }) {
  const { id, label, href, handle, line, mark } = item;
  const cardId = `hovercard-${id}`;
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState("top");
  const cell = useRef(null);
  const card = useRef(null);
  const [{ group, machine }] = useState(makeKit);

  useEffect(() => {
    const off = machine.subscribe((s) => setOpen(s.open));
    return () => { off(); machine.destroy(); };
  }, [machine]);

  // Escape is heard on the document so it also cancels a pending open and works when focus is elsewhere.
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") machine.escape(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [machine]);

  // Placement, measured before paint on open and again on resize while open: above the trigger, below when
  // there is no room; then shifted sideways so the box stays inside main's box cut to the viewport
  // (lib/ui/edge-fit; main clips overflow-x). No 100vw.
  useLayoutEffect(() => {
    const el = card.current;
    const host = cell.current;
    if (!open || !el || !host) return undefined;
    const measure = () => {
      const m = host.closest("main")?.getBoundingClientRect();
      const { lo, hi } = edgeBounds({
        mainLeft: m ? m.left : 0,
        mainRight: m ? m.right : Infinity,
        clientWidth: document.documentElement.clientWidth,
        edge: EDGE,
      });
      el.style.maxWidth = `${Math.min(320, hi - lo)}px`;
      el.style.marginLeft = "0px";
      const r = host.getBoundingClientRect();
      setSide(r.top >= el.offsetHeight + EDGE ? "top" : "bottom");
      const shift = edgeShift({ center: r.left + r.width / 2, width: el.offsetWidth, lo, hi });
      el.style.marginLeft = `${Math.round(shift)}px`;
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  return (
    <div
      ref={cell}
      className="relative"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") onHover(true); }}
      onPointerLeave={() => onHover(false)}
    >
      <a
        href={href}
        data-social-link=""
        aria-describedby={cardId}
        className="link flex min-h-10 items-center justify-start rounded-2 px-2 text-small [@media(pointer:coarse)]:min-h-11"
        onPointerEnter={(e) => machine.pointerEnterTrigger({ pointerType: e.pointerType })}
        onPointerLeave={() => machine.pointerLeaveTrigger()}
        onFocus={(e) => {
          const visible = e.target.matches(":focus-visible");
          if (visible) {
            setClosedAt(group, Date.now());
            machine.focus({ visible });
            setClosedAt(group, -Infinity);
          }
          onFocusVisible(visible);
        }}
        onBlur={() => { machine.blur(); onFocusVisible(false); }}
      >
        {label}
      </a>
      <div
        id={cardId}
        ref={card}
        role="tooltip"
        data-hovercard=""
        data-state={open ? "open" : "closed"}
        data-side={side}
        onPointerEnter={() => machine.pointerEnterTooltip()}
        onPointerLeave={() => machine.pointerLeaveTooltip()}
        className={cn(
          "absolute left-1/2 z-tooltip w-max max-w-[20rem] -translate-x-1/2 transition-[visibility] duration-1",
          side === "top" ? "bottom-full pb-2" : "top-full pt-2",
          open ? "visible" : "invisible",
        )}
      >
        <div
          className={cn(
            "rounded-3 border border-border bg-bg p-3 shadow-elev transition-[opacity,transform] ease-out motion-reduce:scale-100",
            side === "top" ? "origin-bottom" : "origin-top",
            open ? "scale-100 opacity-100 duration-2" : "scale-[0.98] opacity-0 duration-1",
          )}
        >
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center">{mark}</span>
            <span className="font-mono text-mono text-fg [overflow-wrap:anywhere]">{handle}</span>
          </div>
          {line ? <p className="mt-2 text-caption text-fg-muted">{line}</p> : null}
        </div>
      </div>
    </div>
  );
}

// items: [{ id, label, href, handle, line, mark }], in link order. Highlight: hover wins over focus.
export function SocialLinks({ items }) {
  const [hover, setHover] = useState(-1);
  const [focus, setFocus] = useState(-1);
  const reduced = !!useReducedMotion();
  const index = hover >= 0 ? hover : focus;
  return (
    <div className="relative -ml-2 grid max-w-[24rem] grid-cols-3">
      <FluidHoverHighlight count={items.length} index={index} reduced={reduced} className="rounded-2 bg-surface" />
      {items.map((item, i) => (
        <SocialHoverCard
          key={item.id}
          item={item}
          onHover={(on) => setHover((h) => (on ? i : h === i ? -1 : h))}
          onFocusVisible={(on) => setFocus((f) => (on ? i : f === i ? -1 : f))}
        />
      ))}
    </div>
  );
}

export default SocialHoverCard;
