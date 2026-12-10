"use client";

// HeroShell: the hero <section> (DESIGN.md Hero). It owns the gaze rules (pointer inside the hero, a touch tap
// held 1600ms, otherwise the Ask button), the Ask click (assistant:open) and the character. Refs only in the
// hot path. Hero.js stays a server component (it reads kb/ through getHero) and passes its content as children.
import { useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { EVENTS, emit } from "@/lib/nav/events";
import { prefersReducedMotion } from "@/lib/motion/reduced";

const TAP_HOLD_MS = 1600;

// The character loads after first paint (V23w); its box (192, 256 from md) is reserved so the hero never shifts.
const DitherCharacter = dynamic(() => import("@/components/home/DitherCharacter"), { ssr: false });

export default function HeroShell({ children }) {
  const secRef = useRef(null);
  const askRef = useRef(null);
  const followRef = useRef(null); // { x, y, until }: until 0 = pointer inside the hero, else a tap held to that time
  const sourceRef = useRef(""); // set on the first drawn frame, then on every change

  // The character's gaze target, read every drawn frame. An element means its rect centre, a point means itself.
  const target = useCallback(() => {
    const sec = secRef.current;
    if (!sec) return null;
    if (!askRef.current || !askRef.current.isConnected) askRef.current = sec.querySelector("[data-hero-ask]");
    const f = followRef.current;
    let src = "ask";
    let t = askRef.current;
    if (f && (f.until === 0 || performance.now() < f.until)) {
      src = f.until === 0 ? "pointer" : "tap";
      t = f;
    }
    if (sourceRef.current !== src) {
      sourceRef.current = src;
      sec.setAttribute("data-gaze", src);
    }
    return t;
  }, []);

  useEffect(() => {
    const sec = secRef.current;
    if (!sec) return undefined;
    const onMove = (e) => {
      if (e.pointerType === "touch" || prefersReducedMotion(window)) return;
      followRef.current = { x: e.clientX, y: e.clientY, until: 0 };
    };
    const onLeave = () => {
      if (followRef.current && followRef.current.until === 0) followRef.current = null;
    };
    const onDown = (e) => {
      if (e.pointerType !== "touch" || prefersReducedMotion(window)) return;
      followRef.current = { x: e.clientX, y: e.clientY, until: performance.now() + TAP_HOLD_MS };
    };
    const onClick = (e) => {
      if (e.target instanceof Element && e.target.closest("[data-hero-ask]")) emit(document, EVENTS.ASSISTANT_OPEN, { source: "hero" });
    };
    sec.addEventListener("pointermove", onMove);
    sec.addEventListener("pointerleave", onLeave);
    sec.addEventListener("pointerdown", onDown);
    sec.addEventListener("click", onClick);
    return () => {
      sec.removeEventListener("pointermove", onMove);
      sec.removeEventListener("pointerleave", onLeave);
      sec.removeEventListener("pointerdown", onDown);
      sec.removeEventListener("click", onClick);
      followRef.current = null;
    };
  }, []);

  return (
    // Hero top padding is 48 on a phone and 96 from md; main already gives 96 (phone) and 128 (md), so pull the
    // section up 48 and 32. The character comes first in the DOM so Tab order matches the phone's visual order;
    // from md the grid places it on columns 9 to 12.
    <section
      ref={secRef}
      id="top"
      aria-labelledby="top-title"
      className="-mt-12 flex flex-col md:-mt-8 md:grid md:grid-cols-12 md:items-center md:gap-x-6"
    >
      <div className="mb-6 self-end md:col-span-4 md:col-start-9 md:row-start-1 md:mb-0 md:justify-self-center">
        <div className="h-[192px] w-[192px] md:h-[256px] md:w-[256px]">
          <DitherCharacter target={target} />
        </div>
      </div>
      {children}
    </section>
  );
}
