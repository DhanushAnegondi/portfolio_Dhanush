---
slug: cognizant-etrade-batch-snapshot-kafka-reconciliation
kind: story
role: cognizant-etrade
title: Batch snapshot versus Kafka events: point-in-time reconciliation in SQL
tags: [cognizant, etrade, oracle, kafka, sql, window functions, row_number, reconciliation, late-arriving data, idempotent, power bi, data correctness, s3, python, brokerage, orders, strongest project]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-001.md
---
# Batch snapshot versus Kafka events: point-in-time reconciliation in SQL

## Summary
At Cognizant, on the E*Trade order and account reporting, Power BI gave different totals for one metric depending on the report path, and the figures changed overnight. Oracle said PENDING while Kafka already had a later EXECUTED event. Oracle gave a stable batch snapshot and Kafka carried fresher status events. He built the SQL layer between them. It drops events after the reporting cutoff, ranks what is left per order, joins the winner onto the Oracle rows for the batch window, and falls back to Oracle when no valid event exists.

## How it worked
- A Python control script passes `:start_ts` and `:end_ts` into `WHERE last_modified_ts >= :start_ts AND last_modified_ts < :end_ts`. The start is the stored end of the last successful run and the upper bound is exclusive, so one timestamp lands in exactly one window.
- His Kafka consumer reads `order_status_changed` and writes events unchanged to S3 under an event-date prefix, with no cutoff or dedup, so staged events stay replayable for any cutoff. Brokers and offsets were E*Trade's Kafka operations team's.
- Staging validation checks required fields, parseable timestamps and non-null `order_id` and `account_id`. Bad rows go to a bad-records path. Events are deduplicated on `(order_id, event_ts, event_type)`, so a replay collapses to one row.
- Reconciliation SQL filters events to `event_ts <= :reporting_cutoff`, ranks with `ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY event_ts DESC)`, left joins the Oracle rows to the winner, and uses `COALESCE(new_status, order_status)` as `curated_status`. Grain is one row per order per window.
- The result is `reconciled_orders`, partitioned by `batch_window_id`, loaded as DELETE then INSERT in one transaction, so a rerun from the same landed files gives the same answer.
- The real decision was cutoff before ranking. Ranking first lets the newest event outside the window win and then be thrown away.
- He took the pattern to the tech lead before building. Views `orders_reporting` and `accounts_reporting` expose one definition per KPI, behind a count gate.
- Known limits: a late event inside the cutoff that lands after his run enters only on a restatement, and ties between events in one second need a second sort key.

## Result
- Reports over `orders_reporting` got one `curated_status` definition and window totals that matched when queried again.
- Late events stopped rewriting closed snapshots unless a window was restated on purpose, and replays could not double count.
- The limit: with no recency check, an old in-cutoff event can still beat a newer Oracle row.

## Details
- Why a cutoff, and why before ranking? -> Ranking first lets the newest out-of-window event win and be discarded, leaving a stale Oracle status. Filtering first gives the state as of the cutoff.
- Which join, and what about orders with no event? -> Oracle on the left with COALESCE, so every Oracle row keeps a curated row. An inner join drops orders with no event.
- Can an order be counted twice across windows? -> An order changed on two days sits in two windows, one row each. A report reads one `business_date`, so a daily total counts it once. A total across days has to take one row per `order_id`, from its latest window.
- What would he add? -> A recency check of `event_ts` against Oracle's `last_modified_ts`, and a restatement log.
