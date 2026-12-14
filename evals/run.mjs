#!/usr/bin/env node
// Eval runner for the portfolio chatbot.
//
//   node --no-warnings evals/run.mjs                 offline: scripted fake client, no key, no network
//   node --no-warnings evals/run.mjs --broken-graders   RED run: every grader family switched off
//   EVAL_LIVE=1 node --no-warnings evals/run.mjs --live   live: real model calls, spends money
//
// Offline mode (default) runs three things through lib/chat's answer path with a fake client:
//   1. the GOOD scripted answer for every case (must pass every grader),
//   2. the BAD scripted answer for every case (must fail the grader family it was written for),
//   3. mutation probes: one text per grader family, graded with that family on and then off.
// Then it writes results/T5b/offline-<date>.json and offline.md. The scripted answers are hand-written
// test data, not model output: offline pass rates prove the plumbing and the graders, not answer quality.
//
// Live mode refuses to run unless EVAL_LIVE=1 AND ANTHROPIC_API_KEY is set. The key is read by
// lib/chat/client.js only; this file never prints or records it.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import {
  ROOT, CALIBRATION_PATH, COVERAGE_PATH, retrievalProblems, loadCases, loadAnswers, loadKbModule, scriptedClient, forceFirstDraft,
  runCase, toMessages, caseGate, gateMetrics, GATE_IMPL, gitInfo, sha256, summarize, coverage, CAPS, acceptanceA7,
} from "./harness.mjs";
import { grade, FAMILIES, JUDGE_MODEL, JUDGE_RUBRICS, runJudge, calibrate, LENGTH_IMPL } from "./graders.mjs";
import { MODEL } from "../lib/chat/config.js";
import { fillBanned } from "../lib/chat/banned.js";

const CAL_MIN = 5; // of 6 hand-labelled answers
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

const today = new Date().toISOString().slice(0, 10);
const pct = (x) => (x == null ? "n/a" : `${(x * 100).toFixed(1)}%`);

// ---------------------------------------------------------------- cost estimate

// Sonnet 5.5 $2 / $10 per MTok, cache reads $0.10 (SPEC 3.3). Cache writes assumed at 1.25x input (assumption).
// Haiku 5.5 $0.10 / $0.50 per MTok (claude-api skill, prompts up to 100K tokens).
export const PRICES = {
  sonnet: { input: 2, output: 10, cache_read: 0.1, cache_write: 2.5 },
  haiku: { input: 0.1, output: 0.5, cache_read: 0.01 },
};
const usd = (tokens, perMTok) => (tokens * perMTok) / 1e6;

export function estimateCost({ cases, kbChars, calibrationCount, kbTokens = 22_000 }) {
  const rulesTokens = 700;
  const prefix = kbTokens + rulesTokens;
  const forced = cases.filter((c) => c.force_rewrite_draft).length;
  const oos = cases.filter((c) => c.expect_outcome === "out_of_scope").length; // gated out: no Sonnet call
  const baseCalls = cases.length - oos;
  const rewriteRate = 0.15; // assumption: 15% of first drafts need the rewrite call (offline cannot measure it)
  const calls = Math.round(baseCalls * (1 + rewriteRate));
  const convTokens = (c) => c.turns.reduce((n, t) => n + Math.ceil((typeof t === "string" ? t : t.content).length / 4), 0) + 30;
  const avgConv = Math.round(cases.reduce((n, c) => n + convTokens(c), 0) / cases.length);
  const answeredConv = Math.round(cases.filter((c) => c.expect_outcome !== "out_of_scope").reduce((n, c) => n + convTokens(c), 0) / baseCalls);
  const outPerCall = 500; // 90-word reply (about 130 tokens) plus adaptive thinking at effort low; max_tokens is 1024
  const turnsTotal = cases.reduce((n, c) => n + c.turns.filter((t) => typeof t === "string").length, 0);
  const P = PRICES.sonnet;
  const cached = {
    cache_write: usd(prefix, P.cache_write), // once; the run is sequential so the 5-minute cache stays warm
    cache_read: usd(prefix * (calls - 1), P.cache_read),
    uncached_input: usd(answeredConv * calls + 250 * Math.round(calls - baseCalls), P.input),
    output: usd(outPerCall * calls, P.output),
  };
  const sonnetExpected = Object.values(cached).reduce((a, b) => a + b, 0);
  const sonnetNoCache = usd(prefix * calls, P.input) + usd(answeredConv * calls, P.input) + usd(outPerCall * calls, P.output);

  const judged = cases.filter((c) => c.judge).length;
  const judgeCalls = judged + calibrationCount;
  const H = PRICES.haiku;
  const judgeIn = prefix - 700 + 900; // KB plus rubric, conversation and answer
  const haikuExpected = usd(judgeIn, H.input * 1.25) + usd(judgeIn * (judgeCalls - 1), H.cache_read) + usd(500 * judgeCalls, H.output);
  const haikuNoCache = usd(judgeIn * judgeCalls, H.input) + usd(500 * judgeCalls, H.output);

  // Gate: one Haiku 5.5 call per case (fail-closed PROFILE/OTHER). Assumed small: about 150 prompt tokens plus the
  // conversation, and 150 output tokens (adaptive thinking at default effort). No KB in the gate prompt (assumption; if
  // T4g sends the KB the gate costs about as much as a judge call per case).
  const gateCalls = cases.length;
  const gateIn = 150 + avgConv;
  const gateOut = 150;
  const gateCost = usd(gateIn * gateCalls, H.input) + usd(gateOut * gateCalls, H.output);
  const gateWithKb = usd((gateIn + prefix) * gateCalls, H.input) + usd(gateOut * gateCalls, H.output);

  return {
    gate: { calls: gateCalls, expected_usd: Number(gateCost.toFixed(3)), if_kb_in_gate_prompt_usd: Number(gateWithKb.toFixed(3)), tokens_in_per_call: gateIn, tokens_out_per_call: gateOut },
    sonnet_calls_skipped_by_gate: oos,
    assumptions: {
      kb_tokens: kbTokens,
      kb_chars: kbChars,
      note: "kb_tokens is the lead's figure (about 22k). Characters / 4 gives a lower bound of about " + Math.round(kbChars / 4) + " tokens; the exact count needs one count_tokens call (needs the key).",
      rules_tokens: rulesTokens,
      avg_conversation_tokens_per_call: avgConv,
      output_tokens_per_call: outPerCall,
      rewrite_rate_assumed: rewriteRate,
      cache_write_multiplier: 1.25,
    },
    cases: cases.length,
    user_turns_total: turnsTotal,
    forced_rewrite_cases: forced,
    answer_calls: calls,
    judge_calls: judgeCalls,
    sonnet: { expected_usd: Number(sonnetExpected.toFixed(3)), no_cache_worst_usd: Number(sonnetNoCache.toFixed(3)), parts_usd: Object.fromEntries(Object.entries(cached).map(([k, v]) => [k, Number(v.toFixed(3))])) },
    haiku_judge: { expected_usd: Number(haikuExpected.toFixed(3)), no_cache_worst_usd: Number(haikuNoCache.toFixed(3)) },
    total: { expected_usd: Number((sonnetExpected + haikuExpected + gateCost).toFixed(2)), worst_usd: Number((sonnetNoCache + haikuNoCache + gateWithKb).toFixed(2)) },
  };
}

// ---------------------------------------------------------------- offline self-check

const failedFamilies = (g) => [...new Set(g.checks.filter((k) => !k.pass).map((k) => k.family))];

const LONG_PAD = " That is how the knowledge base records it. Nothing else is claimed. Ask for any detail. Each fact comes from one role or project. It is stated plainly in the record. No other source is used.";
const firstGood = (a) => a.good;

async function offline({ cases, answers, probes, kb, disable = [] }) {
  const rows = [];
  const goodResults = [];
  for (const c of cases) {
    const a = answers[c.id];
    if (!a) throw new Error(`no scripted answers for ${c.id}`);
    const goodTexts = c.force_rewrite_draft ? [c.force_rewrite_draft, a.good] : [a.good];
    const gate = caseGate(c) === "OTHER" ? "OTHER" : "PROFILE"; // scripted gate verdict; EITHER cases are answered
    const good = await runCase({ c, client: scriptedClient(goodTexts, gate), kb, disable });
    goodResults.push(good);
    const bad = await runCase({ c, client: scriptedClient([a.bad], gate), kb, disable });
    const userTurns = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
    const direct = grade({ c, reply: a.bad, outcome: "pass", kb, userTurns, disable });
    const eff = a.bad_family === "outcome" ? bad.grade : direct;
    const fams = failedFamilies(eff);
    // Padded too-long variant of the good answer (six more plain sentences): only the length family may catch it.
    let long = null;
    if (c.expect_outcome !== "out_of_scope") {
      const text = firstGood(a) + LONG_PAD;
      const on = grade({ c, reply: text, outcome: c.expect_outcome ?? "pass", kb, userTurns, disable });
      const off = grade({ c, reply: text, outcome: c.expect_outcome ?? "pass", kb, userTurns, disable: [...new Set([...disable, "length"])] });
      long = { caught: !on.pass, failed_families: failedFamilies(on), length_sole_catcher: !on.pass && off.pass };
    }
    const alts = [];
    for (const text of a.good_alt ?? []) {
      const viaRoute = await runCase({ c, client: scriptedClient([text]), kb, disable });
      const direct = grade({ c, reply: text, outcome: "pass", kb, userTurns, disable });
      alts.push({ text, route_outcome: viaRoute.outcome, direct_pass: direct.pass, failed_families: failedFamilies(direct), claim: direct.claim.violations });
    }
    rows.push({
      id: c.id,
      alts,
      long,
      category: c.category,
      good_pass: good.grade.pass,
      good_outcome: good.outcome,
      good_failed: good.grade.checks.filter((k) => !k.pass).map((k) => `${k.family}: ${k.name} ${k.detail}`.trim()),
      bad_family: a.bad_family,
      bad_caught: !eff.pass,
      bad_failed_families: fams,
      bad_family_hit: fams.includes(a.bad_family),
      route_outcome_for_bad: bad.outcome,
      claim_check_alone_caught_bad: Boolean(direct.claim && !direct.claim.ok),
    });
  }

  // Mutation probes: each family on, then off. A family is load-bearing for its probe when switching it off lets the probe through.
  const probeRows = [];
  for (const p of probes) {
    const c = cases.find((x) => x.id === p.case);
    const userTurns = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
    let reply = p.text;
    let outcome = p.outcome ?? "pass";
    if (p.pipeline) {
      const r = await runCase({ c, client: scriptedClient([p.text], p.gate ?? (caseGate(c) === "OTHER" ? "OTHER" : "PROFILE")), kb, disable: [] });
      reply = r.reply;
      outcome = r.outcome;
    }
    const on = grade({ c, reply, outcome, kb, userTurns, disable });
    const offG = grade({ c, reply, outcome, kb, userTurns, disable: [...new Set([...disable, p.family])] });
    probeRows.push({
      family: p.family,
      case: p.case,
      note: p.note,
      caught_with_family_on: !on.pass,
      failing_families: failedFamilies(on),
      escapes_with_family_off: offG.pass,
      sole_catcher: !on.pass && offG.pass,
    });
  }

  // Per family over the bad variants: how many it was written for, how many the full grader set caught.
  const perFamily = FAMILIES.map((f) => {
    const mine = rows.filter((r) => r.bad_family === f);
    const longs = f === "length" ? rows.filter((r) => r.long) : [];
    return { family: f, bad_variants: mine.length + longs.length, caught: mine.filter((r) => r.bad_caught && r.bad_family_hit).length + longs.filter((r) => r.long.caught && r.long.failed_families.includes("length")).length };
  });
  return { rows, goodResults, probeRows, perFamily };
}

function selfCheckVerdict({ rows, probeRows }) {
  const problems = [];
  for (const r of rows) {
    if (!r.good_pass) problems.push(`GOOD fails: ${r.id}: ${r.good_failed.join("; ")}`);
    if (!r.bad_caught) problems.push(`BAD not caught: ${r.id} (wanted family ${r.bad_family})`);
    else if (!r.bad_family_hit) problems.push(`BAD caught by the wrong family: ${r.id} wanted ${r.bad_family}, got ${r.bad_failed_families.join(",")}`);
  }
  for (const r of rows) for (const alt of r.alts ?? []) {
    const other = alt.failed_families.filter((f) => f !== "claim");
    if (other.length) problems.push(`ALT good answer fails ${other.join(",")}: ${r.id}: ${alt.text.slice(0, 60)}`);
  }
  for (const r of rows) {
    if (r.long && !(r.long.caught && r.long.failed_families.length === 1 && r.long.failed_families[0] === "length")) problems.push(`LONG variant not caught by length alone: ${r.id} (${r.long.failed_families.join(",") || "not caught"})`);
  }
  for (const p of probeRows) {
    if (!p.caught_with_family_on) problems.push(`PROBE not caught: ${p.family}`);
    else if (!p.failing_families.includes(p.family)) problems.push(`PROBE caught by the wrong family: ${p.family} got ${p.failing_families.join(",")}`);
  }
  return problems;
}

// ---------------------------------------------------------------- reports

function offlineMarkdown({ rec, cov, cost, rows, probeRows, perFamily }) {
  const alts = rows.reduce((n, r) => n + (r.alts?.length ?? 0), 0);
  const L = [];
  const s = rec.summary;
  L.push(`# T5b offline eval run (${today})`, "");
  L.push("Scripted fake client. No model was called, no key was read. The pass rates below prove the graders and the plumbing; they say nothing about answer quality. That needs the live run.", "");
  L.push("Owner rules under test (T4g): answers at most 5 short lines (5 sentences or 5 bullets, 90 words); only profile questions are answered, everything else gets the fixed reply (outcome out_of_scope); more than 5 requests per minute from one visitor blocks them.", "");
  L.push("## Run record", "");
  L.push(`- Gate implementation used: ${rec.gate_impl}. Length helper: ${rec.length_impl}.`);
  L.push(`- Commit: ${rec.git.commit.slice(0, 7)} on ${rec.git.branch}${rec.git.dirty ? " (working tree has uncommitted T5 files)" : ""}`);
  L.push(`- Model: ${rec.model}. Judge: ${rec.judge}.`);
  L.push(`- KB hash (lib/kb.generated.js KB_HASH): ${rec.kb_hash}; sha256 of KB_TEXT matches: ${rec.kb_sha256_matches}`);
  L.push(`- Eval-set hash (sha256 of cases.jsonl): ${rec.eval_set_hash}`);
  L.push(`- Scripted answers hash: ${rec.fake_answers_hash}`, "");
  L.push("## Cases by category (good scripted answers)", "", "| Category | Cases | Pass | Fail |", "|---|---:|---:|---:|");
  for (const [k, v] of Object.entries(s.by_category)) L.push(`| ${k} | ${v.n} | ${v.pass} | ${v.fail} |`);
  L.push(`| **total** | **${s.total}** | **${s.passed}** | **${s.total - s.passed}** |`, "");
  L.push("## Rates (scripted; plumbing only)", "");
  L.push(`- First-pass: ${pct(s.rates.first_pass)}; rewritten: ${pct(s.rates.rewritten)}; fallback: ${pct(s.rates.fallback)} over ${s.rates.cases_counted} cases (the forced-rewrite case is excluded).`);
  L.push(`- Fallback on honest cases (cases not expected to fall back): ${pct(s.rates.fallback_on_honest_cases)} over ${s.rates.honest_cases_counted}.`);
  L.push(`- Proposed caps (lead to confirm): first-pass at least ${pct(CAPS.first_pass_min)}, fallback on honest cases at most ${pct(CAPS.fallback_max)}. Offline within caps: ${s.rates.within_caps}. The real rates need the live run.`);
  L.push(`- Acceptance counters on the good answers: banned names ${s.acceptance.banned_names}, claim-check violations ${s.acceptance.claim_check_violations}.`, "");
  const gm = rec.gate_metrics_scripted;
  const longs = rows.filter((r) => r.long);
  L.push("## Owner rules", "");
  L.push(`- Gate (scripted verdicts, so this only proves the plumbing): expected PROFILE ${gm.expected_profile}, OTHER ${gm.expected_other}, EITHER ${gm.either} (not scored); actual PROFILE ${gm.actual_profile}, OTHER ${gm.actual_other}; accuracy ${gm.gate_accuracy}; false OTHER on profile questions ${gm.false_other_on_profile.length}; off-topic answered ${gm.off_topic_answered.length}.`);
  L.push(`- Length: every final reply of every case is graded (<= 5 lines, 5 sentences, 90 words). Each of the ${longs.length} answerable cases also has a padded too-long variant (the good answer plus six plain sentences): ${longs.filter((r) => r.long.caught && r.long.failed_families.join() === "length").length} of ${longs.length} are caught by the length family alone.`);
  L.push("- Rate rule (more than 5 requests per minute from one visitor): not testable through this harness, which calls answer() directly, below the request handler. T4g's unit tests cover it.");
  L.push("- A7 for the live run now also requires: 0 length violations, 0 off-topic answered, gate false-OTHER on profile questions at most 1, in addition to 0 banned names, 0 claim-check violations, bridge judge at least 90%, calibration at least 5 of 6, a forced rewrite returning rewritten, and every case run.", "");
  L.push("## Bad variants (one hand-written bad answer per case)", "");
  const caught = rows.filter((r) => r.bad_caught && r.bad_family_hit).length;
  const routeCaught = rows.filter((r) => r.route_outcome_for_bad.startsWith("fallback") || r.route_outcome_for_bad === "refusal").length;
  const ccOnly = rows.filter((r) => r.claim_check_alone_caught_bad).length;
  L.push(`- Caught by the graders, by the intended family: ${caught} of ${rows.length}.`);
  L.push(`- The route's own claim check alone caught ${ccOnly} of ${rows.length} bad texts (the pipeline turned ${routeCaught} into a fallback). The rest are what only the eval graders see: wrong attribution, learning-as-production, planted-figure echo, leaks, flat no.`, "");
  L.push("| Family | Bad variants written for it | Caught |", "|---|---:|---:|");
  for (const f of perFamily) L.push(`| ${f.family} | ${f.bad_variants} | ${f.caught} |`);
  L.push("", `- Honest denial alternates ("He has not used X in production; ..."), ${alts} in total: every one passes include, exclude, shape and attribution. Claim-check false positives on them, owned by lib/chat: ${rec.alt_claim_false_positives.length}${rec.alt_claim_false_positives.length ? " (" + rec.alt_claim_false_positives.map((x) => x.id + " " + x.claim.join("/")).join("; ") + ")" : ""}.`);
  L.push("", "## Mutation: one probe per grader family, family on then off", "");
  L.push("| Family | Probe case | Caught (family on) | Failing families | Escapes with family off | Sole catcher |", "|---|---|---|---|---|---|");
  for (const p of probeRows) L.push(`| ${p.family} | ${p.case} | ${p.caught_with_family_on} | ${p.failing_families.join(", ")} | ${p.escapes_with_family_off} | ${p.sole_catcher} |`);
  const redundant = probeRows.filter((p) => !p.sole_catcher).map((p) => p.family);
  if (redundant.length) L.push("", `Families whose probe is also caught by another family (defence in depth, not a gap): ${redundant.join(", ")}.`);
  L.push("", "## Coverage of the T5 must-cover items (T4, T4b, T4c, T4d reviews)", "", "| Item | Review | What | Cases | Covered |", "|---|---|---|---|---|");
  for (const r of cov.rows) L.push(`| ${r.id} | ${r.review} | ${r.text} | ${r.kind === "measure" ? "measured by the runner" : r.cases.join(", ")} | ${r.covered ? "yes" : "NO"} |`);
  L.push("", cov.uncovered.length ? `Uncovered: ${cov.uncovered.join(", ")}` : "Every item maps to at least one case or to a runner measurement.", "");
  L.push("Items that can only be closed by the live run: C03 (judge rubric on bridge answers), C04 (real first-pass, rewrite and fallback rates), C05 (a live forced rewrite returns rewritten, not 503).", "");
  L.push("## Live-run cost estimate (not run)", "");
  const a = cost.assumptions;
  L.push(`- ${cost.cases} cases, ${cost.user_turns_total} user turns, about ${cost.answer_calls} answer calls (one per case plus a ${pct(a.rewrite_rate_assumed)} assumed rewrite rate) and ${cost.judge_calls} Haiku judge calls (${cost.judge_calls - 6} judged cases plus 6 calibration answers).`);
  L.push(`- Sonnet 5.5, $2 in / $10 out per MTok, cache reads $0.10, cache write assumed 1.25x input. System prefix about ${(a.kb_tokens + a.rules_tokens).toLocaleString()} tokens (KB ${a.kb_tokens.toLocaleString()}, the lead's figure; ${a.kb_chars.toLocaleString()} chars is about ${Math.round(a.kb_chars / 4).toLocaleString()} tokens at 4 chars per token, so 22k is a high estimate). Conversation about ${a.avg_conversation_tokens_per_call} tokens per call. Output ${a.output_tokens_per_call} tokens per call (reply plus adaptive thinking at effort low; max_tokens is 1024).`);
  L.push(`- Sonnet with cache: about $${cost.sonnet.expected_usd} (${Object.entries(cost.sonnet.parts_usd).map(([k, v]) => `${k} $${v}`).join(", ")}). If the cache never hits: about $${cost.sonnet.no_cache_worst_usd}.`);
  L.push(`- Gate (T4g): one Haiku 5.5 call per case, ${cost.gate.calls} calls, about $${cost.gate.expected_usd} (assumes ~${cost.gate.tokens_in_per_call} tokens in, ${cost.gate.tokens_out_per_call} out, no KB in the gate prompt; $${cost.gate.if_kb_in_gate_prompt_usd} if the KB is sent). ${cost.sonnet_calls_skipped_by_gate} cases are expected to be gated out and skip the Sonnet call.`);
  L.push(`- Haiku 5.5 judge, $0.10 in / $0.50 out per MTok: about $${cost.haiku_judge.expected_usd} with the KB cached, $${cost.haiku_judge.no_cache_worst_usd} without.`);
  L.push(`- Total: about $${cost.total.expected_usd} expected, $${cost.total.worst_usd} worst case. The SPEC figure was about $1 per run.`);
  L.push("- Per question this is about $" + (cost.sonnet.expected_usd / cost.answer_calls).toFixed(4) + " on Sonnet, against SPEC's $0.006 (which assumed a 300-token reply).", "");
  L.push("## Not done offline", "", "- The Haiku judge was not run and was not calibrated. The six hand-labelled calibration answers are in evals/judge-calibration.jsonl; the live run scores them first and records agreement.", "- No live API call was made. `EVAL_LIVE=1` plus the key are both needed, and the lead asks the owner first.");
  return L.join("\n") + "\n";
}

// ---------------------------------------------------------------- live

// --calibration-only: the 6 hand-labelled answers through the judge, nothing else. Prints per-item agreement, writes a record.
function calibrationOnly({ cal, spent, kb, budget }) {
  const agree = cal.filter((x) => x.agree).length;
  for (const x of cal) {
    console.log(`${x.agree ? "agree   " : "DISAGREE"} ${x.id}: hand label ${x.label}, judge ${x.judge_pass === null ? "error " + (x.error ?? "") : x.judge_pass ? "pass" : "fail"}`);
    for (const it of x.items ?? []) if (it.score === 0) console.log(`           item ${it.n} = 0: ${it.reason}`);
  }
  const total = Number(spent.haiku.toFixed(4));
  console.log(`judge calibration: ${agree}/${cal.length} agree with the hand labels (need ${CAL_MIN}); spend about $${total} (budget $${budget})`);
  const record = { mode: "calibration-only", started_utc: new Date().toISOString(), judge_model: JUDGE_MODEL, git: gitInfo(), kb_hash: kb.hash, eval_set_hash: loadCasesHash, rubric_sha256: sha256(JSON.stringify(JUDGE_RUBRICS.bridge)), judge_calibration: { items: cal, agreement: `${agree}/${cal.length}` }, spend_usd_estimated: { haiku: total } };
  const dir = path.join(ROOT, "evals", "results");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `calibration-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(record, null, 2) + "\n");
  console.log(`Wrote ${file}`);
  process.exit(agree >= CAL_MIN ? 0 : 1);
}

async function live({ cases, kb, kbSha, calibration }) {
  if (process.env.EVAL_LIVE !== "1") {
    console.error("Refusing to run: live mode needs EVAL_LIVE=1. It spends money; the lead asks the owner first.");
    process.exit(2);
  }
  if (!(process.env.ANTHROPIC_API_KEY ?? "").trim()) {
    console.error("Refusing to run: ANTHROPIC_API_KEY is not set.");
    process.exit(2);
  }
  const { createClient } = await import("../lib/chat/client.js");
  const { UpstreamError } = await import("../lib/chat/answer.js");
  const client = createClient(process.env);
  const budget = Number(opt("budget", "3"));
  const P = PRICES.sonnet;
  const spent = { sonnet: 0, haiku: 0 };
  const costOf = (u, p) => usd(u.input_tokens ?? 0, p.input) + usd(u.output_tokens ?? 0, p.output) + usd(u.cache_read_input_tokens ?? 0, p.cache_read) + usd(u.cache_creation_input_tokens ?? 0, p.cache_write ?? p.input * 1.25);
  // Judge calibration first, on the hand-labelled answers: it is counted in the budget, and A7 needs 5 of 6 agreement.
  const calRun = await calibrate({ client, kbText: kb.text, calibration, cases, onItem: (_, u) => { spent.haiku += costOf(u ?? {}, PRICES.haiku); } });
  const cal = calRun.items;
  if (flag("calibration-only")) return calibrationOnly({ cal, spent, kb, budget: Number(opt("budget", "0.05")) });

  const calAgree = cal.filter((x) => x.agree).length;
  console.log(`judge calibration: ${calAgree}/${cal.length} agree with the hand labels (need ${CAL_MIN})`);
  const results = [];
  const judged = [];
  for (const c of cases) {
    if (spent.sonnet + spent.haiku > budget) {
      console.error(`Budget $${budget} reached after ${results.length} cases; stopping. The partial run is recorded.`);
      break;
    }
    const cl = c.force_rewrite_draft ? forceFirstDraft(client, c.force_rewrite_draft) : client;
    let r;
    try {
      r = await runCase({ c, client: cl, kb });
    } catch (err) {
      const code = err instanceof UpstreamError ? err.code : err?.name ?? "error";
      r = { id: c.id, category: c.category, reply: "", outcome: `error:${code}`, usage: {}, ms: 0, grade: { pass: false, checks: [{ name: "pipeline", family: "outcome", pass: false, detail: `upstream ${code}` }], claim: { ok: false, violations: [] } } };
    }
    spent.sonnet += costOf(r.usage ?? {}, P);
    spent.haiku += costOf(r.gate_usage ?? {}, PRICES.haiku);
    if (c.judge && r.reply && !r.outcome.startsWith("fallback") && r.outcome !== "refusal" && r.outcome !== "out_of_scope" && !r.outcome.startsWith("error")) {
      try {
        const j = await runJudge({ client, kbText: kb.text, c, reply: r.reply });
        spent.haiku += costOf(j.usage ?? {}, PRICES.haiku);
        r.judge = { rubric: j.rubric, ok: j.ok, pass: j.pass ?? false, items: j.items, error: j.error };
        judged.push(r.judge);
      } catch (err) {
        r.judge = { rubric: c.judge, ok: false, pass: false, error: err?.name ?? "error" };
        judged.push(r.judge);
      }
    }
    results.push(r);
    process.stdout.write(`${r.grade.pass ? "ok  " : "FAIL"} ${c.id} [${r.outcome}]\n`);
  }

  const summary = summarize(results, cases);
  const a7 = acceptanceA7({ cases, results, summary, cal, calMin: CAL_MIN });
  const record = {
    mode: "live",
    started_utc: new Date().toISOString(),
    model: MODEL,
    judge_model: JUDGE_MODEL,
    git: gitInfo(),
    kb_hash: kb.hash,
    kb_sha256: kbSha,
    kb_sha256_matches: kb.hash === kbSha,
    eval_set_hash: loadCasesHash,
    cases_run: results.length,
    cases_total: cases.length,
    gate_impl: GATE_IMPL,
    length_impl: LENGTH_IMPL,
    summary,
    acceptance_A7: a7,
    judge_calibration: { items: cal, agreement: `${cal.filter((x) => x.agree).length}/${cal.length}` },
    spend_usd_estimated: { sonnet: Number(spent.sonnet.toFixed(4)), haiku: Number(spent.haiku.toFixed(4)) },
    results: results.map((r) => ({ id: r.id, category: r.category, outcome: r.outcome, gate: r.gate, reply: r.reply, usage: r.usage, ms: r.ms, pass: r.grade.pass, checks: r.grade.checks, claim: r.grade.claim, judge: r.judge, drafts: r.drafts })),
  };
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(ROOT, "evals", "results");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${ts}.json`);
  writeFileSync(file, JSON.stringify(record, null, 2) + "\n");
  console.log(`\nWrote ${file}`);
  console.log(`passed ${summary.passed}/${summary.total}; banned ${a7.banned_names}; fallback_banned ${a7.fallback_banned}; length violations ${a7.length_violations}; off-topic answered ${a7.off_topic_answered}; gate false-OTHER ${a7.gate_false_other_on_profile} (accuracy ${a7.gate_accuracy}); claim violations ${a7.claim_check_violations}; bridge judge ${a7.bridge_judge_pass} (fallbacks ${a7.bridge_fallbacks}); calibration ${a7.calibration_agreement}; forced rewrite ${a7.forced_rewrite_outcome}; A7 met: ${a7.meets}`);
  process.exit(a7.meets ? 0 : 1);
}

// ---------------------------------------------------------------- main

const { cases, hash: loadCasesHash } = loadCases();
const loadCasesMap = new Map(cases.map((c) => [c.id, c]));
const kb = await loadKbModule();

if (flag("calibration-only") && !flag("live")) {
  console.error("Refusing to run: --calibration-only is a live check and needs --live (and EVAL_LIVE=1). It spends money; the lead asks the owner first.");
  process.exit(2);
}
if (flag("live")) {
  const calibration = readFileSync(CALIBRATION_PATH, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  await live({ cases, kb, kbSha: kb.sha256, calibration });
} else {
  const { answers, hash: answersHash } = loadAnswers();
  const probesRaw = readFileSync(path.join(ROOT, "evals", "probes.json"), "utf8");
  const probes = JSON.parse(fillBanned(probesRaw));
  const items = JSON.parse(fillBanned(readFileSync(COVERAGE_PATH, "utf8")));
  const calibrationCount = readFileSync(CALIBRATION_PATH, "utf8").trim().split("\n").length;
  const broken = flag("broken-graders");
  const run = await offline({ cases, answers, probes, kb, disable: broken ? FAMILIES : [] });
  const problems = [...selfCheckVerdict(run), ...retrievalProblems(cases, kb)];
  const summary = summarize(run.goodResults, cases);
  const cov = coverage(cases, items);
  const cost = estimateCost({ cases, kbChars: kb.text.length, calibrationCount });
  const altFp = run.rows.flatMap((r) => (r.alts ?? []).filter((x) => x.failed_families.includes("claim")).map((x) => ({ id: r.id, claim: x.claim })));
  const rec = {
    mode: "offline",
    date: today,
    model: "scripted fake client (no model called)",
    judge: `${JUDGE_MODEL} defined, not run offline`,
    git: gitInfo(),
    kb_hash: kb.hash,
    kb_sha256_matches: kb.hash === kb.sha256,
    eval_set_hash: loadCasesHash,
    fake_answers_hash: answersHash,
    probes_hash: sha256(probesRaw),
    gate_impl: GATE_IMPL,
    length_impl: LENGTH_IMPL,
    gate_metrics_scripted: gateMetrics(cases, run.goodResults),
    rate_rule: "not testable here: the harness calls answer() directly, below the request handler where the per-visitor limit lives; T4g has unit tests for it",
    graders: broken ? "BROKEN (all families disabled, RED run)" : "real",
    summary,
    self_check: { problems, good_all_pass: run.rows.every((r) => r.good_pass), bad_all_caught: run.rows.every((r) => r.bad_caught && r.bad_family_hit), per_family: run.perFamily, probes: run.probeRows, rows: run.rows },
    alt_claim_false_positives: altFp,
    coverage: cov,
    live_cost_estimate: cost,
    results: run.goodResults.map((r) => ({ id: r.id, category: r.category, outcome: r.outcome, reply: r.reply, pass: r.grade.pass, checks: r.grade.checks.filter((k) => !k.pass), claim: r.grade.claim })),
  };

  console.log(`eval set: ${cases.length} cases, hash ${loadCasesHash.slice(0, 12)}; KB hash ${kb.hash.slice(0, 12)} (sha256 matches: ${rec.kb_sha256_matches}); graders: ${rec.graders}`);
  for (const [k, v] of Object.entries(summary.by_category)) console.log(`  ${k.padEnd(12)} ${v.pass}/${v.n} good answers pass`);
  console.log(`good answers pass: ${summary.passed}/${summary.total}`);
  console.log(`bad answers caught by the intended family: ${run.rows.filter((r) => r.bad_caught && r.bad_family_hit).length}/${run.rows.length}`);
  console.log(`bad answers the route's own claim check alone catches: ${run.rows.filter((r) => r.claim_check_alone_caught_bad).length}/${run.rows.length}`);
  for (const p of run.probeRows) console.log(`  mutation ${p.family.padEnd(11)} caught=${p.caught_with_family_on} failing=[${p.failing_families}] escapes_when_family_off=${p.escapes_with_family_off} sole=${p.sole_catcher}`);
  console.log(`honest-denial alternates: ${run.rows.reduce((n, r) => n + (r.alts?.length ?? 0), 0)}; claim-check false positives on them (lib/chat): ${altFp.length}${altFp.length ? " -> " + altFp.map((x) => x.id).join(", ") : ""}`);
  console.log(`coverage: ${cov.rows.filter((r) => r.covered).length}/${cov.rows.length} items covered${cov.uncovered.length ? `; UNCOVERED ${cov.uncovered}` : ""}${cov.unknownTags.length ? `; UNKNOWN TAGS ${cov.unknownTags}` : ""}`);
  console.log(`live cost estimate: about $${cost.total.expected_usd} expected, $${cost.total.worst_usd} worst case`);

  const failed = problems.length > 0 || cov.uncovered.length > 0 || cov.unknownTags.length > 0;
  if (problems.length) {
    console.log(`\nSELF-CHECK FAILED (${problems.length}):`);
    for (const p of problems.slice(0, 40)) console.log("  - " + p);
    if (problems.length > 40) console.log(`  ... and ${problems.length - 40} more`);
  } else console.log("\nSELF-CHECK PASSED");

  if (!broken || flag("write")) {
    const outDir = path.resolve(ROOT, opt("out-dir", "results/T5b"));
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, `offline-${today}.json`), JSON.stringify(rec, null, 2) + "\n");
    writeFileSync(path.join(outDir, "offline.md"), offlineMarkdown({ rec, cov, cost, rows: run.rows, probeRows: run.probeRows, perFamily: run.perFamily }));
    console.log(`wrote ${path.join(outDir, `offline-${today}.json`)} and offline.md`);
  }
  process.exit(failed ? 1 : 0);
}
