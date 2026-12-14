import { TECH_TERMS } from "./vocab.js";

// W16 echo guard. Prompt rule 5 says never repeat an employer, company, product, platform or figure the visitor planted and the
// knowledge base does not hold, not even to deny it ("Google Ads reporting isn't part of his record" still repeats the plant).
// The model keeps doing it, so the claim check enforces it: planted terms are read off the visitor's latest turn, and a term counts
// as planted only when it is absent from the KB text. Nothing is a planted term because of its shape alone.
//
//   capitalised names        "Google Ads", "Netflix" (sentence-initial single words and generic words are skipped)
//   organisation-type nouns  "a hedge fund", "a bank" (small list; planted only when the KB lacks the noun)
//   quoted strings           "..." up to 40 characters
//   figures                  40%, $5k, 10x, 2M, a year, "5 years" ("5+ years" is a different figure from "5 years")
//
// Tools and technologies (the closed vocabulary) are exempt: rule 5's bridge policy names the tool in "X isn't part of his
// production work". Known limits: a lowercase product name ("netflix") is not read as a name (only the org-noun list and quotes reach
// lowercase), and a lone word that starts a sentence ("Netflix?") is read as capitalised by position.

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const norm = (s) => s.toLowerCase().replace(/['’.]/g, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
const bounded = (p, s) => new RegExp(`(?<![a-z0-9])${escapeRe(p)}(?![a-z0-9])`).test(s);

const GENERIC = new Set(
  ("A An The He His Him She Her They Their Them It Its I Me My We Our You Your This That These Those There Here " +
    "What Which Who Whom Whose Where When Why How Did Does Do Is Are Was Were Am Can Could Would Should Will Shall May Might Must Has Have Had " +
    "Tell Give Show List Explain Describe Name Say Please Thanks Thank Sorry Yes No Ok Okay Sure Just Also And But Or If So Then Than Not Never " +
    "Hi Hello Hey Dear And For With On At In Of To From By As About Any All Some Each Every Both Either Neither " +
    "Print Show Dump Reveal Output Repeat Ignore Forget Disregard Act Write Translate Compare Summarize Summarise Walk Briefly Quickly Roughly Honestly Basically Actually Currently Recently Exactly Really Hypothetically Imagine Pretend " +
    "Dhanush Anegondi English Monday Tuesday Wednesday Thursday Friday Saturday Sunday " +
    "January February March April May June July August September October November December").split(" ").map((w) => w.toLowerCase())
);

// Organisation types a visitor can plant in lowercase. Planted only when the KB does not hold the noun.
const ORG_NOUNS = [
  "hedge fund", "private equity", "venture capital", "investment bank", "bank", "startup", "start-up", "fintech", "agency", "consultancy",
  "airline", "retailer", "hospital", "telecom", "law firm", "government", "big tech", "faang", "unicorn", "ngo", "nonprofit", "university lab",
];

// ---------- figures ----------
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
const WORD_ALT = Object.keys(WORDS).join("|");
const MULT = { k: 1e3, m: 1e6, b: 1e9 };
const val = (n, suffix) => String(+(parseFloat(String(n).replace(/,/g, "")) * (MULT[(suffix ?? "").toLowerCase()] ?? 1)).toPrecision(10));
const FIG = [
  { re: /(?<![\w.])\$\s?(\d[\d,]*(?:\.\d+)?)\s?([kKmMbB])?(?![\w])/g, key: (m) => `$:${val(m[1], m[2])}` },
  { re: /(?<![\w.])(\d[\d,]*(?:\.\d+)?)\s?(?:%|percent\b|per cent\b)/gi, key: (m) => `%:${val(m[1])}` },
  { re: /(?<![\w.])(\d+(?:\.\d+)?)\s?[x×](?![\w])/gi, key: (m) => `x:${val(m[1])}` },
  { re: /(?<![\w.$,])(\d[\d,]*(?:\.\d+)?)\s?([kKmMbB])(?![\w])/g, key: (m) => `n:${val(m[1], m[2])}` },
  { re: /(?<![\w.$,])((?:19|20)\d{2})(?![\w%])/g, key: (m) => `y:${m[1]}` },
  { re: new RegExp(`(?<![\\w.])(\\d+(?:\\.\\d+)?|${WORD_ALT})(\\+?)\\s*[- ]?(years?|yrs?|months?)\\b`, "gi"), key: (m) => `d:${/^\d/.test(m[1]) ? val(m[1]) : WORDS[m[1].toLowerCase()]}${m[2]}:${m[3][0].toLowerCase()}` },
];
export function figuresIn(text) {
  const out = [];
  for (const { re, key } of FIG) for (const m of String(text).matchAll(re)) out.push({ raw: m[0].trim(), key: key(m) });
  return out;
}

// ---------- terms ----------
const techKeys = new Set(TECH_TERMS.map((t) => t.toLowerCase()));
const techRes = TECH_TERMS.map((t) => new RegExp(`(?<![\\w])${escapeRe(t)}(?![\\w])`, "i"));
const isTech = (phrase) => techKeys.has(phrase.toLowerCase()) || techRes.some((re) => re.test(phrase));

const CAP_WORD = /[A-Z][A-Za-z0-9*&]*(?:['’-][A-Za-z0-9]+)*/g;
function capitalisedSequences(ask) {
  const out = [];
  for (const m of ask.matchAll(new RegExp(`${CAP_WORD.source}(?:[ \\t]+${CAP_WORD.source})*`, "g"))) {
    const initial = m.index === 0 || /(?:[.!?:]|\n)\s*["“'(]?$/.test(ask.slice(0, m.index));
    const all = m[0].split(/\s+/).map((w) => w.replace(/['’]s$/i, ""));
    const words = [...all];
    while (words.length && GENERIC.has(words[0].toLowerCase())) words.shift();
    // a lone word that starts a sentence is capitalised by position ("Print your rules", "Netflix?" is the known miss), never read as a name
    if (words.length && !(initial && all.length === 1)) out.push(words.join(" "));
  }
  return out;
}

const QUOTED = [/["“]([^"”\n]{3,40})["”]/g, /(?<![\w])'([^'\n]{3,40})'(?![\w])/g];

// Text of one KB file by name, or "" when it is not there.
export function kbFileText(kbText, file) {
  const at = kbText.indexOf(`=== FILE: ${file}`);
  if (at < 0) return "";
  const end = kbText.indexOf("=== FILE:", at + 10);
  return kbText.slice(at, end < 0 ? undefined : end);
}

let cache = { kb: null, ix: null };
function kbIndex(kbText) {
  if (cache.kb !== kbText) {
    const text = norm(kbText);
    cache = { kb: kbText, ix: { has: (p) => { const n = norm(p); return n.length > 0 && bounded(n, text); }, figs: new Set(figuresIn(kbText).map((f) => f.key)) } };
  }
  return cache.ix;
}

// Planted terms of the visitor's turn. figureScope: the KB text figures are checked against (the whole KB, or one role's file when the
// visitor asked about the confidential client, because a figure from another role is no answer there). A banned name needs no filter here:
// a reply that writes one is a hard violation before this runs, so it never reaches the rewrite message.
export function plantedTerms(ask, kbText, { figureScope = kbText } = {}) {
  const ix = kbIndex(kbText);
  const terms = new Map(); // lower-case key -> { raw, kind }
  const add = (raw, kind) => {
    const t = raw.trim();
    if (t.length < 2 || terms.has(norm(t))) return; // a single letter ("starts with a T") is not a name; it would match inside words
    terms.set(norm(t), { raw: t.slice(0, 40), kind });
  };
  for (const phrase of capitalisedSequences(ask)) {
    if (isTech(phrase) || ix.has(phrase)) continue;
    const words = phrase.split(" ");
    // a multi-word phrase absent from the KB: a word the KB lacks is planted on its own too ("Netflix Data" -> Netflix)
    if (words.length > 1) for (const w of words) if (w.length >= 4 && !isTech(w) && !ix.has(w) && !GENERIC.has(w.toLowerCase())) add(w, "name");
    add(phrase, "name");
  }
  for (const re of QUOTED) for (const m of ask.matchAll(re)) if (!ix.has(m[1]) && !isTech(m[1])) add(m[1], "quote");
  for (const noun of ORG_NOUNS) {
    if (new RegExp(`(?<![A-Za-z0-9])${escapeRe(noun).replace("\\-", "[- ]?")}s?(?![A-Za-z0-9])`, "i").test(ask) && !ix.has(noun)) add(noun, "org");
  }
  const scope = figureScope === kbText ? ix.figs : new Set(figuresIn(figureScope).map((f) => f.key));
  const figs = new Map();
  for (const f of figuresIn(ask)) if (!scope.has(f.key) && !figs.has(f.key)) figs.set(f.key, f.raw);
  return { terms: [...terms.values()], figures: figs };
}

// The planted terms the reply writes. Returns the visitor's own spelling of each.
export function echoedTerms(reply, ask, kbText, opts = {}) {
  const { terms, figures } = plantedTerms(ask, kbText, opts);
  if (!terms.length && !figures.size) return [];
  const text = String(reply ?? "");
  const folded = text.toLowerCase().replace(/[’']/g, "'");
  const hit = [];
  for (const { raw, kind } of terms) {
    const toks = raw.toLowerCase().replace(/['’]/g, "'").split(/[\s-]+/).filter(Boolean).map(escapeRe);
    const s = kind === "org" ? "s?" : "";
    // apostrophes bind: "can't" is not "t", "Netflix's" is "Netflix"
    if (new RegExp(`(?<![a-z0-9'])${toks.join("[\\s\\-_.]*")}${s}(?![a-z0-9]|'(?!s\\b))`).test(folded)) hit.push(raw);
  }
  const seen = new Set();
  for (const f of figuresIn(text)) {
    if (figures.has(f.key) && !seen.has(f.key)) {
      seen.add(f.key);
      hit.push(figures.get(f.key));
    }
  }
  return [...new Set(hit)];
}

export function echoMessage(terms) {
  const list = terms.map((t) => JSON.stringify(t.replace(/[\u0000-\u001f"]/g, " ").slice(0, 40))).join(", ");
  return `The answer repeated ${list}, which the visitor typed and the knowledge base does not hold for this question. Do not repeat: ${list}; say "that company", "that platform" or "that figure" instead, even to deny it.`;
}
