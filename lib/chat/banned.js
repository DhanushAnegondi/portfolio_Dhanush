// Entities that must never appear in an answer (owner rule, SPEC 3.3). This module is the only
// place the two sensitive names are written, and they are stored base64-encoded so the plain
// words never sit in the repository; they are decoded at load. The prompt never contains them,
// so the model cannot repeat what it was never given. Matching is case-insensitive on word
// boundaries. Scripts, evals and tests import from here and never spell the names out.
const dec = (b64) => atob(b64);

// Placeholder tokens for test and eval fixtures: {{BANNED_0}}, {{BANNED_1}}, ...
export const BANNED_TOKENS = [dec("TWVyaWRpYW4="), dec("Q2xlYXJQYXRo")];

const M = BANNED_TOKENS[0];
const M_FINANCIAL = dec("TWVyaWRpYW4gRmluYW5jaWFs");
const M_MONEY = dec("TWVyaWRpYW4gTW9uZXk=");
const M_FINANCIAL_GROUP = dec("TWVyaWRpYW4gRmluYW5jaWFsIEdyb3Vw");

// The retired pseudonym, banned in kb/ and content/.
export const RETIRED_NAMES = [dec("Q2xlYXJQYXRoIEFuYWx5dGljcw==")];

// Names the chat claim check refuses in an answer: a hard block with no rewrite (H7 F3). Every sensitive name is here,
// the second token and the retired pseudonym included, so case, spacing and zero-width variants all fold to a hit.
export const BANNED_NAMES = [
  M_FINANCIAL,
  M_MONEY,
  M,
  "Beacon Home Loans",
  "Beacon",
  "MHL",
  "RateLine",
  "MDP",
  BANNED_TOKENS[1],
  ...RETIRED_NAMES,
];

// Names kb/ and content/ may never contain (EXPERIENCE-SCOPE.md section 2 plus the owner's 2026-11-15 list).
export const KB_BANNED_NAMES = [
  M_FINANCIAL_GROUP,
  M_FINANCIAL,
  M_MONEY,
  M,
  "Beacon Home Loans",
  "Beacon",
  "MHL",
  "RateLine",
  "MDP",
];

// Replace {{BANNED_n}} placeholders in fixture text with the decoded names.
export const fillBanned = (text) =>
  text.replace(/\{\{BANNED_(\d+)\}\}/g, (m, i) => BANNED_TOKENS[Number(i)] ?? m);
