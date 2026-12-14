---
slug: cognizant-etrade-kafka-consumer-lag-schema-change
kind: story
role: cognizant-etrade
title: Kafka consumer lag of 50,000 messages after a schema change
tags: [cognizant, etrade, kafka, streaming, spark structured streaming, pyspark, incident, consumer lag, monitoring, schema evolution, bad records, quarantine, cloudwatch, pagerduty, alerting, s3, data loss, kafka connect, on-call]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-007.md
---
# Kafka consumer lag of 50,000 messages after a schema change

## Summary
At Cognizant, on the enterprise data platform side of the E*Trade engagement, an upstream team changed the payload schema of the `transaction-events` stream. His PySpark Structured Streaming validation raised on the whole micro-batch when a row failed its mandatory-field check, so it stopped making progress and lag passed 50,000 messages. He updated the schema and switched validation to a permissive mode that sends malformed rows to a separate S3 bad-records path. Lag was back under 100 within hours with no loss, and the 99.9% completeness SLA was kept.

## How it worked
- The topic has 3 brokers, 6 partitions keyed by `account_region` and replication factor 3. Three consumers read it: a Beam pipeline on Flink for real-time risk analytics, the Kafka Connect S3 Sink that lands raw events, and his Structured Streaming job, the validated path to S3 and PostgreSQL staging. The client's Kafka operations team owned the cluster and offsets, and an upstream team owned the schema.
- Added fields alone would not have stalled the job. What stopped it was his own guard. A failed micro-batch is not checkpointed, so every restart replayed the same offsets and failed on the same rows.
- He confirmed the lag from per-partition offsets and the job log, and read the offsets without touching the brokers, which were the operations team's.
- The fix: valid rows go on, and invalid rows go to the bad-records prefix with their raw value, partition and offset, so any of it can be replayed. Quarantining keeps data that dropping would lose.
- The Connect S3 Sink lands every raw event whatever validation does, so nothing was lost there. The cost was the hours during which readers of the validated output were late.
- Afterwards he wrote a Python lag monitor that polls offsets every 60 seconds into a CloudWatch metric and pages through PagerDuty above 5,000 messages on any partition. Lag is read per partition because region keying concentrates load.
- Lag is log-end offset minus the end offsets of the last completed batch, read from the job's checkpoint, since Spark's Kafka source commits nothing to Kafka.
- His own summary of the mistake: a strict guard with no escape path turns a schema change into a stall.

## Result
- Lag went from 50,000+ messages to under 100 within hours, and the offset-count check against staging rows plus bad-records rows showed no loss.
- The 99.9% completeness SLA was kept.
- Since the alert, lag pages the on-call engineer at 5,000 messages on any partition, long before a backlog builds.

## Details
- Why permissive instead of dropping bad records? -> Dropping loses data. Quarantining keeps every rejected row with its raw value, partition and offset, so it can be replayed once the schema is fixed, and the stream keeps moving.
- Why did a schema change stall it at all? -> Added fields would have parsed fine. His guard raised on the whole batch when a mandatory field failed, and each restart replayed the same offsets into the same failure.
- How is lag computed? -> Log-end offset minus the end offsets of the last completed batch, per partition, from the job's own checkpoint.
- What if the bad-records write fails, or a batch replays? -> A failed reject write fails the batch, so the job stalls the way it did here. A restart replays the same offsets, and the count check counts distinct partition and offset pairs, so a row written twice counts once.
- How did he confirm no data loss? -> Offset counts against rows in staging plus rows in bad-records.
