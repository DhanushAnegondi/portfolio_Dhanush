// v4 W2 mutation checks. Usage: node tests/chat/mutate-v4-w2.mjs
// Each mutation breaks one rule of the retrieval, stream, KB build, KB check or quota code, runs the suite that owns the
// rule, expects a failure, restores the file and verifies the restore by sha256. Output goes to
// results/v4/W2-mutation-<name>.txt and results/v4/W2-mutation-summary.txt. Exit 1 if a mutation survives or a file is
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

const R = "tests/chat/retrieve.test.mjs";
const P = "tests/chat/v4-prompt.test.mjs";
const S = "tests/chat/v4-stream.test.mjs";
const L = "tests/chat/v4-kb-loader.test.mjs";
const B = "tests/kb/build-kb-chunks.test.mjs";
const C = "tests/kb/check-kb-stories.test.mjs";
const Q = "tests/chat/quota.test.mjs";

const MUTATIONS = [
  { name: "retrieve-per-file-cap-off", file: "lib/chat/retrieve.js", from: "for (let allowed = 1; allowed <= Math.max(1, perFile); allowed++) {", to: "for (let allowed = 1; allowed <= 99; allowed++) {", tests: [R], note: "a file can fill every place" },
  { name: "retrieve-char-cap-off", file: "lib/chat/retrieve.js", from: "if (chars + size > maxChars) continue;", to: "", tests: [R], note: "passages can pass 14,000 characters" },
  { name: "retrieve-title-weight-1", file: "lib/chat/retrieve.js", from: "titleWeight: 3,", to: "titleWeight: 1,", tests: [R], note: "a title hit counts no more than a body hit" },
  { name: "retrieve-synonyms-off", file: "lib/chat/retrieve.js", from: "for (const s of syn.get(term) ?? []) {", to: "for (const s of []) {", tests: [R], note: "AI no longer finds LLM, RAG or agent work" },
  { name: "retrieve-latest-turn-not-doubled", file: "lib/chat/retrieve.js", from: "const w = i === turns.length - 1 ? LIMITS.latestWeight : 1;", to: "const w = 1;", tests: [R], note: "the latest question counts no more than the first" },
  { name: "prompt-passages-not-attached", file: "lib/chat/answer.js", from: "const modelMessages = withPassages(messages, found);", to: "const modelMessages = messages;", tests: [P, S], note: "the model never sees the retrieved passages" },
  { name: "prompt-system-uses-all-text", file: "lib/chat/answer.js", from: "const system = buildSystem(kb.core ?? kb.text);", to: "const system = buildSystem(kb.text);", tests: [P], note: "the whole corpus goes into the cached system block" },
  { name: "prompt-rule-5-lists-aws-again", file: "lib/chat/prompt.js", from: "A tool or technique the knowledge base lacks, Azure for example, is handled by rule 6.", to: "A tool or technique he lacks, cloud platforms such as AWS, Azure or GCP included, is handled by rule 6.", tests: [P], note: "AWS and GCP are treated as skills he lacks" },
  { name: "stream-search-stage-dropped", file: "lib/chat/answer.js", from: 'stage({ type: "stage", stage: "write" });', to: "", tests: [S], note: "the write step is never reported" },
  { name: "stream-slot-never-released", file: "lib/chat/handler.js", from: "await held?.release?.();", to: "", tests: [S], note: "the in-flight slot of a streamed request is held for good" },
  { name: "stream-error-not-refunded", file: "lib/chat/handler.js", from: "          await refund();\n          final = { failed: failure(err) };", to: "          final = { failed: failure(err) };", tests: [S], note: "a failed streamed question is still charged" },
  { name: "stream-sources-not-scrubbed", file: "lib/chat/sources.js", from: "if (hasBannedText(`${c.slug}\\n${c.title}\\n${c.role}`)) continue;", to: "", tests: [S], note: "a source title with a banned name is shown" },
  { name: "stream-sources-not-distinct", file: "lib/chat/sources.js", from: "if (!c?.slug || seen.has(c.slug)) continue;", to: "if (!c?.slug) continue;", tests: [S], note: "one file is listed twice" },
  { name: "loader-chunks-dropped", file: "lib/chat/kb.js", from: "...(chunks.length ? { chunks } : {}),", to: "", tests: [L], note: "the route never gets the retrieval corpus" },
  { name: "build-core-keeps-stories", file: "scripts/build-kb.mjs", from: "const core = parts.filter((_, i) => !isStory(files[i].rel)).join(\"\\n\");", to: "const core = parts.join(\"\\n\");", tests: [B], note: "the cached prompt carries the whole corpus" },
  { name: "build-chunk-split-dropped", file: "scripts/build-kb.mjs", from: "const parts = body.split(/^(?=## )/m).filter((p) => p.startsWith(\"## \"));", to: "const parts = [body];", tests: [B], note: "a story is one big chunk" },
  { name: "check-duplicate-slug-allowed", file: "scripts/check-kb.mjs", from: "else if (slugs.has(slug))", to: "else if (false)", tests: [C], note: "two stories with one slug pass the gate" },
  { name: "check-role-set-open", file: "scripts/check-kb.mjs", from: '"role" in fm && !STORY_ROLES.has(value("role"))', to: "false", tests: [C], note: "a story can claim any role" },
  { name: "quota-back-to-3", file: "lib/chat/quota.js", from: "perVisitor: 5,", to: "perVisitor: 3,", tests: [Q, "tests/chat/pipeline.test.mjs"], note: "the visitor quota is 3 again" },
  { name: "turn-cap-back-to-3", file: "lib/chat/config.js", from: "export const MAX_TURNS = 5;", to: "export const MAX_TURNS = 3;", tests: ["tests/chat/guards.test.mjs", "tests/chat/pipeline.test.mjs"], note: "the turn cap is 3 again" },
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
  fs.writeFileSync(`results/v4/W2-mutation-${m.name}.txt`, `# ${m.name}: ${m.note}\n# file ${m.file}\n# tests ${m.tests.join(" ")}\n# exit ${r.status}\n${out}`);
  const failed = (out.match(/^ℹ fail (\d+)/m) ?? [])[1];
  const killed = r.status !== 0;
  if (!killed || !restored) bad++;
  summary.push(`${killed ? "KILLED" : "SURVIVED"} ${m.name}: ${failed ?? "?"} failing tests${restored ? "" : " ; FILE NOT RESTORED"} (${m.note})`);
}
if (!ONLY) fs.writeFileSync("results/v4/W2-mutation-summary.txt", summary.join("\n") + "\n");
console.log(summary.join("\n"));
process.exit(bad ? 1 : 0);
