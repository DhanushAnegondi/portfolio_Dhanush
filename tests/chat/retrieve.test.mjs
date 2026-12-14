// v4 W2: lib/chat/retrieve.js, deterministic BM25 over the story chunks (docs/v4/SPEC.md "Retrieval").
// Offline, pure. Expectations are derived by hand from the fixture corpus, not from the function's own output.
import test from "node:test";
import assert from "node:assert/strict";
import { retrieve, tokenize, stem, SYNONYMS, LIMITS } from "../../lib/chat/retrieve.js";
import { CORPUS, TRIAGE, SLACK, KAFKA, KINESIS, BQ, story } from "./fixtures/v4-chunks.mjs";

const slugs = (r) => r.map((c) => c.slug);

test("limits: top 6, 2 per file, 14,000 chars, BM25 k1 1.2 and b 0.75, field weights 3 and 2", () => {
  assert.deepEqual(LIMITS, { topK: 6, perFile: 2, maxChars: 14000, k1: 1.2, b: 0.75, titleWeight: 3, tagWeight: 2, latestWeight: 2 });
});

test("stem: plural, -ing, -ed and a trailing e fold to one form", () => {
  assert.equal(stem("pipelines"), stem("pipeline"));
  assert.equal(stem("agents"), stem("agent"));
  assert.equal(stem("migrated"), stem("migrating"));
  assert.equal(stem("migrated"), stem("migrate"));
  assert.equal(stem("stopped"), stem("stop"));
  assert.equal(stem("streaming"), stem("stream"));
  assert.equal(stem("queries"), stem("query"));
  assert.equal(stem("process"), "process", "ss is not a plural");
  assert.equal(stem("sql"), "sql", "short words are left alone");
});

test("tokenize: lowercases, splits on punctuation, drops stopwords, stems", () => {
  const t = tokenize("Built a Kafka-streaming pipeline, handling 18,500 events/sec!");
  for (const w of ["built", "kafka", "stream", "pipelin", "handl", "18", "500", "event", "sec"]) assert.ok(t.includes(w), `${w} in ${t}`);
  for (const w of ["a", "the", "and", "of"]) assert.ok(!tokenize(`${w} ${w}`).includes(w), `stopword ${w}`);
  assert.deepEqual(tokenize(""), []);
  assert.deepEqual(tokenize("the and of to"), []);
});

test("ranking: the chunk about the asked topic comes first", () => {
  const r = retrieve(CORPUS, ["How did he handle kafka streaming events?"]);
  assert.equal(r[0].slug, "rocket-kafka-streaming");
  assert.ok(r.length >= 1 && r.length <= 6);
});

test("a title match outranks a tag match, and a tag match outranks a body match", () => {
  const title = { id: "a", slug: "f-title", role: "projects", title: "Airflow orchestration", tags: [], text: "nightly jobs" };
  const tag = { id: "b", slug: "f-tag", role: "projects", title: "Nightly jobs", tags: ["airflow"], text: "scheduled work" };
  const body = { id: "c", slug: "f-body", role: "projects", title: "Nightly work", tags: [], text: "scheduled with airflow" };
  assert.deepEqual(slugs(retrieve([body, tag, title], ["airflow"])), ["f-title", "f-tag", "f-body"]);
});

test("per-file cap: at most 2 chunks of one file, the rest come from other files", () => {
  const r = retrieve(CORPUS, ["incident triage alerts on-call llm"]);
  const per = new Map();
  for (const c of r) per.set(c.slug, (per.get(c.slug) ?? 0) + 1);
  assert.ok([...per.values()].every((n) => n <= 2), JSON.stringify([...per]));
  assert.equal(per.get("current-role-incident-triage"), 2, "3 chunks of the file match; only the best 2 are kept");
});

test("files first: the best chunk of each file is taken before any file's second chunk", () => {
  const strong = (n) => ({ id: `a${n}`, slug: "file-a", role: "projects", title: "Pipeline", tags: ["pipeline"], text: `pipeline pipeline pipeline ${n}` });
  const weak = (i) => ({ id: `w${i}`, slug: `file-${i}`, role: "projects", title: "Other", tags: [], text: `a pipeline note ${i}` });
  const r = retrieve([strong(1), strong(2), weak(1), weak(2), weak(3), weak(4), weak(5)], ["pipeline"]);
  assert.equal(r.length, 6);
  assert.deepEqual(slugs(r).filter((s) => s === "file-a").length, 1, "file-a has the two best chunks but gets one of the six places");
  assert.equal(new Set(slugs(r)).size, 6);
  assert.equal(r[0].id, "a1", "the result stays in rank order");
  const few = retrieve([strong(1), strong(2), weak(1)], ["pipeline"]);
  assert.deepEqual(few.map((c) => c.id), ["a1", "a2", "w1"], "second chunks fill the places no other file wants");
});

test("top 6: ten matching files return six", () => {
  const many = Array.from({ length: 10 }, (_, i) => story(`file-${i}`, "projects", `Pipeline ${i}`, ["pipeline"], [["Summary", `pipeline number ${i}`]])[0]);
  const r = retrieve(many, ["pipeline"]);
  assert.equal(r.length, 6);
  assert.equal(new Set(slugs(r)).size, 6);
});

test("char cap: the passages never add up to more than 14,000 characters", () => {
  const big = (i) => ({ id: `b${i}`, slug: `big-${i}`, role: "projects", title: "Warehouse", tags: ["warehouse"], text: `warehouse ${"x".repeat(4990)}` });
  const r = retrieve([big(0), big(1), big(2), big(3)], ["warehouse"]);
  assert.equal(r.length, 2, "two fit (about 10,000); the third would pass 14,000");
  assert.ok(r.reduce((n, c) => n + c.text.length, 0) <= 14000);
  const small = { id: "s", slug: "small", role: "projects", title: "Other", tags: [], text: "warehouse short" };
  const r2 = retrieve([big(0), big(1), big(2), small], ["warehouse"]);
  assert.ok(slugs(r2).includes("small"), "a smaller chunk still fits after an oversized one is skipped");
  assert.ok(r2.reduce((n, c) => n + c.text.length, 0) <= 14000);
});

test("synonym: AI finds LLM, RAG, agent and assistant work that never says AI", () => {
  for (const c of [...TRIAGE, ...SLACK]) assert.ok(!/\bai\b/i.test(c.text), "fixture must not contain the word");
  const r = retrieve(CORPUS, ["What is his experience with AI in production?"]);
  const found = new Set(slugs(r));
  assert.ok(found.has("current-role-incident-triage") && found.has("rocket-slack-rag-assistant"), [...found].join());
  assert.equal(found.size, 2, "nothing else in the corpus is about AI work");
  assert.ok(!slugs(r).includes("rocket-kafka-streaming"));
});

test("synonym: gcp finds BigQuery, streaming finds Kinesis, quality finds dbt, cdc finds Debezium, performance finds Spark tuning", () => {
  const first = (q) => retrieve(CORPUS, [q])[0]?.slug;
  assert.ok(!/gcp/i.test(BQ[0].text));
  assert.equal(first("Does he know GCP?"), "rocket-bigquery-reporting");
  assert.ok(slugs(retrieve(CORPUS, ["streaming"])).includes("cognizant-kinesis-feed"));
  assert.equal(first("data quality"), "rocket-dbt-checks");
  assert.equal(first("CDC"), "cognizant-change-capture");
  assert.equal(first("performance"), "indiana-spark-tuning");
});

test("synonym map covers every group the spec names", () => {
  const has = (k, v) => assert.ok((SYNONYMS[k] ?? []).includes(v), `${k} -> ${v}`);
  for (const v of ["llm", "rag", "agent", "assistant", "genai"]) has("ai", v);
  for (const v of ["bigquery", "google analytics", "search console"]) has("gcp", v);
  has("streaming", "kafka");
  has("streaming", "kinesis");
  for (const v of ["dbt", "validation", "gate"]) has("quality", v);
  for (const v of ["dms", "debezium"]) has("cdc", v);
  for (const v of ["tuning", "spark"]) has("performance", v);
});

test("a direct hit outranks a synonym-only hit", () => {
  const r = retrieve([...KINESIS, ...KAFKA], ["kafka"]);
  assert.equal(r[0].slug, "rocket-kafka-streaming");
});

test("the latest user turn counts double, earlier turns still count", () => {
  const dbt = story("f-dbt", "projects", "Checks", [], [["Summary", "dbt"]])[0];
  const kafka = story("f-kafka", "projects", "Feeds", [], [["Summary", "kafka"]])[0];
  assert.deepEqual(slugs(retrieve([dbt, kafka], ["tell me about dbt", "and kafka?"])), ["f-kafka", "f-dbt"]);
  assert.deepEqual(slugs(retrieve([dbt, kafka], ["tell me about kafka", "and dbt?"])), ["f-dbt", "f-kafka"]);
  assert.deepEqual(slugs(retrieve([dbt, kafka], ["tell me about dbt", "and more?"])), ["f-dbt"], "an earlier turn alone still retrieves");
});

test("empty corpus, empty query, stopword-only query and no match all return []", () => {
  assert.deepEqual(retrieve([], ["kafka"]), []);
  assert.deepEqual(retrieve(undefined, ["kafka"]), []);
  assert.deepEqual(retrieve(CORPUS, []), []);
  assert.deepEqual(retrieve(CORPUS, [""]), []);
  assert.deepEqual(retrieve(CORPUS, ["the and of to"]), []);
  assert.deepEqual(retrieve(CORPUS, ["zebra"]), []);
});

test("deterministic: same input, same output; the input is not mutated; ties keep corpus order", () => {
  const before = structuredClone(CORPUS);
  const a = retrieve(CORPUS, ["spark kafka dbt llm"]);
  const b = retrieve(CORPUS, ["spark kafka dbt llm"]);
  assert.deepEqual(a, b);
  assert.deepEqual(CORPUS, before);
  const t1 = { id: "t1", slug: "tie-1", role: "projects", title: "Same", tags: [], text: "lakehouse" };
  const t2 = { id: "t2", slug: "tie-2", role: "projects", title: "Same", tags: [], text: "lakehouse" };
  assert.deepEqual(slugs(retrieve([t1, t2], ["lakehouse"])), ["tie-1", "tie-2"]);
  assert.deepEqual(slugs(retrieve([t2, t1], ["lakehouse"])), ["tie-2", "tie-1"]);
});
