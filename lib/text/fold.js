// Shared text normaliser for blocked-name filters (lib/github/repos.js, lib/trees/names.js). Pure ESM, no I/O,
// no imports: it sits below both so neither needs the other (repos.js imports names.js; a back import would cycle).
// Lessons 2026-11-16: normalise before matching, and one normaliser for sibling filters.
//
// Fold: NFKC (fullwidth -> ASCII, nbsp -> space), strip \p{Cf} (zero-width space/joiner, soft hyphen), lowercase,
// every run of [^a-z0-9] -> one space. Matching is containment on three passes (over-dropping is the safe side):
//   1. spaced text against the spaced name;
//   2. separator-free text against the separator-free name (camelCase, dotted, `a__b`), names of 5+ characters
//      only: under 5 it would match across ordinary word boundaries ("md-pipeline");
//   3. runs of single-character tokens joined ("a.b.c" -> "abc") against the shorter names. Two-character
//      tokens end a run, so "md-pipeline" never joins.
// Out of scope: homoglyphs (Cyrillic look-alikes) and leetspeak; NFKC does not map them.
export const fold = (t) =>
  String(t ?? "")
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const squash = (t) => fold(t).replace(/ /g, "");

// Takes an already-folded string.
export const singleRuns = (spaced) =>
  spaced.match(/(?:^| )[a-z0-9](?: [a-z0-9])*(?= |$)/g)?.map((r) => r.replace(/ /g, "")) ?? [];

// names -> (text) => boolean.
export function foldedMatcher(names) {
  const spaced = [...new Set(names.map(fold).filter(Boolean))];
  const squashed = [...new Set(names.map(squash).filter((n) => n.length >= 5))];
  const short = [...new Set(names.map(squash).filter((n) => n && n.length < 5))];
  return (text) => {
    const sp = fold(text);
    if (spaced.some((n) => sp.includes(n))) return true;
    const sq = sp.replace(/ /g, "");
    if (squashed.some((n) => sq.includes(n))) return true;
    return singleRuns(sp).some((run) => short.some((n) => run.includes(n)));
  };
}
