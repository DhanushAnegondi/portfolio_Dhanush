import { test } from "node:test";
import assert from "node:assert/strict";
import { chipLabel, roleTag } from "../../lib/chat-ui/sources.js";

// Titles are copied from kb frontmatter (the chips of results/v4/ui-inspect/05-answer-d1440-light.png).
test("chipLabel strips a trailing parenthetical and keeps the rest", () => {
  assert.equal(chipLabel("Experience Copilot: a self-correcting RAG system on LangGraph (personal project)"), "Experience Copilot: a self-correcting RAG system on LangGraph");
  assert.equal(chipLabel("Uber trip data pipeline on GCP with Mage, BigQuery and Looker (academic project)"), "Uber trip data pipeline on GCP with Mage, BigQuery and Looker");
  assert.equal(chipLabel("Google Analytics and BigQuery ingestion into Snowflake (GCP work)"), "Google Analytics and BigQuery ingestion into Snowflake");
});

test("chipLabel leaves a title without a closing parenthetical alone, and never returns empty", () => {
  assert.equal(chipLabel("Rocket CDM"), "Rocket CDM");
  assert.equal(chipLabel("(only a note)"), "(only a note)");
  assert.equal(chipLabel("Batch (a) versus Kafka events: reconciliation"), "Batch (a) versus Kafka events: reconciliation");
  assert.equal(chipLabel(""), "");
});

test("roleTag maps the kb role slugs to short tags", () => {
  assert.equal(roleTag("projects"), "Project");
  assert.equal(roleTag("current-role"), "Current role");
  assert.equal(roleTag("rocket-cdm"), "Rocket");
  assert.equal(roleTag("cognizant-etrade"), "Cognizant");
  assert.equal(roleTag("indiana-university-hubmap"), "IU");
});

test("roleTag is empty for an unknown or missing role", () => {
  assert.equal(roleTag("Senior Data Engineer"), "");
  assert.equal(roleTag(undefined), "");
  assert.equal(roleTag(""), "");
});
