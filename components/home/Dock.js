"use client";

// The dock (DESIGN.md "Dock (D08)"): a raised bar fixed at the bottom centre. Five section links
// (hero excluded), a divider, then Ask and Theme. Links are real <a href="#id"> and work without JS;
// with JS a click scrolls with the scroll-padding offset (Lenis when it is registered, else native smooth,
// instant under reduced motion). The current link carries aria-current="true", chosen by two
// IntersectionObservers (a band across the viewport middle, and two probes at the page ends) feeding the
// pure pickActive(); a section resting on the scroll-padding line also wins ("anchored", read when the scroll settles, never
// per frame, so a jump, a deep link, Back and a tap all end on the right link). The indicator and hover fill only move by translateX.
// Hidden while the chat input has focus on phones (chat:focus) and while a modal is open (modal:open). Never imports components/ui/*.
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useTheme } from "next-themes";
import { useReducedMotion } from "motion/react";
import { Briefcase, Clock, FolderKanban, Layers, Mail, MessageCircle, Moon, Sun } from "lucide-react";
import { Button } from "@/components/home/ui/button";
import { Tooltip } from "@/components/home/ui/tooltip";
import { FluidHoverHighlight } from "@/components/home/ui/fluid-hover-highlight";
import { useThemeSwitch } from "@/components/home/Providers";
import { BAND_MARGIN, DOCK_SECTIONS, JUMP_EVENT, anchoredId, hashIntent, pickActive } from "@/lib/nav/active";
import { SECTION_IDS } from "@/lib/nav/sections";
import { EVENTS, emit } from "@/lib/nav/events";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { getLenis } from "@/lib/motion/registry";
import { cn } from "@/lib/ui/cn";

const ICONS = { experience: Briefcase, projects: FolderKanban, stack: Layers, contact: Mail, now: Clock };
const COUNT = DOCK_SECTIONS.length;
const SCROLL_SECONDS = 1.1;
const SEED_MS = 1500;
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

// Lenis is created in Providers (lib/motion/lenis-lifecycle) and registered in lib/motion/registry;
// the dock reads it with getLenis() and falls back to native scrolling when it is absent.
function scrollToSection(el) {
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const reduced = prefersReducedMotion(window);
  const lenis = getLenis();
  if (lenis && typeof lenis.scrollTo === "function") {
    // Lenis already subtracts the root scroll-padding-top and the target scroll-margin, so no offset here.
    lenis.scrollTo(el, { duration: SCROLL_SECONDS, immediate: reduced });
    return;
  }
  const top = el.getBoundingClientRect().top + window.scrollY - pad;
  window.scrollTo({ top, behavior: reduced ? "instant" : "smooth" });
}

function bandVisible(el) {
  const band = [window.innerHeight * 0.45, window.innerHeight * 0.55];
  const r = el.getBoundingClientRect();
  return Math.max(0, Math.min(r.bottom, band[1]) - Math.max(r.top, band[0]));
}

export default function Dock() {
  const reduced = !!useReducedMotion();
  const { resolvedTheme } = useTheme();
  const switchTheme = useThemeSwitch();
  const [active, setActive] = useState(null);
  const [hover, setHover] = useState(-1);
  const [chatFocused, setChatFocused] = useState(false);
  // Modals nest (README sheet, then the palette over it): a depth counter like bindModalScroll in lib/nav/events.js.
  const [modalDepth, setModalDepth] = useState(0);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const order = SECTION_IDS;
    const els = order.map((id) => document.getElementById(id)).filter(Boolean);
    if (!els.length) return undefined;
    // Two 1px probes: one at the very top of the document, one after everything in the body flow
    // (below main's bottom padding), so "at the top" and "at the bottom" mean the real ends of the page.
    const start = document.createElement("div");
    start.setAttribute("aria-hidden", "true");
    start.className = "pointer-events-none absolute left-0 top-0 h-px w-px";
    const end = document.createElement("div");
    end.setAttribute("aria-hidden", "true");
    end.className = "h-px";
    document.body.append(start, end);
    let atTop = false;
    let atBottom = false;
    let current = null;
    // A jump (dock link or palette row) keeps its target current until the user scrolls by hand; the scroll-driven band alone
    // would pick Now after a Contact jump, since Contact is short and sits above it.
    let intent = null;
    // The dock section resting on the scroll-padding line, if any. Read in evaluate(): at IO callbacks and when a scroll settles.
    let anchored = null;
    const readAnchor = () => {
      const line = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      anchored = anchoredId(els.map((el) => ({ id: el.id, top: el.getBoundingClientRect().top })), line);
    };
    // fresh = false after a scroll input: the event fires before the page moves, so the geometry is stale and the anchor is dropped
    // (the band decides); the next IO crossing or scrollend reads it fresh.
    const evaluate = (fresh = true) => {
      if (fresh) readAnchor();
      const entries = els.map((el) => {
        const visible = bandVisible(el);
        return { id: el.id, isIntersecting: visible > 0, visible };
      });
      const next = pickActive(entries, { order, atTop, atBottom, current, intent, anchored });
      if (next !== current) {
        current = next;
        setActive(next);
      }
    };
    const band = new IntersectionObserver(() => evaluate(), { rootMargin: BAND_MARGIN, threshold: 0 });
    const ends = new IntersectionObserver(
      (list) => {
        for (const entry of list) {
          if (entry.target === start) atTop = entry.isIntersecting;
          else atBottom = entry.isIntersecting;
        }
        evaluate();
      },
      { threshold: 0 },
    );
    els.forEach((el) => band.observe(el));
    ends.observe(start);
    ends.observe(end);
    const onJump = (e) => {
      intent = typeof e.detail?.id === "string" ? e.detail.id : null;
      evaluate();
    };
    const release = () => {
      seedUntil = 0;
      if (intent === null && anchored === null) return;
      intent = null;
      anchored = null;
      evaluate(false);
    };
    const onKey = (e) => {
      if (SCROLL_KEYS.has(e.key) && !e.defaultPrevented) release();
    };
    // Focus moving into a dock section by keyboard (or script) makes that section current, the same way a jump does: the page
    // follows the focus, so the dock must too (Contact is short and above Now, so the band alone picks Now). Focus in a section
    // that is not a dock item (the hero) ends the jump. Unchanged: focus inside the target, in the dock, or outside any section,
    // and the focus a closing modal returns to its opener (modal:close fires first, then the opener is focused in the same turn;
    // restoring covers that turn). With no jump active, focus does not set an intent: the scroll-driven pick stays in charge.
    let restoring = false;
    let restoreTimer = 0;
    const onModalClose = () => {
      restoring = true;
      clearTimeout(restoreTimer);
      restoreTimer = setTimeout(() => { restoring = false; }, 0);
    };
    const onFocusIn = (e) => {
      if (intent === null || restoring) return;
      const first = e.target?.closest?.("section[id]");
      if (!first) return;
      // A nested section (a project inside Projects) counts as its nearest dock section.
      let sec = first;
      while (sec && !DOCK_SECTIONS.some((s) => s.id === sec.id)) sec = sec.parentElement?.closest("section[id]");
      if (!sec) { release(); return; }
      if (sec.id === intent) return;
      intent = sec.id;
      evaluate();
    };
    const onPress = (e) => {
      if (e.target === document.documentElement) release();
    };
    // Re-read the anchor once a scroll has settled (scrollend; where it is missing, a passive scroll listener only restarts a
    // 120 ms timer and reads nothing), after history navigation or a hash change (the browser restores the scroll after the event),
    // and after load and resize (layout moves under a deep link).
    let settleTimer = 0;
    let frame = 0;
    // The hash target is adopted for a short window after load or Back (the restored scroll can land a few frames late) and
    // ends with the first user scroll input, so a wheel after a deep link hands the dock back to the band.
    let seedUntil = 0;
    const seedFromHash = () => {
      if (intent !== null || performance.now() > seedUntil) return;
      const dock = els.filter((el) => DOCK_SECTIONS.some((s) => s.id === el.id));
      const id = hashIntent(window.location.hash, dock.map((el) => ({ id: el.id, top: el.getBoundingClientRect().top })), window.innerHeight * 0.45);
      if (id) intent = id;
    };
    const settle = () => { seedFromHash(); evaluate(); };
    const afterFrames = (seed) => {
      if (seed === true) seedUntil = performance.now() + SEED_MS;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(settle); });
    };
    const onScrollFallback = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 120);
    };
    const onPop = () => { release(); afterFrames(true); };
    const onLoad = () => afterFrames(true);
    const onResize = () => afterFrames();
    const hasScrollEnd = "onscrollend" in window;
    window.addEventListener(JUMP_EVENT, onJump);
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPress);
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onResize);
    window.addEventListener("resize", onResize);
    if (document.readyState === "complete") afterFrames(true);
    else window.addEventListener("load", onLoad);
    if (hasScrollEnd) window.addEventListener("scrollend", settle);
    else window.addEventListener("scroll", onScrollFallback, { passive: true });
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener(EVENTS.MODAL_CLOSE, onModalClose);
    return () => {
      window.removeEventListener(JUMP_EVENT, onJump);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPress);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onResize);
      window.removeEventListener("load", onLoad);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scrollend", settle);
      window.removeEventListener("scroll", onScrollFallback);
      clearTimeout(settleTimer);
      cancelAnimationFrame(frame);
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener(EVENTS.MODAL_CLOSE, onModalClose);
      clearTimeout(restoreTimer);
      band.disconnect();
      ends.disconnect();
      start.remove();
      end.remove();
    };
  }, []);

  useEffect(() => {
    const onChat = (e) => setChatFocused(e.detail !== false && e.detail?.focused !== false);
    window.addEventListener(EVENTS.CHAT_FOCUS, onChat);
    return () => window.removeEventListener(EVENTS.CHAT_FOCUS, onChat);
  }, []);

  // Hidden under any modal (palette, README sheet) at every width. flushSync so the dock is back in layout (display, so no
  // visibility transition can leave it unfocusable) before the modal returns focus to its opener, which may be a dock link.
  useEffect(() => {
    const onOpen = () => setModalDepth((d) => d + 1);
    const onClose = () => flushSync(() => setModalDepth((d) => Math.max(0, d - 1)));
    window.addEventListener(EVENTS.MODAL_OPEN, onOpen);
    window.addEventListener(EVENTS.MODAL_CLOSE, onClose);
    return () => {
      window.removeEventListener(EVENTS.MODAL_OPEN, onOpen);
      window.removeEventListener(EVENTS.MODAL_CLOSE, onClose);
    };
  }, []);

  const activeIndex = DOCK_SECTIONS.findIndex((s) => s.id === active);
  const hoverIndex = hover === activeIndex ? -1 : hover;

  const onLink = useCallback((e, id) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    scrollToSection(el);
    window.history.pushState(null, "", `#${id}`);
    window.dispatchEvent(new CustomEvent(JUMP_EVENT, { detail: { id } }));
    // A prevented anchor click would leave keyboard focus order where it was; the collapsed selection
    // restarts Tab from the section, like a native jump.
    document.getSelection()?.collapse(el, 0);
  }, []);

  const onPointer = (index) => (e) => setHover(e.pointerType === "mouse" ? index : -1);

  return (
    <div
      data-dock-wrap
      data-modal={modalDepth > 0 ? "true" : "false"}
      className="data-[modal=true]:hidden pointer-events-none fixed inset-x-0 bottom-[calc(var(--dock-offset)+env(safe-area-inset-bottom,0px))] z-dock flex justify-center px-2"
    >
      <nav
        data-dock
        data-hidden={chatFocused ? "true" : "false"}
        aria-label="Sections"
        className={cn(
          "pointer-events-auto box-border flex items-center rounded-3 border border-border bg-bg p-[3px] shadow-elev",
          "transition-[opacity,transform,visibility] duration-2 ease-out",
          "max-sm:data-[hidden=true]:invisible max-sm:data-[hidden=true]:translate-y-2 max-sm:data-[hidden=true]:opacity-0 max-sm:data-[hidden=true]:duration-1",
        )}
      >
        <div className="relative flex" onPointerLeave={() => setHover(-1)}>
          <FluidHoverHighlight count={COUNT} index={hoverIndex} reduced={reduced} className="rounded-2 bg-surface" />
          <FluidHoverHighlight
            count={COUNT}
            index={activeIndex}
            reduced={reduced}
            className="rounded-2 bg-surface-hover sm:hidden"
          />
          <FluidHoverHighlight count={COUNT} index={activeIndex} reduced={reduced} className="max-sm:hidden">
            <span className="absolute bottom-[3px] left-1/2 h-0.5 w-6 -translate-x-1/2 bg-accent" />
          </FluidHoverHighlight>
          {DOCK_SECTIONS.map((s, i) => {
            const Icon = ICONS[s.id];
            return (
              <a
                key={s.id}
                href={`#${s.id}`}
                aria-current={active === s.id ? "true" : undefined}
                onClick={(e) => onLink(e, s.id)}
                onPointerEnter={onPointer(i)}
                className={cn(
                  "relative flex h-11 w-11 min-w-0 shrink items-center justify-center rounded-2 text-small font-medium text-fg-muted sm:h-9 sm:w-24",
                  "transition-[color,transform] duration-1 ease-out active:scale-[0.97]",
                  "aria-[current=true]:text-accent sm:aria-[current=true]:text-fg",
                  "[@media(hover:hover)_and_(pointer:fine)]:hover:text-fg",
                )}
              >
                <Icon aria-hidden="true" size={20} className="sm:hidden" />
                <span className="sr-only sm:not-sr-only">{s.label}</span>
              </a>
            );
          })}
        </div>
        <span data-dock-divider aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border sm:mx-2" />
        <Tooltip label="Ask the assistant">
          <Button
            variant="icon"
            aria-label="Ask the assistant"
            className="size-11 sm:size-9"
            onClick={() => emit(document, EVENTS.ASSISTANT_OPEN, { source: "dock" })}
          >
            <MessageCircle aria-hidden="true" size={20} />
          </Button>
        </Tooltip>
        <Tooltip label="Theme">
          <Button
            variant="icon"
            aria-label="Toggle theme"
            className="size-11 sm:size-9"
            // The next theme comes from <html> at click time, not React state: a second click before the re-render must flip back.
            onClick={() => switchTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark")}
          >
            <Moon aria-hidden="true" size={20} className="dark:hidden" />
            <Sun aria-hidden="true" size={20} className="hidden dark:block" />
          </Button>
        </Tooltip>
      </nav>
    </div>
  );
}
