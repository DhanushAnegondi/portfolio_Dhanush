---
slug: cognizant-etrade-kafka-streaming-beam-flink-structured-streaming
kind: project
role: cognizant-etrade
title: Kafka streaming pipelines with Beam on Flink and Spark Structured Streaming
tags: [cognizant, etrade, kafka, apache beam, flink, spark structured streaming, pyspark, kafka connect, s3, postgresql, redis, real-time, streaming, risk analytics, dashboard, replay, data completeness, cache warming]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/projects.md
---
# Kafka streaming pipelines with Beam on Flink and Spark Structured Streaming

## Summary
At Cognizant, on the enterprise data platform side of the E*Trade engagement, risk analytics and the operational dashboard needed transaction events in near real time, with every record validated and raw events kept for replay. He built Kafka-to-S3 streaming pipelines with Apache Beam on Flink for real-time risk analytics, and a PySpark Structured Streaming job for the validated path.

## How it worked
- Source is the Kafka topic `transaction-events`, with 3 brokers, 6 partitions by `account_region` and replication factor 3. Outputs go to S3 and PostgreSQL staging. A Kafka Connect S3 Sink lands raw events by year, month, day and hour.
- The Structured Streaming job uses `readStream`, mandatory-field validation on `txn_id`, `amount`, `timestamp` and `account_id`, and micro-batch writes to S3 and PostgreSQL staging. Each staged row carries its Kafka partition and offset, and staging stays per-row. The 5-minute tumbling windows run in a second streaming query on the same topic, into a separate aggregate output.
- He configured the Kafka Connect S3 Sink for raw landing used in replay and batch reprocessing.
- He set read parallelism on the Structured Streaming job, which has its own group id per query and assigned partitions, and set the Connect sink task count. Group rebalancing proper applies to the Connect sink tasks.
- He built the lag monitor and resolved the 50,000+ message lag incident.
- He wrote cache-warming scripts for the dashboard serving path from the stream. Redis miss rate went from 40% to under 3%.
- Stack: Kafka, Apache Beam, Apache Flink, PySpark Structured Streaming, Kafka Connect, S3, PostgreSQL, Redis, Python.

## Result
- 99.9% data completeness and sub-second event delivery to operational dashboards on the streaming path.
- The Operational Dashboard mart is as fresh as its last view refresh, every 30 minutes in business hours.
- A backlog of 50,000+ messages cleared within hours with no data loss.

## Details
- Why did partitioning by region matter? -> It concentrated load on a few partitions, so read parallelism on the streaming job needed tuning.
- Why did bad records never mean lost records? -> Raw events landed in S3 independently of the validated path.
