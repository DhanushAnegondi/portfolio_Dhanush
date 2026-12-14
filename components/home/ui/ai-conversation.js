// Presentational pieces of the v3 chat panel (DESIGN.md "Chat panel (visual shell only)"): header, log,
// turns, the live step list, suggestions, composer and the quota notice. No state, no fetch; Chat.js owns
// both. Server-safe (no hooks). Never imports components/ui/*.
import { Send, X } from "lucide-react";
import { Button } from "@/components/home/ui/button";
import { AssistantMark, ProcessSteps, ProcessSummary, ReplyBody, SourceChips } from "@/components/home/ui/chat-process";
import { USER_BUBBLE } from "@/lib/chat-ui/look";
import { EMAIL, MAX_CHARS } from "@/lib/chat/widgetState";

// The one place the email address becomes a link: the server's busy and quota texts already contain it.
function WithEmailLink({ text }) {
  const at = text.indexOf(EMAIL);
  if (at === -1) return text;
  return (
    <>
      {text.slice(0, at)}
      <a className="link" href={`mailto:${EMAIL}`}>
        {EMAIL}
      </a>
      {text.slice(at + EMAIL.length)}
    </>
  );
}

export function ChatHeader({ titleId, onClose }) {
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-border py-2 pl-4 pr-2">
      <h3 id={titleId} className="text-h3 text-fg">
        Ask about Dhanush
      </h3>
      <Button variant="icon" aria-label="Close chat" onClick={onClose}>
        <X aria-hidden="true" size={20} />
      </Button>
    </div>
  );
}

export function Turn({ message, isLast, onRetry }) {
  if (message.role === "user") {
    return (
      <p data-turn="user" className={`max-w-[85%] self-end whitespace-pre-wrap rounded-3 px-4 py-3 text-small [overflow-wrap:anywhere] ${USER_BUBBLE.classes}`}>
        {message.content}
      </p>
    );
  }
  if (message.kind === "error") {
    return (
      <div data-turn="error" className="flex flex-col items-start gap-2 self-start">
        <p className="text-small text-bad [overflow-wrap:anywhere]">
          <WithEmailLink text={message.content} />
        </p>
        {isLast && message.retryable ? (
          <Button variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <div data-turn="assistant" className="flex max-w-full items-start gap-3 self-start">
      <AssistantMark />
      <div className="flex min-w-0 flex-col gap-2">
        {message.process ? <ProcessSummary process={message.process} /> : null}
        <ReplyBody text={message.content} />
        {message.sources?.length ? <SourceChips items={message.sources} lead="From:" /> : null}
      </div>
    </div>
  );
}

// The thread. data-lenis-prevent keeps wheel and touch scrolling inside it while Lenis runs on the page.
export function ConversationLog({ logRef, messages, loading, progress, suggestions, onSuggest, onRetry }) {
  return (
    <div
      ref={logRef}
      role="log"
      aria-live="polite"
      aria-label="Conversation"
      tabIndex={0}
      data-lenis-prevent=""
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4"
    >
      {messages.map((m, i) => (
        <Turn key={m.id} message={m} isLast={i === messages.length - 1} onRetry={onRetry} />
      ))}
      {loading && progress ? <ProcessSteps progress={progress} /> : null}
      {!loading && suggestions.length ? (
        <div data-chat-suggestions="" className="flex flex-col items-start gap-2">
          {suggestions.map((s) => (
            <Button key={s} variant="secondary" onClick={() => onSuggest(s)} className="h-auto min-h-10 whitespace-normal py-2 text-left">
              {s}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function QuotaNotice({ text }) {
  return (
    <p role="status" data-chat-quota="" className="shrink-0 border-t border-border p-4 text-small text-fg">
      <WithEmailLink text={text} />
    </p>
  );
}

// Label above, a 44px input (--bg, --border-strong, --r-2), send as an ink fill inset 4px at --r-1. The
// input is 16px so phones do not zoom on focus.
export function Composer({ inputRef, inputId, countId, value, view, unverified, onChange, onSubmit, onFocus, onBlur, onNewConversation }) {
  return (
    <form onSubmit={onSubmit} className="flex shrink-0 flex-col gap-2 border-t border-border p-4">
      {unverified ? (
        <Button variant="secondary" className="self-start" onClick={onNewConversation}>
          Start a new conversation
        </Button>
      ) : null}
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="text-caption font-medium text-fg-muted">
          Your question
        </label>
        <span id={countId} data-chat-count="" aria-live={view.live ? "polite" : "off"} className={view.over ? "text-caption text-bad" : "text-caption text-fg-muted"}>
          {view.count}
        </span>
      </div>
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          value={value}
          maxLength={MAX_CHARS}
          autoComplete="off"
          aria-describedby={countId}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          className="h-11 w-full rounded-2 border border-border-strong bg-bg pl-3 pr-12 text-body text-fg transition-[border-color] duration-1 ease-out"
        />
        <Button
          type="submit"
          aria-label="Send question"
          disabled={!view.canSend}
          className="absolute right-1 top-1 size-9 rounded-[var(--r-1)] p-0 [@media(pointer:coarse)]:h-9"
        >
          <Send aria-hidden="true" size={16} />
        </Button>
      </div>
      {view.left || view.budget ? (
        <p {...(view.left ? { "data-chat-left": "" } : { "data-chat-budget": "" })} className="text-caption text-fg-muted">
          {view.left || view.budget}
        </p>
      ) : null}
    </form>
  );
}
