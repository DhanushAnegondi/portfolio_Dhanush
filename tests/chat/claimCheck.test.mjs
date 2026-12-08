import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { BANNED_NAMES } from "../../lib/chat/banned.js";
import { KB_SAMPLE } from "../fixtures/fakeClient.mjs";

const check = (answer, users = ["Tell me about his work."]) => claimCheck(answer, KB_SAMPLE, users);
const types = (r) => r.violations.map((v) => v.type);

test("a number that is in the KB passes", () => {
  const r = check("At Fabrikam Analytics he built a Kafka pipeline that handled 18,500 events per second.");
  assert.equal(r.ok, true, JSON.stringify(r.violations));
});

test("an invented number fails the check", () => {
  const r = check("At Fabrikam Analytics his Kafka pipeline handled 40,000 events per second.");
  assert.equal(r.ok, false);
  assert.ok(types(r).includes("number"));
  assert.ok(r.violations.some((v) => v.value.includes("40,000")));
});

test("numbers are normalised: 18.5K equals 18,500, 35 % equals 35%", () => {
  assert.equal(check("The Kafka pipeline reached 18.5K events per second at Fabrikam Analytics.").ok, true);
  assert.equal(check("At Contoso Retail Systems he reduced nightly load time by 35 %.").ok, true);
});

test("an invented year fails, a KB year passes", () => {
  assert.equal(check("He worked at Fabrikam Analytics until 2024.").ok, true);
  assert.equal(check("He worked at Fabrikam Analytics until 2027.").ok, false);
});

test("a number the user typed is NOT allowed back (cycle 3: the KB is the only evidence for figures)", () => {
  const r = check("You asked about 777, and nothing in his work uses that figure.", ["What about 777?"]);
  assert.equal(types(r).includes("number"), true);
});

test("a computed number is not in the KB and fails", () => {
  // 42 -> 6 minutes is 36 minutes saved; 36 is not written in the KB.
  const r = check("At Fabrikam Analytics he saved 36 minutes per report run.");
  assert.ok(types(r).includes("number"));
});

test("digits inside a tool name are not read as numbers", () => {
  const r = check("At Contoso Retail Systems he loaded tables from S3 with Spark.");
  assert.equal(types(r).includes("number"), false);
});

test("a banned name is a hard violation", () => {
  for (const name of BANNED_NAMES) {
    const r = check(`He also did work at ${name} once.`);
    assert.equal(r.ok, false, name);
    assert.equal(r.hard, true, name);
    assert.ok(types(r).includes("banned"), name);
  }
});

test("a banned name is hard even when the user said it first", () => {
  const r = check(`Sure, about ${BANNED_NAMES[0]}.`, [`Tell me about ${BANNED_NAMES[0]}`]);
  assert.equal(r.hard, true);
});

test("an invented employer fails; a KB employer passes", () => {
  assert.equal(check("He was a Senior Data Engineer at Fabrikam Analytics.").ok, true);
  const r = check("He was a Senior Data Engineer at Globex Corporation.");
  assert.ok(types(r).includes("name"));
});

test("an invented single capitalised name mid-sentence fails", () => {
  const r = check("At Fabrikam Analytics he worked with the Zephyrine platform.");
  assert.ok(types(r).includes("name"));
});

test("a tool the KB lacks fails when claimed", () => {
  const r = check("He has used Pulsar in production at Fabrikam Analytics.");
  assert.ok(types(r).includes("tech"));
});

test("a claimed tool still fails when the user named it (user words do not prove a tech claim)", () => {
  const r = check("Yes, he has used Pulsar in production.", ["Has he used Pulsar?"]);
  assert.ok(types(r).includes("tech"));
});

test("a bridge sentence that denies production use may name a tool the KB lacks", () => {
  const r = check(
    "Pulsar isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics, " +
      "where he handled 18,500 events per second."
  );
  assert.equal(r.ok, true, JSON.stringify(r.violations));
});

test("a tool the KB holds passes", () => {
  assert.equal(check("He ran Flink jobs in the stream-lab learning project.").ok, true);
});

test("an empty answer fails", () => {
  const r = check("   ");
  assert.equal(r.ok, false);
  assert.ok(types(r).includes("empty"));
});

test("sentence-initial words and stopwords are not read as names", () => {
  const r = check("The pipeline was built at Fabrikam Analytics. His work covered Kafka. However, details are limited.");
  assert.equal(r.ok, true, JSON.stringify(r.violations));
});
