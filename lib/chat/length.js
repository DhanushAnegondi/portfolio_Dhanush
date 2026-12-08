// The owner's length rule (T4g), enforced in code: a reply is at most 5 lines, 5 sentences, 90 words and 700
// characters, with no token longer than 60 characters. A "line" is a non-empty line, so a bullet is a line and
// a heading is a line. Pure functions, no model call. answer() runs lengthViolation after the claim check,
// clampToFive on a rewrite that is still too long, and the route runs enforceCap last so nothing over the cap
// can leave it. The cap does not depend on max_tokens.
import { MAX_LINES, MAX_SENTENCES, MAX_WORDS, MAX_CHARS, MAX_TOKEN_CHARS, MAX_TERMINATORS, MAX_SEMICOLONS } from "./config.js";
import { SAFE_FALLBACK } from "./prompt.js";

const MARKER = /^\s*(?:[-*•–—]|\d{1,2}[.)])\s+/;
// A period after one of these is not a sentence end: "e.g. Kafka", "Acme Inc. runs", "Dr. Lee".
const ABBREVIATIONS = new Set(["e.g", "i.e", "vs", "approx", "inc", "ltd", "corp", "co", "mr", "mrs", "ms", "dr", "st", "jr", "sr", "prof", "fig", "est", "dept"]);
const DOTTED_INITIALS = /^(?:[A-Za-z]\.)+[A-Za-z]\.?$/; // "U.S.A", "M.S."
const DOTTED_LEFT = /^(?:[A-Za-z]\.)+[A-Za-z]$/; // "U.S", "e.g"
const LONE_CAPITAL = /^[A-Z]$/;
// Words that usually start a sentence. "plan B. Then Y." is two sentences; "A. Kumar" and "J. Smith" are a name.
const SENTENCE_STARTS = new Set(["The", "Then", "He", "His", "Him", "She", "Her", "It", "Its", "This", "That", "These", "Those", "They", "Their", "We", "I", "In", "At", "On", "And", "But", "So", "As", "A", "An", "For", "With", "Also", "Now", "There", "When", "While", "After", "Before", "Plan"]);

// Normalize once, before anything is counted, so no invisible or exotic character can hide a boundary:
// fullwidth terminators become ". ", "! ", "? "; NEL, LS, PS, VT, FF and a lone CR become newlines; every other
// control character, format character (zero-width space and joiners, word joiner, BOM, soft hyphen, direction
// marks) and Unicode space becomes a plain space. Hangul fillers U+3164 / U+115F and the blank braille cell
// U+2800 are letters or symbols to Unicode but render blank, so they count as spaces too (T4g review cycle 3).
export function normalizeText(text) {
  return String(text ?? "")
    .replace(/[\u3002\uff0e\uff61]/g, ". ")
    .replace(/\uff01/g, "! ")
    .replace(/\uff1f/g, "? ")
    .replace(/\r\n/g, "\n")
    .replace(/[\p{Zl}\p{Zp}\u0085\v\f\r]/gu, "\n")
    .replace(/(?!\n)[\p{Cc}\p{Cf}\p{Zs}ㅤᅟ⠀]/gu, " ");
}

const linesOf = (text) =>
  normalizeText(text)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

// Every non-space token is a word, symbols included.
export function countWords(text) {
  return normalizeText(text).replace(MARKER, "").split(/\s+/).filter(Boolean).length;
}

const longestToken = (text) => Math.max(0, ...normalizeText(text).split(/\s+/).map((t) => t.length));
const countOf = (text, re) => (text.match(re) ?? []).length;

// Split one line into sentences. A boundary is . ! or ? (with closing quotes) at the end of the line, or
// followed by whitespace (whatever the next letter: "he did b."), or followed directly by a capital letter
// ("X0.He did"). Not boundaries: decimals ("1.5"), versions ("v2.3.1"), "Node.js", "outlook.com" and "E*Trade"
// (a dot followed by a digit or lowercase letter with no space), dotted initials ("U.S.A"), and a period after
// an abbreviation or an initial ("e.g. Kafka", "Acme Inc. runs", "J. Smith").
export function splitSentences(line) {
  const whole = normalizeText(line).trim();
  // A list marker ("1.", "-") is not a sentence end: split the rest, then put the marker back on the first sentence.
  const marker = whole.match(MARKER)?.[0] ?? "";
  const s = whole.slice(marker.length).trim();
  if (!s) return [];
  const mk = marker.trim() ? marker.trim() + " " : "";
  const re = /([.!?]+)(["')\]”’]*)/g;
  const out = [];
  let start = 0;
  let m;
  while ((m = re.exec(s))) {
    const end = m.index + m[0].length;
    let next = end; // where the following sentence starts
    if (end < s.length) {
      const ws = s.slice(end).match(/^\s+/)?.[0] ?? "";
      const left = (s.slice(0, m.index).match(/(\S+)$/)?.[1] ?? "").replace(/^[("'\[“‘]+/, "");
      if (ws) {
        if (m[1] === "." && (ABBREVIATIONS.has(left.toLowerCase()) || DOTTED_LEFT.test(left))) continue;
        // A lone capital is an initial only when a capitalised word that is not a usual sentence start follows ("J. Smith").
        const nextWord = (s.slice(end + ws.length).match(/^[^\s.,;:!?]*/)?.[0] ?? "");
        if (m[1] === "." && LONE_CAPITAL.test(left) && /^[A-Z]/.test(nextWord) && !SENTENCE_STARTS.has(nextWord)) continue;
        next = end + ws.length;
      } else {
        if (!/[A-Z]/.test(s[end])) continue;
        const right = s.slice(end).match(/^\S*/)[0];
        if (DOTTED_INITIALS.test(left + m[0] + right)) continue;
      }
    }
    out.push((out.length ? "" : mk) + s.slice(start, end).trim());
    start = next;
  }
  if (start < s.length) out.push((out.length ? "" : mk) + s.slice(start).trim());
  return out.filter(Boolean);
}

// null when inside the cap, else { lines, sentences, words } (plus chars when a character ceiling was hit).
export function lengthViolation(raw) {
  const text = normalizeText(raw);
  const lines = linesOf(text);
  let sentences = 0;
  let words = 0;
  for (const l of lines) {
    sentences += splitSentences(l).length;
    words += countWords(l);
  }
  const chars = text.trim().length;
  const tooWide = chars > MAX_CHARS || longestToken(text) > MAX_TOKEN_CHARS;
  // Backstops that use none of the splitter's exemptions: raw counts of terminators and semicolons.
  const tooMany = countOf(text, /[.!?]/g) > MAX_TERMINATORS || countOf(text, /;/g) > MAX_SEMICOLONS;
  const bad = lines.length > MAX_LINES || sentences > MAX_SENTENCES || words > MAX_WORDS || tooWide || tooMany;
  return bad ? { lines: lines.length, sentences, words, ...(tooWide ? { chars } : {}) } : null;
}

// Cut at sentence boundaries to fit the cap. Never cuts inside a sentence. Returns "" when not even the first
// sentence fits (one sentence over 90 words, a giant token, symbols only); the caller then uses a fixed reply.
export function clampToFive(raw) {
  const text = normalizeText(raw);
  const kept = [];
  const lineIds = new Set();
  let words = 0;
  let chars = 0;
  let terminators = 0;
  let semicolons = 0;
  const lines = linesOf(text);
  outer: for (let li = 0; li < lines.length; li++) {
    for (const sentence of splitSentences(lines[li])) {
      const w = countWords(sentence);
      const nextLines = lineIds.has(li) ? lineIds.size : lineIds.size + 1;
      if (kept.length + 1 > MAX_SENTENCES || nextLines > MAX_LINES || words + w > MAX_WORDS) break outer;
      if (chars + sentence.length + 1 > MAX_CHARS || longestToken(sentence) > MAX_TOKEN_CHARS) break outer;
      if (terminators + countOf(sentence, /[.!?]/g) > MAX_TERMINATORS || semicolons + countOf(sentence, /;/g) > MAX_SEMICOLONS) break outer;
      terminators += countOf(sentence, /[.!?]/g);
      semicolons += countOf(sentence, /;/g);
      kept.push({ li, sentence });
      lineIds.add(li);
      words += w;
      chars += sentence.length + 1;
    }
  }
  const byLine = new Map();
  for (const k of kept) byLine.set(k.li, [...(byLine.get(k.li) ?? []), k.sentence]);
  const out = [...byLine.values()].map((s) => s.join(" ")).join("\n");
  return lengthViolation(out) ? "" : out;
}

// Last guard before a reply is sent: inside the cap, or SAFE_FALLBACK (which is itself inside the cap).
export function enforceCap(text) {
  return typeof text === "string" && text.trim() && !lengthViolation(text) ? text : SAFE_FALLBACK;
}
