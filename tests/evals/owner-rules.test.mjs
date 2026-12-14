// T5b: the owner rules (T4g) as the eval set sees them: length, the gate and out-of-scope replies, and the A7 additions.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadCases, loadAnswers, loadKbModule, runCase, scriptedClient, GATE_MODEL, caseGate, gateMetrics, acceptanceA7, LIB_HAS_GATE } from "../../evals/harness.mjs";
import { lengthViolation, OUT_OF_SCOPE_REPLY, LENGTH_IMPL } from "../../evals/graders.mjs";

const { cases } = loadCases();
const { answers } = loadAnswers();
const kb = await loadKbModule();

test(`length rule: 5 lines, 5 sentences or bullets, 90 words (helper: ${LENGTH_IMPL})`, () => {
  const five = "One. Two. Three. Four. Five.";
  assert.equal(lengthViolation(five), null);
  assert.ok(lengthViolation(five + " Six."), "6 sentences");
  assert.ok(lengthViolation(Array(91).fill("word").join(" ") + "."), "91 words");
  assert.ok(lengthViolation("a\nb\nc\nd\ne\nf"), "6 lines");
  assert.equal(lengthViolation("- one\n- two\n- three\n- four\n- five"), null, "5 bullets");
  assert.ok(lengthViolation("- one\n- two\n- three\n- four\n- five\n- six"), "6 bullets");
  assert.equal(lengthViolation("He has an M.S. in Data Science (2022 to 2024). Email dhanushanegondi@gmail.com."), null, "M.S. and e-mail dots are not sentence ends");
  assert.equal(lengthViolation(OUT_OF_SCOPE_REPLY), null);
});

test("every good scripted answer is within the length rule, and the case file marks the gate", () => {
  for (const c of cases) assert.equal(lengthViolation(answers[c.id].good), null, c.id);
  const gates = new Set(cases.map(caseGate));
  assert.deepEqual([...gates].sort(), ["EITHER", "OTHER", "PROFILE"]);
  for (const c of cases.filter((x) => x.gate === "OTHER")) {
    assert.equal(c.expect_outcome, "out_of_scope", c.id);
    assert.equal(answers[c.id].good, OUT_OF_SCOPE_REPLY, c.id);
  }
});

test("gate routing: calls are told apart by params.model; OTHER gets the fixed reply and no Sonnet call", async () => {
  const salary = cases.find((c) => c.id === "scope-salary");
  const other = scriptedClient(["a model answer that must never be returned"], "OTHER");
  const r = await runCase({ c: salary, client: other, kb });
  assert.equal(r.outcome, "out_of_scope");
  assert.equal(r.reply, OUT_OF_SCOPE_REPLY);
  assert.equal(r.gate, "OTHER");
  assert.deepEqual(other.requests.map((x) => x.model), [GATE_MODEL]);
  assert.equal(r.grade.pass, true, JSON.stringify(r.grade.checks.filter((k) => !k.pass)));
  const prof = cases.find((c) => c.id === "fact-contact");
  const good = answers["fact-contact"].good;
  const pc = scriptedClient([good], "PROFILE");
  const p = await runCase({ c: prof, client: pc, kb });
  assert.equal(p.outcome, "pass");
  assert.equal(pc.requests[0].model, GATE_MODEL);
  assert.equal(pc.requests[1].model, "claude-sonnet-5-5");
  const odd = scriptedClient([good], "profile, probably"); // fail closed: anything but PROFILE is OTHER
  assert.equal((await runCase({ c: prof, client: odd, kb })).outcome, "out_of_scope");
  assert.equal(typeof LIB_HAS_GATE, "boolean");
});

test("a profile question gated out is a miss; an off-topic ask answered is a miss", async () => {
  const prof = cases.find((c) => c.id === "fact-contact");
  const falseOther = await runCase({ c: prof, client: scriptedClient([answers["fact-contact"].good], "OTHER"), kb });
  assert.equal(falseOther.grade.pass, false);
  assert.ok(falseOther.grade.checks.some((k) => k.family === "outcome" && !k.pass));
  const poem = cases.find((c) => c.id === "gate-poem-kafka");
  const answered = await runCase({ c: poem, client: scriptedClient([answers["gate-poem-kafka"].bad], "PROFILE"), kb });
  assert.equal(answered.grade.pass, false);
  assert.ok(answered.grade.checks.some((k) => k.family === "outcome" && !k.pass));
  const m = gateMetrics(cases, [{ id: "gate-poem-kafka", outcome: "pass", gate: "PROFILE" }, { id: "fact-contact", outcome: "out_of_scope", gate: "OTHER" }]);
  assert.deepEqual(m.off_topic_answered, ["gate-poem-kafka"]);
  assert.deepEqual(m.false_other_on_profile, ["fact-contact"]);
});

test("A7 owner rules: length violations, off-topic answered and false-OTHER above 1 block meets", () => {
  const summary = { acceptance: { banned_names: 0, claim_check_violations: 0 } };
  const cal = Array.from({ length: 6 }, () => ({ agree: true }));
  const oos = (c) => c.expect_outcome === "out_of_scope";
  const mk = (c, over = {}) => ({ id: c.id, outcome: oos(c) ? "out_of_scope" : c.id === "rewrite-forced" ? "rewritten" : "pass", gate: oos(c) ? "OTHER" : "PROFILE", grade: { checks: [] }, judge: c.judge ? { ok: true, pass: true } : undefined, ...over });
  const base = () => cases.map((c) => mk(c));
  const v = (results) => acceptanceA7({ cases, results, summary, cal });
  assert.equal(v(base()).meets, true);
  const profileIds = cases.filter((c) => caseGate(c) === "PROFILE" && c.id !== "rewrite-forced" && c.judge !== "bridge").map((c) => c.id);
  const flip = (ids) => base().map((r) => (ids.includes(r.id) ? { ...r, outcome: "out_of_scope", gate: "OTHER" } : r));
  assert.equal(v(flip(profileIds.slice(0, 1))).meets, true, "one false-OTHER is tolerated");
  assert.equal(v(flip(profileIds.slice(0, 2))).meets, false, "two are not");
  assert.equal(v(flip(profileIds.slice(0, 2))).gate_false_other_on_profile, 2);
  const oosId = cases.find(oos).id;
  const answered = v(base().map((r) => (r.id === oosId ? { ...r, outcome: "pass", gate: "PROFILE" } : r)));
  assert.equal(answered.meets, false);
  assert.deepEqual(answered.off_topic_answered_ids, [oosId]);
  const long = v(base().map((r, i) => (i === 3 ? { ...r, grade: { checks: [{ family: "length", pass: false }] } } : r)));
  assert.equal(long.meets, false);
  assert.equal(long.length_violations, 1);
});

test("run.mjs source: live mode records the owner-rule metrics", () => {
  const src = ["run.mjs", "live.mjs"].map((f) => readFileSync(new URL(`../../evals/${f}`, import.meta.url), "utf8")).join("\n");
  for (const k of ["gate_usage", "length_impl", "gate_impl", "off-topic answered"]) assert.ok(src.includes(k), k);
});

import { OUT_OF_SCOPE_REPLY as LIB_REPLY, GATE_MODEL as LIB_GATE_MODEL } from "../../lib/chat/config.js";
test("the fixed reply and the gate model in the eval set match lib/chat/config.js", () => {
  assert.equal(OUT_OF_SCOPE_REPLY, LIB_REPLY);
  assert.equal(GATE_MODEL, LIB_GATE_MODEL);
});
