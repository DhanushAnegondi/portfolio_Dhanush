"use client";

// v3 tooltip (DESIGN.md "Controls", Accessibility SC 1.4.13). The behaviour is lib/ui/tooltip-machine.js;
// this file only wires events to it. The tooltip is always in the DOM (role="tooltip", linked by
// aria-describedby) and hidden with visibility while closed, so the link never dangles. It never takes
// focus and never holds the only copy of information. Raised layer: --bg, hairline, --elev, --r-2.
// Opacity and transform only, origin at the trigger, 0.98 to 1; durations come from the tokens, which
// are 0ms under reduced motion. Escape closes it and focus stays on the trigger.
import { useEffect, useId, useRef, useState } from "react";
import { createTooltipMachine, createTooltipGroup } from "@/lib/ui/tooltip-machine";
import { cn } from "@/lib/ui/cn";
import { edgeBounds, edgeShift } from "@/lib/ui/edge-fit";

const EDGE = 16; // keep the tooltip this far inside main and the viewport
const group = createTooltipGroup();

// `children` is the one trigger element; after mount its aria-describedby gets the tooltip id (set on
// the DOM, not by cloning: a server-rendered child reaches a client component as a lazy reference, and
// cloning it would not match the server HTML). `label` is the tooltip text.
export function Tooltip({ label, children, id, className }) {
  const auto = useId();
  const tipId = id || `tip${auto.replace(/:/g, "")}`;
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const tip = useRef(null);
  const [machine] = useState(() => createTooltipMachine({ group }));

  useEffect(() => {
    const off = machine.subscribe((s) => setOpen(s.open));
    return () => { off(); machine.destroy(); };
  }, [machine]);

  useEffect(() => {
    const el = wrap.current && wrap.current.firstElementChild;
    if (!el) return undefined;
    const had = (el.getAttribute("aria-describedby") || "").split(" ").filter(Boolean);
    el.setAttribute("aria-describedby", [...had.filter((t) => t !== tipId), tipId].join(" "));
    return () => {
      if (had.length) el.setAttribute("aria-describedby", had.join(" "));
      else el.removeAttribute("aria-describedby");
    };
  }, [tipId]);

  // Always listening while mounted: Escape during the pending delay reaches the machine, which
  // cancels the wait (and ignores the key when nothing is pending or open).
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") machine.escape(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [machine]);

  // Edge handling: `main` clips overflow-x, so the bounds are main's box cut to the viewport less 16px
  // (lib/ui/edge-fit). Cap the width to them, then shift sideways to stay inside. Measured on open from
  // unscaled sizes and again on resize while open (text zoom, rotate); no new deps, no 100vw.
  useEffect(() => {
    const el = tip.current;
    const host = wrap.current;
    if (!open || !el || !host) return undefined;
    const measure = () => {
      const m = host.closest("main")?.getBoundingClientRect();
      const { lo, hi } = edgeBounds({
        mainLeft: m ? m.left : 0,
        mainRight: m ? m.right : Infinity,
        clientWidth: document.documentElement.clientWidth,
        edge: EDGE,
      });
      el.style.maxWidth = `${Math.min(256, hi - lo)}px`;
      el.style.marginLeft = "0px";
      const r = host.getBoundingClientRect();
      const shift = edgeShift({ center: r.left + r.width / 2, width: el.offsetWidth, lo, hi });
      el.style.marginLeft = `${Math.round(shift)}px`;
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  return (
    <span
      ref={wrap}
      className="relative inline-flex"
      onPointerEnter={(e) => machine.pointerEnterTrigger({ pointerType: e.pointerType })}
      onPointerLeave={() => machine.pointerLeaveTrigger()}
      onFocus={(e) => machine.focus({ visible: e.target.matches(":focus-visible") })}
      onBlur={() => machine.blur()}
    >
      {children}
      <span
        id={tipId}
        ref={tip}
        role="tooltip"
        data-state={open ? "open" : "closed"}
        onPointerEnter={() => machine.pointerEnterTooltip()}
        onPointerLeave={() => machine.pointerLeaveTooltip()}
        className={cn(
          "absolute bottom-full left-1/2 z-tooltip mb-2 w-max max-w-[16rem] -translate-x-1/2 origin-bottom",
          "rounded-2 border border-border bg-bg px-2 py-1 text-caption text-fg shadow-elev",
          "transition-[opacity,transform,visibility]",
          open ? "visible scale-100 opacity-100 duration-2" : "invisible scale-[0.98] opacity-0 duration-1",
          className,
        )}
      >
        {label}
      </span>
    </span>
  );
}
