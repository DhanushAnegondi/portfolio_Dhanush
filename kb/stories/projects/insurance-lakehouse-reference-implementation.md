---
slug: projects-insurance-lakehouse-reference
kind: project
role: projects
title: Insurance lakehouse reference implementation with Spark, Delta, dbt and Airflow (personal build on synthetic data)
tags: [lakehouse, delta lake, spark, dbt, airflow, glue, terraform, kafka, flink, postgresql, redshift, cdc, medallion, bronze silver gold, data quality, regression tests, personal project, synthetic data, reference implementation, 2026]
sources:
  - drive:Experience_KB_foundation/portfolio-projects/projects.md
  - drive:Experience_KB_foundation/portfolio-projects/bullets.md
---
# Insurance lakehouse reference implementation with Spark, Delta, dbt and Airflow (personal build on synthetic data)

## Summary
This is a personal reference build from 2026 on synthetic data, not job work. He wanted a complete local path for an insurance data platform covering claims, policy and premium that he could run, break and recover. It runs from legacy sources and change data capture through conformance and a governed warehouse layer to reporting, with checks at every stage.

## How it worked
- Flow: synthetic legacy database, files, documents and events, then source adapters, raw and Bronze envelopes, Delta conformance (Silver) with CDC, Gold models and a frozen publication, a PostgreSQL and Redshift warehouse, then dbt reporting and a dashboard.
- Airflow jobs orchestrate each stage. Glue Spark jobs and notebooks hold the Spark logic. A Kafka consumer and Flink SQL adapters handle streaming activity. Terraform covers S3, KMS, Glue, Redshift and optional Aurora and MSK. Docker Compose gives the local topology.
- Schema contracts are a data dictionary and eight schema files with field classification, plus strict Glue validation with signed-integer bounds and one validator per partition.
- Delta conformance handles CDC, delete replay and late corrections.
- A single execution runner creates fresh state, records each stage and stops on failure, and an independent verifier checks the result. A regression sentinel with impact mapping and a GitLab CI merge gate sit in the repository.
- A twelve-scenario Spark lab covers skew, joins, original JSON Python workers, CDC and delete replay, late corrections, overflow, actual spill, compaction, checkpoint recovery and watermark cases.
- Stack: Python, Spark, Delta Lake, dbt, Airflow, AWS Glue, S3, KMS, Redshift, Aurora, MSK, Kafka, Flink SQL, PostgreSQL, Terraform, Docker Compose, GitLab CI.

## Result
- 78 regression tests, 260 fresh-data checks, 260 restored-data checks and 18 health gates passed.
- Spark lab: 52 acceptance checks, 93 regression tests and 22 independent checks passed.
- Claims history, joins and backfills run end to end from a single command.

## Details
- Why a frozen Gold export? -> Downstream consumers read a fixed release while the next load runs.
- How do Glue and local Spark enforce the same contract? -> Validation lives in one shared module used by both paths.
- Why run real local Spark for failures? -> To reproduce skew, spill and checkpoint failures, then write the recovery step for each.
- How is the dashboard exposed? -> It is bound to loopback by default.
