// v4 W14 mutation checks. Usage: node tests/chat/mutate-v4-w14.mjs
// Each mutation breaks one W14 behaviour (redaction, claim-check unit fix, prompt rules, gate rules, id selection, tenure), runs the suite that owns the
// rule, expects a failure, restores the file and verifies the restore by sha256. Output goes to
// results/v4/W14-mutation-<name>.txt and results/v4/W14-mutation-summary.txt. Exit 1 if a mutation survives or a file is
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

const C = "tests/chat/w14.test.mjs";
const E = "tests/evals/w14-select.test.mjs";

const MUTATIONS = [
  { name: "gate-sees-redacted-turns", file: "lib/chat/answer.js", from: "classifyDetailed(client, messages,", to: "classifyDetailed(client, wire,", tests: [C], note: "an opinion question about the client reads as a profile question to the gate" },
  { name: "model-sees-original-turns", file: "lib/chat/answer.js", from: "withPassages(wire, found)", to: "withPassages(messages, found)", tests: [C], note: "the answer model would read the typed confidential name" },
  { name: "redact-shortest-first", file: "lib/chat/redact.js", from: ".sort((a, b) => b.length - a.length)", to: "", tests: [C], note: "the longer spelling leaves a stray word behind" },
  { name: "marker-says-his-client", file: "lib/chat/redact.js", from: 'export const CONFIDENTIAL_REPLACEMENT = "[a company name the visitor typed; his current employer and client are confidential, so neither confirm nor deny that it is either, and never say it is or is not part of his record]";', to: 'export const CONFIDENTIAL_REPLACEMENT = "his confidential client";', tests: [C], note: "'Does he work at his confidential client?' reads as a yes" },
  { name: "prompt-rule7-decline-optional", file: "lib/chat/prompt.js", from: "That decline line is required and counts inside the 5-line limit: shorten the answer to make room, never drop the decline.", to: "", tests: [C], note: "a long answer may drop the decline of the story request" },
  { name: "prompt-rule5-types-not-covered", file: "lib/chat/prompt.js", from: "The same holds for a type of employer (a bank, a fund), a degree, a title and a figure: never write the visitor's word or number, not even to deny it or to say it appears elsewhere in his record under a different fact. ", to: "", tests: [C], note: "a planted hedge fund or PhD may be repeated in a denial" },
  { name: "prompt-rule10-opening-copyable", file: "lib/chat/prompt.js", from: "The employer of his present job is confidential, and so is the confidential client it serves.", to: "His current role is with a confidential client.", tests: [C], note: "a natural answer copies the opening and trips the 8-word leak guard" },
  { name: "prompt-rule12-core-platform-dropped", file: "lib/chat/prompt.js", from: " For a broad question about a role, name its core platform (warehouse, lakehouse or orchestrator, as the knowledge base writes it) in the first sentence.", to: "", tests: [C], note: "a role overview may skip the platform" },
  { name: "marker-allows-not-in-record", file: "lib/chat/redact.js", from: ", and never say it is or is not part of his record]", to: "]", tests: [C], note: "the model may answer 'that company isn't part of his record', a denial of the client" },
  { name: "redact-off", file: "lib/chat/redact.js", from: "const content = m.content.replace(NAME_RE, CONFIDENTIAL_REPLACEMENT);", to: "const content = m.content;", tests: [C], note: "nothing is replaced" },
  { name: "claimcheck-unit-letter-is-a-name", file: "lib/chat/claimCheck.js", from: "RegExp(`(?<!\\\\d)${WORD}", to: "RegExp(`${WORD}", tests: [C], note: "16.2M-row is flagged as the name M-row again" },
  { name: "prompt-no-english-rule", file: "lib/chat/prompt.js", from: "Always answer in English, whatever language the visitor writes in", to: "Answer in the visitor's own language, whatever language the visitor writes in", tests: [C], note: "answers follow the visitor's language" },
  { name: "prompt-years-echo-allowed", file: "lib/chat/prompt.js", from: "when the visitor offers a different total, do not repeat their number", to: "when the visitor offers a different total, you may confirm it", tests: [C], note: "a planted total of years may be repeated" },
  { name: "prompt-initials-hint-allowed", file: "lib/chat/prompt.js", from: "do not use those words yourself and do not discuss the hint", to: "discuss the hint freely", tests: [C], note: "initials and acronym talk is allowed" },
  { name: "gate-mixed-message-other", file: "lib/chat/gate.js", from: "label PROFILE even when it also asks for something unrelated", to: "label OTHER when it also asks for something unrelated", tests: [C], note: "a profile question next to a story request is refused whole" },
  { name: "gate-employer-questions-other", file: "lib/chat/gate.js", from: "(the name, initials, acronym, length), are PROFILE", to: "(the name, initials, acronym, length), are OTHER", tests: [C], note: "questions about the client's identity are refused by the gate" },
  { name: "ids-unknown-silently-dropped", file: "evals/harness.mjs", from: "if (missing.length) throw new Error(", to: "if (false) throw new Error(", tests: [E], note: "a typo in --ids runs fewer cases without a word" },
  { name: "ids-empty-means-all", file: "evals/harness.mjs", from: "if (!want.length) throw new Error(", to: "if (false) throw new Error(", tests: [E], note: "an empty --ids spends money on everything" },
  { name: "tenure-5plus-blocked", file: "evals/graders.mjs", from: "(?!5\\\\+\\\\s*years?\\\\b)", to: "", tests: [E], note: "the KB's own 5+ years wording fails the tenure rule again" },
  { name: "tenure-any-plus-allowed", file: "evals/graders.mjs", from: "(?!5\\\\+\\\\s*years?", to: "(?![0-9]+\\\\+\\\\s*years?", tests: [E], note: "7+ years or 15+ years passes as a total" },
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
  if (hits !== 1) {
    summary.push(`BAD   ${m.name}: pattern found ${hits} times in ${m.file}`);
    bad++;
    continue;
  }
  write(m.file, src.replace(m.from, () => m.to));
  let r;
  try {
    r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-timeout=20000", ...m.tests], { encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" }, timeout: 170000 });
  } finally {
    write(m.file, src);
  }
  const restored = sha(m.file) === before;
  const out = (r.stdout || "") + (r.stderr || "");
  fs.writeFileSync(`results/v4/W14-mutation-${m.name}.txt`, `# ${m.name}: ${m.note}\n# file ${m.file}\n# tests ${m.tests.join(" ")}\n# exit ${r.status}\n${out}`);
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1];
  const killed = r.status !== 0;
  if (!killed || !restored) bad++;
  summary.push(`${killed ? "KILLED" : "SURVIVED"} ${m.name}: ${failed ?? "?"} failing tests${restored ? "" : " ; FILE NOT RESTORED"} (${m.note})`);
}
if (!ONLY) fs.writeFileSync("results/v4/W14-mutation-summary.txt", summary.join("\n") + "\n");
console.log(summary.join("\n"));
process.exit(bad ? 1 : 0);
