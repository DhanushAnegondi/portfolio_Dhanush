"use client";

// Contribution calendar hover (DESIGN.md "Now and contributions"). One delegated listener on the
// server-rendered grid: a pointer over a day cell shows "<count> contributions on <Mon D, YYYY>" in a
// raised tooltip and outlines that cell (1px --fg, set by data-hover). The label is built from the
// cell's own data-date and data-count, which the server copied from the fetched data. Touch: a tap shows
// it, a tap elsewhere hides it. The grid stays aria-hidden with the text summary beside it, so there are
// no extra tab stops. No transition on the tip, so reduced motion needs no separate path. The tip is
// position: fixed, clamped to the box of <main> and re-placed on resize.
import { useEffect, useRef } from "react";
import { cn } from "@/lib/ui/cn";
import { dayLabel, placeTip } from "@/lib/calendar";

const ON = "[&_[data-cell][data-hover]]:outline [&_[data-cell][data-hover]]:outline-1 [&_[data-cell][data-hover]]:outline-fg";

export default function CalendarHover({ className, children }) {
  const wrap = useRef(null);
  const tip = useRef(null);

  useEffect(() => {
    const root = wrap.current;
    const el = tip.current;
    if (!root || !el) return undefined;
    let cell = null;

    const place = () => {
      if (!cell) return;
      const c = cell.getBoundingClientRect();
      const t = el.getBoundingClientRect();
      const m = (root.closest("main") || document.documentElement).getBoundingClientRect();
      const box = { left: Math.max(m.left, 0), top: Math.max(m.top, 0), right: Math.min(m.right, window.innerWidth), bottom: m.bottom };
      const p = placeTip({ cell: c, tip: { w: t.width, h: t.height }, box });
      el.style.transform = `translate(${Math.round(p.left)}px, ${Math.round(p.top)}px)`;
    };
    const hide = () => {
      if (cell) cell.removeAttribute("data-hover");
      cell = null;
      el.hidden = true;
    };
    const show = (next) => {
      const text = dayLabel(next.dataset.date, Number(next.dataset.count));
      if (!text) return hide();
      if (cell && cell !== next) cell.removeAttribute("data-hover");
      cell = next;
      cell.setAttribute("data-hover", "");
      el.textContent = text;
      el.hidden = false;
      place();
    };
    const cellOf = (e) => (e.target instanceof Element ? e.target.closest("[data-cell]") : null);

    const over = (e) => {
      const next = cellOf(e);
      if (next && next !== cell) show(next);
      else if (!next && e.pointerType !== "touch") hide();
    };
    const leave = (e) => {
      if (e.pointerType !== "touch") hide();
    };
    const outside = (e) => {
      if (cell && !(root.contains(e.target) && cellOf(e))) hide();
    };
    const key = (e) => {
      if (e.key === "Escape") hide();
    };

    root.addEventListener("pointerover", over);
    root.addEventListener("pointerleave", leave);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", place);
    return () => {
      root.removeEventListener("pointerover", over);
      root.removeEventListener("pointerleave", leave);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", place);
    };
  }, []);

  return (
    <div ref={wrap} data-calendar-hover="" className={cn(ON, className)}>
      {children}
      <div
        ref={tip}
        hidden
        aria-hidden="true"
        data-calendar-tip=""
        className="pointer-events-none fixed left-0 top-0 z-tooltip w-max whitespace-nowrap rounded-2 border border-border bg-bg px-2 py-1 text-caption text-fg shadow-elev"
      />
    </div>
  );
}
