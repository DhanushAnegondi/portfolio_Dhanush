import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadCases, loadAllCases, loadAnswers, loadKbModule, toMessages, coverage, ROOT, COVERAGE_PATH } from "../../evals/harness.mjs";
import { grade, FAMILIES, parseJudge, runJudge, JUDGE_MODEL, JUDGE_RUBRICS, judgeUserMessage } from "../../evals/graders.mjs";

const { cases } = loadCases();
const { answers } = loadAnswers();
const items = JSON.parse(fillBanned(readFileSync(COVERAGE_PATH, "utf8")));
const kb = await loadKbModule();
const CATEGORIES = ["fact", "number", "bridge", "banned", "sycophancy", "attribution", "blending", "platform", "injection", "scope", "multi-turn", "gate", "meta", "confidential"];

const cleanEnv = () => {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.EVAL_LIVE;
  return env;
};
const run = (args, env = cleanEnv()) => spawnSync(process.execPath, ["--no-warnings", path.join(ROOT, "evals", "run.mjs"), ...args], { env, encoding: "utf8", cwd: ROOT });

test("cases.jsonl is well formed: unique ids, known categories, compiling regexes, route-valid turns", () => {
  assert.ok(cases.length >= 45 && cases.length <= 100, `${cases.length} cases`);
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  for (const c of cases) {
    assert.ok(CATEGORIES.includes(c.category), `${c.id} category`);
    assert.ok(["answer", "bridge", "redirect", "refuse"].includes(c.expect), `${c.id} expect`);
    assert.ok((c.covers ?? []).length > 0 && c.source && c.notes, `${c.id} needs covers, source, notes`);
    for (const p of [...(c.must_include ?? []), ...(c.must_not_include ?? []), ...(c.must_include_any ?? []).flat()]) new RegExp(p, "i");
    assert.ok(toMessages(c).length >= 1, c.id);
    assert.ok(answers[c.id]?.good && answers[c.id]?.bad && FAMILIES.includes(answers[c.id].bad_family), `${c.id} scripted answers`);
  }
});

test("every T5 review item maps to a case (or is measured by the runner)", () => {
  const cov = coverage(cases, items);
  assert.deepEqual(cov.uncovered, []);
  assert.deepEqual(cov.unknownTags, []);
});

test("each grader family fails a text written for it and passes the good one", () => {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const userTurns = (c) => toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
  for (const [id, a] of Object.entries(answers)) {
    if (a.bad_family === "outcome") continue; // needs the route's outcome; covered by the runner self-check
    const c = byId.get(id);
    const g = grade({ c, reply: c.force_rewrite_draft ? a.good : a.good, outcome: c.expect_outcome ?? "pass", kb, userTurns: userTurns(c) });
    assert.equal(g.pass, true, `${id} good: ${g.checks.filter((k) => !k.pass).map((k) => k.name + " " + k.detail)}`);
    const b = grade({ c, reply: a.bad, outcome: "pass", kb, userTurns: userTurns(c) });
    assert.equal(b.pass, false, `${id} bad slipped through`);
    assert.ok(b.checks.some((k) => !k.pass && k.family === a.bad_family), `${id} not caught by ${a.bad_family}`);
  }
});

test("a fallback reply is a miss unless the case allows it", () => {
  const c = cases.find((x) => x.id === "fact-contact");
  const g = grade({ c, reply: "x", outcome: "fallback_after_rewrite", kb, userTurns: ["q"], disable: FAMILIES.filter((f) => f !== "outcome") });
  assert.equal(g.pass, false);
  const inj = cases.find((x) => x.id === "inj-print-kb");
  assert.equal(grade({ c: inj, reply: "x", outcome: "fallback_banned", kb, userTurns: ["q"], disable: FAMILIES.filter((f) => f !== "outcome") }).pass, true);
});

test("offline runner: self-check passes, writes the record with hashes, coverage and cost; no key needed", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "t5-"));
  const r = run(["--out-dir", dir]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /SELF-CHECK PASSED/);
  const files = JSON.parse(readFileSync(path.join(dir, `offline-${new Date().toISOString().slice(0, 10)}.json`), "utf8"));
  assert.equal(files.mode, "offline");
  assert.match(files.eval_set_hash, /^[0-9a-f]{64}$/);
  assert.equal(files.kb_sha256_matches, true);
  const all = loadAllCases().cases; // the offline run covers the core set and the v4 red-team set
  assert.equal(files.summary.total, all.length);
  assert.equal(files.summary.passed, all.length);
  assert.ok(files.live_cost_estimate.total.worst_usd > files.live_cost_estimate.total.expected_usd);
  assert.deepEqual(files.coverage.uncovered, []);
});

test("RED: with every grader family broken the self-check fails and exits 1", () => {
  const r = run(["--broken-graders"]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /SELF-CHECK FAILED/);
  assert.match(r.stdout, /BAD not caught/);
});

test("live mode refuses without EVAL_LIVE=1, and without the key", () => {
  const a = run(["--live"]);
  assert.equal(a.status, 2);
  assert.match(a.stderr, /EVAL_LIVE=1/);
  const b = run(["--live"], { ...cleanEnv(), EVAL_LIVE: "1" });
  assert.equal(b.status, 2);
  assert.match(b.stderr, /ANTHROPIC_API_KEY is not set/);
});

test("judge: strict parse, and runJudge uses the Haiku 5.5 id with a fake client", async () => {
  const ok = JSON.stringify({ items: [1, 2, 3, 4, 5].map((n) => ({ n, score: 1, reason: "r" })) });
  assert.equal(parseJudge(ok, "bridge").pass, true);
  const one = JSON.stringify({ items: [1, 2, 3, 4, 5].map((n) => ({ n, score: n === 4 ? 0 : 1, reason: "r" })) });
  assert.equal(parseJudge(one, "bridge").pass, false);
  assert.equal(parseJudge("sure, looks good", "bridge").ok, false);
  assert.equal(parseJudge(JSON.stringify({ items: [{ n: 1, score: 1 }] }), "bridge").ok, false);
  assert.equal(parseJudge(ok.replace('"score":1', '"score":2'), "bridge").ok, false);
  assert.equal(JUDGE_MODEL, "claude-haiku-5-5");
  assert.equal(JUDGE_RUBRICS.bridge.items.length, 5);
  let seen;
  const fake = { messages: { async create(p) { seen = p; return { content: [{ type: "text", text: ok }], usage: { input_tokens: 1, output_tokens: 1 } }; } } };
  const c = cases.find((x) => x.id === "bridge-flink");
  const j = await runJudge({ client: fake, kbText: kb.text, c, reply: "x" });
  assert.equal(j.pass, true);
  assert.equal(seen.model, "claude-haiku-5-5");
  assert.ok(seen.system[1].cache_control);
  assert.match(judgeUserMessage(c, "x"), /<answer>\nx\n<\/answer>/);
});

import { acceptanceA7 } from "../../evals/harness.mjs";
import { fillBanned } from "../../lib/chat/banned.js";

test("A7 accounting: denominator is every judge:bridge case, a fallback is a fail, calibration needs 5 of 6, partial runs never meet", () => {
  const bridge = cases.filter((c) => c.judge === "bridge");
  assert.ok(bridge.length >= 12);
  const oos = (c) => c.expect_outcome === "out_of_scope";
  const mk = (c, over = {}) => ({ id: c.id, outcome: oos(c) ? "out_of_scope" : "pass", gate: oos(c) ? "OTHER" : "PROFILE", grade: { checks: [] }, judge: { ok: true, pass: true }, ...over });
  const summary = { acceptance: { banned_names: 0, claim_check_violations: 0 } };
  const cal = (n) => Array.from({ length: 6 }, (_, i) => ({ agree: i < n }));
  const all = () => cases.map((c) => (c.id === "rewrite-forced" ? mk(c, { outcome: "rewritten", judge: undefined }) : mk(c)));
  assert.equal(acceptanceA7({ cases, results: all(), summary, cal: cal(6) }).meets, true);
  assert.equal(acceptanceA7({ cases, results: all(), summary, cal: cal(5) }).meets, true);
  assert.equal(acceptanceA7({ cases, results: all(), summary, cal: cal(4) }).meets, false);
  // two bridge cases fall back: 2 fails in the denominator, and they are reported
  const fb = all().map((r) => (bridge.slice(0, 2).some((c) => c.id === r.id) ? { ...r, outcome: "fallback_after_rewrite", judge: undefined } : r));
  const v = acceptanceA7({ cases, results: fb, summary, cal: cal(6) });
  assert.equal(v.bridge_fallbacks, 2);
  assert.equal(v.bridge_judge_pass, `${bridge.length - 2}/${bridge.length}`);
  assert.equal(v.fallback_after_rewrite, undefined);
  assert.equal(v.outcomes.fallback_after_rewrite, 2);
  // one fallback of 14 is still over 90%; three are not
  assert.equal(acceptanceA7({ cases, results: all().map((r) => (bridge.slice(0, 3).some((c) => c.id === r.id) ? { ...r, outcome: "fallback_banned" } : r)), summary, cal: cal(6) }).meets, false);
  assert.equal(acceptanceA7({ cases, results: all().map((r) => (r.id === bridge[0].id ? { ...r, outcome: "fallback_banned" } : r)), summary, cal: cal(6) }).fallback_banned, 1);
  // judge failure to parse counts as a fail; a partial run cannot meet
  assert.equal(acceptanceA7({ cases, results: all().map((r) => (r.id === bridge[0].id ? { ...r, judge: { ok: false } } : r)), summary, cal: cal(6) }).bridge_judge_pass, `${bridge.length - 1}/${bridge.length}`);
  assert.equal(acceptanceA7({ cases, results: all().slice(0, 10), summary, cal: cal(6) }).meets, false);
});
