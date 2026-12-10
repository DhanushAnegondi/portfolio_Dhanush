// Suggested questions for the v3 chat panel. The defaults show before the first question; each names a
// project, employer or tool that kb/ holds (tests/chat-ui/suggestions.test.mjs reads kb/ to prove it).
// After a reply the panel shows what /api/chat returned instead, through normalizeSuggestions.
import { MAX_CHARS } from "../chat/widgetState.js";

export const DEFAULT_SUGGESTIONS = Object.freeze([
  "What does he work on for Liberty Mutual?",
  "Where has he used Python and SQL?",
  "What is the weatherwise project?",
  "What was his role at Cognizant?",
]);

const MAX_SHOWN = 3;

// Only non-empty strings within the send cap, trimmed and deduplicated; anything else is ignored.
export function normalizeSuggestions(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const s = item.trim();
    if (s && s.length <= MAX_CHARS && !out.includes(s)) out.push(s);
    if (out.length === MAX_SHOWN) break;
  }
  return out;
}
