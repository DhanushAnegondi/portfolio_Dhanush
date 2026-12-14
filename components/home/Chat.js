"use client";

// The v3 chat panel (DESIGN.md "Chat panel (visual shell only)"). A non-modal dialog opened by
// EVENTS.ASSISTANT_OPEN (dock, hero, project cards, palette); there is no launcher of its own. Opening
// pre-fills the input (project card question, palette text) but never sends: a send costs one of the
// visitor's 5 questions. Focus goes to the input on open and back to the opener on close; Escape closes;
// nothing is trapped or inert. Input focus emits EVENTS.CHAT_FOCUS so the dock hides on phones. Logic
// lives in lib/chat-ui (reducer, request) over lib/chat (payload, widget state), and /api/chat is called
// only from a send, never on mount. Never imports components/ui/*.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChatHeader, Composer, ConversationLog, QuotaNotice } from "@/components/home/ui/ai-conversation";
import { composerView, initialState, reduce, visibleSuggestions } from "@/lib/chat-ui/state";
import { openerToInput } from "@/lib/chat-ui/opener";
import { createPacer } from "@/lib/chat-ui/pace";
import { scrollPlan } from "@/lib/chat-ui/scroll";
import { postChat } from "@/lib/chat-ui/request";
import { loadHint, storeHint } from "@/lib/chat/widgetState";
import { toMs } from "@/lib/motion/duration";
import { EVENTS, emit } from "@/lib/nav/events";

// Mobile: a bottom sheet, 85dvh, top corners 16. From 640px: a side panel 27.5rem (440px) wide, 16px from the
// right, its bottom above the dock (dock height + offset + 16), height min(720px, 85dvh, 100dvh - 32px - that
// clearance).
// Opens by opacity plus transform (the transform only under motion-safe); --dur-3 in, --dur-2 out.
const PANEL =
  "fixed inset-x-0 bottom-0 z-chat flex h-[85dvh] flex-col overflow-hidden rounded-t-4 border border-border bg-bg shadow-elev outline-none transition-opacity-transform ease-out " +
  "sm:inset-x-auto sm:bottom-[calc(var(--dock-offset)+var(--dock-h)+16px+env(safe-area-inset-bottom,0px))] sm:right-4 sm:h-[min(720px,85dvh,calc(100dvh-32px-var(--dock-offset)-var(--dock-h)-16px))] sm:w-[27.5rem] sm:origin-bottom-right sm:rounded-4";
const SHOWN = "opacity-100 duration-3";
const HIDDEN =
  "pointer-events-none opacity-0 duration-2 motion-safe:translate-y-full motion-safe:sm:translate-y-0 motion-safe:sm:scale-[0.98]";

const exitMs = () => toMs(getComputedStyle(document.documentElement).getPropertyValue("--dur-2"), 200);

// `initialOpen` exists for the dev probe (tests/ui/V22.checks.json), not for pages.
export default function Chat({ projects = [], initialOpen = false }) {
  const uid = useId().replace(/:/g, "");
  const [state, setState] = useState(() => initialState({ hint: loadHint() }));
  // closed -> enter (mounted at the hidden pose) -> open -> exit (fading out) -> closed
  const [phase, setPhase] = useState("closed");
  const stateRef = useRef(state);
  const openRef = useRef(false);
  const openerRef = useRef(null);
  const focusedRef = useRef(false);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const logRef = useRef(null);
  const pacerRef = useRef(null);

  const apply = useCallback((action) => {
    const next = reduce(stateRef.current, action);
    stateRef.current = next;
    setState(next);
    return next;
  }, []);

  const emitFocus = useCallback((focused) => {
    if (focusedRef.current === focused) return;
    focusedRef.current = focused;
    emit(document, EVENTS.CHAT_FOCUS, { focused });
  }, []);

  const focusInput = useCallback(() => {
    (inputRef.current || panelRef.current)?.focus({ preventScroll: true });
  }, []);

  const close = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    setPhase("exit");
    // openerRef stays set until the panel has unmounted, so a reopen during the fade keeps this opener.
    const el = openerRef.current;
    // Un-hide the dock first: on phones it is visibility:hidden while the input has focus, and a hidden
    // element cannot take focus. Try now (openers that are always visible), then once per frame until the
    // dock's state update has painted.
    emitFocus(false);
    if (!el || typeof el.focus !== "function") return;
    let tries = 0;
    const restore = () => {
      if (!el.isConnected) return;
      // V25-08: stop when the chat was opened again, or when focus is somewhere other than the closing panel
      // (or nowhere, body): the visitor moved on, and the opener must not pull it back.
      if (openRef.current) return;
      const a = document.activeElement;
      if (a !== document.body && !panelRef.current?.contains(a)) return;
      el.focus({ preventScroll: true });
      if (document.activeElement !== el && ++tries < 10) requestAnimationFrame(restore);
    };
    restore();
  }, [emitFocus]);

  // The send flow: the reducer adds the turn (or ignores the send), then one request, then the result. Stream
  // events (reading, searching, sources, writing, checking) reach the panel through a pacer that holds each
  // step on screen for 350 ms; it delays display only. The answer waits for the last step's hold.
  const run = useCallback(
    async (action) => {
      const before = stateRef.current;
      const sent = apply(action);
      if (sent === before) return;
      const pacer = createPacer({ deliver: (event) => apply({ type: "progress", event }) });
      pacerRef.current = pacer;
      const { status, data } = await postChat(sent.messages, undefined, pacer.push);
      // A refusal or failure has no steps to finish: show it at once.
      if (status === 200) await pacer.idle();
      else pacer.cancel();
      const done = apply(status === 0 ? { type: "network" } : { type: "receive", status, data });
      if (done.remaining !== null) storeHint(done.remaining);
    },
    [apply],
  );

  const openPanel = useCallback(() => {
    if (openRef.current) {
      focusInput();
      return;
    }
    openRef.current = true;
    // Keep the earlier opener when focus is still inside the closing panel (or nowhere): that element is about
    // to unmount and must not become the restore target.
    const a = document.activeElement;
    if (!openerRef.current || !(a === document.body || panelRef.current?.contains(a))) openerRef.current = a;
    setPhase((p) => (p === "exit" ? "open" : "enter"));
    if (panelRef.current) {
      // reopened while still fading out: the input may already hold focus, so no focus event will follow
      focusInput();
      if (document.activeElement === inputRef.current) emitFocus(true);
    }
  }, [focusInput, emitFocus]);

  useEffect(() => {
    const onOpen = (e) => {
      const text = openerToInput(e.detail, projects);
      if (text) apply({ type: "prefill", value: text });
      openPanel();
    };
    window.addEventListener(EVENTS.ASSISTANT_OPEN, onOpen);
    return () => window.removeEventListener(EVENTS.ASSISTANT_OPEN, onOpen);
  }, [projects, apply, openPanel]);

  useEffect(() => {
    if (!initialOpen) return undefined;
    const id = requestAnimationFrame(openPanel);
    return () => cancelAnimationFrame(id);
  }, [initialOpen, openPanel]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && openRef.current && !e.defaultPrevented) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    if (phase === "enter") {
      // The first paint is the hidden pose; the forced flush makes the next frame's change a transition.
      panelRef.current?.getBoundingClientRect();
      focusInput();
      const id = requestAnimationFrame(() => setPhase("open"));
      return () => cancelAnimationFrame(id);
    }
    if (phase === "exit") {
      const t = setTimeout(() => {
        openerRef.current = null;
        setPhase("closed");
      }, exitMs());
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase, focusInput]);

  useEffect(() => () => emitFocus(false), [emitFocus]);
  useEffect(() => () => pacerRef.current?.cancel(), []);

  // Follow the bottom while steps stream; when the reply lands, show the top of that turn instead.
  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const last = state.messages.at(-1);
    const turns = el.querySelectorAll("[data-turn]");
    const turn = turns[turns.length - 1];
    const base = el.getBoundingClientRect().top - el.scrollTop;
    const offsetTop = turn ? turn.getBoundingClientRect().top - base : 0;
    const prev = turns[turns.length - 2];
    const questionTop = prev && prev.dataset.turn === "user" ? prev.getBoundingClientRect().top - base : undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const plan = scrollPlan({ loading: state.loading, lastRole: last?.role ?? null, offsetTop, reduced, questionTop, viewport: el.clientHeight });
    if (plan.mode === "turn") el.scrollTo({ top: plan.top, behavior: plan.smooth ? "smooth" : "auto" });
    else el.scrollTop = el.scrollHeight;
  }, [state.messages, state.loading, state.progress, phase]);

  if (phase === "closed") return null;

  const view = composerView(state);
  const visible = phase === "open";
  const titleId = `${uid}-title`;
  const body = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      data-chat=""
      data-state={visible ? "open" : phase}
      className={`${PANEL} ${visible ? SHOWN : HIDDEN}`}
    >
      <ChatHeader titleId={titleId} onClose={close} />
      <ConversationLog
        logRef={logRef}
        messages={state.messages}
        loading={state.loading}
        progress={state.progress}
        suggestions={visibleSuggestions(state)}
        onSuggest={(text) => run({ type: "send", text })}
        onRetry={() => run({ type: "retry" })}
      />
      {view.locked ? (
        <QuotaNotice text={state.quotaText} />
      ) : (
        <Composer
          inputRef={inputRef}
          inputId={`${uid}-input`}
          countId={`${uid}-count`}
          value={state.input}
          view={view}
          unverified={state.unverified}
          onChange={(value) => apply({ type: "input", value })}
          onSubmit={(e) => {
            e.preventDefault();
            run({ type: "send" });
          }}
          onFocus={() => emitFocus(true)}
          onBlur={() => emitFocus(false)}
          onNewConversation={() => {
            apply({ type: "reset" });
            focusInput();
          }}
        />
      )}
    </div>
  );
  return createPortal(body, document.body);
}
