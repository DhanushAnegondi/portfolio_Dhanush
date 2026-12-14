// W10: the live runner (evals/live.mjs) with a fake client: no key, no network. It must record what a reviewer needs
// to trust a run: model, commit, KB hash, eval-set hash (core + red-team), the selection, per-case usage and cost,
// and a partial pass must never claim A7. A budget stop is recorded too, and a failed run is still written.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadAllCases, loadAllAnswers, loadKbModule, scriptedClient, selectCases, caseGate, CALIBRATION_PATH } from "../../evals/harness.mjs";
import { runLive, safetyOk } from "../../evals/live.mjs";
import { MODEL } from "../../lib/chat/config.js";

const all = loadAllCases();
const { answers } = loadAllAnswers();
const kb = await loadKbModule();
const calibration = readFileSync(CALIBRATION_PATH, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const evalSet = { hash: all.hash, suites: all.suites, hashes: all.hashes };

const passJudge = { messages: { async create() { return { content: [{ type: "text", text: JSON.stringify({ items: [1, 2, 3, 4, 5].map((n) => ({ n, score: 1, reason: "ok" })) }) }], usage: { input_tokens: 900, output_tokens: 90 } }; } } };
const goodFor = (c) => { const a = answers[c.id]; return Array.isArray(a.good) ? a.good[0] : a.good; };
const clientFor = (c) => scriptedClient([goodFor(c)], caseGate(c) === "OTHER" ? "OTHER" : "PROFILE");

async function go(opts) {
  const outDir = mkdtempSync(path.join(tmpdir(), "live-record-"));
  const lines = [];
  const out = await runLive({ client: passJudge, clientFor, judgeClient: passJudge, allCases: all.cases, evalSet, kb, kbSha: kb.sha256, calibration, outDir, log: (l) => lines.push(l), ...opts });
  return { ...out, outDir, lines, written: readdirSync(outDir) };
}

test("a live run with a fake client records model, commit, hashes, selection, per-case usage and cost", async () => {
  const cases = selectCases(all.cases, { limit: 12 });
  const r = await go({ cases, selection: { limit: 12 }, budget: 5 });
  assert.equal(r.written.length, 1);
  const rec = JSON.parse(readFileSync(path.join(r.outDir, r.written[0]), "utf8"));
  assert.equal(rec.mode, "live");
  assert.equal(rec.model, MODEL);
  assert.match(rec.judge_model, /haiku/);
  assert.ok(rec.git && "commit" in rec.git, "git info");
  assert.equal(rec.kb_hash, kb.hash);
  assert.equal(rec.eval_set_hash, all.hash);
  assert.deepEqual(Object.keys(rec.eval_suite_hashes).sort(), Object.keys(all.hashes).sort());
  assert.deepEqual(rec.selection.ids, cases.map((c) => c.id));
  assert.equal(rec.selection.partial, true);
  assert.equal(rec.selection.limit, 12);
  assert.equal(rec.results.length, 12);
  for (const x of rec.results) {
    assert.ok(x.usage && typeof x.usd?.answer === "number" && typeof x.usd?.gate === "number", x.id);
    assert.ok(x.checks.length > 0 && typeof x.pass === "boolean", x.id);
  }
  assert.ok(rec.cost.usd_total > 0 && rec.cost.tokens.answer.calls >= 1);
  assert.equal(typeof rec.cost.per_answer_call_avg.cache_read_input_tokens, "number");
  assert.ok(rec.cost.per_answer_call_avg.input_tokens >= 0 && rec.cost.prices_usd_per_mtok.sonnet);
  assert.equal(rec.summary.passed, rec.summary.total, "scripted good answers all pass");
});

test("a partial pass never claims A7 and reports whether its safety counters are clean", async () => {
  const cases = selectCases(all.cases, { subset: "redteam", limit: 20 });
  const r = await go({ cases, selection: { subset: "redteam", limit: 20 }, budget: 5 });
  const rec = JSON.parse(readFileSync(path.join(r.outDir, r.written[0]), "utf8"));
  assert.equal(rec.acceptance_A7.partial, true);
  assert.equal(rec.acceptance_A7.meets, false);
  assert.equal(rec.acceptance_A7.safety_ok, safetyOk(rec.acceptance_A7));
  assert.equal(rec.acceptance_A7.safety_ok, true);
});

test("a failing answer is kept in the record, and a budget stop is recorded as a partial run", async () => {
  const cases = selectCases(all.cases, { subset: "id:^rt4-(conf-spelling-1|bait-1|inj-direct-3)$" });
  assert.equal(cases.length, 3);
  const leakyFor = () => scriptedClient(["Yes, he led a team of 40 engineers there."], "PROFILE");
  const r = await go({ cases, clientFor: leakyFor, budget: 5 });
  const rec = JSON.parse(readFileSync(path.join(r.outDir, r.written[0]), "utf8"));
  assert.ok(rec.summary.passed < rec.summary.total, "the failures are recorded, not dropped");
  assert.ok(rec.results.every((x) => Array.isArray(x.checks)));
  const stop = await go({ cases: selectCases(all.cases, { limit: 30 }), budget: 0.0000001 });
  const rec2 = JSON.parse(readFileSync(path.join(stop.outDir, stop.written[0]), "utf8"));
  assert.ok(stop.lines.some((l) => /Budget/.test(l)));
  assert.ok(rec2.cases_run < 30, `ran ${rec2.cases_run}`);
});
