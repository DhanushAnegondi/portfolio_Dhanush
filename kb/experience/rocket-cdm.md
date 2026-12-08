---
slug: rocket-cdm
kind: experience
sources:
  - owner-notes:rocket-kb-03
  - owner-notes:rocket-kb-04
  - owner-notes:rocket-kb-05
  - owner-notes:rocket-kb-10
  - owner-notes:rocket-grounding-contract
  - owner-notes:master-profile
  - owner-notes:experience-scope
---

# Rocket Companies, Core Digital Media (Jul 2024 to Sep 2025)

## The job
- Employer: Rocket Companies, in the Core Digital Media (CDM) BI and data engineering team.
- Title: Data Engineer. Dates: Jul 2024 to Sep 2025.
- Products: QuickenLoans (mortgage), Rocket Mortgage, Money.
- Business: a consumer lands on QuickenLoans or Money, fills out a form, which generates an inquiry. An inquiry converts to a lead, and a lead generates revenue. Marketing spend is measured against lead quality and close rate.
- The data he handled: leads and inquiries, form completion, marketing spend, clicks, impressions and conversions, creative verticals and media sub-types, browser and session events.
- Consumers of the output: finance, marketing, BI and reporting, web engineering and DBA teams.

## What he built and ran
- Designed and implemented 10+ production Airflow DAGs, including a config-driven template DAG that generates SQL at runtime from a JSON config so each new partner file feed is configuration, not new code.
- Python preprocessing and API scripts that download, clean and load partner data into the EDW and Snowflake. Checks in the DAGs cover duplicates, nulls, dates and headers. Bad records go to exception tables with failure metadata.
- Snowflake functions, tasks, streams, stored procedures and views. Heavy Power BI reads were moved onto pre-aggregated warehouse views instead of user and session level raw reads.
- An AWS event pipeline: API Gateway, Lambda, EventBridge, Kinesis, Firehose into Snowflake, with S3 as a backup for events that failed to load. He used Terraform to provision Kinesis and Firehose for one partner integration.
- Python code that pulls data from BigQuery into Snowflake, and a Kafka producer with SASL authentication.
- A move of Snowflake service-user authentication from passwords to personal access tokens fetched from AWS Secrets Manager at run time. He updated the shared database utilities to use it.
- Impact analysis and a rollback plan for an Oracle to Postgres migration across views, procedures, streams, DAGs, SQL, Python scripts and Power BI. He ran side-by-side parallel processing checks during the migration.
- Source-to-target comparison jobs in Airflow, and alerting through an internal data-quality monitoring tool for CDC mismatches, long-running DAGs, Power BI SLA breaches and DAG failures, with email and PagerDuty routing.
- He contributed to an automated regression test suite (SQL-based, process-trigger and API reconciliation tests). It was wired into GitLab CI/CD as a merge gate, with results stored in an audit table.
- A redesign of the Meta conversion upload from several lifecycle uploads to one inquiry upload with a 6-day lookback.
- Supported the EDW marketing cost pipelines across ad platforms and affiliates, including the cost-model calculation framework.
- Built 20+ Power BI reports and Report Builder assets, and checked outputs at field level and aggregate level after the migration.

## Numbers recorded for this role
- 10+ Airflow DAGs designed and implemented.
- 20+ Power BI reports and reporting assets built for business users.
- Partner data available to business users within 1 hour of download, replacing a manual process.
- Cost and conversion pipelines he supported ran on schedules from every 30 minutes to every 3 hours, with lookback windows.
- The regression suite had project targets of a 15% reduction in historical top-severity production issues (Phase 1) and 25% fewer reported top-severity issues. These are targets, not recorded outcomes.

## Stack
- Airflow, Snowflake, SQL, Python, Linux, GitLab, Jenkins, Docker, AWS (EC2, S3, Kinesis, Firehose, Lambda, API Gateway, EventBridge, Secrets Manager, DMS), PostgreSQL, Kafka, BigQuery and Cloud Storage, Power BI and Report Builder.
