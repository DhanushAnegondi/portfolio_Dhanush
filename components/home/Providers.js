"use client";

// Client providers for the v3 shell (V9b mounts this in app/(v3)/layout.js).
// next-themes writes `data-theme` on <html> (DESIGN.md Colour, D12) so v3.css selectors
// [data-theme="dark"] apply. LazyMotion keeps motion's bundle to domAnimation; use `m.`, never
// `motion.`. Lenis and GSAP load by dynamic import after first paint, never under reduced motion.
import { useEffect, useCallback } from "react";
import { flushSync } from "react-dom";
import { ThemeProvider, useTheme } from "next-themes";
import { LazyMotion, domAnimation } from "motion/react";
import { bootMotion } from "@/lib/motion/boot";
import { createLenisController } from "@/lib/motion/lenis-lifecycle";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { bindModalScroll } from "@/lib/nav/events";
import { createThemeSwitch } from "@/lib/theme/strategy";

async function loadController() {
  const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
    import("lenis"),
    import("gsap"),
    import("gsap/ScrollTrigger"),
  ]);
  gsap.registerPlugin(ScrollTrigger);
  return createLenisController({
    Lenis,
    gsap,
    ScrollTrigger,
    ResizeObserver: window.ResizeObserver,
    getMain: () => document.querySelector("main"),
  });
}

function MotionBoot() {
  useEffect(() => {
    let current = null;
    const unbind = bindModalScroll(window, () => current?.get() ?? null);
    const cancel = bootMotion({
      win: window,
      load: async () => {
        current = await loadController();
        return current;
      },
    });
    return () => {
      cancel();
      unbind();
      current = null;
    };
  }, []);
  return null;
}

// Theme toggles call this instead of setTheme directly.
export function useThemeSwitch() {
  const { setTheme } = useTheme();
  return useCallback(
    (theme) =>
      createThemeSwitch({
        document,
        flushSync,
        setTheme,
        prefersReduced: () => prefersReducedMotion(window),
      })(theme),
    [setTheme],
  );
}

export default function Providers({ children }) {
  return (
    <ThemeProvider
      attribute="data-theme"
      storageKey="theme"
      defaultTheme="system"
      enableSystem
      themes={["light", "dark"]}
      disableTransitionOnChange
    >
      <LazyMotion features={domAnimation} strict>
        <MotionBoot />
        {children}
      </LazyMotion>
    </ThemeProvider>
  );
}
