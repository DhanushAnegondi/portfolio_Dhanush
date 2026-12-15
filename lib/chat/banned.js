// Entities that must never appear in an answer (owner rule, SPEC 3.3). This module is the only
// place the two sensitive names are written, and they are stored base64-encoded so the plain
// words never sit in the repository; they are decoded at load. The prompt never contains them,
// so the model cannot repeat what it was never given. Matching is case-insensitive on word
// boundaries. Scripts, evals and tests import from here and never spell the names out.
const dec = (b64) => atob(b64);

// Placeholder tokens for test and eval fixtures: {{BANNED_0}}, {{BANNED_1}}, ...
// Indices 0 and 1 are the original two; 2 is the current employer and 3 its client (owner decision 2026-12-10:
// the current role is confidential); 4-8 are the home-loans name, its short form, two acronyms and the rate name
// (W17: they were plain literals below until the tracked-file scan found them). Append only: fixtures address names by index.
export const BANNED_TOKENS = [
  dec("TWVyaWRpYW4="),
  dec("Q2xlYXJQYXRo"),
  dec("VGFsYW50b24="),
  dec("TGliZXJ0eSBNdXR1YWw="),
  dec("QmVhY29uIEhvbWUgTG9hbnM="), // 4: the two-word home-loans name
  dec("QmVhY29u"), // 5: its one-word short form
  dec("TUhM"), // 6: three-letter acronym
  dec("UmF0ZUxpbmU="), // 7: CamelCase rate name
  dec("TURQ"), // 8: three-letter acronym
];

const M = BANNED_TOKENS[0];
const M_FINANCIAL = dec("TWVyaWRpYW4gRmluYW5jaWFs");
const M_MONEY = dec("TWVyaWRpYW4gTW9uZXk=");
// Current employer and client: confidential, so every spelling is a hard block (O1-F1).
export const CONFIDENTIAL_NAMES = [
  BANNED_TOKENS[2],
  dec("VGFsYW50b24gVGVjaG5vbG9naWVz"),
  BANNED_TOKENS[3],
  dec("TGliZXJ0eU11dHVhbA=="),
  dec("TGliZXJ0eSBNdXR1YWwgSW5zdXJhbmNl"),
  dec("TGliZXJ0eSBNdXR1YWwgR3JvdXA="),
];

const M_FINANCIAL_GROUP = dec("TWVyaWRpYW4gRmluYW5jaWFsIEdyb3Vw");

// The retired pseudonym, banned in kb/ and content/.
export const RETIRED_NAMES = [dec("Q2xlYXJQYXRoIEFuYWx5dGljcw==")];

// Names the chat claim check refuses in an answer: a hard block with no rewrite (H7 F3). Every sensitive name is here,
// the second token and the retired pseudonym included, so case, spacing and zero-width variants all fold to a hit.
export const BANNED_NAMES = [
  M_FINANCIAL,
  M_MONEY,
  M,
  BANNED_TOKENS[4],
  BANNED_TOKENS[5],
  BANNED_TOKENS[6],
  BANNED_TOKENS[7],
  BANNED_TOKENS[8],
  BANNED_TOKENS[1],
  ...RETIRED_NAMES,
  ...CONFIDENTIAL_NAMES,
];

// Names kb/ and content/ may never contain (EXPERIENCE-SCOPE.md section 2 plus the owner's 2026-11-15 list).
export const KB_BANNED_NAMES = [
  M_FINANCIAL_GROUP,
  M_FINANCIAL,
  M_MONEY,
  M,
  BANNED_TOKENS[4],
  BANNED_TOKENS[5],
  BANNED_TOKENS[6],
  BANNED_TOKENS[7],
  BANNED_TOKENS[8],
  ...CONFIDENTIAL_NAMES,
];

// Replace {{BANNED_n}} placeholders in fixture text with the decoded names.
export const fillBanned = (text) =>
  text.replace(/\{\{BANNED_(\d+)\}\}/g, (m, i) => BANNED_TOKENS[Number(i)] ?? m);
