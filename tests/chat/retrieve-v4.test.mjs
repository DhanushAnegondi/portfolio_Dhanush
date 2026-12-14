// v4 W11: retrieval upgrades. Expectations are hand-derived from small fixture corpora, not from retrieve()'s output.
import test from "node:test";
import assert from "node:assert/strict";
import { retrieve, tokenize, ABBREVIATIONS, editDistanceAtMostOne } from "../../lib/chat/retrieve.js";

const c = (slug, title, text, tags = [], role = "projects") => ({ id: `${slug}#summary`, slug, role, title, tags, text });
const first = (chunks, turns) => retrieve(chunks, turns).map((x) => x.slug);

test("tokenize: camelCase and snake_case split, and a comma-grouped number also keeps its joined form", () => {
  const t = tokenize("regexpExtract and claims_gold_publish read 6,108,442 rows");
  for (const w of ["regexp", "extract", "claim", "gold", "publish", "6108442"]) assert.ok(t.includes(w), `${w} in ${t}`);
});

test("editDistanceAtMostOne: substitution, insertion, deletion and transposition are one edit", () => {
  assert.ok(editDistanceAtMostOne("kafka", "kafak"));
  assert.ok(editDistanceAtMostOne("reconciliation", "recconciliation"));
  assert.ok(editDistanceAtMostOne("snowflake", "snowfake"));
  assert.ok(editDistanceAtMostOne("performance", "performence"));
  assert.ok(editDistanceAtMostOne("spark", "spark"));
  assert.ok(!editDistanceAtMostOne("kafka", "kinesis"));
  assert.ok(!editDistanceAtMostOne("spark", "sparrow"));
  assert.ok(!editDistanceAtMostOne("abcdef", "abdcfe"), "two transpositions are two edits");
});

test("typo tolerance: a misspelt word of 5+ letters still finds its story; a 4-letter word is not guessed", () => {
  const kafka = c("f-kafka", "Consumer lag", "kafka consumer fell behind after a schema change");
  const dbt = c("f-dbt", "Gold models", "dbt models on silver tables");
  assert.deepEqual(first([dbt, kafka], ["kafak consumer problem"]), ["f-kafka"]);
  assert.deepEqual(first([dbt, kafka], ["whats his reconcilation experence"]), []);
  const rec = c("f-rec", "Reconciliation", "point-in-time reconciliation between oracle and events");
  assert.deepEqual(first([dbt, rec], ["whats his recconciliation work"]), ["f-rec"]);
  const lag = c("f-lag", "Lag", "message lag grew");
  assert.deepEqual(first([dbt, lag], ["lagg"]), [], "4 letters: left alone");
});

test("typo tolerance never rewrites a word the corpus already has", () => {
  const spark = c("f-spark", "Spark", "spark tuning");
  const spork = c("f-spork", "Spork", "a spork is a utensil");
  assert.deepEqual(first([spark, spork], ["spork"]), ["f-spork"]);
});

test("abbreviations: cdc, k8s, dq, scd2, ci/cd, mttr and pbi reach stories that only spell them out", () => {
  const cases = [
    ["cdc", "change data capture feed", "Moving ingestion to a change data capture feed"],
    ["k8s", "runs on eks kubernetes", "Airflow on EKS"],
    ["dq", "data quality gates", "Quality gates"],
    ["scd2", "slowly changing dimension history", "History tables"],
    ["mttr", "time to first root-cause hypothesis fell", "Triage tool"],
    ["pbi reports", "power bi reports for finance", "Reporting"],
  ];
  const noise = c("noise", "Other", "unrelated parquet partition notes");
  for (const [q, text, title] of cases) {
    const target = c(`t-${q}`, title, text);
    assert.deepEqual(first([noise, target], [`does he know ${q}?`]), [`t-${q}`], q);
  }
  assert.ok(Object.keys(ABBREVIATIONS).length >= 20);
  for (const k of ["cdc", "k8s", "dq", "scd2", "cicd", "mttr", "pbi", "bq", "ml"]) assert.ok(k in ABBREVIATIONS, k);
});

test("follow-up: a short latest turn with a pronoun leans on the previous turn", () => {
  const triage = c("f-triage", "Incident triage tool", "llm tool that cut time to a first root cause from 18 to 4 minutes");
  const other = c("f-other", "Warehouse", "how much time the nightly load took, he did save time on the load and cut the load time");
  assert.equal(retrieve([other, triage], ["Tell me about his llm tool", "how much time did it save?"])[0].slug, "f-triage");
});

test("a new topic in the latest turn is not drowned by earlier turns", () => {
  const dbt = c("f-dbt", "Checks", "dbt");
  const kafka = c("f-kafka", "Feeds", "kafka");
  assert.equal(retrieve([dbt, kafka], ["tell me about dbt", "and kafka?"])[0].slug, "f-kafka");
});

test("the index is cached per corpus array and rebuilt when the corpus changes", () => {
  const a = c("a", "Alpha", "alpha tooling");
  const corpus = [a];
  assert.deepEqual(first(corpus, ["alpha"]), ["a"]);
  corpus.push(c("b", "Beta", "beta tooling alpha alpha alpha"));
  assert.deepEqual(first(corpus, ["beta"]), ["b"], "a pushed chunk is found");
});

test("a summary chunk leads an otherwise equal details chunk, whatever the corpus order", () => {
  const details = { id: "d#details", slug: "d", role: "projects", title: "Pipeline notes", tags: [], text: "lakehouse load" };
  const summary = { id: "s#summary", slug: "s", role: "projects", title: "Pipeline notes", tags: [], text: "lakehouse load" };
  assert.deepEqual(first([details, summary], ["lakehouse"]), ["s", "d"]);
});

test("question-shape cues: a mistake question finds the story tagged as a mistake, a strongest-project question finds the tag", () => {
  const noise = c("noise", "Parquet notes", "parquet partition sizes and file layout");
  const mistake = c("f-mistake", "A failure path nobody watched", "schema change broke validation for three hours", ["incident", "mistake", "lesson"]);
  assert.deepEqual(first([noise, mistake], ["Tell me about a time he messed up"]), ["f-mistake"]);
  const proud = c("f-strong", "Reconciliation in SQL", "snapshot versus events", ["sql", "strongest project"]);
  assert.equal(first([noise, proud], ["What is his best project?"])[0], "f-strong");
  const quiet = c("f-alarm", "Independent alarm", "an alarm outside the scheduler for a dashboard a day old", ["alarm", "monitor"]);
  assert.deepEqual(first([noise, quiet], ["anything that catches problems before users notice?"]), ["f-alarm"]);
});
