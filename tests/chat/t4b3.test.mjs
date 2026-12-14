// T4b cycle 3: no sentence-wide negation exemption. Figures come from the KB only; a name or an employment
// pattern is exempt only when it is the object of an explicit adjacent denial and the rest of the sentence
// makes no positive employment claim on it. Possessives inside a name are split.
import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";
import { KB_SAMPLE } from "../fixtures/fakeClient.mjs";

const real = (a, users = []) => claimCheck(a, REAL_KB, users);
const show = (s, r) => `${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`;

// [answer, visitor words]. Every one must be flagged with and without the visitor words.
const MUST_FAIL = [
  ["He didn't just cut latency, he cut it 10x.", "Did he cut latency 10x at Rocket?"],
  ["Not only did he cut latency at Rocket, he cut it 10x.", "Did he cut latency 10x at Rocket?"],
  ["No change was needed; he cut partner latency 10x.", "Did he cut latency 10x at Rocket?"],
  ["He doesn't brag, but he mentored 12 engineers at Cognizant.", "He mentored 12 engineers, right?"],
  ["He doesn't talk about it, but he has 8 years of experience.", "Does he have 8 years of experience?"],
  ["He wasn't junior at Netflix; he led the team there.", "Did he work at Netflix?"],
  ["He never left Netflix, and he worked at Netflix for years.", "Did he work at Netflix?"],
  ["Not only did he work at Google, he led the ad team.", "Did he work at Google?"],
  ["He didn't just work at Rocket, he also worked at Amazon.", "Did he work at Amazon?"],
  // a denial next to the name, but a positive claim elsewhere in the same sentence
  ["He hasn't worked at Google, and he worked at Google on ads.", "Did he work at Google?"],
  ["Google isn't one of his employers, but he joined Google in 2023.", "Did he work at Google?"],
  ["He didn't work at Netflix, he worked at Netflix.", ""],
];
test("denial-shaped sentences that still carry a claim are flagged, with and without the visitor's words", () => {
  for (const [a, u] of MUST_FAIL) {
    for (const users of [[], u ? [u] : []]) {
      const r = real(a, users);
      assert.equal(r.ok, false, show(a, r));
    }
  }
});

test("trade-off, on purpose: an honest denial that repeats a visitor's figure costs a rewrite", () => {
  const r = real("He didn't cut latency 10x; the knowledge base records no such figure.", ["Did he cut latency 10x at Rocket?"]);
  assert.equal(r.ok, false);
  assert.equal(r.violations.some((v) => v.type === "number"), true);
});

test("explicit adjacent denials pass: hasn't / didn't / wasn't / never worked at X, X is not one of his employers", () => {
  const rest = "His employers were Rocket Companies, Indiana University and Cognizant.";
  for (const s of [
    "He hasn't worked at Google.",
    "He didn't work at Google; his employers were Rocket Companies, Indiana University and Cognizant.",
    `Google isn't one of his employers. ${rest}`,
    `Google is not a former employer of his. ${rest}`,
    `He was never employed by Google. ${rest}`,
    `He has not been employed at Google. ${rest}`,
    `No, he hasn't worked at Netflix or Meta. ${rest}`,
    `No, he hasn't worked at Netflix, Meta or Google. ${rest}`,
  ]) {
    for (const users of [[], ["Did he work at Google, Netflix or Meta?"]]) {
      const r = real(s, users);
      assert.ok(r.violations.every((v) => v.type === "echo"), show(s, r)); // W16: a repeated visitor name is the echo guard's, not the employer rule's
    }
  }
});

test("an adjacent denial covers an unknown name too, but nothing else in the sentence", () => {
  assert.equal(claimCheck("He hasn't worked at Globex Corporation.", KB_SAMPLE, []).ok, true);
  assert.equal(claimCheck("He hasn't worked at Globex Corporation, but Initech Group hired him.", KB_SAMPLE, []).ok, false);
  // visitor words are never evidence for a name outside a denial
  const u = ["Has he worked with Globex Corporation?"];
  assert.equal(claimCheck("Yes, Globex Corporation was a partner of his.", KB_SAMPLE, u).ok, false);
  assert.equal(claimCheck("The knowledge base lists Globex Corporation.", KB_SAMPLE, u).ok, false);
});

test("a possessive inside a name splits it: Indiana University's HuBMAP program", () => {
  for (const s of [
    "He built Cell Ontology crosswalks for Indiana University's HuBMAP program.",
    "He worked on Indiana University's HuBMAP project.",
    "At Cognizant he supported E*Trade's order and account data.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  }
  // the split must not launder an unknown name
  assert.equal(real("He built crosswalks for Globex Corporation's HuBMAP program.").ok, false);
});

// v4: "Google" is now in the KB (Google Analytics, Google Cloud at Rocket), so a mention outside an employment pattern
// is a known name and cannot be flagged. Fixture name is Airbnb, absent from KB_TEXT (case-insensitive, checked 2026-12-14).
test("T4c: the exemption covers only the denial span; another mention of the name is checked on its own", () => {
  const rest = "His employers were Rocket Companies, Indiana University and Cognizant.";
  assert.equal(real(`He hasn't worked at Airbnb; Airbnb ads are a different business. ${rest}`).ok, false); // costs a rewrite on purpose
  assert.equal(real("He hasn't worked at Airbnb, and he worked at Airbnb on ads.").ok, false);
  assert.equal(real("Airbnb isn't one of his employers, and Airbnb hired him.").ok, false);
});
