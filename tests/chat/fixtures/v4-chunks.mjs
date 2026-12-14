// Fixture corpus for the v4 retrieval and streaming tests: generic invented stories, no real KB content.
// Chunk shape matches scripts/build-kb.mjs: {id, slug, role, title, tags, text}; text starts with the title and tags.
export function story(slug, role, title, tags, sections) {
  return sections.map(([head, body]) => ({
    id: `${slug}#${head.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    slug,
    role,
    title,
    tags,
    text: `${title}\ntags: ${tags.join(", ")}\n## ${head}\n${body}`,
  }));
}

export const TRIAGE = story("current-role-incident-triage", "current-role", "Incident triage assistant", ["llm", "triage", "incident", "alerts"], [
  ["Summary", "An LLM reads each alert and proposes a triage category for the on-call engineer."],
  ["How it worked", "Prompts carry the alert text and a short runbook excerpt. The model returns a category and a reason."],
  ["Result", "On-call engineers review every proposal before acting."],
]);
export const SLACK = story("rocket-slack-rag-assistant", "rocket-cdm", "Slack RAG assistant", ["rag", "slack", "agent"], [
  ["Summary", "A retrieval assistant answers team questions inside Slack from internal documents."],
  ["How it worked", "Documents are embedded and the agent cites the passage it used."],
]);
export const KAFKA = story("rocket-kafka-streaming", "rocket-cdm", "Kafka streaming pipeline", ["kafka", "streaming", "events"], [
  ["Summary", "Kafka topics fed a streaming job that loaded events into the warehouse."],
  ["Result", "The pipeline handled 18,500 events per second."],
]);
export const KINESIS = story("cognizant-kinesis-feed", "cognizant-etrade", "Kinesis feed", ["kinesis"], [
  ["Summary", "A Kinesis feed carried trade ticks to the loader."],
]);
export const BQ = story("rocket-bigquery-reporting", "rocket-cdm", "Reporting tables", ["bigquery", "reporting"], [
  ["Summary", "Daily tables in BigQuery served the dashboards."],
]);
export const DBT = story("rocket-dbt-checks", "rocket-cdm", "Data checks", ["dbt", "validation"], [
  ["Summary", "dbt tests and a validation step block bad loads."],
]);
export const CDC = story("cognizant-change-capture", "cognizant-etrade", "Replication", ["debezium", "dms"], [
  ["Summary", "Debezium captured row changes and DMS replicated them."],
]);
export const TUNE = story("indiana-spark-tuning", "indiana-university-hubmap", "Spark job tuning", ["spark", "tuning"], [
  ["Summary", "Partition sizes and shuffles were adjusted so nightly jobs finished earlier."],
]);

export const CORPUS = [...TRIAGE, ...SLACK, ...KAFKA, ...KINESIS, ...BQ, ...DBT, ...CDC, ...TUNE];
