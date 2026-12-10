// Blocked-name list and its variants for repo-tree rows (V7c, D23). Pure, no I/O.
// Banned names come from lib/chat/banned.js (stored encoded there) and are never written here.
// Employer and client names are the ones kb/experience/*.md states; tests/trees/filter.test.mjs checks each
// still appears there.
import { BANNED_TOKENS, BANNED_NAMES, KB_BANNED_NAMES, RETIRED_NAMES } from "../chat/banned.js";

export const EMPLOYER_CLIENT_NAMES = [
  "Talanton Technologies",
  "Talanton",
  "Liberty Mutual",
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
// separator-free form ("libertyMutual" and "LibertyMutual" both reduce to "libertymutual").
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

// True when any variant occurs inside the name, case-insensitive. Containment is deliberate: it also
// drops "<name>_etl" and "<name>.sql", and over-dropping an entry is the safe side.
export function isBlockedName(name, blocklist = defaultBlocklist()) {
  const lc = String(name).toLowerCase();
  return blocklist.some((v) => lc.includes(v));
}
