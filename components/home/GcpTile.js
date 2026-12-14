"use client";

// The GCP tile of the Stack grid (V4-W4; owner 2026-12-14: the same tile as AWS for BigQuery, Cloud Storage,
// Google Analytics and Google Search Console). A mirror of AwsTile.js, kept as its own file so the AWS hooks and
// live checks stay untouched; the differences are the data-gcp attributes, the card id, one group logo (the
// Google Cloud mark holds 2:1 on both themes) and a service icon that may carry a dark-theme file (iconDark).
// The tile is a roving item of its group (data-stack-item): the GCP logo (an img, alt empty) and its label
// (tile.name, content/stack.json gcp.label). The card is always in the DOM (role="tooltip", linked by aria-describedby,
// hidden with visibility while closed) so the link never dangles and the service names are real text.
//   Fine pointer: opens after 120ms of hover, stays open while the pointer is on the tile or the card (250ms
//   grace to cross the gap). Keyboard: opens at once on focus-visible, as SocialHoverCard does. Touch and pen:
//   a tap toggles it, a tap elsewhere closes it. Escape closes (focus stays). Timing is the shared machine
//   (lib/ui/tooltip-machine.js), here with its own group, so this card never waits on a neighbour tooltip.
// Placement: above the tile, below when there is no room; capped and shifted to stay inside `main` cut to the
// viewport (lib/ui/edge-fit), measured on open and again on resize while open. Opacity only under reduced
// motion (the durations are 0ms there, and no scale applies). The click never reaches the group's touch bar:
// that bar is the "where used" line of the other tiles, this tile has its own card.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createTooltipMachine, createTooltipGroup } from "@/lib/ui/tooltip-machine";
import { cn } from "@/lib/ui/cn";
import { edgeBounds, edgeShift } from "@/lib/ui/edge-fit";

const EDGE = 16; // keep the card this far inside main and the viewport
const CLOSE_GRACE = 250;

const makeKit = () => {
  const group = createTooltipGroup();
  return { group, machine: createTooltipMachine({ group, delay: 120, grace: CLOSE_GRACE }) };
};

const setClosedAt = (group, t) => { group.closedAt = t; };

// Services grouped "At work" / "In projects"; the heads show only when both groups exist.
const groupsOf = (services) =>
  [
    { key: "work", title: "At work", items: services.filter((s) => s.label === "work") },
    { key: "project", title: "In projects", items: services.filter((s) => s.label === "project") },
  ].filter((g) => g.items.length);

export default function GcpTile({ tile, first }) {
  const cardId = "gcp-services-card";
  const [hovered, setHovered] = useState(false);
  const [tap, setTap] = useState(false);
  const [side, setSide] = useState("top");
  const cell = useRef(null);
  const card = useRef(null);
  const how = useRef("");
  const [{ group, machine }] = useState(makeKit);
  const open = hovered || tap;
  const groups = groupsOf(tile.services);

  useEffect(() => {
    const off = machine.subscribe((s) => setHovered(s.open));
    return () => { off(); machine.destroy(); };
  }, [machine]);

  // Escape is heard on the document so it also cancels a pending open and works when focus is elsewhere.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      machine.escape();
      setTap(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [machine]);

  // A tap outside the tile and card closes a tap-opened card.
  useEffect(() => {
    if (!tap) return undefined;
    const onDown = (e) => { if (!cell.current || !cell.current.contains(e.target)) setTap(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [tap]);

  // Placement, measured before paint on open and again on resize while open.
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
      el.style.maxWidth = `${Math.min(352, hi - lo)}px`;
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
    <li>
      <div ref={cell} className="relative flex w-full">
        <button
          type="button"
          tabIndex={first ? 0 : -1}
          data-stack-item=""
          data-gcp=""
          data-name={tile.name}
          data-where=""
          data-logo="img"
          aria-describedby={cardId}
          className="flex min-h-10 [@media(pointer:coarse)]:min-h-11 w-full items-center gap-2 rounded-2 px-2 py-1 text-left text-small text-fg transition-colors duration-1 ease-out [@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface"
          onPointerDown={(e) => { how.current = e.pointerType; }}
          onPointerEnter={(e) => machine.pointerEnterTrigger({ pointerType: e.pointerType })}
          onPointerLeave={() => machine.pointerLeaveTrigger()}
          onFocus={(e) => {
            const visible = e.target.matches(":focus-visible");
            if (visible) {
              setClosedAt(group, Date.now()); // inside the skip window the machine opens at once
              machine.focus({ visible });
              setClosedAt(group, -Infinity);
            }
          }}
          onBlur={() => machine.blur()}
          onClick={(e) => {
            e.stopPropagation();
            const type = how.current;
            how.current = "";
            if (type === "touch" || type === "pen") setTap((t) => !t);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG marks from public/logos */}
          <img src={tile.logo} alt="" width="20" height="20" loading="lazy" decoding="async" className="size-5 shrink-0 rounded-1" />
          <span data-name-text="" className="line-clamp-2 min-w-0 break-words">{tile.name}</span>
        </button>
        <div
          id={cardId}
          ref={card}
          role="tooltip"
          data-gcp-card=""
          data-state={open ? "open" : "closed"}
          data-side={side}
          onPointerEnter={() => machine.pointerEnterTooltip()}
          onPointerLeave={() => machine.pointerLeaveTooltip()}
          className={cn(
            "absolute left-1/2 z-tooltip w-[22rem] max-w-[22rem] -translate-x-1/2 transition-[visibility] duration-1",
            side === "top" ? "bottom-full pb-2" : "top-full pt-2",
            open ? "visible" : "invisible",
          )}
        >
          <div
            className={cn(
              "flex flex-col gap-3 rounded-3 border border-border bg-bg p-3 shadow-elev transition-[opacity,transform] ease-out motion-reduce:scale-100",
              side === "top" ? "origin-bottom" : "origin-top",
              open ? "scale-100 opacity-100 duration-2" : "scale-[0.98] opacity-0 duration-1",
            )}
          >
            {groups.map((g) => (
              <div key={g.key} data-gcp-group={g.key}>
                {groups.length > 1 ? <p className="text-caption text-fg-muted">{g.title}</p> : null}
                <ul className={cn("grid list-none gap-2 p-0 [grid-template-columns:repeat(auto-fill,minmax(4.5rem,1fr))]", groups.length > 1 ? "mt-2" : "")}>
                  {g.items.map((s) => (
                    <li key={s.name} data-gcp-service="" className="flex flex-col items-center gap-1 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG marks from public/logos */}
                      <img src={s.icon} alt="" width="28" height="28" loading="lazy" decoding="async" className={cn("size-7 shrink-0 rounded-1", s.iconDark ? "dark:hidden" : "")} />
                      {s.iconDark ? (
                        // eslint-disable-next-line @next/next/no-img-element -- small static SVG marks from public/logos
                        <img src={s.iconDark} alt="" width="28" height="28" loading="lazy" decoding="async" className="hidden dark:block size-7 shrink-0 rounded-1" />
                      ) : null}
                      <span className="text-caption text-fg [overflow-wrap:anywhere]">{s.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </li>
  );
}
