---
slug: current-role-silent-missing-publish-alarm
kind: story
role: current-role
title: The silent missing publish and the independent alarm
tags: [airflow, on-call, observability, monitoring, alerting, reliability, incident, blameless review, scheduler, sensor, aws lambda, cloudwatch, pagerduty, dataset trigger, tableau, claims]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-009.md
---
# The silent missing publish and the independent alarm

## Summary
On Tuesday 2025-12-09 Tableau users reported that the claims dashboards were a day old, and Airflow showed nothing red. A sensor upstream of `claims_gold_publish` was set to `soft_fail`, so it skipped on timeout instead of failing. A skip emits no Dataset event, so the publish DAG never started and nothing paged. He ran the publish by hand at 08:05, then moved the DAG to a cron schedule with sensors that fail hard and added a check outside Airflow.

## How it worked
- The adjuster roster is a daily file landing at 04:00. It had not arrived. The sensor waiting on it skipped. A Dataset schedule fires only when the producer succeeds, so the publish DAG did not run. A skipped task is not a failure, so no callback and no page.
- The wrong turn was his design. He owns `claims_gold_publish` and had put a consumer-facing DAG behind a Dataset-only trigger with a soft-fail sensor in front. Soft-fail suits a late optional input, and this input was not optional.
- The fix: cron `45 4 * * *` with explicit sensors that fail hard.
- The independent check: a Lambda at 06:00 ET looks up the day's `GoldPublishSucceeded` per product and emits an explicit 0 or 1. An alarm fires on a 0. An alarm directly on the metric would sit in INSUFFICIENT_DATA under CloudWatch's default missing-data setting.
- A second alarm watches the Lambda's heartbeat and treats missing data as breaching, because a watchdog that dies silently is the same problem again.
- `GoldPublishSucceeded` is emitted after the reader check and before the Tableau tasks, because gold by 06:00 is what the metric stands for.
- Airflow conventions on his DAGs: `retries=2` with exponential backoff, a failure callback to PagerDuty and the run log, `catchup=False`, `max_active_runs=1`, and one retry owner (Airflow, with Databricks tasks at `max_retries: 0`).
- `claims_silver_merge` stays Dataset-triggered on purpose. It is not consumer-facing, and a silent silver merge shows as lag in `SilverClaimsLagMinutes`, which pages.
- The blameless review asked what control was missing outside Airflow.

## Result
- A missing publish now alarms independently of Airflow at 06:00 ET, per product and date. A missing roster fails a sensor and pages instead of skipping.
- That morning claims operations and claims finance each stayed on the prior day's release until the manual publish at 08:05, stale and not wrong.
- The adjuster workload table used the previous day's roster, because the new file had not landed.
- The check proves a publish, not that extracts are ready. On 2026-05-04 it surfaced gold missing at 06:00 on the slow-merge day.

## Details
- Why not just add an Airflow SLA? -> If Airflow never schedules the run, the SLA never fires, and SLA misses are not checked for event-driven or manually triggered runs. The check lives outside.
- Why a second alarm on the Lambda? -> A watchdog that can die silently is the same problem again. Its heartbeat treats missing data as breaching.
- Why does the Lambda emit a 0 instead of just missing data? -> An alarm on a metric that never arrives sits in INSUFFICIENT_DATA. An explicit 0 or 1 gives the alarm a value to evaluate.
- What is on your morning check? -> The publish metric, the release pointer, the reconciliation results, the open deferred enrichment rows (about 287 normally) and the silver-lag metric (about 60 minutes normally).
- Why not a combined dataset-or-time schedule? -> It decides when to start, not whether the publish happened by 06:00.
- Could a silver merge land between reconciliation and the dbt build? -> Yes. Reconciliation covers batches merged when it starts at 04:15 and dbt reads silver at 04:45, so a merge in between is checked the next morning. The proposed fix passes the reconciled Delta version into the build.
- What did the check not prove? -> Extracts being ready. The 08:05 publish was a publish time. The dashboards waited on the refresh.
