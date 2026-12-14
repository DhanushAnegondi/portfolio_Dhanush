---
slug: rocket-cdm-rtp-classification-kafka
kind: story
role: rocket-cdm
title: RTP marketing classification published to Kafka every 30 minutes
tags: [kafka, streaming, airflow, python, snowflake, confluent kafka, automation, validation, scheduling, reliability, delivery contract, atomic write, producer, real-time pricing, marketing data]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-008.md
---
# RTP marketing classification published to Kafka every 30 minutes

## Summary
The Real-Time Pricing (RTP) engine needed a marketing classification file every 30 minutes, and someone ran a query by hand on request. Nothing alerted and nothing checked that the file was complete, so a reclassified affiliate source could price on stale cost rates for days. He owned the producer side end to end: the generator, the Airflow DAG and the Kafka producer. The engine and its consumer were the RTP team's.

## How it worked
- Every 30 minutes in prod, a full snapshot of every effective source is generated from a Snowflake table, validated, copied atomically and published to Kafka. It is one message per row, keyed by `source_id`, and an email goes out every run. A failure pages on-call.
- The generator reads through DB Launcher with PAT auth, filters on effective and expiration dates, rejects a file below a minimum count and logs the record count.
- `validate_file` checks that the file exists, the count meets the threshold and the header is as expected. Otherwise the DAG fails and nothing downstream runs.
- `copy_to_publish_path` writes to a temp name then renames on one filesystem, so a reader sees no file or the whole file.
- The producer uses `confluent-kafka` over SASL_SSL with PLAIN credentials from Secrets Manager. Each send ends acknowledged, rejected or unresolved. Rejected plus unresolved count against a failure-ratio threshold. Over it, the task fails and pages. At or under it, the task is green and those keys keep earlier values on the topic until the next run.
- Order per source comes from `ORDER BY source_id`, the key mapping one source to one partition, and `max_active_runs=1` so two snapshots never interleave. Key mapping holds only while the partition count is unchanged.
- Truncation in the first version: large files arrived truncated because the RTP team's older file poller was still reading the shared publish directory during the copy. Temp-then-rename fixed it for any reader.
- In a test, a Snowflake connection timeout nearly published an empty file. It never reached prod pricing. Validation then became blocking.
- The count floor also caught a bug where the effective-date filter excluded the current day, because `CURRENT_DATE()` follows the session `TIMEZONE` parameter.
- Schedules from `schedule_params`: dev weekdays at 08:00, QA every 4 hours and prod `*/30 * * * *`.
- Rejected: file drop, or the engine polling the database (the engine already consumed Kafka); delta messages (a full snapshot every run converges).

## Result
- Every 30 minutes in prod a validated snapshot is published. Before, a reclassification could price on stale rates for days.
- Data can be up to 30 minutes stale between successful scheduled runs, which the business accepted because classifications change daily or per campaign.
- In prod the DAG completed within the 30-minute window across three consecutive runs. Kafka counts matched the generator's logged count and each `source_id` kept one partition.
- He was recognized in his performance review for RTP file processing and incident response.

## Details
- Why that key, and what about order? -> `source_id` puts every version of a source on one partition, in order. Across runs the latest value per key wins, since each run is a full snapshot and `max_active_runs=1` keeps two snapshots from interleaving.
- What read the file during the truncation? -> The RTP team's older file poller on the shared publish directory. Temp-then-rename closed it for any reader.
- Kafka down, half the sends fail, task retries? -> Rejected sends count in `records_failed`, and messages unresolved at `flush()` timeout count as failures too. Over the threshold the task fails and pages on-call. A retry resends the whole file, so the latest value per key does not change.
- What does validation not catch? -> A wrong classification in a well-formed file. It checks shape and size, not whether a row is right.
- What about expiry? -> A source that expires drops out of the next snapshot and no message says so, so the consumer keeps its last value until the key is overwritten. There is no tombstone. An explicit expired flag or tombstone is the proposal.
- What would you change? -> Compare each snapshot to the last and flag a large swing in count or `cost_tier` mix.
