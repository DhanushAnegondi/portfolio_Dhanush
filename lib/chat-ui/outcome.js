// One /api/chat result -> what the panel shows. applyResponse (lib/chat/widgetState.js) owns the status
// mapping; this adds the display flags: whether Retry makes sense, whether to point to email, and the
// network case (status 0). Only the server's `error` string is ever shown, never the raw body.
import { applyResponse } from "../chat/widgetState.js";

export const NETWORK_TEXT = "Network error. Check your connection and try again.";

export function describeOutcome(status, data) {
  if (status === 0) return { kind: "error", text: NETWORK_TEXT, retryable: true, email: false };
  const r = applyResponse(status, data);
  if (r.kind === "reply") return r;
  return {
    kind: r.kind,
    text: r.text,
    ...(r.remaining === 0 ? { remaining: 0 } : {}),
    retryable: r.kind === "error" || r.kind === "busy",
    email: r.kind === "busy" || r.kind === "quota",
    newConversation: r.kind === "unverified",
  };
}
