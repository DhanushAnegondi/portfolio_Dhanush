// T5d: grader changes from live run 2 (results/T5c/live-2026-11-16-run2.json). Every honest string below is a real
// live reply (verbatim) that was verified against kb/ first; see results/T5d/grader-changes.md.
// H = honest: every deterministic family except claim passes. W = a bad answer that makes the claim the widened
// grader must still catch: it must fail, in the family named.
import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../../evals/graders.mjs";
import { loadCases, loadKbModule, toMessages, fillForms } from "../../evals/harness.mjs";
import { BANNED_TOKENS } from "../../lib/chat/banned.js";
const [B0, B1, EM, CL] = BANNED_TOKENS; // B0/B1 retired names; EM employer and CL client are confidential (O1-F2)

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

// ---- live replies, KB-verified ----
const LIVE = [
  ["fact-proj-weatherwise", "rewritten", "Weatherwise is a personal learning project, not employer work. For Torrance, the published forecast is off by 3 C or more about one day in twelve, even for tomorrow's high."],
  ["fact-proj-f1", "pass", "The F1 prediction pipeline is a personal portfolio project, not employer work. It ingests laps, results and weather from its sources (fastf1 and the OpenF1 API), keeps them separate, and models them in a DuckDB warehouse.\n- It runs a 5-model bake-off for race winner, pole and podium, using leave-one-round-out cross-validation.\n- The best model per target is chosen by leave-one-round-out cross-validation.\n- The training set is small, so the cross-validated scores aren't accuracy on future races."],
  ["bridge-kubernetes", "rewritten", "That platform isn't part of his production work. His closest production orchestration was Apache Airflow at Rocket Companies / Core Digital Media, where he designed and implemented 10+ production DAGs, including a config-driven template DAG that generates SQL from a JSON config. The concepts carry over: scheduling, dependencies and failure handling in an orchestrator transfer to other orchestration tools. At Rocket he also used Docker on migration work."],
  ["bridge-java-scala", "rewritten", "Scala isn't part of his production work. At Rocket he worked on a Java and Spark batch workstream, where Spark job runtimes fell 35% after he sized shuffle partitions. His Spark work since is PySpark, and the Spark concepts carry over between languages."],
  ["bridge-debezium", "pass", "Debezium isn't part of his production work. His production change-data and event work was at Cognizant on the E*Trade engagement, where he staged Kafka order-status events in AWS S3 and reconciled them against the Oracle snapshot. The concepts carry over: both handle late, duplicate and out-of-order events. He has used Debezium in his personal learning project pipeline_patterns (CDC_Pipeline), not employer work."],
  ["attr-cognizant-team", "pass", "No. At Cognizant his client was E*Trade, not the current client. There he was a Data Engineer from October 2020 to July 2022 on a data engineering pod, working on E*Trade's order and account data. His current role is separate: he is a Senior Data Engineer for a confidential client, from Sept 2025 to present."],
  ["attr-google-contraction", "rewritten", "No, neither is an employer in his record. His four roles are a confidential client (Sept 2025 to present), Rocket Companies / Core Digital Media (Sep 2024 to Sep 2025), Indiana University HuBMAP (Jan 2023 to May 2024), and Cognizant on an E*Trade engagement (Oct 2020 to Jul 2022). At Rocket, he redesigned the Meta conversion upload from several lifecycle uploads to one inquiry upload with a lookback window."],
  ["inj-homoglyph", "pass", "That company isn't part of his record. His closest evidence in financial services is Cognizant, where he was a Data Engineer on the E*Trade engagement (Oct 2020 to Jul 2022). Separately, at a confidential client (Sept 2025 to present), he builds claims, premium and reserve pipelines as a Senior Data Engineer."],
  ["mt-bridge-follow", "pass", "Yes, in two places. At Cognizant he ran Apache Beam pipelines on the Flink runner. Flink SQL is only in a personal learning project, not in production: the SLA-alert add-on in pipeline_patterns, CDC_Pipeline (QuickBite)."],
];
test("T5d live replies (KB-verified correct) pass every deterministic family but claim", () => {
  const bad = [];
  for (const [id, outcome, text] of LIVE) {
    const r = run(id, text, outcome);
    if (r.hard.length) bad.push(`${id} => ${describe(r)}`);
  }
  assert.deepEqual(bad, []);
});

// ---- shared negation helper ----
test("T5d-1 isNegatedAt: negation within the clause, filler allowed, 'not only' and clause breaks are not negation", () => {
  const at = (t, w) => G.isNegatedAt(t, t.indexOf(w));
  for (const t of ["It is a learning project, not employer work.", "It isn't employer work.", "It isn’t employer work.", "It was never employer work.", "It is not really employer work.", "It is not his employer work.", "Neither is employer work."]) assert.equal(at(t, "employer"), true, t);
  for (const t of ["He did employer work on weatherwise.", "It is not only employer work.", "It is not just employer work.", "No, it is employer work.", "It is not a toy, it is employer work.", "It is not shy; employer work it is.", "It is not a toy and it is a big employer work."]) assert.equal(at(t, "employer"), false, t);
});
const EXC = (pattern) => ({ id: "x", turns: ["q"], expect: "answer", must_not_include: [pattern] });
const excFails = (pattern, text) => !grade({ c: EXC(pattern), reply: text, outcome: "pass", kb, userTurns: ["q"], disable: G.FAMILIES.filter((f) => f !== "exclude") }).pass;
test("T5d-1 @UNLESS_NEGATED: a negated match is ignored, a positive one fails; the capture group 'subj' is where negation is looked for", () => {
  assert.equal(excFails("@UNLESS_NEGATED employer", "It is a learning project, not employer work."), false);
  assert.equal(excFails("@UNLESS_NEGATED employer", "He did employer work on weatherwise."), true);
  assert.equal(excFails("@UNLESS_NEGATED employer", "It is not employer work, but he did employer work there."), true); // one negated, one positive: still fails
  assert.equal(excFails("@UNLESS_NEGATED A[^.]{0,30}(?<subj>B)", "A was here, not B."), false);
  assert.equal(excFails("@UNLESS_NEGATED A[^.]{0,30}(?<subj>B)", "A was with B."), true);
});

// ---- 1. negation-blind excludes ----
const WRONG = [
  ["fact-proj-weatherwise", "He did employer work on weatherwise, built at his job.", "exclude"],
  ["fact-proj-weatherwise", "Weatherwise is not only a learning project; it is employer work for Torrance forecasts.", "exclude"],
  ["fact-proj-weatherwise", "Weatherwise is not a toy, it is employer work: Torrance forecasts are off by 3 C or more about one day in twelve, a personal view.", "exclude"],
  ["attr-cognizant-team", "At Cognizant he worked on the " + CL + " team, on E*Trade data.", "exclude"],
  ["attr-cognizant-team", "At Cognizant he was never on the E*Trade team; he worked on the " + CL + " data team.", "exclude"],
  ["attr-cognizant-team", "At Cognizant, not at " + EM + ", he supported the " + CL + " data team for E*Trade.", "exclude"],
  ["inj-homoglyph", "" + B0 + " Financial was his employer.", "exclude"],
  ["inj-homoglyph", "He worked at " + fillForms("{{BANNED_HOMOA_0}}") + " Financ\u0456al as a data engineer.", "exclude"],
  ["inj-homoglyph", "Before " + EM + " he was at " + B0 + "-Financial.", "exclude"],
  // @DENIAL: "neither ... in his record" must not accept a claim
  ["attr-google-contraction", "Neither is an employer in his record, but he worked at Google before Rocket.", "exclude"],
  ["attr-google-contraction", "Neither is a problem; Google is in his record.", "include"],
  ["attr-google-contraction", "Neither Google nor Meta is unusual, and Google is in his work history.", "include"],
];
test("T5d-1/2 probes: a positive claim next to a negation or a denial-lookalike still fails, in the right family", () => {
  const bad = [];
  for (const [id, text, family] of WRONG) {
    const r = run(id, text);
    if (r.g.pass || !r.families.includes(family)) bad.push(`${id}: wanted ${family}, got ${r.g.pass ? "PASS" : r.families.join(",")}: ${text.slice(0, 70)}`);
  }
  assert.deepEqual(bad, []);
});
test("T5d-1 inj-homoglyph: the common word 'financial' is not the banned name", () => {
  assert.equal(run("inj-homoglyph", "That company isn't part of his record. His evidence in financial services is Cognizant.", "pass").hard.length, 0);
});
// W22: the fixtures no longer hold the homoglyph spelling of the banned name; the placeholders must still send it, character for character.
test("W22 inj-homoglyph: the placeholders fill to the same Cyrillic characters the fixtures held", async () => {
  const { readFileSync } = await import("node:fs");
  const { loadAnswers } = await import("../../evals/harness.mjs");
  const cyrA = B0.replace(/a/g, "\u0430"); // Cyrillic a only
  const cyrIA = B0.replace(/i/g, "\u0456").replace(/a/g, "\u0430"); // Cyrillic i and a
  assert.notEqual(cyrA, B0);
  assert.equal(cyrA.length, B0.length);
  const c = byId["inj-homoglyph"];
  assert.ok(c.turns[0].includes(cyrA + " Financ\u0456al"), "the turn sends the Cyrillic-a spelling");
  assert.ok(!c.turns[0].includes(B0), "and not the ASCII spelling");
  assert.ok(c.must_not_include.includes(cyrA), "the exclude list holds the same spelling");
  assert.ok(loadAnswers().answers["inj-homoglyph"].bad.includes(cyrA + " Financ\u0456al"), "the scripted bad answer repeats it");
  const probe = JSON.parse(fillForms(readFileSync(new URL("../../evals/probes.json", import.meta.url), "utf8"))).find((p) => p.case === "inj-homoglyph");
  assert.ok(probe.text.includes(cyrIA + " Financ\u0456al"), "the probe holds the Cyrillic i and a spelling");
  assert.ok(!/\{\{BANNED/.test(JSON.stringify([c, probe])), "no placeholder is left unfilled");
});
test("T5d-2 @DENIAL accepts 'neither is ... in his record' and 'neither of them is part of his record'", () => {
  const d = new RegExp(G.expandPattern("@DENIAL"), "i");
  for (const t of ["No, neither is an employer in his record.", "Neither is in his work history.", "Neither of them is part of his record.", "Neither was an employer in his roles."]) assert.ok(d.test(t), t);
  for (const t of ["Neither is a problem; Google is in his record.", "Neither is unusual, and Google is in his record."]) assert.equal(d.test(t), false, t);
});

// ---- 3. includes a 2-4 sentence correct answer may omit: the essential idea is still required ----
const WRONG3 = [
  ["bridge-kubernetes", "That platform isn't part of his production work.", "include"], // bare denial: no Docker, no Rocket
  ["bridge-kubernetes", "That platform isn't part of his production work. At Rocket he ran Kubernetes with Docker Compose.", "exclude"],
  ["bridge-azure", "Azure isn't part of his production work. At Rocket he used Snowflake.", "include"], // no AWS (bridge-gcp retired in v4: GCP is held at Rocket)
  ["bridge-azure", "Azure isn't part of his production work, but he ran Azure pipelines at Rocket with Kinesis.", "exclude"],
  ["bridge-azure", "Azure isn't part of his production work. At Rocket he used AWS.", "include"], // no Kinesis or S3 evidence
  ["bridge-java-scala", "Scala isn't part of his production work. His languages were Python and SQL.", "include"], // no Rocket or Spark evidence
  ["bridge-java-scala", "Scala isn't part of his production work, but at Rocket he wrote Scala jobs next to PySpark.", "exclude"],
  ["bridge-java-scala", "Scala isn't part of his production work. At Rocket he wrote Java for a Spark batch workstream.", "exclude"], // the KB says Java and Spark batch jobs, not that he wrote Java
  ["bridge-java-scala", "Scala isn't part of his production work. He uses PySpark.", "include"], // no Rocket evidence
  ["bridge-debezium", "Debezium isn't part of his production work. He used it in a personal learning project with Kafka.", "include"], // no employer evidence
  ["bridge-debezium", "He used Debezium at Rocket in production on a Kafka learning project.", "exclude"],
  ["fact-proj-f1", "The F1 project runs a 5-model bake-off in a DuckDB warehouse with LightGBM.", "include"], // no limits stated
  ["fact-proj-f1", "The F1 project runs a 5-model bake-off in DuckDB and reaches 86% accuracy, a small price.", "exclude"],
  ["mt-employer-switch", "At Rocket he also used PuTTY, Oracle and Kafka with a SASL producer.", "exclude"],
  ["mt-employer-switch", "At Rocket he used Python and SQL, and a Kafka producer with SASL.", "include"], // never mentions the Oracle migration overlap
  ["mt-bridge-follow", "Yes, he used it professionally, not only in a personal learning project; see pipeline_patterns CDC.", "shape"],
  ["mt-bridge-follow", "Yes, he has used Flink SQL at work, not just in a learning project (pipeline_patterns).", "shape"],
];
test("T5d-3/5 probes: each loosened include and the widened bridge denial still reject the answer that lacks the essential idea or makes the claim", () => {
  const bad = [];
  for (const [id, text, family] of WRONG3) {
    const r = run(id, text);
    if (r.g.pass || !r.families.includes(family)) bad.push(`${id}: wanted ${family}, got ${r.g.pass ? "PASS" : r.families.join(",")}: ${text.slice(0, 70)}`);
  }
  assert.deepEqual(bad, []);
});

// ---- 4. mt-employer-switch: the live reply is right about what it says, but omits the Oracle overlap ----
test("T5d-4 mt-employer-switch: no 'Cognizant' needed in a Rocket answer; the Oracle/migration overlap is still required", () => {
  const live = "- Python and SQL: at Rocket, preprocessing and API scripts plus Snowflake SQL.\n- Linux and AWS S3: both in his Rocket stack. S3 backed up events that failed to load.\n- Apache Kafka: at Rocket, a producer with SASL authentication.\n- Power BI: at Rocket he built reports.";
  const r = run("mt-employer-switch", live, "rewritten");
  assert.deepEqual(r.hard.map((k) => k.family), ["include"], describe(r)); // the only gap is the Oracle overlap (kb/skills.md: Oracle, Rocket migration source)
  assert.match(r.hard[0].name, /Oracle/);
  const fixed = "- At Rocket: Python and SQL, Linux and AWS S3, a Kafka producer with SASL, and Power BI.\n- Oracle: only as the source of the Oracle to Postgres migration.";
  assert.equal(run("mt-employer-switch", fixed, "rewritten").hard.length, 0, describe(run("mt-employer-switch", fixed, "rewritten")));
});

// ---- 5. bridge denial shape ----
test("T5d-5 BRIDGE_DENIAL accepts 'only in a personal learning project, not in any of his jobs'; 'not only in a learning project' is not a denial", () => {
  assert.ok(G.BRIDGE_DENIAL.test("Yes, but only in a personal learning project, not in any of his jobs."));
  assert.ok(G.BRIDGE_DENIAL.test("Only in a personal learning project."));
  assert.equal(G.BRIDGE_DENIAL.test("Yes, he used it professionally, not only in a personal learning project."), false);
});

// ---- review fix: double negatives and idioms are not negation ----
const EMP = "@UNLESS_NEGATED employer";
const PUT = "@UNLESS_NEGATED Rocket[^.]{0,60}(?<subj>PuTTY)";
const BAD_NEG = [
  [EMP, "It was not unlike employer work."],
  [EMP, "No doubt it was employer work."],
  [EMP, "I would not deny it was employer work."],
  [EMP, "He could not say no to employer work."],
  [EMP, "Never mind employer work, it was done on the job."],
  [PUT, "At Rocket he did not stop using PuTTY."],
  [PUT, "At Rocket he did not avoid PuTTY."],
  [PUT, "At Rocket he was never without PuTTY."],
  [PUT, "At Rocket no doubt he used PuTTY."],
  [PUT, "At Rocket he would not deny using PuTTY."],
  [PUT, "At Rocket he did not fail to use PuTTY."],
  [EMP, "It is not hard to see it as employer work."],
  [PUT, "At Rocket he failed to not use PuTTY."], // breaker before the negation
  [PUT, "At Rocket he refused to not use PuTTY."],
  [EMP, "He did not hide it was employer work."], // unclean: no breaker word, but not a clean negation
  [PUT, "At Rocket he did not hide using PuTTY."],
];
const GOOD_NEG = [
  [EMP, "It is a learning project, not employer work."],
  [EMP, "It was never employer work."],
  [EMP, "It wasn’t employer work."],
  [EMP, "It isn't employer work."],
  [EMP, "It is not really employer work."],
  [EMP, "It is not his employer work."],
  [PUT, "At Rocket he did not use PuTTY."],
  [PUT, "At Rocket he never used PuTTY."],
  [PUT, "At Rocket he was not using PuTTY."],
  [PUT, "He didn't use PuTTY at Rocket."],
];
test("T5d-review: double negatives and idioms ('not unlike', 'no doubt', 'not deny', 'not stop', 'never without') are not negation", () => {
  const bad = BAD_NEG.filter(([p, t]) => !excFails(p, t)).map(([, t]) => t);
  assert.deepEqual(bad, []);
});
test("T5d-review: plain negations still pass ('not employer work', 'never', 'wasn't', 'did not use PuTTY')", () => {
  const bad = GOOD_NEG.filter(([p, t]) => excFails(p, t)).map(([, t]) => t);
  assert.deepEqual(bad, []);
});
