"use client";

import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toApiMessages } from "@/lib/chat/payload";
import {
  MAX_CHARS, EMAIL, QUOTA_TEXT, remainingLabel, canSend, counterLive, applyResponse, loadHint, storeHint,
} from "@/lib/chat/widgetState";
import { ASSISTANT_EVENT } from "@/components/site/labels";

const SUGGESTIONS = [
  "Why should we hire Dhanush?",
  "What are his strongest skills?",
  "Tell me about his projects.",
  "Is he a fit for a Data Engineering role?",
];

const GREETING =
  "Hi! I'm Dhanush's AI assistant. Ask me anything about his skills, projects, or why he'd be a great hire.";

// A non-modal dialog: the page stays usable behind it. The launcher is the page's one way in;
// the terminal's `ask` and a project card's Ask button open it through ASSISTANT_EVENT. Focus
// goes to the input on open and back to whatever opened the panel on close.
export default function ChatWidget({ launcher = true }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([{ id: 0, role: "assistant", content: GREETING }]);
  // Questions left, from the server's last answer (null until known). The server is the authority; a
  // stored hint may only lock the widget earlier, never allow a send.
  const [remaining, setRemaining] = useState(null);
  const [quotaText, setQuotaText] = useState(QUOTA_TEXT);
  const [unverified, setUnverified] = useState(false);
  const scrollRef = useRef(null);
  const sendRef = useRef(null);
  const inputRef = useRef(null);
  const launcherRef = useRef(null);
  const openerRef = useRef(null);
  const nextId = useRef(1);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
  }, [messages, loading]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (loadHint() === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the stored lock hint on mount
      setRemaining(0);
    }
  }, []);

  function updateRemaining(n) {
    setRemaining(n);
    if (n === null) return;
    storeHint(n);
  }

  function newConversation() {
    setMessages([{ id: nextId.current++, role: "assistant", content: GREETING }]);
    setUnverified(false);
    setInput("");
    inputRef.current?.focus();
  }

  // While a row of buttons marked data-avoid-launcher (a project card's GitHub / README / Ask bar) sits
  // behind the closed launcher, lift the launcher just above that row, as a floating button does for a
  // snackbar; it settles back once the row moves on. Measured against the launcher's resting box, so the
  // lift itself never feeds back into the check.
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!launcher || open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets lift when launcher hidden or panel open; restructuring would change behaviour
      setLift(0);
      return undefined;
    }
    // Checked straight from the scroll event: five rows' boxes per scroll is cheap, and it needs no frame loop.
    const check = () => {
      const btn = launcherRef.current;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const shift = new DOMMatrixReadOnly(getComputedStyle(btn).transform).m42; // current translateY
      const rest = { top: r.top - shift, bottom: r.bottom - shift, left: r.left, right: r.right };
      let next = 0;
      for (const row of document.querySelectorAll("[data-avoid-launcher]")) {
        const b = row.getBoundingClientRect();
        const overlaps = b.right > rest.left && b.left < rest.right && b.bottom > rest.top && b.top < rest.bottom;
        if (overlaps) next = Math.max(next, rest.bottom - b.top + 8);
      }
      setLift((l) => (Math.abs(l - next) < 1 ? l : next));
    };
    // Cards keep moving for a moment after a scroll stops (their reveal animation, a jump to an anchor), with
    // no further event. So each event also re-checks a few times over the next second.
    let timer = 0;
    const onEvent = () => {
      check();
      clearInterval(timer);
      let n = 0;
      timer = setInterval(() => {
        check();
        if (++n >= 10) clearInterval(timer);
      }, 100);
    };
    onEvent();
    window.addEventListener("scroll", onEvent, { passive: true });
    window.addEventListener("resize", onEvent);
    window.addEventListener("load", onEvent);
    return () => {
      clearInterval(timer);
      window.removeEventListener("scroll", onEvent);
      window.removeEventListener("resize", onEvent);
      window.removeEventListener("load", onEvent);
    };
  }, [launcher, open]);

  function closePanel() {
    setOpen(false);
    const el = openerRef.current;
    (el && el.isConnected ? el : launcherRef.current)?.focus();
    openerRef.current = null;
  }

  // Other components (the terminal, project cards) open the widget, optionally with a question.
  useEffect(() => {
    const handler = (e) => {
      if (!openerRef.current) openerRef.current = document.activeElement;
      setOpen(true);
      const q = e.detail?.question;
      if (q) sendRef.current?.(q);
    };
    window.addEventListener(ASSISTANT_EVENT, handler);
    return () => window.removeEventListener(ASSISTANT_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && closePanel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send(text) {
    const content = (text ?? input).trim();
    if (!canSend({ text: content, loading, remaining })) return;

    const question = { id: nextId.current++, role: "user", content };
    const next = [...messages, question];
    setMessages(next);
    setInput("");
    setLoading(true);
    inputRef.current?.focus();

    const fail = (message) => {
      // Keep the question visible but out of the next request, and give the text back to retry.
      setMessages([
        ...next.map((m) => (m === question ? { ...m, failed: true } : m)),
        { id: nextId.current++, role: "assistant", kind: "error", content: message },
      ]);
      setInput((cur) => cur || content);
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: toApiMessages(next) }),
      });
      const data = await res.json().catch(() => null);
      const r = applyResponse(res.status, data);
      if (r.kind === "reply") {
        setMessages([...next, { id: nextId.current++, role: "assistant", content: r.reply, sig: r.sig }]);
        updateRemaining(r.remaining);
      } else if (r.kind === "quota") {
        // Quota is spent: keep the question visible but out of any request, and lock the input.
        setMessages(next.map((m) => (m === question ? { ...m, failed: true } : m)));
        setQuotaText(r.text);
        updateRemaining(0);
        setInput("");
      } else {
        if (r.kind === "unverified") setUnverified(true);
        fail(r.text);
      }
    } catch {
      fail("Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  // eslint-disable-next-line react-hooks/refs -- latest-value ref (sendRef) synced during render so effects see current send
  sendRef.current = send;

  const edgeBottom = "max(1.5rem,env(safe-area-inset-bottom))";
  const edgeRight = "max(1rem,env(safe-area-inset-right))";
  const edgeLeft = "max(1rem,env(safe-area-inset-left))";
  const asked = messages.some((m) => m.role === "user");
  const locked = remaining === 0;
  const left = remainingLabel(remaining);

  return (
    <>
      {open && (
        <div
          id="assistant-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="assistant-title"
          style={{
            bottom: `calc(${edgeBottom} + 4rem)`,
            right: edgeRight,
            width: `min(380px, calc(100vw - ${edgeLeft} - ${edgeRight}))`,
            maxHeight: "min(560px, calc(100svh - 8rem - env(safe-area-inset-top)))",
          }}
          className="fixed z-modal flex h-[560px] flex-col overflow-hidden rounded-card border border-[color-mix(in_oklab,var(--color-deep)_45%,var(--color-rule))] bg-[color-mix(in_oklab,var(--color-deep)_14%,var(--color-paper-2))]"
        >
          <div className="flex items-center gap-2 border-b border-rule pl-4 pr-1.5">
            <h2 id="assistant-title" className="m-0 text-base font-medium leading-normal text-ink">
              Ask about Dhanush
            </h2>
            <Button type="button" variant="ghost" size="icon" aria-label="Close chat" className="ml-auto" onClick={closePanel}>
              <X aria-hidden="true" />
            </Button>
          </div>

          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-label="Conversation"
            className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-4"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={cn(
                  "max-w-[88%] whitespace-pre-wrap rounded-card px-3.5 py-2.5 leading-relaxed [overflow-wrap:anywhere]",
                  m.kind === "error"
                    ? "self-start border border-bad bg-bad-soft text-sm text-ink"
                    : m.role === "user"
                      ? "self-end border border-rule-2 bg-signal-soft text-ink"
                      : "self-start text-ink-2"
                )}
              >
                {m.content}
              </div>
            ))}

            {loading && (
              <div className="self-start px-3.5 py-2.5 text-sm font-medium text-muted-foreground motion-safe:animate-pulse">
                Answering
              </div>
            )}

            {!asked && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    variant="outline"
                    onClick={() => send(s)}
                    className="h-auto min-h-9 whitespace-normal rounded-chip px-2.5 py-1 text-left text-sm"
                  >
                    {s}
                  </Button>
                ))}
              </div>
            )}
          </div>

          {locked ? (
            <div role="status" className="flex flex-col gap-2 border-t border-rule p-3 text-sm text-ink">
              <p className="m-0">{quotaText}</p>
              <a href={`mailto:${EMAIL}`} className="font-medium underline underline-offset-2">
                {EMAIL}
              </a>
            </div>
          ) : (
            <form
              className="flex flex-col gap-1.5 border-t border-rule p-3"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              {unverified && (
                <Button type="button" variant="outline" className="self-start text-sm" onClick={newConversation}>
                  Start a new conversation
                </Button>
              )}
              <div className="flex items-center gap-2">
                <Input
                  ref={inputRef}
                  value={input}
                  aria-label="Your question"
                  aria-describedby="assistant-count"
                  placeholder="Type a question"
                  maxLength={MAX_CHARS}
                  className="border-muted-foreground hover:border-ink-2"
                  autoComplete="off"
                  onChange={(e) => setInput(e.target.value)}
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="icon"
                  aria-label="Send question"
                  aria-busy={loading}
                  disabled={loading || !canSend({ text: input, loading, remaining })}
                >
                  <Send aria-hidden="true" />
                </Button>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{left}</span>
                <span id="assistant-count" aria-live={counterLive(input.length) ? "polite" : "off"}>
                  {input.length}/{MAX_CHARS}
                </span>
              </div>
            </form>
          )}
        </div>
      )}

      {/* The floating launcher: accent blue, fixed at the bottom-right edge, safe-area aware. Icon only
          under 40rem, icon and label above; 44px either way. */}
      {launcher && (
        <Button
          ref={launcherRef}
          type="button"
          onClick={() => {
            if (open) return closePanel();
            openerRef.current = launcherRef.current;
            setOpen(true);
          }}
          size="lg"
          aria-expanded={open}
          aria-controls="assistant-panel"
          style={{ bottom: edgeBottom, right: edgeRight, transform: lift ? `translateY(-${Math.round(lift)}px)` : undefined }}
          className="fixed z-modal min-w-11 px-3 motion-safe:[transition-property:color,background-color,border-color,transform] motion-safe:duration-200 [@media(min-width:40rem)]:px-5 [&_svg]:size-5"
        >
          {open ? <X aria-hidden="true" /> : <MessageCircle aria-hidden="true" />}
          <span className="sr-only [@media(min-width:40rem)]:not-sr-only">{open ? "Close" : "Ask my AI"}</span>
        </Button>
      )}
    </>
  );
}
