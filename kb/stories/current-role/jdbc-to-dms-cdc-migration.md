---
slug: current-role-jdbc-to-dms-cdc-migration
kind: story
role: current-role
title: Moving claims ingestion from JDBC to DMS change data capture
tags: [migration, cutover, aws dms, cdc, change data capture, jdbc, postgresql, delta lake, databricks, auto loader, ordering, idempotent merge, parallel run, rollback, risk control, claims]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-010.md
---
# Moving claims ingestion from JDBC to DMS change data capture

## Summary
Claims current state came from an hourly JDBC extract on `updated_ts`, which missed deletes and same-hour double updates and loaded the claims primary. He moved it to DMS full load plus change capture in two steps: a four-week dual run with BI moved to gold on 2025-12-08, then the CDC move. The production full load ran on Saturday 2026-01-10 and the cutover was Monday 06:00 ET on 2026-01-12. Consumers first saw CDC-built gold on Tuesday 2026-01-13.

## How it worked
- Source is RDS PostgreSQL 15 with `REPLICA IDENTITY FULL`, so a DELETE change row carries the claim's last values for the tombstone and audit. The cost is more WAL and longer slot retention, which the DBA team watches.
- He wrote the DMS table mappings, header columns (`Op`, `dms_commit_ts`, `dms_change_seq`, and others), the re-key migration, the validation queries and the lakehouse-side cutover runbook. Platform Engineering operated the DMS task and the full load. The DBA team owned the instance and the replication slot.
- Ordering key: `src_order_key` is `dms_change_seq`, 35 digits, so a plain string compare sorts it. A full-load row is set to 34 zeros then a 1. The re-key migration sets every JDBC-era row to 35 zeros. A CDC row beats a full-load row, and a full-load row beats anything the old extract wrote, so the guarded MERGE resolves any file order. He rejected commit time (ties), the LSN text (not fixed width, empty on full load) and `updated_ts` (the application's clock).
- Ingest: Auto Loader per table with an explicit schema, `foreachBatch` appends with `txnAppId` and `txnVersion`, then a silver merge that collapses to the latest row per key and turns a delete into a tombstone.
- Dual run: the old overwrite table and new silver side by side with a daily full outer join diff. QA ran a full load on 2025-12-15 and a two-week parallel run. Every difference was a delete or a same-hour double update.
- Cutover steps: pause the JDBC extract after its 05:05 run, run the re-key, enable the silver merge on CDC bronze, watch the first merges. The first merge was a single large batch, a re-baseline and not a reload, and it finished well before Tuesday's 04:45 gold build.
- Rollback was planned and never rehearsed: restore silver by Delta version inside the 7-day retention, roll gold back if needed, resume the JDBC extract.
- Rejected: Debezium (a runtime nobody on the platform operated), polling (no deletes), an outbox (application work off the roadmap).

## Result
- Deletes and every intermediate change are captured, with no extract query on the primary.
- Steady state: 180,000 header changes a day (600,000 on a catastrophe peak), 260,000 financial rows and 75,000 status rows, about 515,000 CDC rows a day.
- Ingestion takes 4 to 7 minutes against a 40-minute SLA. Silver is within 90 minutes of source commit.
- The silver lag metric went live on 2026-01-27. Until then he watched the merges by hand.
- Claims finance asked for a daily paid-loss control against the ledger, live on 2026-02-09, because key accounting proves rows placed, not money.
- The old overwrite table was dropped on 2026-01-15.

## Details
- Two updates and a delete land out of file order; what wins? -> `dms_change_seq` decides, not file order. Collapse keeps the highest sequence, a delete there becomes the tombstone, and a later insert with a higher sequence revives the row.
- What if the DMS task is recreated? -> Its sequence space can sit below existing keys, so the guard would skip real changes. He pauses the merge, re-keys the table to zeros, replaces the task, runs the full load and resumes.
- Why re-key the old rows? -> A padded extract timestamp sorts above a full-load row, so the full load could not update them. 35 zeros sit below.
- How are deletes represented? -> As tombstones with a deleted flag, never physical deletes, so history stays complete.
- What did the parallel run prove? -> Per-key agreement, every difference a delete or a same-hour double update. Both paths read one database, so it cannot see a source error. The ledger control compares against the ledger.
- Why is ingest hourly when files land every 60 seconds? -> Consumers read hourly, so a faster silver cadence adds merge conflicts and cost with no reader.
