"use client";

import { useEffect, useState } from "react";
import TechText from "@/components/TechText";
import { useTokens } from "@/components/site/useTokens";

// The hero name (owner pick 2026-11-16): React Bits TechText, whose letters turn into dashed
// vector paths under the cursor. Two stacked lines so the name is large in the head column.
// The h1 keeps the real text for assistive tech and for scripting-off; the canvas is decorative.
const LINES = ["Dhanush", "Anegondi"];
const NAMES = ["--color-ink", "--color-accent"];
const LINE_H = "h-[clamp(5rem,11vw,8rem)]";

export default function HeroName() {
  const tokens = useTokens(NAMES);
  const [ready, setReady] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- post-hydration mount flag; must flip after first client render
  useEffect(() => setReady(true), []);
  const live = ready && tokens;

  return (
    <h1 className="max-w-none">
      <span className="sr-only">Dhanush Anegondi</span>
      {live ? (
        <span aria-hidden="true" className="block text-ink">
          {LINES.map((line) => (
            <span key={line} className={`block ${LINE_H}`}>
              <TechText
                text={line}
                fontFamily='"Host Grotesk Variable", ui-sans-serif, system-ui, sans-serif'
                fontWeight={500}
                fontSize={110}
                letterSpacing={-0.03}
                color={tokens.hex["--color-ink"]}
                accentColor={tokens.hex["--color-accent"]}
                align="left"
                reach={170}
                labels={false}
                specks={10}
                intro="assemble"
                sweep={false}
              />
            </span>
          ))}
        </span>
      ) : (
        <span aria-hidden="true" className={`block text-display ${LINE_H.replace("h-", "min-h-")}`}>
          Dhanush Anegondi
        </span>
      )}
    </h1>
  );
}
