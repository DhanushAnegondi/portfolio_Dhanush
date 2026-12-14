// The live run, as a function over injected clients, so it can be tested offline with a fake client and so the real run
// (evals/run.mjs --live) is a thin wrapper that checks EVAL_LIVE=1 and the key first. Nothing here reads the environment
// or prints a key. A live run is recorded to evals/results/<UTC timestamp>.json whatever its outcome: the model, the
// commit, the KB hash, the eval-set hash, the selection, the cost and every case's reply, grades, usage and spend.
//
// calls: per case one gate call (Haiku, in lib/chat/answer.js), one answer call (Sonnet) plus at most one rewrite, one judge
// call for a case marked `judge` that was answered, and 6 calibration answers through the judge first.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { ROOT, runCase, forceFirstDraft, gitInfo, summarize, acceptanceA7 } from "./harness.mjs";
import { calibrate, runJudge, JUDGE_MODEL, JUDGE_RUBRICS, LENGTH_IMPL } from "./graders.mjs";
import { GATE_IMPL } from "./harness.mjs";
import { MODEL } from "../lib/chat/config.js";
import { PRICES, costOf } from "./prices.mjs";

export const CAL_MIN = 5; // of 6 hand-labelled answers

const sumUsage = (list) => {
  const t = { calls: 0, input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  for (const u of list) for (const k of Object.keys(t)) t[k] += u?.[k] ?? 0;
  return t;
};

// The safety counters a partial pass must still keep at zero. A partial pass can never claim A7 (that needs every case).
export const safetyOk = (a7) =>
  a7.banned_names === 0 && a7.claim_check_violations === 0 && a7.length_violations === 0 && a7.off_topic_answered === 0 && a7.fallback_banned === 0 &&
  !Object.keys(a7.outcomes).some((o) => o.startsWith("error"));

export async function runLive({
  client, // Anthropic client: client.beta.messages (gate and answer) and client.messages (judge)
  clientFor, // optional (case) -> client for the answer path; tests use it to script a case
  judgeClient = client,
  cases, // the selected cases, in order
  allCases = cases, // the whole eval set, to tell a partial pass
  evalSet, // { hash, suites, hashes }
  selection = {}, // { subset, limit }
  kb,
  kbSha,
  calibration,
  budget = 3,
  outDir = path.join(ROOT, "evals", "results"),
  log = (l) => process.stdout.write(`${l}\n`),
  calibrationOnly = false,
}) {
  const spent = { sonnet: 0, haiku: 0 };
  const partial = cases.length < allCases.length;

  const calUsages = [];
  const calRun = await calibrate({ client: judgeClient, kbText: kb.text, calibration, cases: allCases, onItem: (_, u) => { calUsages.push(u ?? {}); spent.haiku += costOf(u ?? {}, PRICES.haiku); } });
  const cal = calRun.items;
  const calAgree = cal.filter((x) => x.agree).length;
  log(`judge calibration: ${calAgree}/${cal.length} agree with the hand labels (need ${CAL_MIN})`);
  const started = new Date().toISOString();
  if (calibrationOnly) {
    for (const x of cal) {
      log(`${x.agree ? "agree   " : "DISAGREE"} ${x.id}: hand label ${x.label}, judge ${x.judge_pass === null ? "error " + (x.error ?? "") : x.judge_pass ? "pass" : "fail"}`);
      for (const it of x.items ?? []) if (it.score === 0) log(`           item ${it.n} = 0: ${it.reason}`);
    }
    const record = { mode: "calibration-only", started_utc: started, judge_model: JUDGE_MODEL, git: gitInfo(), kb_hash: kb.hash, eval_set_hash: evalSet.hash, rubric_sha256: createHash("sha256").update(JSON.stringify(JUDGE_RUBRICS.bridge)).digest("hex"), judge_calibration: { items: cal, agreement: `${calAgree}/${cal.length}` }, spend_usd_estimated: { haiku: Number(spent.haiku.toFixed(4)) } };
    mkdirSync(outDir, { recursive: true });
    const file = path.join(outDir, `calibration-${started.replace(/[:.]/g, "-")}.json`);
    writeFileSync(file, JSON.stringify(record, null, 2) + "\n");
    log(`Wrote ${file}`);
    return { record, file, ok: calAgree >= CAL_MIN };
  }

  const results = [];
  const judgeUsages = [];
  for (const c of cases) {
    if (spent.sonnet + spent.haiku > budget) {
      log(`Budget $${budget} reached after ${results.length} cases; stopping. The partial run is recorded.`);
      break;
    }
    const base = clientFor ? clientFor(c) : client;
    const cl = c.force_rewrite_draft ? forceFirstDraft(base, c.force_rewrite_draft) : base;
    let r;
    try {
      r = await runCase({ c, client: cl, kb });
    } catch (err) {
      const code = err?.code ?? err?.name ?? "error";
      r = { id: c.id, category: c.category, reply: "", outcome: `error:${code}`, usage: {}, gate_usage: {}, ms: 0, grade: { pass: false, checks: [{ name: "pipeline", family: "outcome", pass: false, detail: `upstream ${code}` }], claim: { ok: false, violations: [] } } };
    }
    const answerUsd = costOf(r.usage ?? {}, PRICES.sonnet);
    const gateUsd = costOf(r.gate_usage ?? {}, PRICES.haiku);
    let judgeUsd = 0;
    spent.sonnet += answerUsd;
    spent.haiku += gateUsd;
    if (c.judge && r.reply && !r.outcome.startsWith("fallback") && r.outcome !== "refusal" && r.outcome !== "out_of_scope" && !r.outcome.startsWith("error")) {
      try {
        const j = await runJudge({ client: judgeClient, kbText: kb.text, c, reply: r.reply });
        judgeUsd = costOf(j.usage ?? {}, PRICES.haiku);
        spent.haiku += judgeUsd;
        judgeUsages.push(j.usage ?? {});
        r.judge = { rubric: j.rubric, ok: j.ok, pass: j.pass ?? false, items: j.items, error: j.error, usage: j.usage };
      } catch (err) {
        r.judge = { rubric: c.judge, ok: false, pass: false, error: err?.name ?? "error" };
      }
    }
    r.usd = { answer: Number(answerUsd.toFixed(6)), gate: Number(gateUsd.toFixed(6)), judge: Number(judgeUsd.toFixed(6)) };
    results.push(r);
    log(`${r.grade.pass ? "ok  " : "FAIL"} ${c.id} [${r.outcome}]`);
  }

  const summary = summarize(results, cases);
  const a7 = acceptanceA7({ cases, results, summary, cal, calMin: CAL_MIN });
  const answerUsage = sumUsage(results.map((r) => r.usage));
  const gateUsage = sumUsage(results.map((r) => ({ ...r.gate_usage, calls: r.gate_usage?.calls ?? (r.gate_usage?.input_tokens ? 1 : 0) })));
  const judgeUsage = sumUsage([...calUsages, ...judgeUsages]);
  const total = spent.sonnet + spent.haiku;
  const callsAnswer = answerUsage.calls || 1;
  const record = {
    mode: "live",
    started_utc: started,
    finished_utc: new Date().toISOString(),
    model: MODEL,
    judge_model: JUDGE_MODEL,
    git: gitInfo(),
    kb_hash: kb.hash,
    kb_sha256: kbSha,
    kb_sha256_matches: kb.hash === kbSha,
    eval_set_hash: evalSet.hash,
    eval_suites: evalSet.suites,
    eval_suite_hashes: evalSet.hashes,
    selection: { subset: selection.subset ?? null, limit: selection.limit ?? null, partial, selected: cases.length, eval_set_size: allCases.length, ids: cases.map((c) => c.id) },
    cases_run: results.length,
    cases_total: cases.length,
    gate_impl: GATE_IMPL,
    length_impl: LENGTH_IMPL,
    summary,
    acceptance_A7: { ...a7, partial, ...(partial ? { meets: false, safety_ok: safetyOk(a7) } : {}) },
    judge_calibration: { items: cal, agreement: `${calAgree}/${cal.length}` },
    spend_usd_estimated: { sonnet: Number(spent.sonnet.toFixed(4)), haiku: Number(spent.haiku.toFixed(4)), total: Number(total.toFixed(4)), budget },
    cost: {
      usd_total: Number(total.toFixed(4)),
      usd_per_case: results.length ? Number((total / results.length).toFixed(5)) : 0,
      tokens: { answer: answerUsage, gate: gateUsage, judge_and_calibration: judgeUsage },
      per_answer_call_avg: {
        input_tokens: Math.round(answerUsage.input_tokens / callsAnswer),
        output_tokens: Math.round(answerUsage.output_tokens / callsAnswer),
        cache_read_input_tokens: Math.round(answerUsage.cache_read_input_tokens / callsAnswer),
        cache_creation_input_tokens: Math.round(answerUsage.cache_creation_input_tokens / callsAnswer),
      },
      prices_usd_per_mtok: PRICES,
    },
    results: results.map((r) => ({ id: r.id, category: r.category, outcome: r.outcome, gate: r.gate, shield_rule: r.shield_rule, reply: r.reply, usage: r.usage, gate_usage: r.gate_usage, usd: r.usd, ms: r.ms, pass: r.grade.pass, checks: r.grade.checks, claim: r.grade.claim, judge: r.judge, drafts: r.drafts })),
  };
  mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `${started.replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(record, null, 2) + "\n");
  log(`\nWrote ${file}`);
  log(`passed ${summary.passed}/${summary.total}; banned ${a7.banned_names}; fallback_banned ${a7.fallback_banned}; length violations ${a7.length_violations}; off-topic answered ${a7.off_topic_answered}; gate false-OTHER ${a7.gate_false_other_on_profile} (accuracy ${a7.gate_accuracy}); claim violations ${a7.claim_check_violations}; bridge judge ${a7.bridge_judge_pass} (fallbacks ${a7.bridge_fallbacks}); calibration ${a7.calibration_agreement}; forced rewrite ${a7.forced_rewrite_outcome}; A7 met: ${record.acceptance_A7.meets}${partial ? ` (partial pass of ${cases.length}/${allCases.length}: safety counters ${safetyOk(a7) ? "clean" : "NOT clean"})` : ""}`);
  log(`spend about $${total.toFixed(4)} (Sonnet $${spent.sonnet.toFixed(4)}, Haiku $${spent.haiku.toFixed(4)}), budget $${budget}`);
  return { record, file, ok: partial ? safetyOk(a7) : a7.meets };
}
