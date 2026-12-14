---
slug: rocket-cdm-missing-leads-green-dag
kind: story
role: rocket-cdm
title: Missing leads behind a successful DAG: a Tier 1 incident
tags: [airflow, snowflake, python, sql, debugging, data quality, root cause analysis, lineage tracing, tier 1, production support, on-call, exception table, alerting, lead data, marketing data, incident]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-001.md
---
# Missing leads behind a successful DAG: a Tier 1 incident

## Summary
Business users reported leads missing from the final reporting tables while the partner DAG showed a green run. It was Tier 1 because Finance, Marketing and BI all read those tables, and he was on the weekly Tier 1 rotation. He traced one failing `lead_id` through landing, stage, transform and final publish. A join to a lookup dropped every row with no match and wrote nothing to the exception table, so the task succeeded with fewer rows. He fixed it at that hop and did not patch the report.

## How it worked
- The warehouse covers form completion, inquiry, lead and revenue: roughly 15 TB across about 600 tables. A green DAG run only proves the tasks exited without error.
- Method: query one failing key at every layer. The first layer where the row is present going in and absent coming out is the broken hop. He ran ETL Verify to size the gap, read the exception inserts, then checked the three places a row can leave a task without failing it: dedupe, validation checks, and joins or filters in the transform SQL. Counting the key after each step ruled out dedupe.
- The fix at that hop: a lookup miss writes an exception row with reason, partner and timestamp, and an Eagle Eye alert carries the count. A valid lead the lookup had missed came back after he fixed the lookup rule, removed that run's published slice and reran the archived file.
- The exception insert and alert became a shared step in the template, so every partner onboarded afterwards had them.
- ETL Verify stayed non-gating. It is a shared library, and a hard gate needs source rows = target rows + exception rows + rows removed by design, defined per partner. The new exception inserts supply the missing term.
- A published run that must be redone is two stages: the backfill DAG deletes the run's rows by `run_id` and clears stage, then the partner DAG reruns on the archived landing file. The delete comes first, or the history check rejects every row.
- Stack: Airflow, Snowflake, Python, SQL, Piggy and DB Launcher (in-house libraries), ETL Verify, Eagle Eye, PagerDuty, Power BI.

## Result
- The missing leads appeared in the final table after the corrected rule and a rerun, and stage and target counts reconciled.
- One fix at the hop covered Finance, Marketing and BI. No Power BI report needed a change.
- The recurring missing-lead triage became permanent validation, exception handling and alerting on the partner pipelines, so the next case surfaced as an alert and not as a business ticket.

## Details
- Why was a green DAG not enough? -> A run only proves tasks exited without error. A join, a dedupe rule or a WHERE clause can drop rows and still succeed, so he compares counts and keys between layers.
- Which rule dropped the leads? -> A join to a lookup. Rows with no match fell out and nothing wrote them to the exception table. He found it by counting the failing key after each step.
- Why an exception table and not a failed DAG? -> One bad row would stop every good lead in the file from publishing. Row-level faults go to the exception table. A header mismatch is file-level and still fails the file.
- Why was ETL Verify left non-gating after a Tier 1? -> A blocking gate needs source = target + exceptions + expected drops defined per partner. The exception inserts supply the missing term, and the alert fires on their count. The gate is the next step.
- Did the CDC alert have anything to do with this? -> No. He wired an Eagle Eye alert on CDC-to-warehouse mismatch next to the DAG-failure alerts, but this fix was about partner files.
- What did the postmortem look like? -> The root-cause note lived in the Tier 1 ticket: symptom, failing layer, cause, fix. The follow-up was a permanent check, alert or test, here the shared exception insert.
