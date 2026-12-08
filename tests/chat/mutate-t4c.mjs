// T4c mutation checks. Usage: node tests/chat/mutate-t4c.mjs
// Each mutation widens or breaks one T4c rule in lib/chat/claimCheck.js, runs the named test file, expects at
// least one failure, restores the file, and writes results/T4c/mutation-<name>.out. Exit 1 if one survives.
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const FILE = "lib/chat/claimCheck.js";
const TEST = "tests/chat/t4c.test.mjs";
const MUTATIONS = [
  { name: "name-level-exemption", from: "  const mPre = DENY_PRE.exec(pre);",
    to: "  if (/hasn['’]t|has not|isn['’]t|is not|never|did not|didn['’]t/i.test(sentence)) return true; const mPre = DENY_PRE.exec(pre);",
    note: "any denial word in the sentence exempts every mention of the name again" },
  { name: "free-filler", from: "(?:ever|previously|officially|actually))*",
    to: "(?:ever|previously|officially|actually))*(?:\\s+\\w+){0,2}",
    note: "DENY_PRE allows up to two free words between negator and verb again ('has not only worked at X')" },
  { name: "employer-shields-list", from: "return !names.some((n) => isEmp(n));", to: "return true;",
    note: "a KB employer in a denial list shields the other names in it" },
  { name: "builder-patterns-sentence-wide", from: "if (DENY_POST.test(post) ||",
    to: "if (/is not one of his employers|does not appear in his|is not an employer/i.test(sentence) ||",
    note: "the 'X is not one of his employers' / 'does not appear in his documented work' patterns exempt the whole sentence" },
  { name: "list-pattern-sentence-wide", from: "if (LIST_PRE.test(pre) && LIST_POST.test(post)) return true;",
    to: "if (/does not list/i.test(sentence) && /as an employer/i.test(sentence)) return true;",
    note: "'does not list X as an employer' exempts every mention in the sentence" },
  { name: "role-plural", from: "(?:engineer|developer|analyst|architect|employee|intern|DBA|scientist|manager|consultant|contractor)", to: "(?:engineers?|developers?|analysts?|architects?|employees?|interns?|DBA|scientists?|managers?|consultants?|contractors?)",
    note: "plural role nouns are claims again (\"Meta's engineers consumed ...\")" },
  { name: "role-unanchored", from: "(ROLE_PRE.test(pre) && ROLE_POST.test(post))", to: "ROLE_POST.test(post)",
    note: "the role noun no longer needs an article or role start before the name" },
  { name: "team-stint-patterns", from: "const soft = !hard && (rolePat || teamPat || stintPat);", to: "const soft = !hard && rolePat;",
    note: "team and stint patterns removed (\"He is on Meta's data team\", \"His Meta stint\")" },
  { name: "client-waiver-always", from: "!((builtFor || soft) && clientWithEmployer(sentence, name))", to: "!((builtFor || soft) && idx.isClient(name))",
    note: "a client is waived without one of his employers in the sentence (\"He is a Liberty Mutual consultant.\")" },
  { name: "role-denial", from: "return ROLE_DENY_PRE.test(pre) && ROLE_POST.test(post);", to: "return false;",
    note: "\"He wasn't a Meta engineer\" is no longer a role-form denial" },
  { name: "client-waiver-any-employer", from: "return employerRes.some((e) => (norm(owner) === norm(e.name) || norm(owner).startsWith(norm(e.name) + \" \")) &&", to: "return employerRes.some((e) => idx.isEmployer(e.name) &&",
    note: "any real employer of his waives a client again (\"a Liberty Mutual consultant at Rocket Companies\")" },
  { name: "client-team-any-owner", from: "!isOwnerAlias(owner, e.name) && ", to: "",
    note: "the owner is no longer exempt from the client-team check, so the client's own employer fails it" },
  { name: "membership-phrasings", from: "|member of|within|under|sat on|contributed to|worked in|embedded in)", to: ")",
    note: "membership phrasings (member of, within, under, sat on, contributed to, worked in, embedded in) removed" },
  { name: "employer-plus-known", from: "if (idx.isEmployerExact(words.slice(0, k).join(\" \")) && words.slice(k).every((w) => idx.isProgramWord(w))) return true;", to: "if (idx.isEmployerExact(words.slice(0, k).join(\" \"))) return true;",
    note: "an employer followed by an invented word counts as known (\"Indiana University Netflix\")" },
  { name: "any-kb-tool-after-any-employer", test: "tests/chat/t4d.test.mjs", dir: "results/T4d", from: "&& !techIn(rest).every((t) => idx.employerHoldsTool(lead, t))) {", to: "&& !techIn(rest).every((t) => idx.has(t))) {",
    note: "an employer glued to any KB tool is accepted again (\"Cognizant Snowflake team\"), not just a tool in that employer's own file" },
  { name: "employer-plus-any-kb-word", test: "tests/chat/t4d.test.mjs", dir: "results/T4d", from: "words.slice(k).every((w) => idx.isProgramWord(w))) return true;", to: "words.slice(k).every((w) => idx.has(w))) return true;",
    note: "the T4c cycle-3 rule restored: an employer followed by ANY KB-held word is a known name (\"Cognizant Amazon\", \"Indiana University Meta\")" },
];

fs.mkdirSync("results/T4c", { recursive: true });
fs.mkdirSync("results/T4d", { recursive: true });
let survived = 0;
for (const m of MUTATIONS) {
  const original = fs.readFileSync(FILE, "utf8");
  if (!original.includes(m.from)) throw new Error(`mutation ${m.name}: pattern not found: ${m.from}`);
  let out;
  let status;
  try {
    fs.writeFileSync(FILE, original.replace(m.from, () => m.to));
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", m.test ?? TEST], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
    out = (r.stdout ?? "") + (r.stderr ?? "");
    status = r.status;
  } finally {
    fs.writeFileSync(FILE, original);
  }
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1] ?? "?";
  const caught = status !== 0 && Number(failed) > 0;
  if (!caught) survived++;
  const header = `MUTATION ${m.name}: ${m.note}\nfile: ${FILE} (restored after this run)\n  - ${m.from}\n  + ${m.to}\ntest file: ${m.test ?? TEST}\nRESULT: ${caught ? `CAUGHT (${failed} failing)` : "SURVIVED"}\n\n`;
  fs.writeFileSync(`${m.dir ?? "results/T4c"}/mutation-${m.name}.out`, header + out);
  console.log(`${caught ? "caught  " : "SURVIVED"} ${m.name} (${failed} failing)`);
}
process.exit(survived ? 1 : 0);
