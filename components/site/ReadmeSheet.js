"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { renderReadmeTexture } from "@/components/site/readmeTexture";
import { useTokens } from "@/components/site/useTokens";

// The README for one project, on a sheet of paper (owner pick 2026-11-16): React Bits
// PaperCrumple. The sheet is the component's texture, drawn from the project's content file in
// the site's own faces. Hold the sheet (pointer, or Space/Enter on the focused sheet) and let go
// to crumple it and close. A Close button and Escape do the same without the gesture, and the
// full text is in the dialog for assistive tech. Native <dialog> gives the focus trap and returns
// focus to the README button on close. three.js loads only when a README is opened.
const PaperCrumple = dynamic(() => import("@/components/PaperCrumple"), { ssr: false });

const NAMES = ["--color-sheet", "--color-sheet-ink", "--color-sheet-muted"];
const HOLD_MS = 450;

export default function ReadmeSheet({ project, onClose }) {
  const dialog = useRef(null);
  const closeBtn = useRef(null);
  const holdStart = useRef(0);
  const closing = useRef(false);
  const titleId = useId();
  const tokens = useTokens(NAMES);
  const [src, setSrc] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [size, setSize] = useState(null);

  // Open as a modal on mount; hand focus to Close; give it back to the opener on unmount.
  useEffect(() => {
    const el = dialog.current;
    const opener = document.activeElement;
    el.showModal();
    closeBtn.current?.focus();
    const narrow = window.innerWidth < 520;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- viewport-dependent size is only known on the client after mount
    setSize({
      width: narrow ? 360 : 440,
      height: 640,
      scene: Math.max(360, Math.min(720, Math.round(window.innerHeight * 0.7))),
    });
    return () => {
      if (el.open) el.close();
      if (opener instanceof HTMLElement && document.contains(opener)) opener.focus();
    };
  }, []);

  useEffect(() => {
    if (!tokens || !size) return;
    let live = true;
    renderReadmeTexture(project, {
      width: size.width,
      height: size.height,
      colors: { paper: tokens.hex["--color-sheet"], ink: tokens.hex["--color-sheet-ink"], muted: tokens.hex["--color-sheet-muted"] },
    }).then((url) => live && setSrc(url));
    return () => {
      live = false;
    };
  }, [project, tokens, size]);

  function close() {
    if (closing.current) return;
    closing.current = true;
    onClose();
  }

  function onState(state) {
    if (state === "holding") holdStart.current = performance.now();
    if (state === "crumpled") {
      if (performance.now() - holdStart.current >= HOLD_MS) window.setTimeout(close, 380);
      else setResetKey((k) => k + 1); // a tap, not a hold: smooth the sheet back out
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={() => !dialog.current?.open && close()}
      onClick={(e) => e.target === dialog.current && close()}
      onKeyDown={(e) => e.key === "Escape" && close()}
      className="m-auto w-[min(94vw,34rem)] max-w-none rounded-card border border-edge bg-paper-2 p-0 text-ink backdrop:bg-paper-3/80"
    >
      <div className="flex flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-3 pl-1">
          <p className="text-sm font-medium text-ink-2">README</p>
          <Button ref={closeBtn} type="button" variant="outline" onClick={close}>
            <X aria-hidden="true" />
            Close
          </Button>
        </div>

        <div className="rounded-card bg-paper-3">
          {src && size ? (
            <PaperCrumple
              src={src}
              alt={`README sheet for ${project.title}`}
              width={size.width}
              height={size.height}
              sceneHeight={size.scene}
              imageFit="cover"
              releaseBehavior="stay"
              paperColor={tokens.hex["--color-sheet"]}
              crumpleAmount={0.85}
              crumpleDuration={0.55}
              resetKey={resetKey}
              onStateChange={onState}
              shadow
              shadowOpacity={0.35}
              lightIntensity={1.35}
              roughness={0.9}
              paperTexture={0.04}
            />
          ) : (
            <div style={{ height: size?.scene ?? 480 }} aria-hidden="true" />
          )}
        </div>

        <p className="px-1 text-sm">
          Hold the sheet and let go to crumple it away, or press Escape.
        </p>
        {project.repo && (
          <Button asChild variant="secondary" className="w-fit">
            <a href={project.repo}>Open the repository</a>
          </Button>
        )}

        {/* The same README as text, for screen readers and for anyone who cannot use the sheet. */}
        <div className="sr-only">
          <h2 id={titleId}>{project.title}</h2>
          <p>{project.kind}</p>
          <p>{project.summary}</p>
          <ul>
            {project.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <p>Stack: {project.stack.join(", ")}</p>
        </div>
      </div>
    </dialog>
  );
}
