---
slug: current-role
kind: experience
sources:
  - owner-notes:foundation-current-role-overview
  - owner-notes:foundation-current-role-bullets
  - owner-notes:foundation-current-role-stack
  - owner-notes:foundation-profile-timeline
  - owner-notes:foundation-ai-context
  - owner-notes:foundation-known-conflicts
  - owner-notes:foundation-base-resume-databricks
  - owner-notes:experience-scope
  - docs/v3/decisions.tsv (D49, D50)
---

# Confidential client (Sept 2025 to present)

## Role at a glance
- Employer and client: confidential. Never named here. Title: Senior Data Engineer. Dates: Sept 2025 to present. Remote, US Eastern hours.
- He is a consultant embedded in a claims-domain squad of six on the client's shared data platform team. Five of the six rotate on call. Engineers own domains (claims, policy and premium), not pipelines for one consumer.
- Domain: property and casualty insurance data, meaning claims, policy, premium and reserves.

## Business context
- The platform builds the governed analytical layer for claims, premium and reserve data. Consumers are claims operations, claims finance, actuarial (reserving and pricing), underwriting and regulatory reporting.
- His output feeds loss ratio, reserve movement and paid loss. The design rule is "stale is better than wrong": a failed check blocks the publish and Tableau keeps showing the prior release.
- The platform team supplies data for regulatory reporting. It does not file with regulators.

## Platform and architecture
- One lakehouse: Databricks and Delta Lake on S3, Unity Catalog, self-hosted Airflow on EKS that triggers Databricks jobs, dbt Core gold models, Tableau extracts on top.
- Every mutable entity has two silver tables: a current-state table (Delta MERGE target, one row per business key, ordering guard) and an append-only history table. Bronze is append-only with a metadata contract. Gold is built by dbt, tested and published as a release.
- Sources: the claims database through AWS DMS change data capture (about 515,000 change rows a day), claim-activity events on MSK (420,000 a day), weekly bordereau files from three TPA partners, daily policy, billing and producer extracts, and a nightly SQL Server export from an acquired book.
- Flow: landing, validate or quarantine, bronze, guarded MERGE into silver plus history appends, reconciliation, dbt tests, publish gate, gold, Tableau. Gold is published by 06:00 ET and dashboards are ready by 07:00 ET.
- Scale: the current claims table is 16.2M rows. Policy term history is 141.6M rows. Claimant PII is masked by Unity Catalog column masks and a business-unit row filter (Data Governance owns the policy, he contributed the DDL).

## What he owns, contributed to and supported
- Owns: claims bronze ingestion and quarantine, the guarded Delta MERGE and history tables, claim-to-policy enrichment, the policy and premium conformance logic, the claim-activity Structured Streaming consumer, the Airflow DAGs for claims and premium, the dbt gold models, source-to-target reconciliation before publish, historical backfills, and claims-domain incident response on a weekly on-call rotation.
- Contributed without sole ownership: the landing-zone and ingestion metadata standard, the data access control and PII masking design, GitLab CI gates, and the legacy-book migration. Other engineers carried the routine feeds, dbt docs and Tableau data sources.
- Supported: ingestion cycles owned by the policy and premium squad, and Tableau connection issues to the SQL warehouse (connection support, not dashboard development).

## Main projects
- Guarded MERGE and history tables. Late or re-sent claim corrections can no longer overwrite newer state in the 16.2M-row current table. The ordering key, tombstones and idempotent partition reruns make a rerun safe.
- Policy and premium conformance. Policy admin and billing data are joined into one earned-premium layer with source-aware event mapping, which gave actuarial one loss-ratio denominator. Actuarial signed off the loss ratio table on 2026-05-22.
- Reserve movement and cycle time. Daily reserve movement by state with claim-level drill-down, and cycle time that stays correct for reopened claims. Loss ratio is incurred loss over earned premium on a case basis. Actuarial applies IBNR outside the platform.
- Claims CDC with AWS DMS. Replaced an hourly JDBC extract that missed deletes with change data capture ordered by change sequence. A parallel run came first, and the cutover was 2026-01-12.
- Spark performance. The month-end silver merge went from 71 to 19 minutes after he pruned a 48 GB term-history join to a 35 MB side Spark could broadcast. Bronze files per claim table-hour fell from about 60 to about 12.
- Claim-activity streaming. A Structured Streaming consumer reads 420,000 events a day from MSK with idempotent writes and an event-id dedup router. Bronze p95 latency is under three minutes. After an MSK secret rotation stalled it, he restored it in 38 minutes with about 21,000 events drained and none lost.
- Regulatory support control. A review gate with an immutable as-of date, DRAFT to APPROVED states and an audit row per delivery blocks unreviewed extracts across 2 report types and 23 states. A rules table drives layout, so a new state is a rules insert, not a new SQL file. The reporting team's reviewers own the approvals.
- Quality and observability. Three blocking layers (bronze validation, key-level reconciliation, dbt tests at the publish gate). An independent deadline alarm catches a missing publish after a soft-skipped sensor once left gold a day stale.
- Legacy book. An acquired SQL Server book (92M history rows) runs through the same medallion and conformance path, so legacy and current policies share one denominator from the June 2026 close.

## Incidents he handled
- June 2026 claims CDC incident: change data kept landing in bronze but stopped reaching silver because the claim-to-policy join failed. His own lag alarm caught it before any consumer. A date-range backfill and a one-time source-team extract restored the data, and finance stayed on the prior release until the controller signed off.
- A re-sent TPA correction dropped reserves by $1.38M overnight across 214 claims. He guarded it and replayed from seeded keys the same day, and gold was republished by noon.
- A TPA column rename, sent with no notice, made bronze reject 100% of that partner's file. The gate held back the affected product. He fixed it upstream-first (ingestion contract, then silver, gold model, dbt tests, BI) and published by 11:40.

## Production AI and ML data work
- Incident triage: designed and piloted an LLM-assisted incident-triage tool over Airflow logs, alerts and runbooks, cutting median time to a first root-cause hypothesis from 18 to 4 minutes, then adopted by claims on-call teams.
- Training datasets: built versioned Delta training snapshots of claims and premium histories with event-time cutoffs tracked in MLflow, giving actuarial modelers reproducible, leakage-safe training sets across 2.2 million claims.
- How the two items are classed: the triage tool is a deployed AI feature, part of the LLM-assisted pipeline operations in this role. The training snapshots are data infrastructure for AI (ML-ready datasets), not model training. Neither is fine-tuning.
- Both are production AI work in this role, not personal projects. A visitor who asks about AI in production gets these two, stated with this role.
- No design note, model name, evaluation set or code is recorded for them, so nothing beyond this wording is stated. The 2.2 million claims figure belongs only to the training datasets.

## Production practice
- Merge requests need two approvals including a CODEOWNER. GitLab CI runs lint, Spark tests, bundle validation, dbt compile and terraform plan. A release tag goes to QA for integration tests. Production is a manual job gated by an approved change record, with a month-end freeze on finance-facing code.
- On-call: weekly rotation of five. Acknowledge in 15 minutes, update every 60. No DAG restart without a written root-cause hypothesis in the incident ticket. Each blameless review produces an alarm, a test or a runbook.
- Metric definitions live in dbt gold models with tests that gate the publish, not in Tableau. Streaming is used only for the event feed. Other sources arrive as daily batch extracts.

## Stack
- AWS (S3, DMS, MSK, Lambda, API Gateway, Secrets Manager, CloudWatch), Databricks, Delta Lake, Unity Catalog, PySpark, Spark Structured Streaming, dbt Core, Apache Airflow, Terraform, GitLab CI, PostgreSQL and SQL Server as sources, Tableau on the consumption side.
- No measured figure is recorded for compute cost or consumer adoption in this role.
