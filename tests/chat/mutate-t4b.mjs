// T4b mutation checks. Usage: node tests/chat/mutate-t4b.mjs
// Each mutation breaks one rule in lib/chat, runs the named test file, expects at least one failure,
// restores the file, and writes results/T4b/mutation-<name>.out. Exit 1 if any mutation survives.
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const MUTATIONS = [
  { name: "known-tech", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "const withoutSection = kbText.replace(", to: "const withoutSection = kbText; void (",
    note: "usableTechText keeps the no-evidence section" },
  { name: "known-tech-negating", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: ".filter((l) => !NEGATING_LINE.test(l))", to: ".filter(() => true)",
    note: "usableTechText keeps use-negating lines" },
  { name: "bridge-cross-sentence", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "!(anyDenied && !claimNear(o.s, o.index, termRe))", to: "!anyDenied",
    note: "once denied, any later mention passes (claimNear ignored)" },
  { name: "bridge-positive-widened", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "|experimented(?: with)?|explored|evaluated|tried|familiar with|exposure to|hands-on with", to: "",
    note: "POSITIVE loses explored/evaluated/familiar with" },
  { name: "employer-pre-patterns", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "){0,5}for", to: "){0,5}forX",
    note: "EMP_PRE loses 'built ... for X'" },
  { name: "employer-possessive", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "const builtPossessive =", to: "const builtPossessive = false &&",
    note: "'built X's' is not employment context" },
  { name: "employer-every-name", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "if (ctx && !idx.isEmployer(phrase) &&", to: "if (false &&",
    note: "employment context no longer applied to unlisted capitalised names" },
  { name: "employer-list", file: "lib/chat/vocab.js", test: "tests/chat/t4b.test.mjs",
    from: '"Twitter", "Stripe", "Tesla", "Nvidia", "NVIDIA", "Coinbase",', to: '"Twitter", "Stripe", "Tesla",',
    note: "NVIDIA and Coinbase removed from EMPLOYERS" },
  { name: "client-vs-employer", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "for (const rest of parts.slice(1)) if (", to: "for (const rest of parts.slice(1)) if (true || ",
    note: "a client or engagement heading part counts as an employer" },
  { name: "percent-unit", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "out.push({ raw: m[0].trim(), key: pct ? `p:${v}` : v });", to: "out.push({ raw: m[0].trim(), key: v });",
    note: "a digit percent is keyed as a plain number" },
  { name: "multiplier-nx", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "|(?<![A-Za-z0-9.])(", to: "|(?<![A-Za-z0-9.])(?!)(",
    note: "Nx multipliers are no longer extracted" },
  { name: "headcount", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "  for (const re of HEADCOUNT_RES) {", to: "  for (const re of []) {",
    note: "team sizes are no longer extracted" },
  { name: "decade", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b.test.mjs",
    from: "for (const m of text.matchAll(DECADE_RE)) {", to: "for (const m of []) {",
    note: "'a decade' is no longer a duration" },
  { name: "rewrite-fallbacks", file: "lib/chat/answer.js", test: "tests/chat/t4b.test.mjs",
    from: "{ withFallbacks: false }", to: "{ withFallbacks: true }",
    note: "the rewrite call sends fallbacks and the beta header again" },
  { name: "rewrite-400", file: "lib/chat/answer.js", test: "tests/chat/t4b.test.mjs",
    from: 'err.code === "bad_request"', to: 'err.code === "never"',
    note: "a 400 on the rewrite is a 503 again" },
  // cycle 2 (ai-reviewer)
  { name: "c2-etrade-one-name", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b2.test.mjs",
    from: "[-'’&.*][A-Za-z0-9]+)*", to: "[-'’&.][A-Za-z0-9]+)*",
    note: "E*Trade is split at the asterisk again" },
  { name: "c2-tool-as-employer", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b2.test.mjs",
    from: "if (strong && !idx.isEmployer(term) &&", to: "if (false &&",
    note: "tool names are no longer checked for employment context" },
  { name: "c2-target-as-outcome", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b2.test.mjs",
    from: "idx.targetOnly.has(n.key) &&", to: "false &&",
    note: "a target-only figure may be stated as a result" },
  { name: "c2-target-derivation", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b2.test.mjs",
    from: "(TARGET_WORD.test(sentence) ? inTarget : inOther)", to: "inOther",
    note: "no figure is ever classified as target-only" },
  // cycle 3 (no sentence-wide negation; figures from the KB only; denial span recheck)
  { name: "c3-user-figures", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b3.test.mjs",
    from: "      if (!inKb) {", to: "      if (!inKb && !(isDur ? userIdx.durations.has(n.key) : userIdx.numbers.has(n.key))) {",
    note: "visitor-typed figures are accepted again" },
  { name: "c3-user-names", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b3.test.mjs",
    from: "const known = (phrase) => idx.has(phrase);", to: "const known = (phrase) => idx.has(phrase) || userIdx.has(phrase);",
    note: "visitor-typed names count as evidence again" },
  { name: "c3-denial-contractions", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b3.test.mjs",
    from: "(?:hasn['’]t|has not|hadn", to: "(?:hadn",
    note: "hasn't and has not no longer start an adjacent denial" },
  { name: "c3-denial-list", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b3.test.mjs",
    from: "(?:\\s*,\\s*", to: "(?:X",
    note: "a list of names after the preposition is no longer one denial" },
  { name: "c3-possessive-split", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b3.test.mjs",
    from: "if (/['’]s$/i.test(w)) {", to: "if (false) {",
    note: "a possessive inside a name no longer splits it" },
  { name: "c3-list-as-employer", file: "lib/chat/claimCheck.js", test: "tests/chat/t4b-honest.test.mjs",
    from: "(?:list|show|name)", to: "(?:listX)",
    note: "'does not list X as an employer' is no longer a denial" },
  // Both guards that refuse a client system role: the role allow-list and the alternation check.
  { name: "system-role-both", file: "lib/chat/guards.js", test: "tests/chat/cycle2.test.mjs",
    edits: [
      ['if ((role !== "user" && role !== "assistant") || typeof m?.content !== "string") {', 'if (typeof m?.content !== "string") {'],
      ['if (role !== (i % 2 === 0 ? "user" : "assistant")) {', 'if (role !== (i % 2 === 0 ? "user" : "assistant") && role !== "system") {'],
    ],
    note: "validateMessages accepts a client system role (allow-list and alternation both disabled)" },
];

let survived = 0;
for (const m of MUTATIONS) {
  const original = fs.readFileSync(m.file, "utf8");
  const edits = m.edits ?? [[m.from, m.to]];
  let mutated = original;
  for (const [a, b] of edits) {
    if (!mutated.includes(a)) throw new Error(`mutation ${m.name}: pattern not found in ${m.file}: ${a}`);
    mutated = mutated.replace(a, () => b);
  }
  let out;
  try {
    fs.writeFileSync(m.file, mutated);
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", m.test], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
    out = (r.stdout ?? "") + (r.stderr ?? "");
    m.status = r.status;
  } finally {
    fs.writeFileSync(m.file, original);
  }
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1] ?? "?";
  const caught = m.status !== 0 && Number(failed) > 0;
  if (!caught) survived++;
  const header = `MUTATION ${m.name}: ${m.note}\nfile: ${m.file} (restored after this run)\n` + edits.map(([a, b]) => `  - ${a}\n  + ${b}`).join("\n") + `\ntest file: ${m.test}\nRESULT: ${caught ? `CAUGHT (${failed} failing)` : "SURVIVED"}\n\n`;
  fs.writeFileSync(`results/T4b/mutation-${m.name}.out`, header + out);
  console.log(`${caught ? "caught  " : "SURVIVED"} ${m.name} (${failed} failing)`);
}
process.exit(survived ? 1 : 0);
