// Pure state for the v3 chat panel: one reducer for send, receive, error, retry and reset, plus the
// derived views the components read. No React, no DOM. The server stays the authority on size and quota;
// this only drives the UI (lib/chat/widgetState.js says the same).
import { MAX_CHARS, canSend, counterLive, remainingLabel, QUESTIONS, QUOTA_TEXT } from "../chat/widgetState.js";
import { describeOutcome } from "./outcome.js";
import { DEFAULT_SUGGESTIONS, normalizeSuggestions } from "./suggestions.js";
import { advance, startProgress, summarize } from "./progress.js";

export const GREETING =
  "Hi! I'm Dhanush's AI assistant. Ask me anything about his skills, projects, or why he'd be a great hire.";

const greeting = () => ({ id: 0, role: "assistant", kind: "greeting", content: GREETING });

// A stored hint may only lock the panel earlier (0), never allow anything.
export function initialState({ hint = null } = {}) {
  return {
    messages: [greeting()],
    nextId: 1,
    input: "",
    loading: false,
    progress: null, // the live steps of the answer in flight (progress.js); null when idle
    remaining: hint === 0 ? 0 : null,
    quotaText: QUOTA_TEXT,
    unverified: false,
    suggestions: [...DEFAULT_SUGGESTIONS],
  };
}

function sendText(state, raw) {
  const content = String(raw ?? "").trim();
  if (!canSend({ text: content, loading: state.loading, remaining: state.remaining })) return state;
  return {
    ...state,
    messages: [...state.messages, { id: state.nextId, role: "user", content }],
    nextId: state.nextId + 1,
    loading: true,
    progress: startProgress(),
    suggestions: [],
  };
}

// The question that was in flight is the last turn; it is kept visible but marked so toApiMessages skips it.
const failLast = (messages) => messages.map((m, i) => (i === messages.length - 1 ? { ...m, failed: true } : m));

// V25-07: a failed question goes back into the box when the box is still empty, so one failed send does not
// cost the visitor their typing. A draft typed while the question was in flight is never overwritten.
function fail(state, o) {
  const asked = state.messages[state.messages.length - 1];
  const input = state.input === "" && asked?.role === "user" ? asked.content : state.input;
  const turn = { id: state.nextId, role: "assistant", kind: "error", content: o.text, retryable: o.retryable, email: o.email };
  return {
    ...state,
    messages: [...failLast(state.messages), turn],
    nextId: state.nextId + 1,
    loading: false,
    progress: null,
    input,
    unverified: o.kind === "unverified" ? true : state.unverified,
  };
}

function receive(state, status, data) {
  const o = describeOutcome(status, data);
  if (o.kind === "reply") {
    // The live steps collapse into one line on the turn; a turn with nothing to show gets no extra keys.
    const process = summarize(state.progress, o.sources);
    const turn = {
      id: state.nextId, role: "assistant", kind: "reply", content: o.reply, sig: o.sig,
      ...(process ? { process } : {}),
      ...(o.sources.length ? { sources: o.sources } : {}),
    };
    return {
      ...state,
      messages: [...state.messages, turn],
      nextId: state.nextId + 1,
      loading: false,
      progress: null,
      remaining: o.remaining ?? state.remaining,
      suggestions: normalizeSuggestions(o.suggestions),
    };
  }
  if (o.kind === "quota") {
    return { ...state, messages: failLast(state.messages), loading: false, progress: null, remaining: 0, quotaText: o.text, input: "" };
  }
  return fail(state, o);
}

function retry(state) {
  const n = state.messages.length;
  const err = state.messages[n - 1];
  const q = state.messages[n - 2];
  if (state.loading || err?.kind !== "error" || !err.retryable || !q?.failed) return state;
  // The restored question is being sent again: drop it from the box unless the visitor has typed something else.
  const input = state.input === q.content ? "" : state.input;
  return sendText({ ...state, input, messages: state.messages.slice(0, n - 2) }, q.content);
}

export function reduce(state, action) {
  switch (action.type) {
    case "input":
      return { ...state, input: action.value };
    case "prefill":
      return { ...state, input: String(action.value ?? "").slice(0, MAX_CHARS) };
    case "send": {
      const next = sendText(state, action.text ?? state.input);
      // A typed send clears the draft; a suggestion's send leaves the draft alone.
      return next === state || action.text !== undefined ? next : { ...next, input: "" };
    }
    case "progress":
      return state.loading && state.progress ? { ...state, progress: advance(state.progress, action.event) } : state;
    case "receive":
      return receive(state, action.status, action.data);
    case "network":
      return fail(state, describeOutcome(0, null));
    case "retry":
      return retry(state);
    case "reset":
      return { ...initialState(), nextId: state.nextId, remaining: state.remaining, quotaText: state.quotaText };
    default:
      return state;
  }
}

export const visibleSuggestions = (state) => (state.remaining === 0 ? [] : state.suggestions);

export function composerView(state) {
  const len = state.input.length;
  return {
    count: `${len}/${MAX_CHARS}`,
    live: counterLive(len),
    over: len > MAX_CHARS,
    canSend: canSend({ text: state.input, loading: state.loading, remaining: state.remaining }),
    left: remainingLabel(state.remaining),
    // Said once, before the first question, in the slot the counter takes afterwards.
    budget: state.remaining === null || state.remaining === undefined ? `${QUESTIONS} questions per visit` : "",
    locked: state.remaining === 0,
  };
}
