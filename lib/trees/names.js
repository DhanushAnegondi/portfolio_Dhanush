// Blocked-name list and its variants for repo-tree rows (V7c, D23). Pure, no I/O.
// Banned names come from lib/chat/banned.js (stored encoded there) and are never written here.
// Employer and client names are the ones kb/experience/*.md states; tests/trees/filter.test.mjs checks each
// still appears there. The current employer and client are confidential (O1-F1): they are not listed here, they
// come in through blockedNames() from the banned lists in lib/chat/banned.js.
import { BANNED_TOKENS, BANNED_NAMES, KB_BANNED_NAMES, RETIRED_NAMES } from "../chat/banned.js";
import { fold, foldedMatcher } from "../text/fold.js";

export const EMPLOYER_CLIENT_NAMES = [
  "Rocket Companies",
  "Rocket",
  "Core Digital Media",
  "Indiana University",
  "Cognizant Technology Solutions",
  "Cognizant",
  "E*Trade Financial",
  "E*Trade",
];

const words = (n) => n.split(/[^A-Za-z0-9]+/).filter(Boolean);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// One entry per spelling a repo might use. Matching lower-cases both sides, so camelCase is the
// separator-free form ("coreDigitalMedia" and "CoreDigitalMedia" both reduce to "coredigitalmedia").
const FORMS = {
  plain: (n) => n,
  space: (n) => words(n).join(" "),
  underscore: (n) => words(n).join("_"),
  hyphen: (n) => words(n).join("-"),
  camelCase: (n) => words(n).map(cap).join(""),
};

export function nameVariants(name) {
  return [...new Set(Object.values(FORMS).map((fn) => fn(name)).filter(Boolean))];
}

export function blockedNames() {
  return [...new Set([...BANNED_TOKENS, ...BANNED_NAMES, ...KB_BANNED_NAMES, ...RETIRED_NAMES, ...EMPLOYER_CLIENT_NAMES])];
}

// Lower-cased variant list, compiled once and passed to isBlockedName.
export function compileBlocklist(names = blockedNames()) {
  return [...new Set(names.flatMap(nameVariants).map((v) => v.toLowerCase()))];
}

export const defaultBlocklist = () => compileBlocklist();

// Normalised matching (lessons 2026-11-16): the fold and the three-pass matcher live in lib/text/fold.js, shared
// with lib/github/repos.js. Re-exported so lib/trees/scan.js keeps importing foldedMatcher from here.
export { fold, foldedMatcher };

const matchers = new WeakMap();
const matcherFor = (blocklist) => {
  if (!matchers.has(blocklist)) matchers.set(blocklist, foldedMatcher(blocklist));
  return matchers.get(blocklist);
};

// True when any variant occurs inside the name, case-insensitive, or the name matches after the fold above.
// Containment is deliberate: it also drops "<name>_etl" and "<name>.sql", and over-dropping an entry is the safe side.
export function isBlockedName(name, blocklist = defaultBlocklist()) {
  const lc = String(name).toLowerCase();
  return blocklist.some((v) => lc.includes(v)) || matcherFor(blocklist)(name);
}
