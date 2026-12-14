---
slug: current-role-airflow-cicd-release-on-call
kind: project
role: current-role
title: Airflow orchestration, GitLab CI/CD, release control and weekly on-call
tags: [airflow, gitlab, ci cd, release management, on-call, databricks asset bundles, terraform, orchestration, dag design, backfill, change management, kubernetes, eks, pagerduty, runbook, claims]
sources:
  - drive:Experience_KB_foundation/companies/01/projects.md
---
# Airflow orchestration, GitLab CI/CD, release control and weekly on-call

## Summary
The claims domain needed repeatable scheduling, safe releases of code that moves finance numbers, and an on-call rotation that finds problems before consumers do. He wrote and runs the claims DAGs on self-hosted Airflow 2.10.5 on EKS, which trigger Databricks jobs defined in an Asset Bundle. He contributes the CI gates and the release path in GitLab, and takes a week in a five-engineer on-call rotation.

## How it worked
- Airflow standards on his DAGs: `owner='claims-domain'`, `retries=2` with exponential backoff, a failure callback to PagerDuty and the run log, `catchup=False`, `max_active_runs=1`, Eastern time, and a DAG-level callback so a `dagrun_timeout` kill pages. Databricks tasks use `max_retries: 0`, so Airflow owns retries. Deterministic failure classes (`JOIN_KEY_SKEW`, `AMBIGUOUS_POLICY_MATCH`, `CONTROL_TOTAL_MISMATCH`, `CONTRACT_VIOLATION`) fail without retry.
- Pools: `claims_silver_writer` (1 slot), `policy_term_writer` (1), `databricks_api` (8).
- He owns DAG code for batch ingest, silver merge, reconciliation, gold publish, premium conformance, TPA ingest, backfills, claim-activity replay, filing-support generation and lakehouse maintenance. The policy and premium squad owns the source ingestion cycles.
- The manual backfill DAG validates the request (at most 31 load dates, a change record), freezes a manifest, reprocesses silver, checks join coverage, reconciles, rebuilds and validates gold, waits for consumer sign-off, publishes and closes. Its modes are `reprocess`, `reprocess_deferred`, `correct_history` and `restate_current`.
- GitLab flow: a merge request template (Why, What changed, Data impact, Backfill needed, Rollback, Evidence), two approvals including a code owner, squash merge. CI runs lint, tests on local Spark 3.5, build and validate (`bundle validate`, `dbt compile`, `terraform plan`). Dev deploys on merge, a `rel-` tag deploys QA, and production is a manual job behind a change record, then smoke queries. A smoke failure redeploys the previous tag.
- Releases go Tuesday and Thursday 10:00 to 12:00 ET, with a month-end freeze for finance products. An emergency still passes lint, test, build and validate, with the manager's approval in the ticket in place of the change record.
- Weekly on-call: acknowledge in 15 minutes, update every 60, tell consumers by 06:30 ET if gold missed 06:00, and no DAG restart without a written root-cause hypothesis.
- Stack: Airflow 2.10.5, Databricks Asset Bundles, GitLab CI with OIDC to AWS, Terraform, CloudWatch, PagerDuty, Jira.

## Result
- Gold is published by 06:00 ET, extracts by 06:30 and dashboards by 07:00 on normal days.
- A dozen production DAGs. Environments dev, qa and prod sit in separate AWS accounts and Unity Catalog catalogs.
- Every incident gets a "what control was missing" line in the retrospective, which produced the alarms and guards in the observability and incident work.

## Details
- Why cron with explicit sensors for consumer-facing DAGs? -> After the 2025-12-09 missed publish, where a soft-fail sensor and a Dataset-only trigger made the failure silent.
- Who owns retries? -> Airflow. Databricks tasks run with `max_retries: 0`, so one place to read and page.
- What do you not own? -> The CI runners, the Airflow cluster and the scheduler belong to Platform Engineering. He contributes the gates and reads `terraform plan` as a required reviewer for the platform repo.
- What is on the normal on-call morning check? -> The publish metric, the release pointer, reconciliation results, open deferred rows (about 287 normal), silver lag (about 60 normal) and the stream dashboard.
