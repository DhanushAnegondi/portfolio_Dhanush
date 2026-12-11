"use client";

// HeroShell: the hero <section> (DESIGN.md Hero, O1-B). A centered column over the faint ASCII field. It owns the
// Ask click (assistant:open) and mounts the field after first paint so it adds nothing to LCP. Hero.js stays a
// server component (it reads kb/ through getHero) and passes its content as children.
import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { EVENTS, emit } from "@/lib/nav/events";

const AsciiField = dynamic(() => import("@/components/home/AsciiField"), { ssr: false });

export default function HeroShell({ children }) {
  const secRef = useRef(null);

  useEffect(() => {
    const sec = secRef.current;
    if (!sec) return undefined;
    const onClick = (e) => {
      if (e.target instanceof Element && e.target.closest("[data-hero-ask]")) emit(document, EVENTS.ASSISTANT_OPEN, { source: "hero" });
    };
    sec.addEventListener("click", onClick);
    return () => sec.removeEventListener("click", onClick);
  }, []);

  return (
    // Hero top padding is 48 on a phone and 96 from md; main already gives 96 (phone) and 128 (md), so pull the
    // section up 48 and 32. The field sits behind (-z-10 inside the isolated section); the text stays on top.
    <section
      ref={secRef}
      id="top"
      aria-labelledby="top-title"
      className="relative isolate -mt-12 flex min-h-[48svh] flex-col items-center justify-center text-center md:-mt-8 md:min-h-[60svh]"
    >
      <AsciiField />
      {children}
    </section>
  );
}
