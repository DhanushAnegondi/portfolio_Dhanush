"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useMotionValueEvent, useScroll } from "motion/react";
import ScrollStack, { ScrollStackItem } from "@/components/ScrollStack";

// Experience as a React Bits ScrollStack (owner request 2026-11-16, T3e): one pinned card per role
// that the next card slides over, window scroll, no smooth-scroll takeover (it hijacks the wheel and
// would fight the nav's anchor jumps). Each card carries its employer's logo as a masked watermark
// (public/logos, SOURCES.md). A rail driven by motion useScroll shows the stack's progress: a fill
// and a "02 / 04" count. Under reduced motion the cards are a plain list and the rail is dropped.
const LOGOS = [
  { match: /Liberty Mutual/, src: "/logos/liberty-mutual.svg", ratio: "1024 / 245", w: "20rem", client: "Liberty Mutual" },
  { match: /Rocket/, src: "/logos/rocket-mortgage.svg", ratio: "232 / 26", w: "20rem" },
  { match: /Indiana University/, src: "/logos/indiana-university.svg", ratio: "270 / 341", w: "5.5rem" },
  { match: /Cognizant/, src: "/logos/cognizant.svg", ratio: "245.8 / 44", w: "17rem" },
];
const STACK_TOP = 112;
const STACK_TOP_STRIP = 132; // under 64rem the count strip owns a row above the pin line
const STACK_STEP = 22;

const pad = (n) => String(n).padStart(2, "0");

function Card({ job }) {
  const logo = LOGOS.find((l) => l.match.test(job.company));
  return (
    <>
      {logo && (
        <span
          aria-hidden="true"
          className="estack-mark"
          style={{ "--mark": `url(${logo.src})`, "--mark-ratio": logo.ratio, "--mark-w": logo.w }}
        />
      )}
      <div className="grid min-w-0 gap-x-10 gap-y-1 [@media(min-width:48rem)]:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <h3 className="text-[length:var(--text-xl)]">{job.company}</h3>
          <p className="mt-1.5 text-ink-2">{job.role}</p>
        </div>
        <p className="measured text-cool [@media(min-width:48rem)]:pt-2 [@media(min-width:48rem)]:text-right">{job.dates}</p>
      </div>
      <ul className="m-0 mb-6 mt-5 flex max-w-[62ch] list-disc flex-col gap-2 pl-5 text-[0.875rem] leading-relaxed text-ink-2 marker:text-muted-foreground [@media(min-width:40rem)]:text-[0.9375rem]">
        {job.bullets.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      {logo?.client && <p className="measured mt-auto pt-5 text-right text-ink-2">Client: {logo.client}</p>}
    </>
  );
}

function Rail({ jobs, active, fill, past, railRef }) {
  return (
    <div aria-hidden="true" className="pointer-events-none sticky top-[4.5rem] z-30 mb-3 [@media(min-width:64rem)]:top-[7rem] [@media(min-width:64rem)]:mb-0 [@media(min-width:64rem)]:h-0">
      {/* Narrow screens: a strip under the nav with its own row, count and role name over a thin
          filling bar. Solid paper, so a card scrolling beneath never reads through it. */}
      <div className="flex flex-col gap-1.5 rounded-chip border border-rule bg-paper px-2 py-1.5 [@media(min-width:64rem)]:hidden">
        <p className="measured m-0 flex min-w-0 gap-3 text-ink-2">
          <span className="shrink-0 whitespace-nowrap text-cool">
            {pad(active + 1)} / {pad(jobs.length)}
          </span>
          <span className="min-w-0 truncate">{jobs[active].company}</span>
        </p>
        <div className="relative h-0.5 bg-rule-2">
          <motion.span className="absolute inset-0 origin-left bg-signal" style={{ scaleX: fill }} />
        </div>
      </div>
      {/* Wide screens: a vertical rail in the left gutter, one number per role. Its sticky box has no
          height, so once the stack ends the rail would hang over the next section: it fades out as soon
          as its bottom passes the last card, and back in on the way up. */}
      <div
        ref={railRef}
        className={`absolute -left-[3.25rem] top-0 hidden h-[15rem] flex-col justify-between transition-opacity duration-short [@media(min-width:64rem)]:flex ${past ? "opacity-0" : "opacity-100"}`}
      >
        <span className="absolute bottom-2 right-[0.2rem] top-2 w-px bg-rule-2" />
        <motion.span className="absolute bottom-2 right-[0.2rem] top-2 w-0.5 origin-top bg-signal" style={{ scaleY: fill }} />
        {jobs.map((j, i) => (
          <span
            key={j.company}
            className={`measured relative pr-3.5 text-right transition-colors duration-short ${i <= active ? "text-cool" : "text-muted-foreground"}`}
          >
            {pad(i + 1)}
            <span
              className={`absolute right-0 top-1/2 size-[0.4375rem] -translate-y-1/2 rounded-chip border transition-colors duration-short ${
                i <= active ? "border-signal bg-signal" : "border-edge bg-paper"
              }`}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ExperienceStack({ jobs }) {
  // Read after mount, not with useReducedMotion, so the first client render matches the server's.
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduce(q.matches);
    read();
    q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);
  const wrap = useRef(null);
  const fill = useMotionValue(0);
  const [active, setActive] = useState(0);
  const [past, setPast] = useState(false);
  const railRef = useRef(null);
  const [top, setTop] = useState(STACK_TOP);
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start end", "end start"] });

  // How far each card has been covered by the next one, summed: 0 with card 1 on top, jobs.length - 1
  // once the last card has settled. Same geometry as ScrollStack's own cover.
  const measure = useCallback(() => {
    const slots = wrap.current?.querySelectorAll("[data-stack-slot]");
    if (!slots || slots.length < 2) return;
    let sum = 0;
    for (let j = 1; j < slots.length; j++) {
      const pin = parseFloat(getComputedStyle(slots[j - 1]).top) || STACK_TOP;
      const start = pin + slots[j - 1].getBoundingClientRect().height;
      const span = Math.max(1, start - pin - STACK_STEP);
      sum += Math.min(1, Math.max(0, (start - slots[j].getBoundingClientRect().top) / span));
    }
    fill.set(sum / (slots.length - 1));
    const idx = Math.round(sum);
    setActive((a) => (a === idx ? a : idx));
    // The rail is past the stack once its bottom is below the last card's bottom.
    const rail = railRef.current;
    const lastCard = slots[slots.length - 1].querySelector(".scroll-stack-card") || slots[slots.length - 1];
    if (rail && rail.offsetParent) {
      const isPast = rail.getBoundingClientRect().bottom > lastCard.getBoundingClientRect().bottom + 1;
      setPast((p) => (p === isPast ? p : isPast));
    }
  }, [fill]);

  useMotionValueEvent(scrollYProgress, "change", measure);

  // Under 64rem the pin line drops (the rail becomes a strip under the nav) and every card takes the
  // height of the tallest, so a taller card never shows below the one stacked over it.
  useEffect(() => {
    if (reduce) return undefined;
    const narrow = window.matchMedia("(max-width: 63.99rem)");
    const level = () => {
      // fonts.ready can resolve after reduced motion switched the stack to a plain list (no wrap).
      if (!wrap.current) return;
      setTop(narrow.matches ? STACK_TOP_STRIP : STACK_TOP);
      const cards = [...wrap.current.querySelectorAll(".scroll-stack-card")];
      cards.forEach((c) => (c.style.minHeight = "0px"));
      const tall = Math.max(...cards.map((c) => c.offsetHeight));
      cards.forEach((c) => (c.style.minHeight = `${tall}px`));
    };
    level();
    document.fonts?.ready.then(level);
    window.addEventListener("resize", level);
    return () => window.removeEventListener("resize", level);
  }, [reduce]);
  useEffect(() => {
    if (reduce) return undefined;
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [reduce, measure]);

  if (reduce) {
    return (
      <ol className="m-0 mt-10 flex list-none flex-col gap-5 p-0">
        {jobs.map((job) => (
          <li key={job.company} className="scroll-stack-card">
            <Card job={job} />
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div ref={wrap} className="relative mt-10">
      <Rail jobs={jobs} active={active} fill={fill} past={past} railRef={railRef} />
      <ScrollStack
        useWindowScroll
        smoothScroll={false}
        itemDistance={120}
        itemStackDistance={STACK_STEP}
        stackPosition={top}
        itemScale={0.04}
        baseScale={0.85}
        dimAmount={0.28}
        holdDistance={160}
      >
        {jobs.map((job) => (
          <ScrollStackItem key={job.company}>
            <Card job={job} />
          </ScrollStackItem>
        ))}
      </ScrollStack>
    </div>
  );
}
