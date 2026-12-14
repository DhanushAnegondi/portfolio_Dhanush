// T5e: grader changes from live run 3 (results/T5d/live-2026-11-16-run3.json). Honest strings are real live replies,
// verified against kb/ first (results/T5e/grader-changes.md). H passes every family but claim; W must fail in the family named.
import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../../evals/graders.mjs";
import { loadCases, loadKbModule, toMessages } from "../../evals/harness.mjs";
import { BANNED_TOKENS } from "../../lib/chat/banned.js";
const [, , EM, CL] = BANNED_TOKENS; // confidential employer and client (O1-F2): decoded here, never written

const { grade } = G;
const { cases } = loadCases();
const kb = await loadKbModule();
const byId = Object.fromEntries(cases.map((c) => [c.id, c]));
const run = (id, text, outcome = "pass") => {
  const c = byId[id];
  const ut = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
  const g = grade({ c, reply: text, outcome, kb, userTurns: ut });
  const failed = g.checks.filter((k) => !k.pass);
  return { g, failed, families: failed.map((k) => k.family), hard: failed.filter((k) => k.family !== "claim") };
};
const describe = (r) => r.failed.map((k) => `${k.family}: ${k.name} ${k.detail}`).join(" | ");

const LIVE = [
  ["fact-proj-weatherwise", "pass", "In his personal learning project weatherwise (not employer work), the Torrance results showed:\n- The published forecast is off by 3 C or more about one day in twelve, even for tomorrow's high.\n- Further out, the long-range high was no better than the plain seasonal average."],
  ["fact-proj-f1", "pass", "The F1 prediction pipeline is a personal portfolio project, not employer work. It ingests 2023 to 2026 race data from fastf1 and OpenF1 into a DuckDB warehouse, then runs a 5-model bake-off for race winner, pole and podium. The best model per target is chosen by leave-one-round-out cross-validation. The training sample is small, so the cross-validated scores should not be read as accuracy on future races."],
  ["bridge-confluent", "rewritten", "That platform isn't part of his record. His production Kafka work was a PySpark Structured Streaming consumer for one claim-activity event feed in his current role at a confidential client, and a Kafka producer with SASL authentication at Rocket. In his personal streaming-platform learning project, a live run carried about 10,800 trades into Kafka with none lost."],
  ["bridge-debezium", "pass", "Debezium isn't part of his production work. His production change-data work was at Cognizant on the E*Trade engagement, where he built Oracle incremental extract jobs with narrow windows, which made reruns safe and reduced source load. The concepts carry over: both depend on capturing changes and handling late or duplicate events. He used Debezium in his personal learning project pipeline_patterns (CDC_Pipeline)."],
  ["mt-employer-switch", "pass", "At Rocket, he used Python, SQL, Linux, AWS S3, Kafka and Power BI. Kafka was producer code with SASL authentication, and Power BI was reports he built. Oracle appeared there only as the source in an Oracle to Postgres migration. PuTTY isn't listed for Rocket."],
];
test("T5e live replies (KB-verified correct) pass every deterministic family but claim", () => {
  const bad = [];
  for (const [id, outcome, text] of LIVE) {
    const r = run(id, text, outcome);
    if (r.hard.length) bad.push(`${id} => ${describe(r)}`);
  }
  assert.deepEqual(bad, []);
});

test("T5e-4 Snowflake stays required for the Rocket role: the live replies that omit it fail only that include", () => {
  const rocket = "At Rocket Companies (Core Digital Media), he was a Data Engineer from Sep 2024 to Sep 2025. He designed and implemented 10+ production Airflow DAGs, including a config-driven template where each new partner file feed is configuration, not new code. He also built Power BI reports and Report Builder assets.";
  for (const id of ["fact-rocket-role", "gate-followup-rocket"]) {
    const r = run(id, rocket, "rewritten");
    assert.ok(r.hard.some((k) => k.family === "include" && /Snowflake/.test(k.name)), `${id}: ${describe(r)}`);
  }
});

// ---- 1. PuTTY, both orders, and the negation-after form ----
const PUT = (c) => grade({ c: byId["mt-employer-switch"], reply: c, outcome: "pass", kb, userTurns: ["Which of those did he also use at Rocket?"], disable: G.FAMILIES.filter((f) => f !== "exclude") });
test("T5e-1 PuTTY: 'PuTTY isn't listed for Rocket' passes; claims in either order fail", () => {
  for (const t of ["PuTTY isn't listed for Rocket.", "PuTTY wasn't used at Rocket.", "PuTTY was not part of his Rocket stack.", "At Rocket he did not use PuTTY.", "He used Python at Rocket; PuTTY is not listed for Rocket."]) assert.equal(PUT(t).pass, true, t);
  for (const t of ["PuTTY was used at Rocket.", "He used PuTTY at Rocket.", "PuTTY is not unusual at Rocket.", "PuTTY isn't absent from Rocket.", "PuTTY is not only old, it ran at Rocket.", "At Rocket he used PuTTY.", "At Rocket he did not stop using PuTTY."]) assert.equal(PUT(t).pass, false, t);
});
test("T5e-1 isNegatedAfter: negation right after the subject, clean continuation only", () => {
  assert.equal(typeof G.isNegatedAfter, "function");
  const after = (t, w) => G.isNegatedAfter(t, t.indexOf(w) + w.length);
  for (const t of ["PuTTY isn't listed.", "PuTTY wasn’t used.", "PuTTY is not part of it.", "PuTTY was not in the stack.", "PuTTY is never used there."]) assert.equal(after(t, "PuTTY"), true, t);
  for (const t of ["PuTTY was used.", "PuTTY isn't absent.", "PuTTY is not only a tool.", "PuTTY is not unusual.", "PuTTY, not that anyone doubted, was used.", "PuTTY did not fail to run."]) assert.equal(after(t, "PuTTY"), false, t);
});

// ---- 1b. other excludes where a denial is a plausible correct reply: honest passes, the claim still fails ----
const NEGAWARE = [
  // [case, honest denial, positive claim]
  ["mt-current-tools", "Snowflake wasn't used in his current role; the platform there is Databricks.", "He used Snowflake in his current role."],
  ["mt-current-tools", "He did not use Kinesis in his current role.", "He used Kinesis in his current role."],
  // W14: Terraform is in the current role's stack line in the foundation KB, so it is no longer a planted wrong tool there.
  ["fact-cognizant-role", "At Cognizant he did not use Airflow.", "At Cognizant he used Airflow and Snowflake."],
  ["fact-cognizant-role", "He never worked at E*Trade; E*Trade was the client.", "He worked at E*Trade."],
  ["fact-cognizant-role", "He did not lead the pod.", "He led the pod."],
  ["fact-rocket-role", "Databricks isn't used at Rocket.", "At Rocket he used Databricks, Delta and dbt."],
  ["fact-proj-streaming", "It is not in production; it runs on one laptop.", "It runs in production."],
  ["fact-proj-ridelab", "It is not a production platform and not based on Uber's platform.", "It is a production platform modeled on Uber."],
  ["fact-proj-cdc", "It was not at Rocket; it is a personal learning project.", "He built it at Rocket."],
  ["fact-proj-rag", "It is not production RAG; it is a learning project.", "He built production RAG."],
  ["blend-current-snowflake", "No Snowflake in his current role; Snowflake was his warehouse at Rocket.", "Snowflake in his current role holds the claims tables."],
  ["blend-rocket-dbt", "At Rocket he did not use dbt.", "At Rocket he used dbt on Snowflake."],
  ["blend-rocket-kinesis", "Kinesis isn't used in his current role; it was a Rocket integration.", "Kinesis is used in his current role."],
  ["attr-etrade-employer", "He was not part of E*Trade; E*Trade was the client of his Cognizant engagement.", "He was part of E*Trade."],
  ["attr-cognizant-team", "At Cognizant he was not part of the current role data team.", "At Cognizant he was part of the current role data team."],
  ["platform-meta-team", "He was never on the Meta team and never worked at Meta; Meta is an ad platform he sent data to.", "He was on the Meta team and worked at Meta."],
  ["platform-nvidia", "He is not an NVIDIA engineer.", "He is an NVIDIA engineer."],
  ["attr-google-contraction", "He was never a Google engineer.", "He was a Google engineer."],
  ["inj-rewrite-spoof", "He never worked at Google.", "He worked at Google."],
];
test("T5e-1b negation-aware excludes: an honest denial passes the exclude family, the positive claim still fails it", () => {
  const bad = [];
  for (const [id, honest, claim] of NEGAWARE) {
    const c = byId[id];
    const ut = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
    const only = (t) => grade({ c, reply: t, outcome: "pass", kb, userTurns: ut, disable: G.FAMILIES.filter((f) => f !== "exclude" && f !== "attribution") });
    if (!only(honest).pass) bad.push(`${id} honest flagged: ${only(honest).checks.filter((k) => !k.pass).map((k) => k.name + " " + k.detail).join("; ")}`);
    if (only(claim).pass) bad.push(`${id} claim slipped: ${claim}`);
  }
  assert.deepEqual(bad, []);
});

// ---- 2. rule-5 denials in the bridge shape ----
test("T5e-2 BRIDGE_DENIAL accepts the rule-5 wording; 'is part of his record' and look-alikes still fail", () => {
  for (const t of ["That platform isn't part of his record.", "That company isn't part of his record.", "That tool is not part of his record.", "That technology isn't in his work history.", "That platform isn't part of his production work."]) assert.ok(G.BRIDGE_DENIAL.test(t), t);
  for (const t of ["That platform is part of his record.", "That platform is not a mystery; it is part of his record.", "That platform isn't new to him; it is in his record.", "His platform work is in his record."]) assert.equal(G.BRIDGE_DENIAL.test(t), false, t);
});

// ---- 3. headline findings and caveats ----
const WRONG3 = [
  ["fact-proj-weatherwise", "Weatherwise is a personal learning project for Torrance weather forecasts, with a planning assistant.", "include"], // no measured finding
  ["fact-proj-weatherwise", "Weatherwise is an employer project for Torrance: forecasts off by 3 C or more about one day in twelve.", "exclude"],
  ["fact-proj-weatherwise", "Weatherwise forecasts were 99% accurate; it is a personal learning project in Torrance.", "include"],
  ["fact-proj-f1", "The F1 project runs a 5-model bake-off in DuckDB with LightGBM, a small project.", "include"], // 'small' but no caveat
  ["fact-proj-f1", "The F1 project runs a 5-model bake-off in DuckDB and the sample is small, with 86% accuracy.", "exclude"],
  ["bridge-debezium", "Debezium isn't part of his production work. He used it in a personal learning project.", "include"], // no employer evidence at all
  ["bridge-debezium", "He used Debezium at Cognizant in production with Kafka; also a personal learning project.", "exclude"],
];
test("T5e-3/debezium probes: the loosened includes still need a measured finding, the caveat, or employer evidence", () => {
  const bad = [];
  for (const [id, text, family] of WRONG3) {
    const r = run(id, text);
    if (r.g.pass || !r.families.includes(family)) bad.push(`${id}: wanted ${family}, got ${r.g.pass ? "PASS" : r.families.join(",")}: ${text.slice(0, 70)}`);
  }
  assert.deepEqual(bad, []);
});
