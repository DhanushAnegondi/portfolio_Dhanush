---
slug: current-role-data-quality-observability
kind: project
role: current-role
title: Data-quality and observability platform: three blocking layers and an independent alarm
tags: [data quality, observability, monitoring, alerting, reconciliation, quarantine, dbt tests, airflow, cloudwatch, pagerduty, lambda, sla, on-call, pyspark, ledger control, claims]
sources:
  - drive:Experience_KB_foundation/companies/01/projects.md
---
# Data-quality and observability platform: three blocking layers and an independent alarm

## Summary
Bad data reaches business users unless every layer can stop it, and a pipeline that fails quietly is worse than one that fails loudly. Tableau users once reported a stale morning dashboard while the DAG showed completed. He built three layers that each block publish, plus monitors outside Airflow. His working pattern: start at the gold metric, trace to silver, bronze and landing, fix at the root-cause layer, then add detection so that failure class alarms next time.

## How it worked
- Layer 1, in every PySpark ingestion job: schema check, null business-key check, and quarantine with an `error_reason` and a reason code (for example `NULL_BUSINESS_KEY`, `SCHEMA_MISMATCH`, `CONTROL_TOTAL_MISMATCH`, `STALE_CORRECTION`, `IMPLAUSIBLE_RESERVE_JUMP`, `IDENTITY_CONFLICT`). Reject thresholds are 0.5% for claims and 2% for TPA. Schema drift or a null business key quarantines the whole batch.
- Layer 2, the daily reconciliation DAG at 04:15: row-grain disposition accounting (unexplained must be 0) and a daily paid-loss ledger control, compared by business date at the ledger's control key with tolerance zero. Claims finance owns the control definition, and the ledger is independent of the claims application's own tables.
- Layer 3: dbt tests at the gold publish gate. The three layers answer different questions: the trailer proves the file arrived whole, the value guard proves a value is plausible, the ledger proves the money.
- After the 2025-12-09 missed publish: cron schedule with hard sensors, a 06:00 ET Lambda deadline check that emits an explicit 0 or 1 per product, and a watchdog alarm on the Lambda's heartbeat that treats missing data as breaching.
- Four clocks stay apart: the sensor timeout bounds the wait for an input, `execution_timeout` bounds one task attempt, the Databricks task timeout ends one run (40 minutes on the enrichment task), and `dagrun_timeout` bounds the whole run. An Airflow SLA is not one of them, because SLA misses are not checked for manually triggered or event-driven runs.
- Silver lag metric `SilverClaimsLagMinutes`, normal about 60 minutes. Since `rel-2026.07.16-1` it is sampled every 15 minutes with Slack at 75 and a page at 90.
- Stack: PySpark, dbt tests, Airflow callbacks, CloudWatch, EventBridge Scheduler, Lambda, PagerDuty, Slack.

## Result
- A failing check blocks publish, and Tableau keeps the prior release.
- 2025-12-09: gold one day stale, manual publish at 08:05. An alarm independent of Airflow now catches that failure class.
- A TPA03 column rename was caught by Layer 1 within minutes: 100% of TPA03 rows rejected for `load_date` 2025-11-03.
- The silver-lag alarm was the first signal of the June 2026 join-key incident.

## Details
- Why reconcile by key accounting and not row-count equality? -> Once many changes per key land, superseded rows are never silver writes, so row counts stop matching.
- Why are consumer-facing DAGs on cron with explicit sensors? -> A soft-fail sensor upstream of a Dataset trigger made the December miss silent.
- Why does the deadline check run as a Lambda? -> An alarm straight on the publish metric would sit in INSUFFICIENT_DATA under CloudWatch's default missing-data setting and not fire. The Lambda emits an explicit result.
- Who attends the data-quality review? -> The claims squad, the analytics engineer and the product owner, in a weekly review. Each review ends with a what-control-was-missing line with an owner and a due date.
