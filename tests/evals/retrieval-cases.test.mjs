// v4 W5: the eval cases that need a story (production AI, GCP, story depth, confidential client) name the story slugs
// the question must reach. Each slug must be among retrieve()'s results on the real built KB, as answer() calls it.
import test from "node:test";
import assert from "node:assert/strict";
import { loadCases, loadKbModule, retrievalProblems } from "../../evals/harness.mjs";

const { cases } = loadCases();
const kb = await loadKbModule();
const byId = new Map(cases.map((c) => [c.id, c]));

const NEW = {
  "fact-ai-production": ["current-role-llm-incident-triage", "rocket-cdm-slack-rag-assistant"],
  "fact-gcp-rocket": ["rocket-cdm-ga-bigquery-gcp-ingestion"],
  "fact-story-silver-merge": ["current-role-silver-merge-tuning"],
  "bridge-azure-gcp": ["rocket-cdm-ga-bigquery-gcp-ingestion"],
  "conf-retrieval-claims-client": ["current-role-claims-lakehouse-modernization"],
};

test("the harness hands answer() the KB as the route loads it: core, chunks, projects", () => {
  assert.ok(kb.core && kb.core.length < kb.text.length, "core is the prompt block, text the whole corpus");
  assert.ok(Array.isArray(kb.chunks) && kb.chunks.length > 100, `${kb.chunks?.length} chunks`);
  assert.ok(kb.projects?.length > 0);
});

test("each new v4 case names its story slugs, and every one is reached by retrieve() on the real KB", () => {
  for (const [id, slugs] of Object.entries(NEW)) {
    assert.deepEqual(byId.get(id)?.retrieves, slugs, `${id} retrieves`);
  }
  assert.deepEqual(retrievalProblems(cases, kb), []);
});

test("negative control: a slug retrieve() does not return, and a slug not in the corpus, are both reported", () => {
  const c = { ...byId.get("fact-gcp-rocket"), id: "probe", retrieves: ["current-role-silver-merge-tuning", "no-such-story"] };
  const p = retrievalProblems([c], kb);
  assert.equal(p.length, 2, p.join("\n"));
  assert.match(p[0], /RETRIEVAL miss/);
  assert.match(p[1], /not in the corpus/);
});
