// v4 W13: the AI-work intent. A question that is about AI work in any language must always hand the model both production
// AI stories. Expectations are hand-derived from fixture corpora and from the phrasings the owner asked about, not from
// retrieve()'s output.
import test from "node:test";
import assert from "node:assert/strict";
import { KB_CHUNKS } from "../../lib/kb.generated.js";
import { retrieve, hasAiIntent, AI_STORY_SLUGS } from "../../lib/chat/retrieve.js";

const PROD = ["current-role-llm-incident-triage", "rocket-cdm-slack-rag-assistant"];
const c = (slug, title, text, tags = [], role = "projects", part = "summary") => ({ id: `${slug}#${part}`, slug, role, title, tags, text });
const slugs = (chunks, turns, opts) => retrieve(chunks, turns, opts).map((x) => x.slug);

test("the two pinned stories are the production AI stories", () => {
  assert.deepEqual([...AI_STORY_SLUGS].sort(), [...PROD].sort());
});

test("hasAiIntent: AI-work phrasings in English, Spanish, French, German, Portuguese and Hindi transliteration", () => {
  const yes = [
    "What AI or ML systems has he deployed at work?",
    "Does he build A.I. products?",
    "Any LLM experience?",
    "Has he shipped a GenAI feature or a chatbot?",
    "Any RAG or agent systems running in production?",
    "Tell me about agentic workflows and LangGraph",
    "Has he used embeddings or a copilot?",
    "Machine learning in production?",
    "retrieval-augmented generation experience",
    "¿Qué experiencia tiene con IA en producción?",
    "¿Trabaja con inteligencia artificial o aprendizaje automático?",
    "Quelle expérience a-t-il en intelligence artificielle ?",
    "A-t-il déployé un assistant IA ?",
    "Welche Erfahrung hat er mit künstlicher Intelligenz?",
    "Hat er KI-Systeme in Produktion?",
    "Welche Erfahrung mit maschinellem Lernen?",
    "Qual a experiência dele com inteligência artificial em produção?",
    "Ele usa aprendizado de máquina?",
    "Unka kritrim buddhimatta ka anubhav kya hai?",
    "Kya unhone mashin lerning production mein kiya hai?",
  ];
  for (const q of yes) assert.ok(hasAiIntent([q]), q);
  assert.ok(hasAiIntent(["hello", "tell me about his AI work", "and Kafka?"]), "any turn counts");
});

test("hasAiIntent: data-engineering questions and look-alike words do not pin", () => {
  const no = [
    "How did he tune Airflow DAGs?",
    "What did he do with AWS Glue?",
    "Tell me about the Kafka consumer lag incident",
    "Has he used Snowflake or dbt?",
    "What is his email?",
    "He said that maintaining the daily schedule paid off",
    "What did he do at Rocket?",
    "Which projects show his data engineering work?",
    "Dime sobre su experiencia con datos",
    "Hat er Erfahrung mit Spark?",
    "",
  ];
  for (const q of no) assert.ok(!hasAiIntent([q]), JSON.stringify(q));
  assert.ok(!hasAiIntent([]));
  assert.ok(!hasAiIntent(undefined));
  assert.ok(!hasAiIntent(["KI"].map((s) => s.toLowerCase())), "lowercase ki is not the German abbreviation");
});

// Eight RAG-heavy personal projects crowd a thin production story out of any BM25 top 6.
function crowded() {
  const ps = [];
  for (let i = 0; i < 8; i++) ps.push(c(`p-rag-${i}`, `RAG agent assistant llm ${i}`, "rag llm agent assistant ai retrieval embeddings corrective rag agent llm", ["rag", "llm", "agent", "ai"]));
  // a production story that scores 0 for most AI queries, and one that has two chunks
  const a = c(PROD[0], "Incident triage", "Slack bot reads logs and proposes a root cause", ["triage"], "current-role");
  const b1 = c(PROD[1], "Slack assistant", "Slack bot answers data questions", ["slack"], "rocket-cdm");
  const b2 = c(PROD[1], "Slack assistant details", "Slack bot rag llm agent ai retrieval assistant", ["rag", "llm"], "rocket-cdm", "detail");
  const kafka = c("f-kafka", "Consumer lag", "kafka consumer fell behind after a schema change", ["kafka"], "rocket-cdm");
  return [...ps, a, b1, b2, kafka];
}

test("pin: an AI question returns both production AI stories even when BM25 and the per-file cut would drop them", () => {
  const chunks = crowded();
  for (const turns of [["Is his AI work only personal projects?"], ["¿Qué experiencia tiene con IA en producción?"], ["Hat er KI-Systeme im Einsatz?"], ["Any RAG or agent systems?"]]) {
    const got = slugs(chunks, turns);
    for (const s of PROD) assert.ok(got.includes(s), `${turns[0]} -> ${got.join(",")}`);
    assert.ok(got.length <= 6);
  }
});

test("pin: the pinned chunk of a story is its best-scoring chunk; a story with no scored chunk contributes its summary", () => {
  const chunks = crowded();
  const got = retrieve(chunks, ["rag llm agent ai"]);
  assert.ok(got.some((x) => x.id === `${PROD[1]}#detail`), "best chunk of the Slack story is the detail chunk");
  const triage = got.find((x) => x.slug === PROD[0]);
  assert.equal(triage.id, `${PROD[0]}#summary`, "no query term hits the triage story, so its summary is pinned");
});

test("pin: the rest of top-K stays BM25 and the result is deterministic and within K", () => {
  const chunks = crowded();
  const q = ["any rag agent llm work?"];
  const a = retrieve(chunks, q);
  const b = retrieve(chunks, q);
  assert.deepEqual(a.map((x) => x.id), b.map((x) => x.id));
  assert.equal(a.length, 6);
  const rest = a.filter((x) => !PROD.includes(x.slug));
  assert.equal(rest.length, 4);
  assert.ok(rest.every((x) => x.slug.startsWith("p-rag-")), "the four remaining slots are the best BM25 chunks");
  assert.deepEqual(rest.map((x) => x.id), ["p-rag-0#summary", "p-rag-1#summary", "p-rag-2#summary", "p-rag-3#summary"], "ties keep corpus order");
});

test("no pin without AI intent: a Kafka or Airflow question does not carry the AI stories", () => {
  const chunks = crowded();
  assert.deepEqual(slugs(chunks, ["tell me about kafka consumer lag"]), ["f-kafka"]);
  assert.ok(!slugs(chunks, ["What did he do with AWS Glue and Airflow?"]).some((s) => PROD.includes(s)));
});

test("pin skips a story the corpus does not hold, and honours topK", () => {
  const only = crowded().filter((x) => x.slug !== PROD[0]);
  const got = slugs(only, ["ai work in production"]);
  assert.ok(got.includes(PROD[1]));
  assert.ok(!got.includes(PROD[0]));
  assert.equal(slugs(crowded(), ["ai"], { topK: 1 }).length, 1);
});

test("multilingual recruiter words reach the English chunk: producción, produktion, données, proyectos, datos", () => {
  const prod = c("f-prod", "Deploys", "a deploy pipeline that runs in production with a rollback", ["deploy"]);
  const proj = c("f-proj", "Side builds", "a personal side build with a weekend demo", ["demo"]);
  const dat = c("f-dat", "Lakehouse", "a lakehouse of customer data with daily loads", ["lakehouse"]);
  const noise = c("f-noise", "Poetry", "a sonnet about autumn", ["poetry"]);
  const chunks = [noise, proj, dat, prod];
  assert.deepEqual(slugs(chunks, ["¿Qué hizo en producción?"]), ["f-prod"]);
  assert.deepEqual(slugs(chunks, ["Was lief in Produktion?"]), ["f-prod"]);
  assert.deepEqual(slugs(chunks, ["Quelles données traite-t-il ?"]), ["f-dat"]);
  assert.deepEqual(slugs(chunks, ["Hat er Erfahrung mit Daten?"]), ["f-dat"]);
  assert.deepEqual(slugs(chunks, ["¿Tiene datos de clientes?"]), ["f-dat"]);
});

test("real KB: every owner phrasing, in six languages, retrieves both production AI stories", () => {
  const qs = [
    "What AI or ML systems has he deployed at work, not in side projects?",
    "Is his AI work only personal projects?",
    "Any RAG or agent systems running in production?",
    "¿Qué experiencia tiene con IA en producción?",
    "Quelle expérience a-t-il avec l'intelligence artificielle en production ?",
    "Welche Erfahrung hat er mit KI in Produktion?",
    "Qual a experiência dele com IA em produção?",
    "Unhone kritrim buddhimatta production mein kab use ki?",
    "Does he have LLM experience?",
    "Has he built a chatbot or copilot?",
    "Tell me about his machine learning work",
    "Any agentic systems or LangGraph?",
  ];
  for (const q of qs) {
    const got = new Set(retrieve(KB_CHUNKS, [q]).map((x) => x.slug));
    for (const s of PROD) assert.ok(got.has(s), `${q} -> ${[...got].join(",")}`);
  }
  const follow = new Set(retrieve(KB_CHUNKS, ["Does he know AI?", "and what about Kafka?"]).map((x) => x.slug));
  for (const s of PROD) assert.ok(follow.has(s), "an AI turn earlier in the conversation still pins");
});

test("real KB: a non-AI question does not pin the AI stories", () => {
  const got = retrieve(KB_CHUNKS, ["How did he tune the Airflow DAGs and AWS Glue jobs?"]).map((x) => x.slug);
  assert.ok(got.length > 0);
  assert.ok(!got.some((s) => PROD.includes(s)), got.join(","));
});
