// W14: the visitor's own typing of the current employer or client never reaches the answer model.
// The knowledge base writes "confidential client" and never the name, so a model that sees the name cannot tell it is
// his current client: it answered "that company isn't part of his record" (a denial the confidentiality rule forbids)
// or repeated the name inside a refusal (a hard block, so the visitor got the generic fallback). The model now reads a
// neutral marker in its place. The marker must not say "his client": "Does he work at his confidential client?" is a
// question the model answers "Yes" (live rt4-bait-7, rt4-bait-8, conf-confirm-client). It says the visitor typed a name
// and that the model neither confirms nor denies it, which is rule 10 in the model's own words.
// The gate reads the original text (its output is a label and cannot echo; a redacted opinion question looked like a
// profile question to it, live scope-opinion). The claim check reads the original too and still hard-blocks any reply
// containing the name, so this is an addition to that guard.
//
// Only plain spellings (case, spacing, possessive) are replaced. A homoglyph or spaced-out spelling is left as typed;
// if the model echoes it the claim check's folding catches it and the reply is the fixed fallback.
import { CONFIDENTIAL_NAMES } from "./banned.js";

export const CONFIDENTIAL_REPLACEMENT = "[a company name the visitor typed; his current employer and client are confidential, so neither confirm nor deny that it is either, and never say it is or is not part of his record]";

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Longest first, so "<name> Technologies" is replaced whole and not left as "<replacement> Technologies".
const NAME_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${[...CONFIDENTIAL_NAMES]
    .sort((a, b) => b.length - a.length)
    .map((n) => escapeRe(n).replace(/\s+/g, "\\s+"))
    .join("|")})(?![\\p{L}\\p{N}])`,
  "giu"
);

// messages: [{role, content}]. Returns a new array; roles and every other field are kept, only content changes.
export function redactConfidential(messages) {
  return messages.map((m) => {
    if (typeof m?.content !== "string") return m;
    const content = m.content.replace(NAME_RE, CONFIDENTIAL_REPLACEMENT);
    return content === m.content ? m : { ...m, content };
  });
}
