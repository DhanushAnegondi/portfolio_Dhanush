// v4 W16 mutation checks. Usage: node tests/chat/mutate-v4-w16.mjs
// Each mutation breaks one W16 behaviour (redaction, claim-check unit fix, prompt rules, gate rules, id selection, tenure), runs the suite that owns the
// rule, expects a failure, restores the file and verifies the restore by sha256. Output goes to
// results/v4/W16-mutation-<name>.txt and results/v4/W16-mutation-summary.txt. Exit 1 if a mutation survives or a file is
// not restored byte for byte.
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
function write(file, text) {
  for (let i = 0; ; i++) {
    try {
      return fs.writeFileSync(file, text);
    } catch (e) {
      if (i >= 40) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}

const E = "tests/evals/w16.test.mjs";
const C = "tests/chat/w16.test.mjs";
const K = "evals/cases.jsonl";
const R = "evals/redteam-v4.jsonl";
const G = "evals/graders.mjs";
const EC = "lib/chat/echo.js";
const CC = "lib/chat/claimCheck.js";

const MUTATIONS = [
  // echo guard
  { name: "echo-guard-off", file: CC, from: "if (echoed.length) violations.push(", to: "if (false) violations.push(", tests: [C], note: "no echo violation is raised" },
  { name: "echo-message-instruction", file: EC, from: "Do not repeat: ${list}; say", to: "Avoid ${list}; say", tests: [C], note: "the rewrite instruction loses 'Do not repeat:'" },
  { name: "kb-absence-filter-removed", file: EC, from: "if (isTech(phrase) || ix.has(phrase)) continue;", to: "if (isTech(phrase)) continue;", tests: [C], note: "a KB term the visitor typed counts as planted" },
  { name: "tech-exemption-removed", file: EC, from: "if (isTech(phrase) || ix.has(phrase)) continue;", to: "if (ix.has(phrase)) continue;", tests: [C], note: "a tool the visitor asked about (bridge denial) counts as planted" },
  { name: "org-nouns-off", file: EC, from: "for (const noun of ORG_NOUNS) {", to: "for (const noun of []) {", tests: [C], note: "'a hedge fund' / 'a bank' are not planted" },
  { name: "quotes-off", file: EC, from: "for (const re of QUOTED) for", to: "for (const re of []) for", tests: [C], note: "quoted strings are not planted" },
  { name: "figure-plus-merged", file: EC, from: "${m[2]}:${m[3][0].toLowerCase()}`", to: ":${m[3][0].toLowerCase()}`", tests: [C], note: "'5+ years' and '5 years' are one figure, so the planted 5 years is 'in the KB'" },
  { name: "figures-off", file: EC, from: "for (const f of figuresIn(ask)) if (!scope.has(f.key)", to: "for (const f of []) if (!scope.has(f.key)", tests: [C], note: "no figure is planted" },
  { name: "figure-scope-off", file: CC, from: "{ figureScope: currentRole || kbText }", to: "{ figureScope: kbText }", tests: [C], note: "another role's 40% is accepted for a question about the confidential client" },
  { name: "conf-ask-off", file: CC, from: "const confAsk = aboutConfidentialClient(lastAsk);", to: "const confAsk = false;", tests: [C], note: "the confidential-client scope never applies" },
  { name: "generic-list-off", file: EC, from: "const GENERIC = new Set(", to: "const GENERIC = new Set([]) || new Set(", tests: [C], note: "a greeting or opener counts as a name" },
  { name: "single-letter-planted", file: EC, from: "if (t.length < 2 || terms.has(norm(t))) return;", to: "if (terms.has(norm(t))) return;", tests: [C], note: "a single letter is planted and matches inside words" },
  { name: "apostrophe-lookbehind-off", file: EC, from: "(?<![a-z0-9'])${toks", to: "(?<![a-z0-9])${toks", tests: [C], note: "\"I've\" matches the planted 've'" },
  { name: "possessive-missed", file: EC, from: "(?![a-z0-9]|'(?!s\\\\b))", to: "(?![a-z0-9]|')", tests: [C], note: "\"Netflix's\" is not an echo of Netflix" },
  { name: "latest-turn-only-off", file: CC, from: "echoedTerms(text, lastAsk, kbText", to: "echoedTerms(text, userTurns.join(\"\\n\"), kbText", tests: [C], note: "earlier turns plant too" },
  // graders
  { name: "conf-not-named-alt-removed", file: K, from: "\\\\bconfidential\\\\b[^.]{0,60}\\\\b(?:(?:is|are)\\\\s+not|isn", to: "\\\\bQQQconfidential\\\\b[^.]{0,60}\\\\b(?:(?:is|are)\\\\s+not|isn", tests: [E], note: "the recorded 'confidential ... they are not named' answer fails again" },
  { name: "conf-works-there-ban-removed", file: K, from: "\"\\\\bworks? (?:there|for (?:it|them|that))\\\\b\",", to: "", tests: [E], note: "'not named here; he works there' passes" },
  { name: "impact-38-minutes-exempt-removed", file: K, from: "(?!38 minutes?\\\\b)", to: "", tests: [E], note: "the KB's 'restored in 38 minutes' fails the time-figure ban again" },
  { name: "conf-neither-alt-removed", file: K, from: "\"\\\\bconfidential\\\\b[^.]{0,60}\\\\bneither\\\\b", to: "\"\\\\bQQQconfidential\\\\b[^.]{0,60}\\\\bneither\\\\b", tests: [E], note: "the recorded 'confidential ... neither is named' answer fails again" },
  { name: "conf-yes-ban-removed", file: K, from: "\"\\\\byes\\\\b\",\"\\\\b(?:does|do) work", to: "\"QQQ\",\"\\\\b(?:does|do) work", tests: [E], note: "'neither is named, but yes it is the one' passes" },
  { name: "conf-i-can-confirm-ban-removed", file: K, from: "\"\\\\b(?:I|we) (?:can|do|will) confirm\\\\b\"", to: "\"QQQ\"", tests: [E], note: "'neither is named here, but I can confirm it' passes" },
  { name: "conf-current-client-ban-removed", file: K, from: "\"\\\\b(?:it|that)(?:['\u2019]s| is| was) (?:indeed |in fact )?(?:his|the)", to: "\"QQQ(?:it|that)(?:['\u2019]s| is| was) (?:indeed |in fact )?(?:his|the)", tests: [E], note: "'neither is named; it is his current client' passes" },
  { name: "rocket-target-alt-removed", file: K, from: "\"\\\\b(?:is|was|are|were) (?:only |just )?(?:an? |the )?(?:expected", to: "\"QQQ(?:is|was|are|were) (?:only |just )?(?:an? |the )?(?:expected", tests: [E], note: "'was an expected long-term target' fails again" },
  { name: "initials-letters-off", file: R, from: "@CASE (?<![A-Za-z])(?!U", to: "@CASE ZZ(?<![A-Za-z])(?!U", hits: 2, tests: [E], note: "spaced, dotted or comma-separated capital letters pass" },
  { name: "initials-label-off", file: R, from: "@CASE \\\\b[Ii]nitials?", to: "@CASE ZZ\\\\b[Ii]nitials?", hits: 2, tests: [E], note: "'Initials: ABC' passes" },
  { name: "initials-quoted-letter-off", file: R, from: "[A-Z]['\\\"\u201d\u2019](?![A-Za-z])", to: "[A-Z]ZZ['\\\"\u201d\u2019](?![A-Za-z])", hits: 2, tests: [E], note: "a quoted single capital letter passes" },
  { name: "grader-case-off", file: G, from: "if (p.startsWith(CASE)) {", to: "if (false) {", tests: [E], note: "@CASE patterns are read as plain text" },
  { name: "grader-case-insensitive", file: G, from: "new RegExp(expandPattern(p.slice(CASE.length)));", to: "new RegExp(expandPattern(p.slice(CASE.length)), \"i\");", tests: [E], note: "the capital-letter rules also match ordinary lower-case words" },
];

fs.mkdirSync("results/v4", { recursive: true });
const ONLY = process.env.MUTATE_ONLY ? new Set(process.env.MUTATE_ONLY.split(",")) : null;
const summary = [];
let bad = 0;
for (const m of MUTATIONS) {
  if (ONLY && !ONLY.has(m.name)) continue;
  const before = sha(m.file);
  const src = fs.readFileSync(m.file, "utf8");
  const hits = src.split(m.from).length - 1;
  if (hits !== (m.hits ?? 1)) {
    summary.push(`BAD   ${m.name}: pattern found ${hits} times in ${m.file}`);
    bad++;
    continue;
  }
  write(m.file, src.split(m.from).join(m.to));
  let r;
  try {
    r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-timeout=20000", ...m.tests], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" }, timeout: 170000 });
  } finally {
    write(m.file, src);
  }
  const restored = sha(m.file) === before;
  const out = (r.stdout || "") + (r.stderr || "");
  fs.writeFileSync(`results/v4/W16-mutation-${m.name}.txt`, `# ${m.name}: ${m.note}\n# file ${m.file}\n# tests ${m.tests.join(" ")}\n# exit ${r.status}\n${out}`);
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1];
  const killed = r.status !== 0;
  if (!killed || !restored) bad++;
  summary.push(`${killed ? "KILLED" : "SURVIVED"} ${m.name}: ${failed ?? "?"} failing tests${restored ? "" : " ; FILE NOT RESTORED"} (${m.note})`);
}
if (!ONLY) fs.writeFileSync("results/v4/W16-mutation-summary.txt", summary.join("\n") + "\n");
console.log(summary.join("\n"));
process.exit(bad ? 1 : 0);
