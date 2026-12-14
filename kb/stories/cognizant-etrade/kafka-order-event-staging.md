---
slug: cognizant-etrade-kafka-order-event-staging
kind: project
role: cognizant-etrade
title: Kafka order and account event staging with replayable S3 landing
tags: [cognizant, etrade, kafka, python, consumer, s3, event staging, deduplication, replay, audit trail, offsets, late events, exactly once, order events, json, sql tests]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/projects.md
---
# Kafka order and account event staging with replayable S3 landing

## Summary
At Cognizant, on the E*Trade order and account reporting, order status transitions and account state changes arrived on Kafka after the Oracle batch window closed, out of order and sometimes delivered more than once. Without systematic handling, duplicates and late events reached reconciliation unchecked. He built the Python consumer that lands raw events in date-partitioned S3 staging before any SQL runs.

## How it worked
- Flow: Kafka topics `order_status_changed` and account state-change events, then a Python consumer, then S3 under `kafka-events/event_date=YYYY-MM-DD/`, then the staging table `kafka_order_events_stg`.
- The event payload is `event_type`, `order_id`, `account_id`, `previous_status`, `new_status`, `event_ts` and `source`.
- Landing raw events first created a replayable audit trail that did not depend on Kafka offsets still being available. He committed Kafka offsets by hand, only after the S3 write succeeded.
- Dedup happens at the staging boundary on the composite key `(order_id, event_ts, event_type)`. A redelivered duplicate from a retried send or a consumer restart collapses to one row, while two genuine events with different `event_ts` stay distinct.
- He kept business rules out of the consumer. There is no cutoff and no latest-event selection there, so staged events stay replayable for any reporting cutoff.
- He wrote tests for the dedup behavior: a unit test on the dedup function in his consumer package, and SQL checks for no duplicate keys, event-type validity, null required fields and dedup correctness.
- He updated consumer configuration when the Kafka operations team changed topic partition count, retention or broker addresses.
- Stack: Python, Kafka, S3, JSON, SQL.

## Result
- Redelivered events no longer double-counted.
- Staged events could be re-read from S3 for a rerun, and every staged event sat in a date partition that could be re-landed alone.

## Details
- Why land first and transform second? -> It is the same discipline as the Oracle path. Raw events in S3 give a replayable audit trail that does not depend on Kafka offsets still being available.
- Why does the dedup key include `event_ts`? -> A redelivered duplicate is identical to the original, while real later events survive for the downstream `ROW_NUMBER` selection.
