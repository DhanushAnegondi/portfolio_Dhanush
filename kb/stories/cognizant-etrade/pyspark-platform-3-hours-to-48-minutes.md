---
slug: cognizant-etrade-pyspark-platform-3-hours-to-48-minutes
kind: story
role: cognizant-etrade
title: The 200+ GB/day PySpark platform: 3+ hours to 48 minutes
tags: [cognizant, etrade, pyspark, spark, spark tuning, performance, data skew, broadcast join, airflow, sla, jdbc, yarn, postgresql, s3, idempotent loads, batch etl, optimization, big data, enterprise data platform]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-006.md
---
# The 200+ GB/day PySpark platform: 3+ hours to 48 minutes

## Summary
At Cognizant, on the enterprise data platform side of the E*Trade engagement, a nightly PySpark batch of about 15 jobs took 200+ GB a day from Oracle, CRM and SFTP files on the client's YARN cluster into PostgreSQL and S3. This is separate from the brokerage order reconciliation. The Airflow DAG ran over three hours with analysts waiting. He measured in the Spark UI and the DAG step timings before changing anything, then tuned the extract, the skew, the joins and the writes one at a time. The DAG fell to 48 minutes.

## How it worked
- Airflow starts the DAG at 11 PM IST, with `S3KeySensor` checks, `retries=3` with a 5-minute exponential backoff, and an `sla` of 2 hours with email and Slack alerts. The batch ETL and its tuning were his. The YARN cluster and S3 provisioning were the client's, and the tech lead reviewed the design before he built.
- A hardcoded date range in the JDBC predicate became the Airflow logical date (`ds`), so Oracle read one day. The extract went from 40 minutes to 12.
- The account-level work keyed on `account_region`, six values with uneven volume, so two of the six partitions carried 60% of the load. Hashing on `account_id` into 24 partitions spread it, for one extra shuffle.
- `broadcast()` on dimensions under 50 MB took the dimension joins from 25 minutes to 3.
- `coalesce(8)` before the writes took 15 minutes to 6. Caching intermediate DataFrames that downstream transforms shared removed 2 redundant full scans.
- Each source is validated against a YAML contract, and sources are separate tasks, so one contract failure does not stop the others.
- Dedup uses `ROW_NUMBER() OVER (PARTITION BY txn_id ORDER BY event_ts DESC)` and keeps row 1.
- Loads are delete-then-insert on `etl_batch_id`, which comes from the logical date, so a retry or a backfill replaces a slice and never appends. PostgreSQL 13 has no `MERGE`, and an upsert would leave rows a rerun no longer produces.
- Before the tuning, the DAG missed its SLA about 30% of the time.

## Result
- The DAG ran in 48 minutes against 3+ hours, 73% faster, measured as the Airflow DAG run duration.
- ETL SLA compliance went from about 70% to 99%+ on the batch platform.

## Details
- How is the load idempotent? -> DELETE then INSERT scoped to `etl_batch_id`, which comes from the logical date. A retry or a backfill replaces the slice.
- What does the write not protect? -> A reader between the delete and the inserts can see a partial slice, and a transaction revised on a later day lands a second row, since the delete is by batch.
- What would he do at ten times the volume? -> Look at the JDBC read and the PostgreSQL write before Spark compute. The write is capped by connections, not executors.
- What if one account is huge? -> Hashing keeps an account's rows together by design, so one heavy account is one heavy task. At ten times the volume he would look at that task first.
