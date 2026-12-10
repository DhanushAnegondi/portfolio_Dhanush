"use client";

// V15b: the README sheet. One native modal <dialog> for all six cards (DESIGN.md has no dedicated section;
// the lead's default): a raised layer, --r-4, scrim of --bg at 60%. It gives the focus trap's inert page,
// top layer and Escape for free; Tab is wrapped by hand so focus never reaches browser chrome.
// A card's README button emits README_OPEN {slug} on document. Open emits modal:open (stops Lenis), close
// emits modal:close once, from the dialog's own close event, so Escape, the close button, the scrim and Ask
// all take the same path. Motion: none when opened by keyboard; short opacity and 0.98 scale when opened by
// pointer; reduced motion keeps opacity only (durations collapse in v3.css).
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { emit, EVENTS } from "@/lib/nav/events";
import { README_OPEN } from "./ProjectCard";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import FileTree from "./FileTree";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

// `projects`: [{slug, title, kind, summary, highlights, stack, repo, rows}] from sections/Projects.js.
export default function ReadmeSheet({ projects }) {
  const ref = useRef(null);
  const openerRef = useRef(null);
  const inputRef = useRef("key");
  const skipReturn = useRef(false);
  const downOnScrim = useRef(false);
  const titleId = useId();
  const treeId = useId();
  const [open, setOpen] = useState(null); // { slug, mode: "pointer" | "key" }
  const [shown, setShown] = useState(false);
  const project = open ? projects.find((p) => p.slug === open.slug) : null;
  const animated = open ? open.mode === "pointer" : false;

  // Last input modality, so a pointer open animates and a keyboard open does not.
  useEffect(() => {
    const pointer = () => { inputRef.current = "pointer"; };
    const key = () => { inputRef.current = "key"; };
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", key, true);
    };
  }, []);

  useEffect(() => {
    const onReadme = (e) => {
      const slug = e.detail && e.detail.slug;
      if (!slug || ref.current?.open) return;
      openerRef.current = document.activeElement;
      setOpen({ slug, mode: inputRef.current });
    };
    document.addEventListener(README_OPEN, onReadme);
    return () => document.removeEventListener(README_OPEN, onReadme);
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d || !open || d.open) return;
    d.showModal();
    emit(document, EVENTS.MODAL_OPEN);
    void d.offsetHeight; // paint the start state once so the pointer entrance transitions
    setShown(true);
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    return () => {
      if (d && d.open) emit(document, EVENTS.MODAL_CLOSE);
    };
  }, []);

  const onClose = useCallback(() => {
    const slug = open && open.slug;
    emit(document, EVENTS.MODAL_CLOSE);
    setOpen(null);
    setShown(false);
    if (skipReturn.current) {
      skipReturn.current = false;
      return;
    }
    const opener = openerRef.current;
    const btn =
      opener && opener.isConnected
        ? opener
        : document.querySelector(`[data-project-card][data-slug="${slug}"] [data-action="readme"]`);
    if (btn) btn.focus();
  }, [open]);

  const close = () => ref.current?.close();

  const ask = () => {
    skipReturn.current = true;
    close();
    emit(document, EVENTS.ASSISTANT_OPEN, { source: "project-card", project: open.slug });
  };

  const onKeyDown = (e) => {
    if (e.key !== "Tab") return;
    const f = [...ref.current.querySelectorAll(FOCUSABLE)];
    if (f.length === 0) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !ref.current.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // Entrance classes, whole strings. Keyboard: no transition. Pointer: opacity, plus scale from 0.98 unless
  // reduced motion.
  const motion = animated
    ? "transition-opacity motion-safe:transition-opacity-transform duration-2 ease-out"
    : "transition-none";
  const start = animated && !shown ? "opacity-0 motion-safe:scale-[0.98]" : "opacity-100 scale-100";

  return (
    <dialog
      ref={ref}
      data-readme-sheet=""
      data-slug={open ? open.slug : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby={project ? titleId : undefined}
      onClose={onClose}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        downOnScrim.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const start = downOnScrim.current;
        downOnScrim.current = false;
        if (start && e.target === e.currentTarget) close();
      }}
      className={[
        "fixed m-0 w-full max-w-none flex-col overflow-clip rounded-4 border border-border bg-bg p-0 text-fg shadow-elev",
        "inset-x-0 bottom-0 top-auto max-h-[85dvh] open:flex max-md:rounded-b-none max-md:border-b-0",
        "md:inset-0 md:m-auto md:h-fit md:w-[min(44rem,calc(100%-32px))]",
        "backdrop:bg-[color-mix(in_oklab,var(--bg)_60%,transparent)]",
        motion,
        start,
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-6">
        <div className="min-w-0">
          {project && (
            <>
              <h2 id={titleId} className="text-h3 text-fg">{project.title}</h2>
              {project.kind && <p data-kind="" className="m-0 text-small text-fg-muted">{project.kind}</p>}
            </>
          )}
        </div>
        <Button variant="icon" data-readme-close="" aria-label="Close README" onClick={close}>
          <X aria-hidden="true" width={20} height={20} />
        </Button>
      </div>

      <div
        data-readme-body=""
        data-lenis-prevent=""
        tabIndex={0}
        role="region"
        aria-labelledby={project ? titleId : undefined}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4"
      >
        {project && (
          <div className="flex flex-col gap-6">
            {project.summary && <p data-summary="" className="m-0 text-body text-fg">{project.summary}</p>}
            {project.highlights.length > 0 && (
              <div>
                <h3 className="mb-2 text-small text-fg-muted">Highlights</h3>
                <ul data-highlights="" className="m-0 flex list-disc flex-col gap-2 pl-4 text-body text-fg">
                  {project.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </div>
            )}
            {project.stack.length > 0 && (
              <div>
                <h3 className="mb-2 text-small text-fg-muted">Stack</h3>
                <ul data-stack="" className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {project.stack.map((n) => (
                    <li key={n}>
                      <Badge>{n}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {project.rows.length > 0 && (
              <div>
                <h3 className="mb-2 text-small text-fg-muted">Files</h3>
                <FileTree id={treeId} rows={project.rows} hidden={false} className="border border-border" />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-6 py-4">
        {project &&
          (project.repo ? (
            <Button asChild variant="secondary">
              <a data-action="github" href={project.repo} target="_blank" rel="noopener noreferrer" aria-label={`${project.title} on GitHub, opens in a new tab`}>
                GitHub
              </a>
            </Button>
          ) : (
            <Badge data-action="private">Private</Badge>
          ))}
        <Button variant="secondary" data-readme-ask="" onClick={ask}>
          Ask
        </Button>
      </div>
    </dialog>
  );
}
