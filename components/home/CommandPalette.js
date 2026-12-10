"use client";

// The command palette (DESIGN.md "Command palette (D15)"): a modal dialog over a scrim of --bg at 60%,
// z 80, with the combobox pattern (an input with aria-controls and aria-activedescendant over a listbox of
// options in groups). Rows come from lib/palette: sections, projects, GitHub, LinkedIn, email, and last
// "Ask the assistant about '<text>'". It opens on Cmd/Ctrl+K, on "/" when no field has focus and the
// per-browser setting is on (SC 2.1.4: the footer button turns it off), and on EVENTS.PALETTE_OPEN
// (detail {via: "keyboard"} skips the fade, anything else fades in over --dur-1). Keyboard opens have no
// motion; reduced motion has none either. Open and close emit modal:open and modal:close, which stop and
// restart Lenis. Focus is trapped, Escape closes, focus returns to the opener.
// `initialOpen` and `initialQuery` exist for the dev probe (tests/ui/V21.checks.json), not for pages.
// Never imports components/ui/*.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Briefcase, Clock, Folder, FolderKanban, House, Layers, Mail, MessageCircle, Search } from "lucide-react";
import { siGithub } from "simple-icons";
import { buildRows, filterRows, readSlashEnabled, shouldOpen, writeSlashEnabled } from "@/lib/palette";
import { EVENTS, emit } from "@/lib/nav/events";
import { JUMP_EVENT } from "@/lib/nav/active";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { getLenis } from "@/lib/motion/registry";
import { cn } from "@/lib/ui/cn";

// A project row scrolls to its card (id project-<slug>, ProjectCard); the section is the fallback when the card is absent.
const PROJECTS_ANCHOR = "projects";
const SECTION_ICONS = { top: House, experience: Briefcase, projects: FolderKanban, stack: Layers, contact: Mail, now: Clock };
const SCROLL_SECONDS = 1.1;

// Copy of Dock's scrollToSection: Lenis scrolls to the element and already subtracts the root
// scroll-padding-top; the native path subtracts it by hand.
function scrollToSection(el) {
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const reduced = prefersReducedMotion(window);
  const lenis = getLenis();
  if (lenis && typeof lenis.scrollTo === "function") {
    lenis.scrollTo(el, { duration: SCROLL_SECONDS, immediate: reduced });
    return;
  }
  const top = el.getBoundingClientRect().top + window.scrollY - pad;
  window.scrollTo({ top, behavior: reduced ? "instant" : "smooth" });
}

function goToSection(id) {
  const el = document.getElementById(id);
  if (!el) {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion(window) ? "instant" : "smooth" });
    return;
  }
  scrollToSection(el);
  window.history.pushState(null, "", `#${id}`);
  window.dispatchEvent(new CustomEvent(JUMP_EVENT, { detail: { id } }));
  document.getSelection()?.collapse(el, 0);
}

function runAction(action) {
  if (action.type === "section") goToSection(action.id);
  else if (action.type === "project") goToSection(document.getElementById(`project-${action.slug}`) ? `project-${action.slug}` : PROJECTS_ANCHOR);
  else if (action.type === "ask") emit(document, EVENTS.ASSISTANT_OPEN, { source: "palette", text: action.text });
  else if (action.type === "link") {
    if (/^https?:\/\//i.test(action.href)) window.open(action.href, "_blank", "noopener,noreferrer");
    else window.location.href = action.href;
  }
}

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

function RowIcon({ row }) {
  const a = row.action;
  const cls = "size-5 shrink-0 text-fg-subtle";
  if (a.type === "ask") return <MessageCircle aria-hidden="true" size={20} className={cls} />;
  if (a.type === "section") {
    const Icon = SECTION_ICONS[a.id] || Folder;
    return <Icon aria-hidden="true" size={20} className={cls} />;
  }
  if (a.type === "project") return <Folder aria-hidden="true" size={20} className={cls} />;
  if (row.id === "link:github") {
    return (
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" className={cls}>
        <path d={siGithub.path} />
      </svg>
    );
  }
  if (row.id === "link:linkedin") {
    // simple-icons no longer carries a LinkedIn mark, so this is the text tile the Stack grid uses for a
    // brand it has no mark for.
    return (
      <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-1 border border-border-strong text-caption font-medium leading-none text-fg-muted">
        in
      </span>
    );
  }
  return <Mail aria-hidden="true" size={20} className={cls} />;
}

function Kbd({ children }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-1 border border-border bg-surface px-1 font-mono text-mono text-fg-muted">
      {children}
    </kbd>
  );
}

export default function CommandPalette({ sections = [], projects = [], links = [], initialOpen = false, initialQuery = "" }) {
  const uid = useId().replace(/:/g, "");
  const listId = `${uid}-list`;
  const [open, setOpen] = useState(false);
  const [via, setVia] = useState("key");
  const [shown, setShown] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const [activeIdx, setActiveIdx] = useState(0);
  // Read once; the setting only shows in the footer and the open shortcut, never in the server HTML.
  const [slashEnabled, setSlashEnabled] = useState(() => readSlashEnabled(storage()));
  const openRef = useRef(false);
  const openerRef = useRef(null);
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const rows = useMemo(() => buildRows({ sections, projects, links }), [sections, projects, links]);
  const list = useMemo(() => filterRows(query, rows), [query, rows]);
  const active = Math.min(activeIdx, list.length - 1);

  const openPalette = useCallback((how, text) => {
    if (openRef.current) return;
    openRef.current = true;
    openerRef.current = document.activeElement;
    setVia(how);
    setShown(how !== "pointer" || prefersReducedMotion(window));
    if (text !== undefined) setQuery(String(text));
    setActiveIdx(0);
    setOpen(true);
    emit(document, EVENTS.MODAL_OPEN);
  }, []);

  // modal:close goes out synchronously so Lenis is running again before a section scroll starts.
  const closePalette = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    setOpen(false);
    emit(document, EVENTS.MODAL_CLOSE);
    const el = openerRef.current;
    openerRef.current = null;
    if (el && el.isConnected && typeof el.focus === "function") el.focus({ preventScroll: true });
  }, []);

  // A palette still open when the component unmounts releases Lenis.
  useEffect(() => closePalette, [closePalette]);

  useEffect(() => {
    if (!initialOpen) return undefined;
    const id = requestAnimationFrame(() => openPalette("key", initialQuery));
    return () => cancelAnimationFrame(id);
  }, [initialOpen, initialQuery, openPalette]);

  useEffect(() => {
    const onKey = (e) => {
      if (!shouldOpen(e, { focusedEl: document.activeElement, slashEnabled })) return;
      e.preventDefault();
      openPalette("key", "");
    };
    const onOpen = (e) => openPalette(e.detail?.via === "keyboard" ? "key" : "pointer", e.detail?.text ?? "");
    document.addEventListener("keydown", onKey);
    window.addEventListener(EVENTS.PALETTE_OPEN, onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(EVENTS.PALETTE_OPEN, onOpen);
    };
  }, [openPalette, slashEnabled]);

  // Focus goes to the input in the commit that mounts the dialog (a layout effect runs before paint, so the
  // dialog is never seen with focus elsewhere).
  useLayoutEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open]);

  // A pointer open starts at opacity 0; the forced style flush makes the transition run from there.
  useEffect(() => {
    if (!open || shown) return undefined;
    dialogRef.current?.parentElement?.getBoundingClientRect();
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, [open, shown]);

  // Escape closes; Tab stays inside; focus that escapes comes back to the input.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closePalette();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const stops = [...dialogRef.current.querySelectorAll("input, button:not([disabled])")];
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || !dialogRef.current.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !dialogRef.current.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    };
    const onFocusIn = (e) => {
      // openRef is already false while a close is in flight, so the opener can take focus back.
      if (openRef.current && dialogRef.current && !dialogRef.current.contains(e.target)) inputRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, closePalette]);

  // Keep the active option inside the list's scroll window; the first option shows its group name.
  useEffect(() => {
    const box = listRef.current;
    const el = box && document.getElementById(`${uid}-opt-${active}`);
    if (!open || !box || !el) return;
    if (active === 0) box.scrollTop = 0;
    else if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight;
  }, [open, active, uid, list]);

  const choose = useCallback(
    (row) => {
      closePalette();
      runAction(row.action);
    },
    [closePalette],
  );

  const onInputKey = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (list.length) setActiveIdx((active + 1) % list.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (list.length) setActiveIdx((active - 1 + list.length) % list.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (list[active]) choose(list[active]);
    }
  };

  const toggleSlash = () => {
    const next = !slashEnabled;
    setSlashEnabled(next);
    writeSlashEnabled(storage(), next);
  };

  if (!open) return null;

  // Runs of one group, in ranked order, so a query never splits a group name across the list.
  const groups = [];
  list.forEach((row, i) => {
    const last = groups[groups.length - 1];
    if (last && last.name === row.group) last.items.push({ row, i });
    else groups.push({ name: row.group, items: [{ row, i }] });
  });
  const body = (
    <div data-palette="" data-via={via} className={cn("fixed inset-0 z-palette", via === "pointer" && "transition-opacity duration-1 ease-out", !shown && "opacity-0")}>
      <div data-palette-scrim="" aria-hidden="true" onClick={closePalette} className="absolute inset-0 bg-[color-mix(in_oklab,var(--bg)_60%,transparent)]" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="absolute inset-x-0 top-[16vh] mx-auto flex w-[min(36rem,calc(100%-32px))] flex-col rounded-4 border border-border bg-bg p-2 shadow-elev"
      >
        <div className="flex h-11 items-center gap-3 border-b border-border px-3">
          <Search aria-hidden="true" size={20} className="shrink-0 text-fg-subtle" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search sections, projects and links"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={list.length ? `${uid}-opt-${active}` : undefined}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Search or ask"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={onInputKey}
            className="h-full min-w-0 flex-1 bg-transparent px-2 text-small text-fg placeholder:text-fg-muted focus-visible:-outline-offset-2"
          />
        </div>
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label="Results"
          data-lenis-prevent=""
          onMouseDown={(e) => e.preventDefault()}
          className="relative mt-2 max-h-[min(22rem,50dvh)] overflow-y-auto overscroll-contain"
        >
          {groups.map((g) => (
            <div key={`${g.name}-${g.items[0].row.id}`} role="group" aria-labelledby={`${uid}-g-${g.items[0].i}`}>
              <div id={`${uid}-g-${g.items[0].i}`} className="px-3 pb-1 pt-2 text-caption text-fg-muted">
                {g.name}
              </div>
              {g.items.map(({ row, i }) => (
                <div
                  key={row.id}
                  id={`${uid}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  data-row={row.id}
                  onClick={() => choose(row)}
                  onPointerMove={() => i !== active && setActiveIdx(i)}
                  className="flex h-10 cursor-default items-center gap-3 rounded-2 px-3 text-small text-fg aria-selected:bg-surface-hover"
                >
                  <RowIcon row={row} />
                  <span className="min-w-0 flex-1 truncate">{row.label}</span>
                  <span className="shrink-0 text-caption text-fg-muted max-sm:hidden">{row.kind}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <p role="status" className="sr-only">
          {list.length} {list.length === 1 ? "result" : "results"}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-1 pt-2">
          <button
            type="button"
            onClick={toggleSlash}
            className="inline-flex h-6 items-center rounded-1 px-2 text-caption text-fg-muted underline decoration-border-strong underline-offset-[3px] transition-colors duration-1 ease-out active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:text-fg [@media(pointer:coarse)]:h-11"
          >
            {slashEnabled ? "Turn off / shortcut" : "Turn on / shortcut"}
          </button>
          <div aria-hidden="true" className="flex items-center gap-3 text-caption text-fg-muted max-sm:hidden">
            <span className="flex items-center gap-1">
              <Kbd><ArrowUp size={16} /></Kbd>
              <Kbd><ArrowDown size={16} /></Kbd>
              Move
            </span>
            <span className="flex items-center gap-1"><Kbd>Enter</Kbd>Open</span>
            <span className="flex items-center gap-1"><Kbd>Esc</Kbd>Close</span>
          </div>
        </div>
      </div>
    </div>
  );
  return createPortal(body, document.body);
}
