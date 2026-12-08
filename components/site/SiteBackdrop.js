"use client";

import dynamic from "next/dynamic";
import { motion, useScroll, useTransform } from "motion/react";
import { useTokens } from "@/components/site/useTokens";

// React Bits GradientASCII as the whole site's background (owner pick 2026-11-16): one fixed,
// full-viewport instance, so there is one WebGL context. It is vivid on the first screen; a
// scroll-linked scrim over it deepens to a calm field below the hero, which keeps body text above
// 4.5:1. The component idles when hidden and under reduced motion draws one still frame.
const GradientASCII = dynamic(() => import("@/components/GradientASCII"), { ssr: false });

const NAMES = ["--ascii-1", "--ascii-2", "--ascii-3", "--ascii-4"];

export default function SiteBackdrop() {
  const tokens = useTokens(NAMES);
  const { scrollY } = useScroll();
  // 0 to 0.8 of a screen: the scrim goes from a light tint to a deep one.
  const scrim = useTransform(scrollY, [0, 640], [0.42, 0.86], { clamp: true });
  const light = tokens?.light ?? false;
  const h = tokens?.hex;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-paper">
      {h && (
        <GradientASCII
          colors={NAMES.map((n) => h[n])}
          shape="horizon"
          characters=" .:-=+*#%@"
          cellSize={18}
          density={0.8}
          glyphOpacity={0.9}
          gradientOpacity={light ? 0.55 : 0.9}
          glow={light ? 0 : 0.25}
          flicker={0.15}
          softness={0.6}
          scale={1}
          flow={0.5}
          speed={0.6}
          grain={0.06}
          mouseInteraction
          scrambleRadius={0.1}
          clickEffect="none"
          lightMode={light}
          dpr={1}
          fontFamily='"Atkinson Hyperlegible Mono Variable", ui-monospace, monospace'
        />
      )}
      <motion.div className="absolute inset-0 bg-paper" style={{ opacity: scrim }} />
    </div>
  );
}
