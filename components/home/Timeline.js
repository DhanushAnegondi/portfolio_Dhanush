"use client";

// Experience timeline (DESIGN.md "Experience timeline (D42)", D14). Receives groups from
// lib/home/timeline.js groupByYear(), each entry already carrying `side` and `mark` (the own-mark path or
// null). Marks are in colour at rest (owner, O1-E): the school's crimson mark on its tile, a lock for the
// confidential current role. Ground only: the disclosure body is the one surface. Spine and ticks are hairlines.
// Disclosure: layout opens at once; the content fades in with a 4px rise by pointer (WAAPI, transform and
// opacity), never by keyboard, never under reduced motion.
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Lock } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { toMs } from "@/lib/motion/duration";
import { isConfidential, monogram } from "@/lib/home/timeline";
import { Button } from "./ui/button";

function Mark({ entry }) {
  const name = entry.type === "degree" ? entry.school : entry.title;
  if (isConfidential(entry)) {
    return (
      <span
        data-mark=""
        data-lock=""
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-2 border border-border bg-surface text-accent"
      >
        <Lock aria-hidden="true" size={16} strokeWidth={1.5} />
      </span>
    );
  }
  if (entry.mark) {
    return (
      <span
        data-mark=""
        className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-2 border border-border bg-mark-tile"
      >
        {/* Decorative: the employer's name is the h3 beside it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={entry.mark}
          alt=""
          width={24}
          height={24}
          className="size-6 object-contain"
        />
      </span>
    );
  }
  return (
    <span
      data-mark=""
      data-monogram=""
      aria-hidden="true"
      className="grid size-8 shrink-0 place-items-center rounded-2 border border-border bg-surface text-h3 text-fg"
    >
      {monogram(name)}
    </span>
  );
}

function Chevron({ open }) {
  return <ChevronDown aria-hidden="true" size={16} strokeWidth={1.5} className={cn("transition-transform duration-2 ease-out", open && "rotate-180")} />;
}

function Highlights({ bullets }) {
  const [open, setOpen] = useState(false);
  const bodyRef = useRef(null);
  const animateRef = useRef(false);
  const id = useId();

  // Fade-and-rise only for a pointer open; keyboard (click detail 0) and reduced motion are instant.
  useEffect(() => {
    const el = bodyRef.current;
    if (!open || !animateRef.current || !el || prefersReducedMotion(window)) return;
    const ms = toMs(getComputedStyle(document.documentElement).getPropertyValue("--dur-2"), 200);
    if (!ms) return;
    el.animate(
      [
        { opacity: 0, transform: "translateY(4px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: ms, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
  }, [open]);

  return (
    <>
      <Button
        variant="icon"
        size="default"
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          animateRef.current = e.detail !== 0;
          setOpen((o) => !o);
        }}
        className="mt-2 h-8 gap-1 px-2 [@media(pointer:coarse)]:h-11"
      >
        Highlights
        <Chevron open={open} />
      </Button>
      <div
        ref={bodyRef}
        id={id}
        hidden={!open}
        data-disclosure=""
        className="mt-2 rounded-2 bg-surface p-4 text-left text-small text-fg"
      >
        <ul className="m-0 list-disc space-y-2 pl-4">
          {bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Entry({ entry }) {
  const left = entry.side === "left";
  return (
    <li
      data-entry=""
      data-type={entry.type}
      data-side={entry.side}
      data-current={entry.current ? "" : undefined}
      className={cn(
        "group relative ml-10 mt-4 md:ml-0 md:w-[calc(50%-2rem)]",
        "md:mt-0",
        left ? "md:mr-auto" : "md:ml-auto",
      )}
    >
      <span
        aria-hidden="true"
        data-tick=""
        className={cn(
          "absolute top-4 w-8 -translate-y-1/2",
          entry.current ? "h-0.5 bg-accent" : "h-px bg-border",
          "-left-8",
          left ? "md:left-auto md:-right-8" : "md:-left-8",
        )}
      />
      <div className={cn("flex gap-3", left && "md:flex-row-reverse md:text-right")}>
        <Mark entry={entry} />
        <div className="min-w-0 flex-1">
          <h3 className="text-h3 text-fg">{entry.title}</h3>
          {(entry.role || entry.school) && (
            <p className="m-0 font-mono text-mono text-fg-muted">{entry.role || entry.school}</p>
          )}
          {entry.dates && (
            <p data-dates="" className="m-0 font-mono text-mono tabular-nums text-fg-muted">
              {entry.dates}
            </p>
          )}
          {entry.bullets.length > 0 && <Highlights bullets={entry.bullets} />}
        </div>
      </div>
    </li>
  );
}

export default function Timeline({ groups }) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        data-spine=""
        className="absolute inset-y-0 left-[7px] w-px bg-border md:left-1/2"
      />
      <ol className="m-0 list-none p-0">
        {groups.map((g, gi) => (
          <li key={g.year} className={gi === 0 ? "" : "mt-8 md:-mt-4"}>
            <div
              data-year-pill=""
              className="sticky top-2 z-pills flex h-6 w-fit items-center rounded-full border border-border bg-bg px-3 font-mono text-mono tabular-nums text-fg-muted md:mx-auto"
            >
              {g.year}
            </div>
            <ol className="m-0 list-none p-0">
              {g.entries.map((e) => (
                <Entry key={e.title} entry={e} />
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  );
}
