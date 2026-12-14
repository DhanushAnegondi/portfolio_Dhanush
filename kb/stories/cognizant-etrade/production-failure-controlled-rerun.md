---
slug: cognizant-etrade-production-failure-controlled-rerun
kind: story
role: cognizant-etrade
title: Production failure and the controlled rerun
tags: [cognizant, etrade, incident, production support, on-call, debugging, root cause analysis, safe rerun, idempotent, sql, join, putty, linux, scheduler, power bi, publish gate, key format mismatch, postmortem]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-005.md
---
# Production failure and the controlled rerun

## Summary
At Cognizant, on the E*Trade order and account reporting, the publish gate blocked the Power BI refresh one morning because the curated count was below the staged count for the batch window, while every scheduler job was green. Extract and staging counts agreed, so he guessed the reconciliation join before opening a query. Over PuTTY he compared the order ids in `oracle_orders_stg` against `reconciled_orders`, and the missing ones carried a different key format on the event side. He normalized the key in the reconciliation layer, cleared the curated partition and reran the window.

## How it worked
- The chain ran on the enterprise scheduler, each stage starting on the previous stage's success signal. He worked it over PuTTY on the Linux job host. Peers shared the on-call rotation and the tech lead escalated across teams.
- The gate block shows as a failed publish step, which the on-call engineer sees with Slack and email failure alerts.
- He stated the likely cause before opening a query, rows dropping in the reconciliation join, since extract and staging counts agreed. Saying it first stops him patching a symptom downstream.
- He read the scheduler logs, listed the S3 date partition with `aws s3 ls` and counted staging rows for the window. Then an anti-join found `order_id` values in `oracle_orders_stg` that were missing from `reconciled_orders`.
- The join at that time was an inner join on `order_id`, so an Oracle row whose key found no event fell out. It ended as `oracle_orders_stg LEFT JOIN latest_event` with `COALESCE`, so every Oracle row is kept.
- The fix went at the origin, not in a report. One canonical form for the key in reconciliation, both sides matched on it, and a staging format check that quarantines, with a reason, only keys that cannot be put in that form.
- The cost was the refresh staying on the prior batch while he traced and reran. He wrote an incident note with batch ID, layer, cause, fix and the new gate.
- Price of the Oracle-left form: a format mismatch no longer loses rows but shows as a stale PENDING that the count gate cannot see. A count of events that matched no Oracle row would catch it, and he would add that.

## Result
- Every stage was idempotent, so a cleared partition and a rerun reproduce the batch.
- The Power BI reports got the batch with the same row counts at every boundary and correct totals, and nothing was counted twice.
- Keys that cannot be normalized are quarantined at staging, before the join, with a reason, so this class fails early.

## Details
- Why state the cause before querying? -> It forces a hypothesis and stops him patching a downstream symptom. If the data disagrees, he changes the hypothesis.
- How did he isolate the layer? -> Scheduler status and logs, the S3 partition, the consumer log, then row counts on staging for that window. The first boundary where counts diverged was the broken layer.
- Why was the rerun safe? -> The extract is parameterized by window, staging is cleared per batch, reconciliation is DELETE then INSERT, and validation is read-only.
- Why Oracle-left? -> Every Oracle row keeps a curated row. The inner form dropped orders with no event.
- What did the incident note hold? -> Batch ID, layer, cause, fix and the new gate.
- Would the smoke test have caught it? -> No. It runs after the refresh, and the gate fired first.
