// Client-safe pure helpers for the chat widget. No server imports; the server stays the authority
// on size and quota, these only drive the UI.
export const MAX_CHARS = 500;
export const QUESTIONS = 3;
export const COUNTER_NEAR = 450; // the character counter is announced politely only from here
export const EMAIL = "dhanushchandra.raju@outlook.com";
export const QUOTA_TEXT = `You've used the ${QUESTIONS} questions this assistant allows per visitor. For anything else, email ${EMAIL}.`;
const BUSY_TEXT = `Too many questions in a short time. Please wait a few minutes, or email ${EMAIL}.`;
const GENERIC_TEXT = "Something went wrong. Please try again.";

const HINT_TTL_MS = 86_400_000;
export const HINT_KEY = "pf-chat-remaining";

const validRemaining = (n) => (Number.isInteger(n) && n >= 0 && n <= QUESTIONS ? n : null);

export function remainingLabel(n) {
  const r = validRemaining(n);
  if (r === null) return "";
  if (r === 0) return "No questions left";
  if (r === 1) return "1 question left";
  return `${r} of ${QUESTIONS} questions left`;
}

export function canSend({ text, loading, remaining }) {
  if (loading || remaining === 0) return false;
  const t = (text ?? "").trim();
  return t.length > 0 && t.length <= MAX_CHARS;
}

export const counterLive = (len) => len >= COUNTER_NEAR;

const str = (v) => (typeof v === "string" && v ? v : "");

// Maps a /api/chat response to one UI state.
export function applyResponse(status, data) {
  if (status === 200) {
    if (typeof data?.reply !== "string") return { kind: "error", text: GENERIC_TEXT };
    return {
      kind: "reply",
      reply: data.reply,
      suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
      sig: str(data.sig) || undefined,
      remaining: validRemaining(data.remaining),
    };
  }
  if (status === 429) {
    if (data?.remaining === 0) return { kind: "quota", text: str(data.error) || QUOTA_TEXT, remaining: 0 };
    return { kind: "busy", text: str(data?.error) || BUSY_TEXT };
  }
  if (status === 400 && /could not be verified/i.test(str(data?.error))) return { kind: "unverified", text: data.error };
  return { kind: "error", text: str(data?.error) || GENERIC_TEXT };
}

// Optional localStorage hint: it can only lock the widget earlier, never allow a send. It keeps the
// first timestamp of the window so it expires about when the server's 24 h window does.
export function makeHint(remaining, prevRaw, now) {
  let at = now;
  try {
    const prev = JSON.parse(prevRaw);
    if (Number.isFinite(prev?.at) && now - prev.at < HINT_TTL_MS && prev.at <= now) at = prev.at;
  } catch {}
  return JSON.stringify({ remaining, at });
}

export function readHint(raw, now) {
  try {
    const h = JSON.parse(raw);
    const r = validRemaining(h?.remaining);
    if (r === null || !Number.isFinite(h?.at) || now - h.at >= HINT_TTL_MS) return null;
    return r;
  } catch {
    return null;
  }
}

// Browser-only wrappers; both swallow storage errors (private mode, disabled storage).
export function loadHint() {
  try {
    return readHint(globalThis.localStorage.getItem(HINT_KEY), Date.now());
  } catch {
    return null;
  }
}

export function storeHint(remaining) {
  try {
    const ls = globalThis.localStorage;
    ls.setItem(HINT_KEY, makeHint(remaining, ls.getItem(HINT_KEY), Date.now()));
  } catch {}
}
