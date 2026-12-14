---
slug: rocket-cdm-config-driven-partner-dags
kind: story
role: rocket-cdm
title: Config-driven partner DAGs: one Airflow template, one JSON config per partner
tags: [airflow, python, snowflake, sql, etl, design patterns, reuse, config driven, onboarding, partner integration, data quality, automation, dag factory, credit bureau, loan servicer, file ingestion]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-002.md
---
# Config-driven partner DAGs: one Airflow template, one JSON config per partner

## Summary
Several partner file feeds had the same shape but different headers, schedules and mappings, and each had its own DAG. Every new partner meant new code, and the checks drifted. He built one template Airflow DAG that reads a JSON config per partner and generates the load SQL at runtime. A factory returns one DAG per config, so each partner keeps its own schedule and can be paused alone. Partner and credit bureau integration time went from 10 days to under 24 hours.

## How it worked
- Each partner config holds `partner_name`, `file_type`, `campaign_field`, `requires_pgp`, `has_header`, a mapping block per field, and a schedule for dev, QA and prod.
- Branching in order: file present, format, then PGP decryption. A missing file fails the run and Eagle Eye alerts. A late file is not waited for. The join after the branch uses `none_failed_min_one_success`, because skipped branches would cascade-skip it under the default rule.
- Piggy, a shared library, flattens each file to JSON keyed by header, or by position from the mapping when there is no header. DB Launcher runs the SQL generated from the config. Dates are try-cast, so a malformed date becomes NULL and reaches the date check as a row.
- The header check runs after decryption, because an encrypted file is ciphertext until decrypted. A changed header fails the file, not a row.
- Shared checks: duplicate, null and date. A failing row goes to an exception table with reason, partner and timestamp. Rejected rows are never silently dropped. ETL Verify compares source to target counts and reports without failing the run.
- A swap of two same-typed columns in a mapping would pass every check. A manual field-by-field comparison of the first load against the partner's file catches it. A standing golden-file test is the next step.
- Accepted limit: every partner shares the template, so one bad change reaches many feeds. Guards were config review, defaults that fail loudly and repeated dev and QA runs.
- The pattern carried to loan servicer and credit bureau file feeds, and to partner API ingestion with the same checks. His part was file ingestion and its quality gates. FCRA and HMDA reporting were the downstream consumer's requirement, not a control he implemented.

## Result
- A new partner became a config file and one review.
- Partner and credit bureau integration time was cut from 10 days to under 24 hours. That is engineering build, test and review time. It excludes partner legal and SFTP setup.
- Partner data reached business users within 1 hour of download, replacing a manual process.
- The 50% incident MTTR figure belongs to the credit bureau feed family's DLQ and replay work, not to the partner marketing DAGs.

## Details
- What lives in config and what in code? -> Config holds what differs per partner. Code holds what is common: branching, SQL generation, checks, exception routing and alerting. The test is whether adding a partner touches code.
- What are the risks of config-driven design? -> A bad config or template change has a wide blast radius. Review, defaults and dev and QA runs guard it. A schema check on the config before merge would make a wrong flag fail the merge request.
- Why a template and not separate DAGs on a shared library? -> Per-partner DAGs meant new code every time and checks that drifted. One template with identical checks removes both.
- How do you stop one bad partner? -> Pause its DAG in the Airflow UI so no new run starts. A running task finishes on its own, and a Snowflake statement that must stop is cancelled by query id. Each config has its own DAG, so nothing else stops.
- What if the file is late or never comes? -> The absent branch raises, the task fails and Eagle Eye alerts. The next scheduled run or a rerun picks the file up once it lands.
- What did the 10 days to under 24 hours measure? -> Engineering build, test and review: a custom DAG and SQL against a JSON config with a dev and QA smoke run. Partner legal and SFTP setup sit outside it.
