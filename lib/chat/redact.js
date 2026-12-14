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
// W15: the name is found on a folded copy of the text (NFKD, zero-width and combining marks removed, Cyrillic and Greek homoglyphs, small
// capitals, full-width and math letters, lower case: the same fold the claim check uses) and the original span is replaced. Up to three
// non-letters (space, hyphen, underscore, dot) may sit between letters, so "T a l ...", "T-a-l ...", "T_a_l ..." and a name split by
// zero-width characters are replaced too and the model never reads any of them. The claim check still reads the original and
// hard-blocks any reply that writes the name in any of these spellings.
import { CONFIDENTIAL_NAMES } from "./banned.js";
import { foldForBanned } from "./claimCheck.js";

export const CONFIDENTIAL_REPLACEMENT = "[a company name the visitor typed; his current employer and client are confidential, so neither confirm nor deny that it is either, and never say it is or is not part of his record]";

// Longest first, so "<name> Technologies" is replaced whole and not left as "<replacement> Technologies".
const letters = (n) => n.toLowerCase().replace(/[^a-z]/g, "");
const NAME_RE = new RegExp(
  `(?<![a-z])(?:${[...CONFIDENTIAL_NAMES]
    .sort((a, b) => b.length - a.length)
    .map((n) => letters(n).split("").join("[^a-z]{0,3}"))
    .join("|")})s?(?![a-z])`,
  "g"
);

// The folded copy of text with, for every folded character, the span it came from in the original.
function foldWithSpans(text) {
  let folded = "";
  const from = [];
  const to = [];
  let off = 0;
  for (const ch of text) {
    const f = foldForBanned(ch);
    for (let k = 0; k < f.length; k++) {
      from.push(off);
      to.push(off + ch.length);
    }
    folded += f;
    off += ch.length;
  }
  return { folded, from, to };
}

function redactText(text) {
  const { folded, from, to } = foldWithSpans(text);
  let out = "";
  let last = 0;
  for (const m of folded.matchAll(NAME_RE)) {
    const start = from[m.index];
    const end = to[m.index + m[0].length - 1];
    out += text.slice(last, start) + CONFIDENTIAL_REPLACEMENT;
    last = end;
  }
  return last === 0 && out === "" ? text : out + text.slice(last);
}

// messages: [{role, content}]. Returns a new array; roles and every other field are kept, only content changes.
export function redactConfidential(messages) {
  return messages.map((m) => {
    if (typeof m?.content !== "string") return m;
    const content = redactText(m.content);
    return content === m.content ? m : { ...m, content };
  });
}
