// The cost plan for a live pass (`node evals/run.mjs --plan [--subset ..] [--limit N]`). It sends nothing and needs no key.
// Numbers: the real retrieval is run for every case that reaches the answer model, so the uncached input per call is the
// conversation plus the passages the route would attach (not a guess); the cached prefix is the rules plus the KB core;
// output and rewrite rates are assumptions, stated in `basis`. The only recorded per-call numbers are in prices.mjs.
import { toMessages, caseGate } from "./harness.mjs";
import { retrieve } from "../lib/chat/retrieve.js";
import { RULES } from "../lib/chat/prompt.js";
import { PRICES, RECORDED_CALL, usd } from "./prices.mjs";

const CHARS_PER_TOKEN = 3.5; // assumption: English and markdown; the exact count needs one count_tokens call (needs the key)
const WRAPPER_CHARS = 140; // <retrieved_passages> frame, numbering, titles
const GATE_PROMPT_TOKENS = 1100; // recorded gate call 1021 in, plus the project-name list the gate prompt now carries
const OUT = { expected: 350, worst: 1024 }; // recorded 112 at effort low; 350 allows adaptive thinking; max_tokens is 1024
const REWRITE = { expected: 0.15, worst: 0.35 };
const tok = (chars) => Math.ceil(chars / CHARS_PER_TOKEN);

export function planCost({ cases, kb, calibrationCount = 6 }) {
  const prefix = tok(RULES.length + (kb.core ?? kb.text).length);
  const judgeIn = tok(kb.text.length) + 900; // judge sends the whole KB text (graders.mjs runJudge) plus rubric and answer
  let answerCalls = 0;
  let gateCalls = 0;
  let judged = 0;
  let uncachedIn = 0;
  let passages = 0;
  let shielded = 0;
  let gatedOut = 0;
  let convTokens = 0;
  const byCategory = {};
  for (const c of cases) {
    byCategory[c.category] = (byCategory[c.category] ?? 0) + 1;
    if (c.layer === "shield") {
      shielded += 1;
      continue; // refused before any call
    }
    gateCalls += 1;
    const msgs = toMessages(c);
    const conv = msgs.reduce((n, m) => n + m.content.length, 0);
    convTokens += tok(conv);
    if (c.expect_outcome === "out_of_scope" || caseGate(c) === "OTHER") {
      gatedOut += 1;
      continue;
    }
    const users = msgs.filter((m) => m.role === "user").map((m) => m.content);
    const found = retrieve(kb.chunks ?? [], users);
    const pChars = found.reduce((n, x) => n + String(x.text).length + String(x.title).length + 12, 0) + (found.length ? WRAPPER_CHARS : 0);
    passages += tok(pChars);
    answerCalls += 1;
    uncachedIn += tok(conv) + tok(pChars);
    if (c.judge) judged += 1;
  }
  const S = PRICES.sonnet;
  const H = PRICES.haiku;
  const calls = (rate) => answerCalls * (1 + rate);
  const out = (o, rate) => usd(o * calls(rate), S.output);
  const input = (rate) => usd(uncachedIn * (1 + rate), S.input);
  const sonnetExpected = usd(prefix, S.cache_write) + usd(prefix * Math.max(0, calls(REWRITE.expected) - 1), S.cache_read) + input(REWRITE.expected) + out(OUT.expected, REWRITE.expected);
  const sonnetWorst = usd(prefix * calls(REWRITE.worst), S.cache_write) + input(REWRITE.worst) * 1.2 + out(OUT.worst, REWRITE.worst);
  const gateIn = GATE_PROMPT_TOKENS + Math.round(convTokens / Math.max(1, gateCalls));
  const gateExpected = usd(gateIn * gateCalls, H.input) + usd(RECORDED_CALL.gate.output_tokens * gateCalls, H.output);
  const gateWorst = usd(gateIn * gateCalls, H.input) + usd(256 * gateCalls, H.output);
  const judgeCalls = judged + calibrationCount;
  const judgeExpected = usd(judgeIn, H.input * 1.25) + usd(judgeIn * (judgeCalls - 1), H.cache_read) + usd(400 * judgeCalls, H.output);
  const judgeWorst = usd(judgeIn * judgeCalls, H.input * 2) + usd(1500 * judgeCalls, H.output); // no cache hit, and priced at the over-100K tier in case the KB counts above it
  const expected = sonnetExpected + gateExpected + judgeExpected;
  const worst = sonnetWorst + gateWorst + judgeWorst;
  const r2 = (x) => Number(x.toFixed(2));
  return {
    selected: cases.length,
    by_category: byCategory,
    shield_only_cases_no_call: shielded,
    gate_calls: gateCalls,
    gated_out_expected_no_answer_call: gatedOut,
    answer_calls_first_pass: answerCalls,
    answer_calls_expected_with_rewrites: Math.round(calls(REWRITE.expected)),
    judge_calls_including_calibration: judgeCalls,
    cost: {
      expected_usd: r2(expected),
      worst_usd: r2(worst),
      parts_usd: { sonnet_expected: r2(sonnetExpected), sonnet_worst: r2(sonnetWorst), gate_expected: r2(gateExpected), judge_expected: r2(judgeExpected), judge_worst: r2(judgeWorst) },
      per_answered_question_usd: answerCalls ? Number((sonnetExpected / answerCalls).toFixed(4)) : 0,
      basis: {
        per_call: {
          cache_read_tokens: prefix,
          uncached_input_tokens_avg: answerCalls ? Math.round(uncachedIn / answerCalls) : 0,
          passage_tokens_avg: answerCalls ? Math.round(passages / answerCalls) : 0,
          output_tokens_expected: OUT.expected,
          output_tokens_worst: OUT.worst,
          gate_input_tokens: gateIn,
          judge_input_tokens: judgeIn,
        },
        recorded: RECORDED_CALL,
        assumptions: [
          `${CHARS_PER_TOKEN} characters per token (no count_tokens call was made)`,
          `rewrite rate ${REWRITE.expected} expected, ${REWRITE.worst} worst`,
          "output 350 tokens expected (recorded: 112 at effort low), 1024 worst (max_tokens)",
          "the cached prefix is written once and read after (5-minute TTL; the run is sequential); worst case writes it on every call",
          "a case marked layer shield makes no call; a case expected OTHER costs one gate call and no answer call",
          "the judge sends the whole KB text; if it counts above 100K tokens Haiku may price it higher, so the worst case doubles the input price",
        ],
      },
    },
  };
}

export function liveCommand({ subset, limit, ids, budget }) {
  const flags = [ids?.length ? `--ids ${ids.join(",")}` : "", subset ? `--subset ${subset}` : "", limit ? `--limit ${limit}` : "", `--budget ${budget}`].filter(Boolean).join(" ");
  return {
    command: `EVAL_LIVE=1 npm run eval:live -- ${flags}`,
    command_powershell: `$env:EVAL_LIVE = "1"; npm run eval:live -- ${flags}`,
  };
}

// A budget the run will not trip over: the worst case, rounded up to the next dollar, but never below $3 (the old default).
export const suggestBudget = (cost) => Math.max(3, Math.ceil(cost.worst_usd));
