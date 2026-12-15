import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT } from "../../lib/kb.generated.js";

// W18: role binding. The claim check used to ask only "is this figure, tool or year somewhere in the KB". These tests run against
// the REAL built KB: a fact must belong to the role the sentence gives it, and a credential must be in the KB's education text.
const ASK = ["Tell me about his work."];
const check = (answer, users = ASK) => claimCheck(answer, KB_TEXT, users);
const types = (r) => r.violations.map((v) => v.type);
const flagged = (answer, type) => {
  const r = check(answer);
  assert.equal(r.ok, false, `expected a violation: ${answer}`);
  assert.equal(r.hard, false);
  assert.ok(types(r).includes(type), `expected ${type}, got ${JSON.stringify(r.violations)}`);
  return r;
};
const clean = (answer, users = ASK) => {
  const r = check(answer, users);
  assert.equal(r.ok, true, `false positive on: ${answer}\n${JSON.stringify(r.violations)}`);
};

// ---- the four answers from the Sol gate review
test("a) a figure of another role used in a sentence about the current role is flagged", () => {
  const r = flagged("The incident-triage assistant in his current role resolved 41% of routine data questions without escalation.", "role_binding");
  assert.ok(r.violations.some((v) => v.value.includes("41")));
});

test("b) a tool the named role's KB text never mentions is flagged", () => {
  const r = flagged("At Rocket, he used Databricks for reconciliation.", "role_binding");
  assert.ok(r.violations.some((v) => /databricks/i.test(v.value)));
});

test("c) a year outside the role the content belongs to is flagged, though no role is named", () => {
  const r = flagged("He migrated claims ingestion from hourly JDBC to AWS DMS CDC in 2024.", "role_binding");
  assert.ok(r.violations.some((v) => v.value.includes("2024")));
});

test("d) an invented credential is flagged", () => {
  const r = flagged("He completed a Ph.D. at Indiana University.", "credential");
  assert.ok(r.violations.some((v) => /ph\.?d/i.test(v.value)));
});

// ---- crafted bad answers (own strings: other roles, figures, tools, years, credentials)
test("a tool of one role told as another role's: Snowflake (Rocket) at Indiana University", () => {
  flagged("At Indiana University he built Snowflake tasks and streams for the atlas.", "role_binding");
});

test("a figure of the current role told as Rocket's: 71 to 19 minutes", () => {
  flagged("At Rocket he cut a silver merge from 71 to 19 minutes.", "role_binding");
});

test("a year after the role ended: Cognizant to Jul 2023", () => {
  flagged("At Cognizant he worked from Oct 2020 to Jul 2023 on the E*Trade engagement.", "role_binding");
});

test("a Rocket tool in the current role: Snowflake", () => {
  flagged("In his current role he built Snowflake streams for the claims gold layer.", "role_binding");
});

test("a Rocket fact with a year before the role: the Slack assistant in 2023", () => {
  flagged("He launched a Strands-based Slack assistant using RAG over runbooks in 2023.", "role_binding");
});

test("a figure of the current role in a sentence naming two other roles (the holder is not named)", () => {
  flagged("At Rocket and Cognizant he cut a silver merge from 71 to 19 minutes.", "role_binding");
});

test("an MBA, a bachelor's, a B.Tech and a certification are not in the KB's education text", () => {
  for (const s of [
    "He holds an MBA from Indiana University.",
    "He earned a bachelor's degree in computer science before the M.S.",
    "He has a B.Tech from an Indian university.",
    "He is an AWS Certified Solutions Architect.",
    "He earned a doctorate in data science.",
  ]) flagged(s, "credential");
});

test("the violation message names the problem, so the one rewrite can fix it", () => {
  const r = check("At Rocket, he used Databricks for reconciliation.");
  const v = r.violations.find((x) => x.type === "role_binding");
  assert.match(v.message, /Databricks/);
  assert.match(v.message, /Rocket/);
  const c = check("He completed a Ph.D. at Indiana University.").violations.find((x) => x.type === "credential");
  assert.match(c.message, /education/i);
});

// ---- good answers must keep passing (false positives degrade a good answer)
test("each role's own figures, tools and years pass", () => {
  clean("At Rocket he launched a Strands-based Slack assistant that resolved 41% of routine data questions without escalation.");
  clean("In his current role he used Databricks and Delta MERGE for claims ingestion.");
  clean("In his current role a month-end silver merge went from 71 to 19 minutes.");
  clean("At Rocket he built Snowflake tasks and streams from Sep 2024 to Sep 2025.");
  clean("At Indiana University (HuBMAP) he worked from Jan 2023 to May 2024 as a graduate research assistant.");
  clean("At Cognizant he supported the E*Trade engagement from Oct 2020 to Jul 2022.");
  clean("He moved claims ingestion from hourly JDBC to AWS DMS CDC in January 2026.");
});

test("sentences naming no role, or two roles, skip the binding", () => {
  clean("He used Databricks and Snowflake in production.");
  clean("At Rocket he used Snowflake, and in his current role Databricks.");
  clean("He has production AI work in two roles: the current role (18 to 4 minutes to a first hypothesis) and Rocket (41% of routine questions resolved).");
});

test("a denial or contrast about a tool is not a claim of use", () => {
  clean("At Rocket he used Snowflake, not Databricks.");
  clean("At Rocket he did not use Databricks; that was the current role.");
});

test("the M.S. and people with PhDs are not an invented credential", () => {
  clean("He holds an M.S. in Data Science from Indiana University Bloomington (2022 to 2024).");
  clean("At Indiana University he worked with PhD researchers and bioinformaticians.");
  clean("He has no Ph.D.; the KB lists the M.S. only.");
});

test("a visitor's wording does not change the binding", () => {
  const r = check("At Rocket, he used Databricks for reconciliation.", ["Did he use Databricks at Rocket?"]);
  assert.equal(r.ok, false);
});

test("a KB without role files leaves the binding off (no crash, no violation)", () => {
  const r = claimCheck("At Rocket he used Databricks in 2023.", "=== FILE: kb/profile.md ===\nHe used Databricks at Rocket in 2023.\n", ASK);
  assert.ok(!types(r).includes("role_binding"));
});

// ---- more good answers, written by hand from KB facts (not taken from the eval corpora)
test("true statements about each role pass: other tool spellings, education years, career dates, bridge denials", () => {
  for (const s of [
    "At Cognizant (E*Trade client), a nightly PySpark DAG went from 3+ hours to 48 minutes using broadcast joins and coalesced writes.",
    "At Cognizant he wrote a Python Kafka consumer that landed order events in date-partitioned S3.",
    "At Rocket he used AWS Lambda, Kinesis and Firehose for a browser-event pipeline into Snowflake.",
    "At Indiana University he cut batch execution time by 40% through partitioning, join optimization and resource tuning.",
    "At Cognizant the deployment incident rate fell from about 40% to under 5% after the first Jenkins and Docker CI/CD pipeline.",
    "In his current role the claims table is 16.2M rows and policy term history is 141.6M rows.",
    "In his current role he uses Postgres as an operational source and dbt for gold models.",
    "At Rocket he used Postgres after the Oracle to PostgreSQL migration.",
    "His M.S. in Data Science at Indiana University Bloomington ran from 2022 to 2024.",
    "His current role began in Sept 2025 and continues in 2026.",
    "At Cognizant he started in October 2020 as a Data Engineer, his first professional data engineering role.",
    "He has 5+ years of experience, and his career started in 2020.",
    "Flink isn't part of his production work at Rocket; his streaming there was a Kafka producer.",
    "At Rocket he used Snowflake rather than Databricks, which was only in the current role.",
    "No cost-cut figure is recorded for his confidential client role, so that 40% can't be confirmed.",
    "He began his career in October 2020.",
    "In 2023 he mapped annotation-tool labels to canonical Cell Ontology terms.",
    "In 2022 he built Kafka consumers and lag monitoring.",
    "The claims cutover was Monday 2026-01-12.",
  ]) clean(s);
});

test("a sentence about a personal project, or one that moves between roles, is not bound to the employer it names", () => {
  clean("At Rocket he used Snowflake, and in his own learning project he used DuckDB.");
  clean("After Rocket he moved to a new client where Databricks is the platform.");
});

test("a figure inside a negated clause is a denial, not a claim", () => {
  // the older team-size rule still fires on the planted 40; the role rule must not add its own violation
  assert.ok(!types(check("Nothing says he led a team of 40 engineers at Rocket.")).includes("role_binding"));
});

test("aliases come from the KB: IU, CDM, HuBMAP, the E*Trade client, 'current role' and 'confidential client'", () => {
  flagged("At IU he used Snowflake for the atlas tables.", "role_binding");
  flagged("At CDM he cut a silver merge from 71 to 19 minutes.", "role_binding");
  flagged("For the E*Trade client he used Databricks jobs.", "role_binding");
  flagged("For the confidential client he used a Snowflake task graph.", "role_binding");
  clean("At CDM he ran 10+ production Airflow DAGs.");
  clean("At IU he used Python and Spark on the research data platform.");
});

test("a year that describes the whole career is not bound to the role named in the same sentence", () => {
  const r = check("The record lists his Rocket role as one of four roles and gives no total tenure beyond his career starting in October 2020.");
  assert.ok(!types(r).includes("role_binding"), JSON.stringify(r.violations));
});

test("a tool the answer denies and then mentions again as a bridge is not bound to the role", () => {
  clean("Pulsar isn't part of his production work. His production streaming was Kafka at Rocket, and the same partitioned-log ideas work much the same way in Pulsar.");
});

test("the role map is read from whatever KB is loaded; a source name in the front matter is not the role's text", () => {
  const MINI =
    "=== FILE: kb/experience/acme.md ===\n---\nslug: acme\nsources:\n  - notes:resume-databricks\n---\n\n# Acme Corp (Jan 2020 to Dec 2021)\n\n## Role at a glance\n- Employer: Acme Corp. Title: Data Engineer.\n- Stack: Python and Airflow.\n";
  const mini = (a) => claimCheck(a, MINI, ASK);
  const r = mini("At Acme he used Databricks for reconciliation.");
  assert.ok(types(r).includes("role_binding"), JSON.stringify(r.violations));
  assert.ok(!types(mini("At Acme he used Python and Airflow from Jan 2020 to Dec 2021.")).includes("role_binding"));
  assert.ok(types(mini("At Acme he used Python in 2023.")).includes("role_binding"));
});

test("a role that is still open ends nowhere: 2026 fits the current role, not Rocket", () => {
  clean("In his current role he has run claims pipelines through 2026.");
  flagged("At Rocket he ran Airflow DAGs through 2026.", "role_binding");
});

test("a range written 'to present' stays open in any KB", () => {
  const OPEN = "=== FILE: kb/experience/acme.md ===\n# Acme Corp (Jan 2020 to present)\n\n- Employer: Acme Corp. Title: Data Engineer.\n- Stack: Python. Dates: 2020, 2021 and 2023 are all mentioned here only as calendar years.\n";
  assert.ok(!types(claimCheck("At Acme he used Python in 2022.", OPEN, ASK)).includes("role_binding"));
  assert.ok(types(claimCheck("At Acme he used Python in 2019.", OPEN, ASK)).includes("role_binding"));
});

// ---- W21: ten false answers an adversarial reviewer found passing. Each must be flagged; the true twins below must stay clean.
test("W21-1 a Rocket system (Strands, Slack assistant, RAG) told as the current role's is flagged", () => {
  flagged("In his current role he built a Strands-based Slack assistant using RAG.", "role_binding");
});

test("W21-2 the current role's incident-triage tool told as Rocket's is flagged", () => {
  flagged("At Rocket he piloted an LLM-assisted incident-triage tool over Airflow logs, alerts and runbooks.", "role_binding");
});

test("W21-3 the Slack assistant that traces missing partner files told as the current role's is flagged", () => {
  flagged("In his current role he launched a Slack assistant that traces missing partner files.", "role_binding");
});

test("W21-4 a role-less sentence about the Slack assistant with a year outside Rocket's range is flagged", () => {
  const r = flagged("He launched the Slack assistant in 2026.", "role_binding");
  assert.ok(r.violations.some((v) => v.value.includes("2026")));
});

test("W21-5 a figure binds with its unit and range shape: Cognizant's 6 to 8 hours and 20 minutes in the current role", () => {
  const r = flagged("In his current role he cut reconciliation from 6 to 8 hours to 20 minutes.", "role_binding");
  assert.ok(r.violations.some((v) => /hours|minutes/.test(v.value)), JSON.stringify(r.violations));
});

test("W21-6 a denial ends at ', and': the clause after it is checked", () => {
  flagged("At Rocket he did not use Kafka Streams, and he used Databricks for reconciliation.", "role_binding");
});

test("W21-7 a denial of a tool does not excuse a later claim of the same tool", () => {
  flagged("At Rocket, he did not use Databricks, but he used Databricks for reconciliation.", "role_binding");
});

test("W21-8 'then' skips only the clause after it: the clause before is bound to the named role", () => {
  flagged("At Rocket he used Databricks and cut costs, then later moved to a new team.", "role_binding");
});

test("W21-9 each clause is bound to its own role: the 71 to 19 minutes merge is not Rocket's", () => {
  flagged("At Cognizant he handled the claims CDC, then at Rocket he cut the merge from 71 to 19 minutes.", "role_binding");
});

test("W21-10 Spark Structured Streaming and the claim-activity consumer are not Rocket's", () => {
  const r = flagged("At Rocket he worked on Spark Structured Streaming for the claim-activity consumer.", "role_binding");
  assert.ok(r.violations.length >= 1);
});

test("W21 the feature-phrase rule names the phrase and the role that holds it", () => {
  const v = check("At Rocket he piloted an LLM-assisted incident-triage tool.").violations.find((x) => x.type === "role_binding");
  assert.ok(v, "expected a role_binding violation");
  assert.match(v.message, /incident.triage/i);
  assert.match(v.message, /current role/i);
});

// ---- W21 true twins: the same features told for the role that holds them, denials that really end, clauses that move on
test("W21 true twins of the ten strings stay clean", () => {
  for (const s of [
    "At Rocket he built a Strands-based Slack assistant using RAG over runbooks and incident tickets.",
    "In his current role he piloted an LLM-assisted incident-triage tool over Airflow logs, alerts and runbooks.",
    "At Rocket he launched a Slack assistant that traces missing partner files.",
    "He launched the Slack assistant at Rocket, which ran from Sep 2024 to Sep 2025.",
    "At Cognizant he cut weekly reconciliation from 6 to 8 hours to 20 minutes.",
    "At Rocket he did not use Databricks, and he used Snowflake for reconciliation.",
    "At Rocket he did not use Databricks, but he used Snowflake.",
    "At Rocket he used Snowflake and cut costs, then later moved to a new team.",
    "At Cognizant he handled Kafka order events, then at Rocket he used Snowflake tasks and streams.",
    "In his current role he worked on Spark Structured Streaming for the claim-activity consumer.",
    "At Cognizant he built Kafka streaming pipelines with Beam on Flink and Spark Structured Streaming.",
  ]) clean(s);
});

// ---- W21 generalisation: the same rules on other sentences and on a KB that is not this one
test("W21 other systems, units and years of the same shape are flagged", () => {
  flagged("At Cognizant he built the Slack assistant.", "role_binding");
  flagged("At Rocket he ran a claim-activity consumer.", "role_binding");
  flagged("At Indiana University he used Strands for the atlas.", "role_binding");
  flagged("At Rocket he cut weekly reconciliation to 20 minutes.", "role_binding");
  flagged("He built an incident-triage tool in 2022.", "role_binding");
  flagged("At Rocket he did not use Flink, and he used Databricks for reconciliation.", "role_binding");
  flagged("At Rocket he used Snowflake; then at Cognizant he used Databricks.", "role_binding");
});

test("W21 true sentences of the same shapes pass: unit spellings, career-wide years, a clause that opens with another role, an adjective 'later'", () => {
  for (const s of [
    "In his current role the silver merge went from 71 minutes to 19 minutes at month-end.",
    "In his current role a SCRAM secret rotation caused a 38-minute stall of the claim-activity consumer.",
    "At Cognizant the PySpark platform handled 200+ GB a day, and the nightly DAG fell from three hours to 48 min.",
    "At Cognizant weekly reconciliation fell from six to eight hours to twenty minutes.",
    "At Rocket the training datasets cut feature preparation from 5 days to 1 day.",
    "Since 2020 he has built many pipelines, including a Slack assistant.",
    "At Cognizant he later wrote a lag monitor that pages above 5,000 messages, and at Rocket he took part in the weekly on-call rotation.",
    "At Cognizant Oracle could say PENDING while Kafka had a later EXECUTED event, so Power BI totals changed, but in his current role he used Databricks.",
    "At Rocket he used Snowflake; later he used Databricks.",
    "At Rocket he did not use Databricks, and he used Snowflake instead.",
    "At Rocket he did not use Flink, but he used Kafka.",
  ]) clean(s);
});

test("W21 feature phrases and unit shapes come from whatever KB is loaded", () => {
  const MINI = [
    "=== FILE: kb/experience/acme.md ===\n# Acme Corp (Jan 2020 to Dec 2021)\n\n- Employer: Acme Corp. Title: Data Engineer.\n- Orbit tracker: built the nightly orbit-tracker, which went from 9 hours to 40 minutes.\n",
    "=== FILE: kb/stories/acme/orbit.md ===\n---\ntitle: The orbit-tracker rollout\n---\n# The orbit-tracker rollout\nThe orbit-tracker took 40 minutes.\n",
    "=== FILE: kb/experience/beta.md ===\n# Beta Corp (Jan 2022 to Dec 2023)\n\n- Employer: Beta Corp. Title: Data Engineer. He ran jobs for 9 days and later cut one to 40 percent.\n",
  ].join("\n");
  const mini = (a) => claimCheck(a, MINI, ASK);
  assert.ok(types(mini("At Beta he built the orbit-tracker.")).includes("role_binding"));
  assert.ok(!types(mini("At Acme he built the orbit-tracker.")).includes("role_binding"));
  assert.ok(types(mini("At Beta he cut a job from 9 hours to 40 minutes.")).includes("role_binding"));
  assert.ok(!types(mini("At Acme he cut a job from 9 hours to 40 minutes.")).includes("role_binding"));
});

test("W21 Structured Streaming is not held by a role that only names Spark", () => {
  flagged("At Rocket he used Structured Streaming for a batch job.", "role_binding");
  clean("At Rocket he used Spark for a Java batch workstream and cut runtimes by 35%.");
  clean("In his current role he used Structured Streaming for the claim-activity consumer.");
});

// ---- W23: the current role has many spellings. A sentence that refers to it by an alias the map does not know, and names Rocket,
// must not get the current role's facts bound to Rocket. True sentences pass; the false twins stay flagged.
const CUR_FORMS = ["his current-role", "his latest position", "his newest role", "his present-day role", "the current-client", "his current gig", "the confidential-client engagement", "his Senior Data Engineer role"];

test("W23 true sentences that name the current role by a hyphenated or new alias and also Rocket pass (listed)", () => {
  for (const s of [
    "Databricks is a current-role tool; at Rocket he used Snowflake instead.",
    "His current-role work uses Databricks; his Rocket work used Snowflake.",
    "Databricks is used in his latest position; Rocket used Snowflake.",
    "Incident triage with an LLM was his current-role project, not Rocket.",
    "At Rocket he did the Slack assistant; in the current-role he did incident triage.",
  ]) clean(s);
});

test("W23 the same true shapes pass for every alias form of the current role", () => {
  for (const x of CUR_FORMS) {
    for (const s of [
      `Databricks is a tool of ${x}; at Rocket he used Snowflake instead.`,
      `In ${x} he used Databricks; his Rocket work used Snowflake.`,
      `Databricks is used in ${x}; Rocket used Snowflake.`,
      `Incident triage with an LLM was ${x} project, not Rocket.`,
      `At Rocket he did the Slack assistant; in ${x} he did incident triage.`,
    ]) clean(s);
  }
});

test("W23 the false twins stay flagged for every alias form (the alias binds to the current role alone)", () => {
  flagged("In his current-role he built the Slack assistant.", "role_binding");
  flagged("In his latest position he built the Slack assistant using RAG.", "role_binding");
  // Snowflake is not in the current role's KB text, so this one is false
  flagged("In his current-role work he used Snowflake for reconciliation.", "role_binding");
  for (const x of CUR_FORMS) {
    flagged(`In ${x} he built the Slack assistant.`, "role_binding");
    flagged(`In ${x} he used Snowflake for reconciliation.`, "role_binding");
  }
});

test("W23 an unrecognised current-role cue (current, latest, present + role/work/client) names the current role too", () => {
  clean("Databricks is used in his current consulting engagement; Rocket used Snowflake.");
  clean("His current consulting work uses Databricks; his Rocket work used Snowflake.");
  clean("Incident triage with an LLM was his latest consulting job, not Rocket.");
  flagged("In his current consulting work he built the Slack assistant.", "role_binding");
  flagged("In his present consulting position he used Snowflake for reconciliation.", "role_binding");
});

test("W23 'not in his record' is a denial in the global tech rule; a plain claim of the tool is still flagged", () => {
  for (const s of [
    "Kafka Streams is not in his record. At Cognizant he built Python Kafka consumers, and in the current role a Structured Streaming consumer reads MSK.",
    "Kafka Streams isn't in his record.",
    "Kafka Streams is not recorded in his work.",
    "There is no record of Kafka Streams in his work.",
  ]) clean(s);
  flagged("Kafka Streams is in his record at Rocket.", "tech");
  flagged("He used Kafka Streams, which is in his record.", "tech");
});
