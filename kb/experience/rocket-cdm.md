---
slug: rocket-cdm
kind: experience
sources:
  - owner-notes:foundation-rocket-overview
  - owner-notes:foundation-rocket-bullets
  - owner-notes:foundation-rocket-stack
  - owner-notes:foundation-rocket-projects-rk-p-009
  - owner-notes:foundation-profile-timeline
  - owner-notes:foundation-ai-context
  - owner-notes:foundation-known-conflicts
  - owner-notes:foundation-base-resume-databricks
  - owner-notes:experience-scope
  - docs/v3/decisions.tsv (D49, D50)
  - owner-notes:2026-12-14-owner-answers
---

# Rocket Companies, Core Digital Media (Sep 2024 to Sep 2025)

## Role at a glance
- Employer: Core Digital Media (CDM), part of Rocket Companies, in the CDM BI and data engineering team. Brands: QuickenLoans, Rocket Mortgage, Money.
- Title: Data Engineer. Dates: Sep 2024 to Sep 2025. Los Angeles area, hybrid (three days on site).

## Business context
- A consumer lands on QuickenLoans or Money, fills out a form, and that creates an inquiry. An inquiry converts to a lead, and a lead produces revenue. Marketing spend is measured against lead quality and close rate.
- The warehouse held leads and inquiries, marketing spend, clicks and conversions, and browser, session and click events.
- The work mixed business-as-usual production support with project delivery. A data failure reported by the business (missing leads, a cost mismatch, a stale table) was a Tier 1 incident. Recurring failures became permanent checks, alerts or regression tests.

## Platform and architecture
- Airflow on EC2 (dev, QA, prod), Snowflake as the warehouse, AWS for transport and landing, Python and SQL for ingestion and transformation, Power BI on a semantic layer. The Snowflake estate was roughly 15 TB across about 600 tables.
- Shared internal libraries (SQL execution, source-to-target checks, JSON flattening, alerting) were the building blocks of every DAG.
- Sources: browser events, partner files and APIs, ad platforms and affiliates, Oracle and PostgreSQL change data capture, and BigQuery (Google Analytics and external data).

## Main projects
- Browser-event pipeline. API Gateway, an intake Kinesis stream, an EventBridge pipe running a Lambda schema validator, a validated Kinesis stream and Firehose into Snowflake. He owned the validator, the S3 failure backup, the dedupe SQL and the alerting for the click and form stream. New event types need a schema registered in S3, not a code change. Delivery to Snowflake raw is under 2 minutes in normal conditions (measured end to end). The events platform as a whole carried 5+ TB per day, which is platform-wide transit and not the volume of the stream he validated (millions of events a day).
- Config-driven partner file ETL. A template Airflow DAG generates SQL at runtime from a JSON config, so a new partner file feed is a config file. Onboarding a new loan servicer or credit bureau went from 10 days to under 24 hours (engineering build, test and review time). Checks cover duplicates, nulls, dates and headers, and bad records go to exception tables with failure metadata. He designed and ran 10+ production Airflow DAGs, plus a backfill DAG that runs a SQL file.
- Power BI and pre-aggregated views. Pre-aggregated Google Analytics views in Import mode took BI query time from 45 seconds to 3 seconds and refresh SLA adherence from 85% to 99%. He delivered 20+ Power BI reports and Report Builder assets for finance, marketing and BI.
- Google Cloud ingestion. A Python extract pulls Google Analytics events from BigQuery into Snowflake on a rolling 3-day window and loads by delete-and-insert per date, so a rerun is safe. Cloud Storage is the landing layer for external data. Google Tag Manager triggers decide when events fire. Google Search Console is on his platform list for this work, and no further detail is recorded. He also used BigQuery SQL to pull external data into Snowflake.
- Regression gate. He wrote SQL test cases (data quality, null checks, comparisons against approved baselines) and the GitLab merge-gate integration for the team's regression framework. Scoped runs finish in 3-5 minutes against 30+ minutes for the full suite.
- Oracle to PostgreSQL migration. Impact analysis across views, procedures, streams, DAGs, SQL, Python and Power BI, a rollback plan, and side-by-side parallel runs. Changes were staged for 7 days in QA or in parallel before cutover.
- Snowflake token authentication. Service users moved from passwords to personal access tokens fetched from AWS Secrets Manager at run time, through the shared database utilities.
- Marketing integrations. A Kafka producer with SASL authentication for the real-time pricing team's 30-minute classification file, a redesigned Meta conversion upload (one upload per inquiry), Optimizely payloads, and Terraform for a partner integration (environment setup from 3 days to under 6 hours).
- Reliability. Incident MTTR fell 50% on credit bureau feeds (that feed family only) with dead-letter handling, idempotency safeguards, replay logic, CloudWatch monitoring and Athena triage. He also supported the marketing cost pipelines (16+ cost domains, seven cost models). The cost-calculation engine is a shared framework he did not write.
- Java and Spark batch jobs. A separate workstream outside the marketing platform: cleanse, enrich and materialize loan servicing and payment data. Spark job runtimes fell 35% (wall-clock, same job and input) after he sized shuffle partitions away from the default and repartitioned on the join key.

## Production AI and ML data work
- Slack assistant: launched a Strands-based Slack assistant using RAG over runbooks and incident tickets to trace missing partner files, resolving 41% of routine data questions without escalation and tracking answer accuracy in weekly reviews.
- Training datasets: built curated Snowflake browser-event training datasets with versioned schemas and point-in-time features, adopted by marketing data science and cutting conversion-model feature preparation from five days to one.
- How the two items are classed: the Slack assistant is a deployed AI feature (RAG over documents, not fine-tuning). The training datasets are data infrastructure for AI, not model training.
- Both are production AI work in this role, not personal projects. A visitor who asks about AI in production gets these two, stated with this role.
- No design note, model name, vector store, evaluation set or code is recorded for them, so nothing beyond this wording is stated.

## Production practice
- Changes went in as a merge request after dev and QA runs, with one approval from a senior engineer or the team lead. Shared SQL repos passed GitLab CI and the regression gate. Reviews checked rerun safety (delete then insert on a key), bounded date windows and join fan-out. Loads are idempotent.
- Alerts for DAG failures, CDC mismatches, long-running DAGs and Power BI SLA breaches went by email and PagerDuty to a weekly Tier 1 on-call rotation he took part in.

## Stack
- Airflow, Snowflake, Python, SQL, Power BI and Report Builder, AWS (EC2, S3, Kinesis, Firehose, Lambda, API Gateway, EventBridge, CloudWatch, Athena, DynamoDB, DMS, Secrets Manager, IAM), Terraform, Docker, GitLab, Jenkins, Kafka, BigQuery, Cloud Storage, Google Analytics, Google Tag Manager, Google Search Console, Oracle and PostgreSQL, Java and Spark for one batch workstream, Linux.
- Slack assistant tooling: AWS Strands Agents.
