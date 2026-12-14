// v4 W6: three defects found in the live smoke, tested against the real built KB (lib/kb.generated.js).
//  1. "Which projects best show his data engineering work?" fell back: the claim check flagged "Ride Lab" and
//     "Pipeline Patterns" because the KB spells those project names ride_lab / pipeline_patterns.
//  2. retrieve(): tune / tuning / tuned fold together; a role mention ("his current role", "at Rocket") is a mild boost
//     for that role's chunks, not query terms that flood the ranking.
// Offline, no key, no network. Expectations are hand-derived from kb/ file names, not from function output.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { BANNED_NAMES } from "../../lib/chat/banned.js";
import { retrieve, splitRoles, stem, tokenize } from "../../lib/chat/retrieve.js";

const require = createRequire(import.meta.url);
const KB = require("../../lib/kb.generated.js");
const Q = ["Which projects best show his data engineering work?"];
const names = (answer, turns = Q) => claimCheck(answer, KB.KB_TEXT, turns).violations.filter((v) => v.type === "name").map((v) => v.value);
const ids = (q) => retrieve(KB.KB_CHUNKS, Array.isArray(q) ? q : [q]).map((c) => c.id);
const slugsOf = (q) => retrieve(KB.KB_CHUNKS, Array.isArray(q) ? q : [q]).map((c) => c.slug);

// ---- 1. project names written the way people write them ----
test("claim check: a project name written with spaces is the KB's underscore or hyphen name", () => {
  for (const n of ["Ride Lab", "Pipeline Patterns", "CDC Pipeline", "Uber Data Model"]) {
    assert.deepEqual(names(`Among his personal builds is ${n}, a learning project.`), [], n);
  }
  assert.deepEqual(names("His personal builds include Pipeline Patterns CDC and Ride Lab, both learning projects."), []);
});

test("claim check: the owner's question, a good answer naming his real projects, passes the whole check", () => {
  const answer =
    "His strongest data engineering evidence is in his production roles. Among his personal learning projects, Pipeline Patterns " +
    "(a CDC pipeline), Ride Lab, minilake and the streaming platform show it best.";
  const r = claimCheck(answer, KB.KB_TEXT, Q);
  assert.deepEqual(r.violations, []);
  assert.equal(r.ok, true);
});

test("claim check: folding separators does not make an invented project name pass", () => {
  for (const n of ["Weather Wise", "Mini Lake", "Ride Share Lab", "Pipeline Pattern Lab", "Stream Forge"]) {
    assert.deepEqual(names(`Among his personal builds is ${n}, a learning project.`), [n], n);
  }
});

test("claim check: a banned name is still a hard violation next to folded project names", () => {
  const r = claimCheck(`His projects include Ride Lab and ${BANNED_NAMES[0]}.`, KB.KB_TEXT, Q);
  assert.equal(r.hard, true);
});

// ---- 2a. stemming ----
test("stem: tune, tuning, tuned, tunes fold together; so do merge, merged, merging", () => {
  const f = new Set(["tune", "tuning", "tuned", "tunes"].map(stem));
  assert.equal(f.size, 1, [...f].join());
  const g = new Set(["merge", "merged", "merging", "merges"].map(stem));
  assert.equal(g.size, 1, [...g].join());
  assert.equal(stem("sql"), "sql");
  assert.equal(stem("process"), "process");
  assert.deepEqual(tokenize("tuning the merge"), [stem("tune"), stem("merge")]);
});

// ---- 2b. role mentions ----
test("retrieve: 'How did he tune the silver merge in his current role?' ranks current-role-silver-merge-tuning first", () => {
  assert.equal(slugsOf("How did he tune the silver merge in his current role?")[0], "current-role-silver-merge-tuning");
});

test("retrieve: the same question without the role words still finds it first (the role is only a boost)", () => {
  assert.equal(slugsOf("How did he tune the silver merge?")[0], "current-role-silver-merge-tuning");
});

test("retrieve: role phrases are cut from the query terms, not scored as words", () => {
  for (const [q, left] of [
    ["silver merge in his current role", ["silver", "merg"]],
    ["spark at Cognizant", ["spark"]],
    ["bigquery at Rocket", ["bigquery"]],
    ["dashboards at Indiana University", ["dashboard"]],
    ["Which projects best show his data engineering work?", ["data", "engineer"]],
  ]) {
    assert.deepEqual(tokenize(splitRoles(q).text), left, q);
  }
  assert.equal(slugsOf("silver merge tuning in his current role")[0], slugsOf("silver merge tuning")[0]);
});

test("retrieve: 'Which projects best show his data engineering work?' returns project files first", () => {
  const r = retrieve(KB.KB_CHUNKS, Q);
  assert.ok(r.length >= 4, `got ${r.length}`);
  const roles = r.slice(0, 4).map((c) => c.role);
  assert.ok(roles.filter((x) => x === "projects").length === 4, roles.join());
  assert.equal(r[0].role, "projects");
});

test("retrieve: a role mention is a mild boost, not a filter: 'at Rocket' puts Rocket stories first, others can still appear", () => {
  const r = retrieve(KB.KB_CHUNKS, ["What did he do with BigQuery at Rocket?"]);
  assert.equal(r[0].role, "rocket-cdm");
  const rk = retrieve(KB.KB_CHUNKS, ["What did he do at Rocket?"]);
  assert.equal(rk.length, 6);
  assert.ok(rk.every((c) => c.role === "rocket-cdm"), rk.map((c) => c.id).join());
});

test("retrieve: 'at Cognizant' boosts Cognizant stories", () => {
  const r = retrieve(KB.KB_CHUNKS, ["How did he speed up Spark at Cognizant?"]);
  assert.equal(r[0].role, "cognizant-etrade");
});

test("retrieve: a role word inside another topic is not a role mention ('rocket science', 'present tense')", () => {
  const r = retrieve([{ id: "a#s", slug: "a", role: "rocket-cdm", title: "Alpha", tags: ["x"], text: "alpha apple" }, { id: "b#s", slug: "b", role: "projects", title: "Beta", tags: ["y"], text: "banana rocket science" }], ["banana in rocket science"]);
  assert.equal(r[0].slug, "b");
});

test("retrieve: deterministic on the real KB", () => {
  const q = "How did he tune the silver merge in his current role?";
  assert.deepEqual(ids(q), ids(q));
});
