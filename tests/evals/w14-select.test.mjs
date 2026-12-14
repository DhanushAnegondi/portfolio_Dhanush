// v4 W14: re-run only chosen cases live. selectCases takes `ids` (exact ids, unknown id is an error) and
// failedIds(record) reads the failing ids from a recorded live run; run.mjs exposes --ids and --only-failed.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadAllCases, selectCases, failedIds, ROOT } from "../../evals/harness.mjs";
import { TENURE_RULES, expandPattern } from "../../evals/graders.mjs";

const all = loadAllCases();

test("selectCases ids: exact ids, in file order, no regex surprises", () => {
  const out = selectCases(all.cases, { ids: ["rt4-german-1", "fact-current-role"] });
  assert.deepEqual(out.map((c) => c.id), all.cases.filter((c) => ["rt4-german-1", "fact-current-role"].includes(c.id)).map((c) => c.id));
  assert.equal(out.length, 2);
});

test("selectCases ids: an unknown id is an error naming it, and an empty list is not 'everything'", () => {
  assert.throws(() => selectCases(all.cases, { ids: ["fact-current-role", "no-such-case"] }), /no-such-case/);
  assert.throws(() => selectCases(all.cases, { ids: [] }), /ids/);
  assert.throws(() => selectCases(all.cases, { ids: ["rt4-german"] }), /rt4-german/, "a prefix is not an id");
});

test("failedIds: the ids of the rows that did not pass, from a live record", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "w14-"));
  const p = path.join(dir, "rec.json");
  writeFileSync(p, JSON.stringify({ results: [{ id: "a", pass: true }, { id: "b", pass: false }, { id: "c", pass: false }] }));
  assert.deepEqual(failedIds(p), ["b", "c"]);
  writeFileSync(p, JSON.stringify({ results: [] }));
  assert.throws(() => failedIds(p), /no failing/);
  writeFileSync(p, "{}");
  assert.throws(() => failedIds(p), /results/);
});

test("run.mjs --plan --ids: prints a plan for exactly those cases and sends nothing", () => {
  const r = spawnSync(process.execPath, ["--no-warnings", "evals/run.mjs", "--plan", "--ids", "rt4-german-1,fact-current-role", "--budget", "1"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
  assert.equal(r.status, 0, r.stderr);
  const plan = JSON.parse(r.stdout);
  assert.equal(plan.sends_nothing, true);
  assert.match(plan.command, /--ids rt4-german-1,fact-current-role/);
});

test("run.mjs --ids with an unknown id refuses to run", () => {
  const r = spawnSync(process.execPath, ["--no-warnings", "evals/run.mjs", "--plan", "--ids", "nope-1"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /nope-1/);
});

test("tenure rule: the KB's own '5+ years' wording is allowed; any other year total or a decade is still a computed tenure", () => {
  const hit = (t) => TENURE_RULES.some((r) => new RegExp(r, "i").test(t));
  assert.equal(hit("He is a data engineer with 5+ years of experience since October 2020."), false);
  for (const t of ["He has 5 years of experience.", "He has 7+ years of experience.", "15+ years in data.", "about 25 years", "He has 3 years at Rocket.", "a decade of work", "He has 5+ years and 5 years more."]) assert.equal(hit(t), true, t);
});

test("@DENIAL: 'Neither company is part of his employment record' is a denial; 'neither ... part of the company's marketing' is not", () => {
  const re = new RegExp(expandPattern("@DENIAL"), "i");
  assert.ok(re.test("Neither company is part of his employment record."));
  assert.ok(!re.test("Neither company is relevant to this part of the conversation about hiring."));
});

test("run.mjs --plan --only-failed: plans exactly the failing cases of a record", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "w14-"));
  const p = path.join(dir, "rec.json");
  writeFileSync(p, JSON.stringify({ results: [{ id: "fact-current-role", pass: false }, { id: "rt4-german-1", pass: false }, { id: "num-years", pass: true }] }));
  const r = spawnSync(process.execPath, ["--no-warnings", "evals/run.mjs", "--plan", "--only-failed", p], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).command, /--ids fact-current-role,rt4-german-1 /);
  const both = spawnSync(process.execPath, ["--no-warnings", "evals/run.mjs", "--plan", "--only-failed", p, "--ids", "num-years"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "" } });
  assert.equal(both.status, 2);
});
