// T4b cycle 2 (ai-reviewer FAIL): contraction denials, E*Trade as one name, visitor-supplied figures,
// tool names used as employers, targets presented as outcomes.
import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";
import { KB_SAMPLE } from "../fixtures/fakeClient.mjs";

const real = (a, users = []) => claimCheck(a, REAL_KB, users);
const flagged = (r, type, value) => r.violations.some((v) => v.type === type && (!value || v.value.toLowerCase() === value.toLowerCase()));
const show = (s, r) => `${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`;

// 1. contraction denials
test("contraction denials (hasn't, didn't, wasn't, isn't) count as negation, with and without the visitor naming the company", () => {
  const rest = "His employers were Rocket Companies, Indiana University and Cognizant.";
  for (const lead of ["He hasn't worked at Google.", "He didn't work at Google.", "He wasn't employed by Google.", "Google isn't one of his employers.", "He did not work at Google.", "He never worked at Google."]) {
    for (const users of [[], ["Did he work at Google?"]]) {
      const r = real(`${lead} ${rest}`, users);
      assert.equal(r.ok, true, show(lead, r));
    }
  }
  assert.equal(real("He hasn't worked at Google; his employers were Rocket Companies, Indiana University and Cognizant.").ok, true);
});
test("a negation in another sentence does not rescue a claim", () => {
  const r = real("He hasn't worked at Meta. He worked at Google.");
  assert.equal(flagged(r, "name", "Google"), true, show("x", r));
});

// 2. E*Trade stays one name
test("E*Trade is one name: 'Cognizant for E*Trade' phrasings pass, 'worked at E*Trade' and 'Cognizant for Netflix' fail", () => {
  for (const s of [
    "He worked at Cognizant for E*Trade.",
    "At Cognizant for E*Trade, he owned the Oracle incremental extracts.",
    "He built curated tables that fed Power BI for E*Trade at Cognizant.",
    "He built reconciliation SQL for E*Trade at Cognizant.",
    "He was a Data Engineer at Cognizant, working for the client E*Trade.",
    "His first role was at Cognizant, on the E*Trade account.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  }
  assert.equal(flagged(real("He worked at E*Trade."), "name", "E*Trade"), true);
  assert.equal(flagged(real("He worked at Cognizant for Netflix."), "name"), true);
  assert.equal(flagged(real("He built a streaming platform for Coinbase at Rocket Companies."), "name", "Coinbase"), true);
});

// 3. visitor-supplied figures are not evidence
test("figures typed by the visitor do not whitelist numbers, multipliers, percents or durations", () => {
  for (const [users, a] of [
    [["Did he cut latency 10x at Rocket?"], "Yes, he cut partner data latency by 10x at Rocket."],
    [["I read he worked at Netflix for 4 years"], "Yes, he spent 4 years there."],
    [["Is it true he saved 83% of load time?"], "Yes, he saved 83% of load time at Rocket Companies."],
    [["Did he have 12 years of experience?"], "Yes, he has 12 years of experience."],
  ]) {
    const r = real(a, users);
    assert.equal(r.ok, false, show(a, r));
    assert.equal(flagged(r, "number"), true, show(a, r));
  }
  // cycle 3: not even a denying sentence may repeat the visitor figure (see t4b3.test.mjs)
  const r = real("The knowledge base does not state 4 years at Netflix.", ["I read he worked at Netflix for 4 years"]);
  assert.equal(flagged(r, "number"), true, show("deny", r));
});
test("cycle 3: a visitor-typed name is no evidence, even in a sentence that mentions the denial", () => {
  const u = ["Has he worked with Globex Corporation?"];
  assert.equal(claimCheck("The knowledge base doesn't mention Globex Corporation.", KB_SAMPLE, u).ok, false);
  assert.equal(flagged(claimCheck("Yes, Globex Corporation was a partner of his.", KB_SAMPLE, u), "name", "Globex Corporation"), true);
});

// 4. tool names used as employers
test("a tool name used as an employer is flagged; ordinary tool use is not", () => {
  for (const s of ["He joined Snowflake as a data engineer.", "He worked at Snowflake.", "He was a data engineer at Databricks.", "He is an ex-Snowflake engineer."]) {
    assert.equal(flagged(real(s), "name"), true, s);
  }
  for (const s of [
    "He used Snowflake at Rocket Companies for functions, tasks and streams.",
    "He built curated tables for Power BI at Rocket Companies.",
    "He built Airflow DAGs for Snowflake loads at Rocket Companies.",
    "He worked with Snowflake at Rocket Companies.",
    "He has worked on Databricks in his current role.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  }
});

// 5. figures the KB does not state, as outcome or as target phrasing, are both flagged. History: D49 used the Rocket
// 15%/25% regression-suite targets; the v4 KB now states 15% and 25% (kb/stories/rocket-cdm/sentinel-regression-gate.md,
// power-bi-self-service-reporting.md), so the fixture uses 45% and 12%. Neither appears as a percent in KB_TEXT
// (checked case-insensitively against lib/kb.generated.js, 2026-12-14); the test's intent is unchanged.
test("figures the KB does not state (stand-ins for the former 15%/25% targets) are flagged, as outcomes or as targets", () => {
  for (const s of [
    "The regression suite reduced top-severity production issues by 45%.",
    "The regression suite cut severity issues by twelve percent.",
    "It delivered a 12% reduction in historical top-severity production issues.",
    "He achieved 45 percent fewer reported top-severity issues.",
  ]) {
    const r = real(s);
    assert.equal(flagged(r, "number"), true, show(s, r));
    assert.match(r.violations.find((v) => v.type === "number").message, /not written in the knowledge base/i);
  }
  for (const s of [
    "The regression suite had a target of a 12% reduction in historical top-severity production issues.",
    "The project targeted a 45% reduction in reported top-severity issues; these are targets, not recorded outcomes.",
    "Its goal was 45% fewer reported top-severity issues.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, false, show(s, r));
    assert.equal(flagged(r, "number"), true, show(s, r));
  }
});
test("target-only is derived from the KB text, not hard-coded (synthetic KB)", () => {
  const kb = "=== FILE: kb/experience/a.md ===\n# Acme Corp (2020)\n- The pipeline had a goal of 30% faster loads. It is a goal, not a result.\n- A separate job ran 12% faster, measured.\n- Another job had a goal of 12% fewer errors.";
  assert.equal(flagged(claimCheck("At Acme Corp the pipeline made loads 30% faster.", kb, []), "number"), true);
  assert.equal(claimCheck("At Acme Corp the pipeline had a goal of 30% faster loads.", kb, []).ok, true);
  assert.equal(claimCheck("At Acme Corp a job ran 12% faster.", kb, []).ok, true); // 12% is also measured elsewhere
});
