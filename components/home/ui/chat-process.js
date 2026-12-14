// Pieces of one assistant turn: the mark, the live step list while an answer is pending, the collapsed
// "Searched N passages" line above a finished answer, the reply body and the source chips. No state and no
// fetch (Chat.js owns both); server-safe. Reply text is only ever rendered as React text nodes from
// lib/chat-ui/markup (no HTML injection). Never imports components/ui/*.
import { Check, ChevronRight, Sparkles } from "lucide-react";
import { parseReply } from "@/lib/chat-ui/markup";
import { chipLabel, roleTag } from "@/lib/chat-ui/sources";
import { stepLabel } from "@/lib/chat-ui/progress";

export function AssistantMark() {
  return (
    <span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-fg-muted">
      <Sparkles size={16} />
    </span>
  );
}

// Compact pills, one line each, wrapping inline. The text is the title without its parenthetical, cut with an
// ellipsis at a max width; the full title is the title attribute and the accessible name (sr-only), the role
// tag is a short second word. Under the answer the same row has a "From:" lead.
export function SourceChips({ items, lead }) {
  return (
    <div data-chat-sources="" className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-caption text-fg-muted">
      {lead ? <span>{lead}</span> : null}
      <ul className="flex min-w-0 flex-wrap gap-1">
        {items.map((s) => {
          const tag = roleTag(s.role);
          return (
            <li key={s.title} title={s.title} className="inline-flex max-w-full items-center gap-1 rounded-1 border border-border px-2 py-1">
              <span className="sr-only">{s.title}</span>
              <span aria-hidden="true" className="min-w-0 truncate text-fg">
                {chipLabel(s.title)}
              </span>
              {tag ? (
                <span aria-hidden="true" className="shrink-0 text-fg-muted">
                  {tag}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// One row: a check for a finished step, a small arc spinner for the active one (a plain ring under reduced motion), the same text either way.
function Step({ step, live }) {
  const active = live && step.status === "active";
  return (
    <li className={`${live ? "chat-step " : ""}flex items-start gap-2 text-caption`}>
      <span aria-hidden="true" className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
        {active ? <span data-chat-spinner="" className="chat-spinner size-3.5 rounded-2" /> : <Check size={14} className="text-fg-muted" />}
      </span>
      <span className="flex min-w-0 flex-col gap-2">
        <span className={active ? "chat-active text-fg" : "text-fg-muted"}>{stepLabel(step)}</span>
        {step.items ? <SourceChips items={step.items} /> : null}
      </span>
    </li>
  );
}

// While the answer is pending. Rows are announced once each by the log's polite live region.
export function ProcessSteps({ progress }) {
  return (
    <div data-chat-status="" className="flex items-start gap-3 self-start">
      <AssistantMark />
      <ol aria-label="Progress" className="flex min-w-0 flex-col gap-2">
        {progress.steps.map((s) => (
          <Step key={s.key} step={s} live />
        ))}
      </ol>
    </div>
  );
}

// One quiet line above the answer; opens to the finished steps. aria-live off: the answer below is the
// one thing announced, not this line.
export function ProcessSummary({ process }) {
  return (
    <details data-chat-process="" aria-live="off" className="group">
      <summary className="flex min-h-6 w-fit cursor-pointer list-none items-center gap-1 text-caption text-fg-muted [&::-webkit-details-marker]:hidden [@media(pointer:coarse)]:min-h-11">
        <ChevronRight aria-hidden="true" size={14} className="shrink-0 motion-safe:transition-transform group-open:rotate-90" />
        {process.line}
      </summary>
      <ol className="mt-2 flex flex-col gap-2">
        {process.steps.map((s) => (
          <Step key={s.key} step={s} live={false} />
        ))}
      </ol>
    </details>
  );
}

const run = (r, i) => (r.bold ? <strong key={i} className="font-medium">{r.text}</strong> : r.text);

// "- " lines as a real list, **x** as bold, everything else plain text.
export function ReplyBody({ text }) {
  return parseReply(text).map((b, i) =>
    b.type === "ul" ? (
      <ul key={i} className="flex list-disc flex-col gap-1 pl-5 text-small text-fg marker:text-fg-muted [overflow-wrap:anywhere]">
        {b.items.map((item, j) => (
          <li key={j}>{item.map(run)}</li>
        ))}
      </ul>
    ) : (
      <p key={i} className="whitespace-pre-line text-small text-fg [overflow-wrap:anywhere]">
        {b.inline.map(run)}
      </p>
    ),
  );
}
