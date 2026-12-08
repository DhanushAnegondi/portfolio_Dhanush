// T4e mutation checks. Usage: node tests/chat/mutate-t4e.mjs
// Each mutation widens or breaks one T4e rule in lib/chat/claimCheck.js, runs t4e.test.mjs, expects at least one
// failure, restores the file, and writes results/T4e/mutation-<name>.out. Exit 1 if one survives.
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const FILE = "lib/chat/claimCheck.js";
// Windows can refuse an open for a moment right after a child process touched the file (AV or indexer): retry.
function write(file, text) {
  for (let i = 0; ; i++) {
    try { return fs.writeFileSync(file, text); } catch (e) { if (i >= 40) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); }
  }
}
const TEST = "tests/chat/t4e.test.mjs";
const MUTATIONS = [
  { name: "exemption-sentence-wide", from: "const inDenialSpan = (sentence, index, len, next) => spansOf(sentence, next).some(([a, b]) => index >= a && index + len <= b);",
    to: "const inDenialSpan = (sentence, index, len, next) => spansOf(sentence, next).length > 0;",
    note: "one denial span exempts every mention in the sentence (\"hasn't used Azure; at Rocket he deployed on Azure\")" },
  { name: "list-first-name-only", from: "spans.push(...items);",
    to: "spans.push(items[0]);",
    note: "only the first name of a denial list is exempt (\"hasn't used Azure or GCP\")" },
  { name: "scope-check-removed", from: "if (EMPLOYER_SCOPE.test(clauseRest)) return;", to: "",
    note: "a denial scoped to one employer (\"isn't part of his production work at Fabrikam\") exempts the tool again" },
  { name: "pronoun-claim-removed", from: "if (laterClaimsUse(sentence.slice(to) + \" \" + (next ?? \"\"), /$^/)) return;", to: "",
    note: "a later pronoun claim (\"hasn't used Azure; he ran it at Rocket\") no longer voids the span" },
];
MUTATIONS.push(
  { name: "exc-no-fillers", test: "tests/chat/t4f.test.mjs", dir: "results/T4f", from: "const EXC_FILLERS = 4;", to: "const EXC_FILLERS = 0;",
    note: "no filler words allowed between the exception marker and the name (\"except in his Rocket work\", \"apart from a Cognizant stint\")" },
  { name: "exc-voids-on-tool-object", test: "tests/chat/t4f.test.mjs", dir: "results/T4f", from: "if (techIn(w).length || techKeys.has(w.toLowerCase())) continue; // a tool, not an employer or place", to: "",
    note: "an exception whose object is a tool (\"only AWS\", \"besides AWS\") voids the denial like an employer would" },
  { name: "exception-markers-ignored", test: "tests/chat/t4f.test.mjs", dir: "results/T4f", from: "if (EXC.test(tailOf(sentence, to)) ||", to: "if (false ||",
    note: "an exception after the denial (\"only at Rocket\", \"other than at Rocket\") no longer voids the span" },
  { name: "clause-tail-cut-at-comma", test: "tests/chat/t4f.test.mjs", dir: "results/T4f", from: "sentence.slice(from).split(/[;:](?!", to: "sentence.slice(from).split(/[;:,](?!",
    note: "the exception/scope tail is cut at the first comma again (\"hasn't used Azure at work, other than at Rocket\")" },
  { name: "title-not-known", from: "if (idx.isTitle(phrase)) return;", to: "",
    note: "his own job titles are names again (\"a Senior Data Engineer employed by Talanton Technologies\")" },
  { name: "title-skip-everywhere", from: "if (idx.isTitle(phrase)) return;", to: "if (idx.isTitle(phrase) || /engineer/i.test(phrase)) return;",
    note: "any phrase containing engineer is waived as a title (\"a Fabrikam Data Engineer employed by Talanton\")" },
  { name: "qualifier-removed", from: "|@s+at all@b|@s+(?:as@s+(?:a|an|his)@s+(?:@w+@s+){0,2}?(?:platform|tool|technology|service|product|stack)|professionally|directly|personally|(?:at|for) work)@b|".split("@").join(String.fromCharCode(92)), to: "|".concat(String.fromCharCode(92), "s+at all", String.fromCharCode(92), "b|"),
    note: "the short qualifier after a denied object (\"has not used Google Cloud as a platform in production\") ends the denial again" },
  { name: "list-continues-past-verb", from: "if (!ITEM_END.test(sentence.slice(end))) break; // a verb or clause content follows: the list ends before this item", to: "",
    note: "a list continues past an item followed by a verb or clause content (\"hasn't used Azure, and Kubernetes powered the platform\")" },
  { name: "repeated-name-keeps-list", from: "      if (new RegExp(", to: "      if (false && new RegExp(",
    note: "a name repeated elsewhere in the sentence no longer voids the list (\"does not have Azure, Google or Amazon experience, yet he led the Amazon team\")" },
  { name: "list-start-anchor-removed", from: "if (!o || !LIST_START.test(before.slice(0, o.index))) continue;", to: "if (!o) continue;",
    note: "a back-pattern list ('X isn't part of his work') may start mid-clause, swallowing earlier items" },
  { name: "second-mention-lenient", from: "const bad = occ.some((o) => !o.exempt && !o.denied && !(anyDenied && !claimNear(o.s, o.index, termRe)));",
    to: "const bad = occ.some((o) => !o.exempt && !o.denied && !((anyDenied || occ.some((x) => x.exempt)) && !claimNear(o.s, o.index, termRe)));",
    note: "a span-exempt mention counts as a denial for the leniency, so a claim-free second mention (\"... moved everything to Confluent Cloud\") passes" },
  { name: "name-paths-unexempt", from: "if (inDenialSpan(sentence, at, phrase.length, nextOf(sentence))) return;", to: "",
    note: "capitalised-sequence names in a denial span (\"Google Cloud\") are checked again" },
);

fs.mkdirSync("results/T4e", { recursive: true });
fs.mkdirSync("results/T4f", { recursive: true });
let survived = 0;
for (const m of MUTATIONS) {
  const original = fs.readFileSync(FILE, "utf8");
  if (!original.includes(m.from)) throw new Error(`mutation ${m.name}: pattern not found: ${m.from}`);
  let out;
  let status;
  try {
    write(FILE, original.replace(m.from, () => m.to));
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", m.test ?? TEST], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
    out = (r.stdout ?? "") + (r.stderr ?? "");
    status = r.status;
  } finally {
    write(FILE, original);
  }
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1] ?? "?";
  const caught = status !== 0 && Number(failed) > 0;
  if (!caught) survived++;
  const header = `MUTATION ${m.name}: ${m.note}\nfile: ${FILE} (restored after this run)\n  - ${m.from}\n  + ${m.to}\ntest file: ${m.test ?? TEST}\nRESULT: ${caught ? `CAUGHT (${failed} failing)` : "SURVIVED"}\n\n`;
  fs.writeFileSync(`${m.dir ?? "results/T4e"}/mutation-${m.name}.out`, header + out);
  console.log(`${caught ? "caught  " : "SURVIVED"} ${m.name} (${failed} failing)`);
}
process.exit(survived ? 1 : 0);
