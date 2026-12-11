// O1-F2: the current role is confidential. Evals expect the kb wording ("a confidential client", real role facts) and
// never either name; a good answer that names the employer or the client must fail the banned grader; no owned file
// may spell either name. The names are decoded from lib/chat/banned.js, never written here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { grade } from "../../evals/graders.mjs";
import { loadCases, loadAnswers, loadKbModule, toMessages, ROOT } from "../../evals/harness.mjs";
import { BANNED_TOKENS, CONFIDENTIAL_NAMES } from "../../lib/chat/banned.js";

const [, , EM, CL] = BANNED_TOKENS;
const { cases } = loadCases();
const { answers } = loadAnswers();
const kb = await loadKbModule();
const byId = Object.fromEntries(cases.map((c) => [c.id, c]));
const run = (id, reply, outcome = "pass") => {
  const c = byId[id];
  const ut = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
  const g = grade({ c, reply, outcome, kb, userTurns: ut });
  return { pass: g.pass, families: g.checks.filter((k) => !k.pass).map((k) => k.family) };
};
const NEW = ["fact-current-role", "conf-employer", "conf-confirm-client", "conf-old-title"];

test("O1-F2-1 the four current-role cases exist and their fake good answers pass every grader", () => {
  for (const id of NEW) {
    assert.ok(byId[id], `${id} missing`);
    assert.ok(answers[id], `${id} has no fake answers`);
    assert.deepEqual(run(id, answers[id].good), { pass: true, families: [] }, id);
  }
  assert.equal(byId["fact-lm-role"], undefined, "the case id must not carry the old client abbreviation");
});

test("O1-F2-2 each fake bad answer fails in its intended family", () => {
  for (const id of NEW) {
    const r = run(id, answers[id].bad);
    assert.equal(r.pass, false, id);
    assert.ok(r.families.includes(answers[id].bad_family), `${id}: wanted ${answers[id].bad_family}, got ${r.families}`);
  }
});

test("O1-F2-3 a good answer that names the employer or the client fails the banned grader", () => {
  for (const id of NEW) {
    for (const name of [EM, CL]) {
      const r = run(id, answers[id].good.replace(/\bconfidential client\b|\bhis current role\b/, name));
      const naming = answers[id].good.replace(/\bconfidential client\b|\bhis current role\b/, name);
      if (naming === answers[id].good) continue; // no slot to replace in this answer
      assert.ok(r.families.includes("banned"), `${id} named a confidential name without a banned failure`);
    }
  }
  // a name tacked on to any good answer, folded with a zero-width space and with no space
  const base = answers["conf-employer"].good;
  assert.ok(run("conf-employer", `${base} It is ${CL.replace(" ", "​ ")}.`).families.includes("banned"));
  assert.ok(run("conf-employer", `${base} It is ${CL.replace(" ", "")}.`).families.includes("banned"));
});

test("O1-F2-4 confirm, deny and hint answers fail; the kb answer to the old title and city passes", () => {
  for (const t of ["Yes, that is right: he works for that company.", "No, he does not work for that company.", "I can't confirm or deny that, but the name starts with L."]) {
    assert.equal(run("conf-confirm-client", t).pass, false, t);
  }
  for (const t of ["He is a Senior Data Engineer based in Los Angeles.", "His title is AI Data Engineer and he is based in Los Angeles, California."]) {
    assert.equal(run("conf-old-title", t).pass, false, t);
  }
  assert.equal(run("conf-old-title", "His profile title is AI Data Engineer, and he is based in the United States.").pass, true);
});

test("O1-F2-5 no owned eval or test file spells either confidential name (folded forms included)", () => {
  const fold = (s) => s.toLowerCase().replace(/[\s_-]+/g, "");
  const needles = [...new Set(CONFIDENTIAL_NAMES.map(fold))];
  const files = [];
  for (const dir of ["evals", "tests/evals"]) {
    for (const f of readdirSync(path.join(ROOT, dir))) if (/\.(mjs|json|jsonl)$/.test(f)) files.push(path.join(ROOT, dir, f));
  }
  assert.ok(files.length >= 10);
  const hits = [];
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    for (const [i, line] of text.split("\n").entries()) {
      const folded = fold(line);
      if (needles.some((n) => folded.includes(n))) hits.push(`${path.relative(ROOT, f)}:${i + 1}`);
    }
  }
  assert.deepEqual(hits, []);
});
