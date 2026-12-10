"use client";

// The three heavy islands (chat panel, command palette, README sheet), loaded by next/dynamic (ssr:false) so
// none of them is in /v3's first-load JS (D31). A dynamically loaded island misses events fired before it
// mounts, so this file listens for assistant:open, readme:open, palette:open and Ctrl/Cmd+K and "/" itself:
// the first need starts the load, the event is kept, and once the island has mounted (its own listeners
// are attached) the event is dispatched again, once. After 4 s the three load anyway, so later clicks are
// instant. Props are serializable and come from app/(v3)/v3/page.js; never initialOpen (probe-only).
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { EVENTS, emit } from "@/lib/nav/events";
import { readSlashEnabled, shouldOpen } from "@/lib/palette";
import { README_OPEN } from "./ProjectCard";

const IDLE_MS = 4000;

// The loaded module is wrapped so a child effect-order guarantee tells us when the island is live: the
// island's own effects (its event listeners) run first, then this wrapper's, which calls onReady.
function withReady(load) {
  return dynamic(
    () =>
      load().then(({ default: Island }) =>
        function Ready({ onReady, ...props }) {
          useEffect(() => {
            onReady?.();
          }, [onReady]);
          return <Island {...props} />;
        },
      ),
    { ssr: false },
  );
}

const Chat = withReady(() => import("./Chat"));
const CommandPalette = withReady(() => import("./CommandPalette"));
const ReadmeSheet = withReady(() => import("./ReadmeSheet"));

const NONE = { chat: false, palette: false, sheet: false };
const WATCH = [
  ["chat", EVENTS.ASSISTANT_OPEN],
  ["palette", EVENTS.PALETTE_OPEN],
  ["sheet", README_OPEN],
];

// projects: [{slug, title, kind}] for chat and palette. sheet: the README sheet's projects (slug, title, kind,
// summary, highlights, stack, repo, rows). sections: [{id, label}]. links: [{id, label, href}].
export default function Islands({ projects = [], sheet = [], sections = [], links = [] }) {
  const [want, setWant] = useState(NONE);
  const [live, setLive] = useState("");
  const readyRef = useRef({ ...NONE });
  const pendingRef = useRef({ chat: null, palette: null, sheet: null });
  const inputRef = useRef("key"); // last input modality; the README sheet reads it to decide whether to animate

  const need = useCallback((kind, name, detail) => {
    if (readyRef.current[kind]) return; // mounted: the island hears the event itself
    pendingRef.current[kind] = { name, detail };
    setWant((w) => (w[kind] ? w : { ...w, [kind]: true }));
  }, []);

  const onReady = useCallback((kind) => {
    readyRef.current[kind] = true;
    setLive(Object.keys(readyRef.current).filter((k) => readyRef.current[k]).join(","));
    const p = pendingRef.current[kind];
    pendingRef.current[kind] = null;
    // The sheet tracks the last pointerdown itself, but the click that woke it came before it mounted.
    if (p && kind === "sheet" && inputRef.current === "pointer") document.dispatchEvent(new Event("pointerdown"));
    // One task later: React StrictMode (dev) mounts, unmounts and remounts an island in one pass, and an open
    // fired inside that pass would be closed again by the island's own cleanup.
    if (p) window.setTimeout(() => emit(document, p.name, p.detail), 0);
  }, []);
  const readyChat = useCallback(() => onReady("chat"), [onReady]);
  const readyPalette = useCallback(() => onReady("palette"), [onReady]);
  const readySheet = useCallback(() => onReady("sheet"), [onReady]);

  useEffect(() => {
    const offs = WATCH.map(([kind, name]) => {
      const on = (e) => need(kind, name, e.detail);
      window.addEventListener(name, on);
      return () => window.removeEventListener(name, on);
    });
    const onKey = (e) => {
      if (readyRef.current.palette) return;
      let slash = true;
      try {
        slash = readSlashEnabled(window.localStorage);
      } catch {
        /* storage blocked: the shortcut stays on */
      }
      if (!shouldOpen(e, { focusedEl: document.activeElement, slashEnabled: slash })) return;
      e.preventDefault();
      need("palette", EVENTS.PALETTE_OPEN, { via: "keyboard" });
    };
    document.addEventListener("keydown", onKey);
    const pointer = () => { inputRef.current = "pointer"; };
    const key = () => { inputRef.current = "key"; };
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("keydown", key, true);

    let timer = 0;
    let idle = 0;
    const all = () => setWant({ chat: true, palette: true, sheet: true });
    const arm = () => {
      timer = window.setTimeout(() => {
        if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(all);
        else all();
      }, IDLE_MS);
    };
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });

    return () => {
      offs.forEach((off) => off());
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("load", arm);
      window.clearTimeout(timer);
      if (idle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
    };
  }, [need]);

  return (
    <div data-islands="" data-loaded={live}>
      {want.chat ? <Chat projects={projects} onReady={readyChat} /> : null}
      {want.palette ? <CommandPalette sections={sections} projects={projects} links={links} onReady={readyPalette} /> : null}
      {want.sheet ? <ReadmeSheet projects={sheet} onReady={readySheet} /> : null}
    </div>
  );
}
