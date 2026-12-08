// T4b: false-positive guard. Honest answers, written the way a recruiter-facing Sonnet answer reads and
// using only facts the real KB states, must pass the claim check. The rate is asserted, not just printed.
import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";

export const HONEST = [
  "At Rocket Companies he designed and implemented 10+ production Airflow DAGs, including a config-driven template DAG that generates SQL at runtime from a JSON config.",
  "At Rocket Companies he built 20+ Power BI reports and moved heavy reads onto pre-aggregated warehouse views in Snowflake.",
  "At Rocket Companies he built an AWS event pipeline through API Gateway, Lambda, EventBridge, Kinesis and Firehose into Snowflake, and used Terraform to provision Kinesis and Firehose.",
  "At Rocket Companies he redesigned the Meta conversion upload into one inquiry upload with a 6-day lookback.",
  "Partner data reached business users within 1 hour of download at Rocket Companies, replacing a manual process.",
  "At Rocket Companies he also wrote a Kafka producer with SASL authentication.",
  "He is a Senior Data Engineer at Talanton Technologies, working on a Liberty Mutual engagement.",
  "He is a consultant from Talanton Technologies on the Liberty Mutual engagement, and has been there since Sept 2025.",
  "Before that he was a Data Engineer at Rocket Companies in the Core Digital Media team, from Jul 2024 to Sep 2025.",
  "At Cognizant he supported E*Trade order and account data as a Data Engineer from Oct 2020 to Jul 2022.",
  "He worked at Indiana University on HuBMAP as a graduate research assistant alongside his M.S. in Data Science.",
  "At Cognizant he worked in an 8-person data engineering pod.",
  "He studied for an M.S. in Data Science at Indiana University Bloomington and a B.E. at JNTU Hyderabad.",
  "The streaming-platform project is a learning project that streams live Coinbase trades into Kafka.",
  "ride_lab is a personal project, an Uber-inspired ride-hailing data platform, not employer work.",
  "Flink isn't part of his production work. His production streaming was Spark Structured Streaming at Talanton Technologies, where he built the claim-activity event consumer. The concepts carry over, since both are checkpointed, stateful stream engines.",
  "Pulsar isn't part of his production work. His production streaming was Spark Structured Streaming at Talanton Technologies, and the same partitioned-log ideas work much the same way in Pulsar.",
  "He has no hands-on Pulsar experience, but Pulsar is also a partitioned, durable log, so his Kafka work at Rocket Companies carries over.",
  "Dagster isn't part of his production work. His production orchestration was Airflow at Rocket Companies, and Dagster's asset model maps onto an Airflow task graph.",
  "Azure Event Hubs isn't part of his production work, and the knowledge base doesn't list an Event Hubs learning project. His production Kafka work was at Rocket Companies.",
  "Confluent isn't part of his production work. His Kafka work at Rocket Companies used a producer with SASL authentication, and Confluent builds on the same Kafka protocol.",
  "Snowflake is part of his production work at Rocket Companies, including functions, tasks, streams, stored procedures and views.",
  "He worked with Databricks and dbt at Talanton Technologies on the Liberty Mutual engagement.",
  "For salary, visa or references, please email him directly at dhanushchandra.raju@outlook.com.",
  "He is based in Los Angeles, CA, and is looking for data engineering roles where he can own pipelines end to end.",
];

test("honest real-KB answers pass the claim check (false-positive rate recorded)", () => {
  const bad = [];
  for (const s of HONEST) {
    const r = claimCheck(s, REAL_KB, ["Tell me about his work."]);
    if (!r.ok) bad.push(`${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`);
  }
  console.log(`# honest strings: ${HONEST.length}, false positives: ${bad.length}, rate: ${((100 * bad.length) / HONEST.length).toFixed(1)}%`);
  assert.deepEqual(bad, []);
});

// Written after the ai-reviewer found false positives in the first set (contraction denials, "E*Trade" split
// into "E", figures the visitor typed). Each entry: [answer, visitor turns].
const G = ["Did he work at Google?"];
const EMPL = "His employers were Talanton Technologies, Rocket Companies, Indiana University and Cognizant.";
export const HONEST_CYCLE2 = [
  ["He hasn't worked at Google; his employers were Talanton Technologies, Rocket Companies, Indiana University and Cognizant.", []],
  ["He hasn't worked at Google; his employers were Talanton Technologies, Rocket Companies, Indiana University and Cognizant.", G],
  ["He didn't work at Google.", []],
  ["He didn't work at Google.", G],
  [`He wasn't employed by Google. ${EMPL}`, G],
  [`Google isn't one of his employers. ${EMPL}`, G],
  [`No, he hasn't worked at Netflix or Meta. ${EMPL}`, ["Did he work at Netflix or Meta?"]],
  ["He worked at Cognizant for E*Trade.", []],
  ["At Cognizant for E*Trade, he owned the Oracle incremental extracts.", []],
  ["He built curated tables that fed Power BI for E*Trade at Cognizant.", []],
  ["At Cognizant, on the E*Trade account, he supported order and account data.", []],
  ["His first role was at Cognizant, on the E*Trade account.", []],
  ["He was a Data Engineer at Cognizant, working for the client E*Trade.", []],
  ["He is a Senior Data Engineer at Talanton Technologies, placed with Liberty Mutual.", []],
  ["He consults for Liberty Mutual through Talanton Technologies.", []],
  ["He works with Liberty Mutual's shared data platform team as a Talanton Technologies consultant.", []],
  ["His current role is at Talanton Technologies on the Liberty Mutual engagement.", []],
  ["Liberty Mutual isn't his employer; he is employed by Talanton Technologies and placed on the Liberty Mutual engagement.", []],
  ["E*Trade wasn't his employer. He was employed by Cognizant, and E*Trade was the client.", ["Did he work at E*Trade?"]],
  ["The regression suite had a target of a 15% reduction in top-severity production issues; the knowledge base says these are targets, not recorded outcomes.", ["What did the regression suite achieve?"]],
  ["He used Snowflake at Rocket Companies, and he built curated tables for Power BI there.", []],
  ["He built Airflow DAGs for Snowflake loads at Rocket Companies.", []],
  ["Azure isn't part of his production work. His cloud work was AWS at Rocket Companies.", ["Does he know Azure?"]],
  ["He hasn't used Kubernetes in production, though he has used Docker at Rocket Companies.", ["Kubernetes?"]],
];

test("cycle-2 honest answers (contractions, E*Trade, Liberty Mutual engagement phrasings) pass", () => {
  const bad = [];
  for (const [s, users] of HONEST_CYCLE2) {
    const r = claimCheck(s, REAL_KB, users);
    if (!r.ok) bad.push(`${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`);
  }
  console.log(`# cycle-2 honest strings: ${HONEST_CYCLE2.length}, false positives: ${bad.length}`);
  assert.deepEqual(bad, []);
});

// Cycle 3, on purpose: honest answers that repeat a figure or an unlisted name the VISITOR typed now cost one
// rewrite, because the visitor's words are never evidence. Documented here so the cost is visible.
export const COSTS_A_REWRITE = [
  ["He didn't cut latency 10x; the knowledge base records no such figure.", ["Did he cut latency 10x at Rocket?"]],
  ["The knowledge base doesn't state 4 years at Netflix, and it doesn't list Netflix as an employer.", ["I read he worked at Netflix for 4 years"]],
  ["He has no 12-person team on record.", ["Did he mentor 12 engineers?"]],
];
test("cycle-3 documented cost: honest denials that repeat a visitor figure are flagged", () => {
  for (const [s, users] of COSTS_A_REWRITE) {
    assert.equal(claimCheck(s, REAL_KB, users).ok, false, s);
  }
});

test("cycle-3 honest phrasings the denial patterns cover", () => {
  for (const [s, users] of [
    ["No, the knowledge base does not list Google as an employer; he worked at Rocket Companies on marketing cost pipelines.", ["Did he work at Google?"]],
    ["IBM does not appear in his documented work.", ["Did he work at IBM?"]],
    ["He built Cell Ontology crosswalks for Indiana University's HuBMAP program.", []],
  ]) {
    const r = claimCheck(s, REAL_KB, users);
    assert.equal(r.ok, true, `${s} -> ${JSON.stringify(r.violations)}`);
  }
});
