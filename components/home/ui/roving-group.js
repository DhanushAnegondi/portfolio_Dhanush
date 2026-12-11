"use client";

// Roving tabindex for one Stack group (V16-1, D70; DESIGN.md "Stack grid": one Tab stop per group, arrow keys
// move) and the touch path to "where used". Wraps the group's <ul>; the items are the [data-stack-item]
// buttons inside it, rendered by the server component.
//
// Keyboard: the stop is one item (tabIndex 0, the rest -1). Whatever item takes focus becomes the stop, so
// Tab leaves the group and Shift+Tab comes back to the item last used. ArrowRight and ArrowDown go to the
// next item, ArrowLeft and ArrowUp to the previous, Home and End to the ends. CHOICE: stop at the ends, do
// not wrap (the grid has rows, so a silent jump from the last item to the first would surprise; Home and End
// are the way across). The shared tooltip opens on focus and closes on Escape by itself (tooltip.js).
//
// Touch: the tooltip machine ignores touch, so a tap (pointerType touch or pen, or a click where the device
// cannot hover) toggles one "Used in" bar for that item. CHOICE: a bar, not an inline row. It is absolutely
// positioned under the tapped item across the group's width, so nothing in the grid moves (no reflow at all),
// it cannot leave the group's box at 390, and it takes no pointer events so the item under it stays
// tappable. One is open at a time. A second tap on the item, a tap anywhere else, Escape, or a resize closes
// it. It is not the shared Tooltip. It carries the item's full name (the visible name is clamped to two
// lines) and is aria-hidden because the same words already reach assistive tech through aria-describedby.
// A mouse click or a keyboard Enter on a hover-capable device opens nothing: the tooltip does that job.
import { useEffect, useRef, useState } from "react";

const ITEM = "[data-stack-item]";

function setStop(items, active) {
  items.forEach((el, i) => { el.tabIndex = i === active ? 0 : -1; });
}

export function RovingGroup({ children, labelledBy, className }) {
  const root = useRef(null);
  const how = useRef("");
  const [used, setUsed] = useState(null);

  // The server already marks the first item; keep whichever item is the stop when hydration finishes.
  useEffect(() => {
    const items = [...root.current.querySelectorAll(ITEM)];
    const at = items.findIndex((el) => el.tabIndex === 0);
    setStop(items, at < 0 ? 0 : at);
  }, []);

  // V16-2: the name is clamped to two lines. An item whose name overflows (scrollHeight over clientHeight on the
  // name span) shows its full name as the first line of its tooltip; the others keep the where line alone.
  // Measured after layout and fonts, and again whenever the width changes (the grid reflows, a name that fit
  // may clamp). Only toggles [hidden] and data-clamped on nodes React never re-renders (static server markup).
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      root.current.querySelectorAll(ITEM).forEach((el) => {
        const text = el.querySelector("[data-name-text]");
        const line = el.parentElement.querySelector("[data-tip-name]");
        if (!text || !line) return;
        const clamped = text.scrollHeight > text.clientHeight;
        line.hidden = !clamped;
        if (clamped) el.setAttribute("data-clamped", "");
        else el.removeAttribute("data-clamped");
      });
    };
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    if (!used) return undefined;
    const close = () => setUsed(null);
    const onKey = (e) => { if (e.key === "Escape") close(); };
    // A press on the open item itself is left to its click (a second tap closes). A press on any other item
    // closes this line; the item's own click then opens its own, or, for the AWS tile (its click stops here),
    // its own card.
    const onDown = (e) => {
      const hit = e.target.closest ? e.target.closest(ITEM) : null;
      const items = hit && root.current ? [...root.current.querySelectorAll(ITEM)] : [];
      if (!hit || items.indexOf(hit) !== used.id) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", close);
    };
  }, [used]);

  const onKeyDown = (e) => {
    how.current = "key";
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const items = [...root.current.querySelectorAll(ITEM)];
    const from = items.indexOf(e.target.closest(ITEM));
    if (from < 0) return;
    let to;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        to = Math.min(items.length - 1, from + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        to = Math.max(0, from - 1);
        break;
      case "Home":
        to = 0;
        break;
      case "End":
        to = items.length - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    if (to !== from) items[to].focus();
  };

  const onFocus = (e) => {
    const el = e.target.closest(ITEM);
    if (!el) return;
    const items = [...root.current.querySelectorAll(ITEM)];
    setStop(items, items.indexOf(el));
  };

  const onClick = (e) => {
    const el = e.target.closest(ITEM);
    const type = how.current;
    how.current = "";
    if (!el) return;
    const touch = type === "touch" || type === "pen" || (type !== "key" && !window.matchMedia("(hover: hover)").matches);
    if (!touch) return;
    const items = [...root.current.querySelectorAll(ITEM)];
    const id = items.indexOf(el);
    if (used && used.id === id) return setUsed(null);
    const top = el.getBoundingClientRect().bottom - root.current.getBoundingClientRect().top + 4;
    setUsed({ id, top, name: el.dataset.name, where: el.dataset.where });
  };

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onPointerDown={(e) => { how.current = e.pointerType; }}
      onClick={onClick}
    >
      <ul aria-labelledby={labelledBy} className={className}>{children}</ul>
      {used ? (
        <p
          data-used-in=""
          aria-hidden="true"
          style={{ top: used.top }}
          className="pointer-events-none absolute inset-x-0 z-tooltip rounded-2 border border-border bg-bg px-2 py-1 text-caption text-fg shadow-elev"
        >
          <span className="block">{used.name}</span>
          <span className="block text-fg-muted">Used in: {used.where}</span>
        </p>
      ) : null}
    </div>
  );
}
