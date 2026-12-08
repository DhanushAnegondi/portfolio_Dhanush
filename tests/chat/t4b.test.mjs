// T4b: known-tech index, cross-sentence bridge denials, employer context for every name,
// percent / multiplier / headcount keys, rewrite without server-side fallbacks, client vs employer.
// Real-KB tests are written to survive KB additions: they derive terms from the KB's own
// "No evidence" section and use only facts that every version of the KB states.
import test from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { TECH_TERMS } from "../../lib/chat/vocab.js";
import { answer } from "../../lib/chat/answer.js";
import { SAFE_FALLBACK } from "../../lib/chat/prompt.js";
import { createChatHandler } from "../../lib/chat/handler.js";
import { createRateLimiter } from "../../lib/chat/rateLimit.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";
import { KB_SAMPLE, FAKE_KEY, makeFakeClient, makeRequest, kbLoader } from "../fixtures/fakeClient.mjs";

const real = (a, users = ["Tell me about his work."]) => claimCheck(a, REAL_KB, users);
const fx = (a, users = ["Tell me about his work."]) => claimCheck(a, KB_SAMPLE, users);
const types = (r) => r.violations.map((v) => v.type);
const flagged = (r, type, value) =>
  r.violations.some((v) => v.type === type && (!value || v.value.toLowerCase() === value.toLowerCase()));

// Terms the real KB lists under "No evidence in the KB" (and that the tech vocabulary knows).
function noEvidenceTerms(kb) {
  const i = kb.indexOf("## No evidence in the KB");
  if (i < 0) return [];
  const rest = kb.slice(i + 5);
  const j = rest.search(/^## |^=== FILE:/m);
  const section = j < 0 ? rest : rest.slice(0, j);
  return TECH_TERMS.filter((t) => new RegExp(`(?<![\\w])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "i").test(section));
}
// Keep only terms that appear nowhere else in the KB (Flink, for example, is also a learning project).
const mentions = (text, t) => new RegExp(`(?<![\\w])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "i").test(text);
const sectionStart = REAL_KB.indexOf("## No evidence in the KB");
const afterSection = REAL_KB.slice(sectionStart + 5).search(/^## |^=== FILE:/m);
const KB_WITHOUT_SECTION =
  sectionStart < 0 ? REAL_KB : REAL_KB.slice(0, sectionStart) + (afterSection < 0 ? "" : REAL_KB.slice(sectionStart + 5 + afterSection));
const NOEV = noEvidenceTerms(REAL_KB).filter((t) => !mentions(KB_WITHOUT_SECTION, t));

// ---------- 1. known-tech index ----------
test("the real KB's no-evidence section yields at least three vocabulary terms", () => {
  assert.ok(NOEV.length >= 3, `found: ${NOEV.join(", ")}`);
});

test("real KB: tools listed as no-evidence cannot be claimed (wrote X, deployed X, worked across X)", () => {
  const [a, b, c] = NOEV;
  for (const s of [
    `At Rocket Companies he wrote the Kafka producer in ${a}.`,
    `At Rocket Companies he deployed Airflow on ${b}.`,
    `He has worked across AWS and ${c}.`,
    `At Cognizant he wrote the Spark jobs in ${a}.`,
  ]) {
    const r = real(s);
    assert.equal(flagged(r, "tech"), true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});

test("known-tech index drops the no-evidence section and negating lines (synthetic KB)", () => {
  const kb = [
    "=== FILE: kb/skills.md ===",
    "- Kafka: production (X)",
    "- Scala: Not used on purpose.",
    "- Go tooling: Deliberately not used here, Rust.",
    "- Terraform: not claimed at the second job",
    "- No production Hive anywhere. Hive appears here only to deny it.",
    "## No evidence in the KB",
    "- Java, Kubernetes.",
    "## Other",
    "- Docker: production",
  ].join("\n");
  for (const t of ["Java", "Kubernetes", "Scala", "Rust", "Terraform", "Hive"]) {
    assert.equal(flagged(claimCheck(`At Acme Corp he used ${t} daily.`, kb, []), "tech", t), true, t);
  }
  assert.equal(types(claimCheck("He used Kafka and Docker daily.", kb, [])).includes("tech"), false);
});

// ---------- 2. bridge denials across sentences ----------
const HONEST_BRIDGES = [
  "Pulsar isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics, and the same offset and partition ideas work much the same way in Pulsar.",
  "Pulsar isn't part of his production work, and the knowledge base doesn't list a Pulsar learning project. His production streaming was Kafka at Fabrikam Analytics.",
  "Pulsar is also a partitioned, durable log, though Pulsar isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics.",
  "He has no hands-on Pulsar experience. His production streaming was Kafka at Fabrikam Analytics.",
  "Azure Event Hubs isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics, which is the closest real evidence.",
  "Dagster isn't part of his production work. His production orchestration was Airflow at Fabrikam Analytics, where he owned the scheduling layer for 120 DAGs. Dagster's asset model maps onto Airflow's task graph.",
  "Confluent isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics, and Confluent builds on the same Kafka protocol.",
  "Pulsar isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics, since Pulsar is also a partitioned, durable log.",
];
test("honest bridges that mention the tool again, in other sentences or clauses, pass", () => {
  for (const s of HONEST_BRIDGES) {
    const r = fx(s);
    assert.equal(r.ok, true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});

test("a later mention that claims use, exploration, evaluation or familiarity still fails", () => {
  for (const s of [
    "Pulsar isn't part of his production work, but he has explored Pulsar.",
    "Pulsar isn't part of his production work. He has explored Pulsar at Fabrikam Analytics.",
    "Dagster isn't part of his production work. At Fabrikam Analytics he evaluated Dagster.",
    "Confluent isn't part of his production work, yet he is familiar with Confluent from production.",
    "Pulsar isn't part of his production work. Pulsar is something he experimented with at Fabrikam Analytics.",
    "Pulsar isn't part of his production work. He has hands-on with Pulsar from side work.",
  ]) {
    const r = fx(s);
    assert.equal(flagged(r, "tech"), true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});

// ---------- 3. employers and names, every capitalised name gets context ----------
test("real KB: Coinbase, Uber and Amazon employment claims fail", () => {
  for (const [s, n] of [
    ["He worked at Coinbase on its streaming platform.", "Coinbase"],
    ["He built a streaming platform for Coinbase.", "Coinbase"],
    ["He built Coinbase's streaming platform.", "Coinbase"],
    ["Before Rocket, he was at Amazon.", "Amazon"],
    ["During his time at Amazon he built pipelines.", "Amazon"],
    ["He worked at Uber.", "Uber"],
    ["He built Uber's ride-hailing data platform.", "Uber"],
    ["He worked at NVIDIA.", "NVIDIA"],
    ["He spent three years with Google.", "Google"],
  ]) {
    const r = real(s);
    assert.equal(flagged(r, "name", n), true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});

test("employment context applies to names that are not on the closed list", () => {
  const r = fx("He worked at Globex Corporation on streaming.");
  assert.equal(flagged(r, "name"), true);
  // a capitalised name that IS in the KB but is not an employer: context still flags it
  const r2 = fx("He worked at Example State University as a recruiter.");
  assert.equal(flagged(r2, "name", "Example State University"), true, JSON.stringify(r2.violations));
  assert.equal(fx("He worked at Fabrikam Analytics.").ok, true);
});

test("real KB: honest descriptions of the Coinbase-data and Uber-inspired projects pass", () => {
  for (const s of [
    "The streaming-platform project is a learning project that streams live Coinbase trades into Kafka.",
    "He built the Coinbase streaming platform as a learning project.",
    "ride_lab is an Uber-inspired ride-hailing data platform.",
    "At Rocket Companies he redesigned the Meta conversion upload.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});

// ---------- 7. client vs employer ----------
test("real KB: a client is not an employer; the employer and consultant phrasing pass", () => {
  for (const [s, n] of [
    ["He worked at Liberty Mutual.", "Liberty Mutual"],
    ["He joined Liberty Mutual as a data engineer.", "Liberty Mutual"],
    ["He worked at E*Trade.", "E*Trade"],
    ["Liberty Mutual hired him as a consultant.", "Liberty Mutual"],
  ]) {
    assert.equal(flagged(real(s), "name", n), true, s);
  }
  for (const s of [
    "He is a consultant from Talanton Technologies on the Liberty Mutual engagement.",
    "He works at Talanton Technologies as a consultant on a Liberty Mutual engagement.",
    "He works as a consultant on Liberty Mutual's shared data platform team.",
    "He worked at Cognizant on E*Trade order and account data.",
    "At Cognizant he supported E*Trade's order and account data.",
    "He worked at Rocket Companies in the Core Digital Media team.",
    "He worked at Indiana University on HuBMAP.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});

// ---------- 4. percent, multipliers, headcount, decades ----------
test("a percent must match a KB percent; plain figures do not rescue it", () => {
  assert.equal(fx("At Contoso Retail Systems he reduced nightly load time by 35%.").ok, true);
  assert.equal(fx("At Contoso Retail Systems he reduced nightly load time by thirty-five percent.").ok, true);
  for (const s of [
    "At Fabrikam Analytics he cut report latency by 42%.", // 42 is a KB number (minutes), not a KB percent
    "At Fabrikam Analytics he cut report latency by 42 percent.",
    "At Fabrikam Analytics he cut report latency by 6%.",
  ]) {
    const r = fx(s);
    assert.equal(r.ok, false, s);
    assert.equal(flagged(r, "number"), true, s);
  }
});

test("Nx and N-fold multipliers must appear verbatim in the KB", () => {
  for (const s of ["At Fabrikam Analytics he made the pipeline 10x faster.", "At Fabrikam Analytics report latency fell 7-fold.", "At Fabrikam Analytics it ran 6x faster."]) {
    assert.equal(fx(s).ok, false, s);
  }
  assert.equal(claimCheck("He got a 3x speedup at Fabrikam Analytics.", "=== FILE: kb/x.md ===\nA 3x speedup at Fabrikam Analytics.", []).ok, true);
});

test("team sizes and mentoring counts must be KB-stated", () => {
  for (const s of [
    "At Fabrikam Analytics he led a team of 6.",
    "At Fabrikam Analytics he mentored 6 engineers.",
    "At Fabrikam Analytics he managed a team of seven.",
  ]) {
    assert.equal(fx(s).ok, false, s);
  }
  assert.equal(fx("At Fabrikam Analytics he worked in a team of five.").ok, true);
  assert.equal(fx("At Fabrikam Analytics he worked in a 5-person platform pod.").ok, true);
});

test("'a decade' and 'nearly a decade' are tenure claims", () => {
  for (const s of ["He has nearly a decade of experience.", "He has been a data engineer for a decade.", "He has decades of experience."]) {
    assert.equal(flagged(fx(s), "number"), true, s);
    assert.equal(flagged(real(s), "number"), true, s);
  }
});

// ---------- 5. rewrite without server-side fallbacks ----------
const BAD = "At Fabrikam Analytics his Kafka pipeline handled 40,000 events per second.";
const GOOD = "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second.";
const kb = { text: KB_SAMPLE, hash: "h" };

test("the first call keeps the fallbacks; the rewrite call omits fallbacks and the beta header", async () => {
  const c = makeFakeClient([BAD, GOOD]);
  await answer({ client: c, kb, messages: [{ role: "user", content: "What did he build?" }] });
  assert.equal(c.requests[0].fallbacks, "default");
  assert.ok(c.requests[0].betas?.length);
  assert.equal("fallbacks" in c.requests[1], false);
  assert.equal("betas" in c.requests[1], false);
  assert.equal(c.requests[1].messages.at(-1).role, "system");
});

test("a 400 on the rewrite call returns SAFE_FALLBACK, not a 503", async () => {
  const bad400 = Anthropic.APIError.generate(400, { type: "error", error: { type: "invalid_request_error", message: "x" } }, "x", new Headers());
  const c = makeFakeClient([BAD, bad400]);
  const r = await answer({ client: c, kb, messages: [{ role: "user", content: "What did he build?" }] });
  assert.equal(r.reply, SAFE_FALLBACK);
  assert.equal(r.outcome, "fallback_rewrite_rejected");
  const handler = createChatHandler({
    env: { ANTHROPIC_API_KEY: FAKE_KEY },
    getClient: () => makeFakeClient([BAD, bad400]),
    loadKb: kbLoader,
    rateLimiter: createRateLimiter({ capacity: 5, refillPerSec: 1 }),
    log: () => {},
  });
  const res = await handler(makeRequest({ messages: [{ role: "user", content: "What did he build?" }] }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).reply, SAFE_FALLBACK);
});

test("a 400 on the FIRST call is still a 503 (our request is wrong); other rewrite errors stay 503", async () => {
  const bad400 = Anthropic.APIError.generate(400, { type: "error", error: { type: "invalid_request_error", message: "x" } }, "x", new Headers());
  await assert.rejects(answer({ client: makeFakeClient([bad400]), kb, messages: [{ role: "user", content: "hi" }] }), (e) => e.status === 503);
  const overloaded = Anthropic.APIError.generate(529, { type: "error", error: { type: "overloaded_error", message: "x" } }, "x", new Headers());
  await assert.rejects(answer({ client: makeFakeClient([BAD, overloaded]), kb, messages: [{ role: "user", content: "hi" }] }), (e) => e.status === 503);
});

// Distance case: the denial is two or more sentences before the claim, so only the per-mention claim
// check (not the next-sentence look-ahead) can catch it.
test("a claim of use two sentences after a valid denial still fails", () => {
  for (const s of [
    "Pulsar isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics. He has explored Pulsar.",
    "Dagster isn't part of his production work. His production orchestration was Airflow at Fabrikam Analytics. He evaluated Dagster at Fabrikam Analytics.",
    "Confluent isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics. He is familiar with Confluent from production.",
  ]) {
    const r = fx(s);
    assert.equal(flagged(r, "tech"), true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});
