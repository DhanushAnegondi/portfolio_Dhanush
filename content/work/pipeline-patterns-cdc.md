---
slug: pipeline-patterns-cdc
title: Change data capture lakehouse
summary: Log-based change data capture from Postgres into an Iceberg lakehouse, with bronze changelog, silver state and history, gold facts, drills and alerts.
kind: Personal learning project
repo: none
highlights:
  - "Debezium reads the Postgres write-ahead log, Redpanda carries Avro events, and an Iceberg sink lands a bronze changelog."
  - "dbt on Trino builds silver current state, SCD2 history and gold facts: order lifecycle, city KPIs and SLA breaches."
  - "Schema change, rebuild, replay and erasure drills, including erasure down to the S3 bytes."
stack:
  - Debezium
  - Redpanda
  - Apache Iceberg
  - Trino
  - dbt
  - Postgres
  - Grafana
  - Docker Compose
derived_from: kb/projects/pipeline-patterns-cdc.md
diagrams:
  - src: /work/pipeline-patterns-cdc/architecture.png
    dark: /work/pipeline-patterns-cdc/architecture-dark.png
    alt: Final CDC stack. A simulator writes to Postgres, Debezium with a masking transform reads the write-ahead log into Redpanda, an Iceberg sink lands a bronze changelog in Lakekeeper and SeaweedFS, dbt on Trino builds silver state and history and gold tables, with a scheduler, Prometheus and Grafana monitoring, and optional Flink and ClickHouse add-ons.
---

# Change data capture lakehouse

A personal learning project: the CDC_Pipeline project inside my pipeline_patterns repository, where each project implements one pipeline pattern end to end on a local Docker stack. The repo is private, so the proof below is quoted from its sprint records. Every gate ran once, on one host.

## Problem

Change data capture goes wrong in familiar ways: lost changes after a restart, personal data reaching the broker, events that arrive twice or out of order, schema changes that break the sink, and no one noticing the pipeline is unhealthy. This project takes a food-delivery order domain and handles each of those, then proves each one with a check that has a negative control that must fail.

## What I built

Debezium reads the Postgres write-ahead log. Redpanda carries Avro events. An Iceberg sink lands a bronze changelog, and dbt on Trino builds silver current state, SCD2 history and gold facts: order lifecycle, city KPIs and SLA breaches.

- Capture and restarts: a Debezium slot, durable Redpanda and Connect offsets, with bronze compared offset by offset against the topic.
- Personal data: a salted SHA-256 masking transform in Connect, checked with a cleartext canary.
- Out-of-order and duplicate events: the silver merge keeps a row only if it is strictly newer by log position and offset. Deletes become tombstones.
- Schema change, rebuild, replay and erasure drills, including erasure down to the S3 bytes.
- Health: an exporter, Prometheus rules for slot lag, consumer lag, connector down and silver stale, and Grafana.
- Optional add-ons on the same stream: a MySQL catalog with a transactional outbox, Flink SQL SLA alerts, and ClickHouse serving.

## Architecture

![Final CDC stack. A simulator writes to Postgres, Debezium with a masking transform reads the write-ahead log into Redpanda, an Iceberg sink lands a bronze changelog in Lakekeeper and SeaweedFS, dbt on Trino builds silver state and history and gold tables, with a scheduler, Prometheus and Grafana monitoring, and optional Flink and ClickHouse add-ons.](/work/pipeline-patterns-cdc/architecture.png)

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| Bronze loses nothing after a storage kill | After the storage service was killed for running out of memory, `bronze-check` passed with zero loss across about 1.4 million rows (2026-11-10/11) | `results/s05/exit.md` |

The end-to-end demo (`make demo`) passed on 2026-11-11.

## Stack

Postgres, Debezium, Redpanda, Apache Iceberg with a Lakekeeper catalog and SeaweedFS storage, Trino, dbt, Prometheus and Grafana, MySQL, Apache Flink, ClickHouse, Docker Compose.

## Honest limits

- Every gate ran once on one host, so repeat counts and timing variance are unknown.
- Throughput is not proven. Stock durable commits are slow on this host, and the faster runs relaxed `synchronous_commit` on the simulator session.
- The soak ran shorter than its planned gate. Alert thresholds are proven by promtool only, and alerts have no routing.
- Erased customers stay in Redpanda until retention expires.
- A new column on orders or restaurants silently stops the ClickHouse add-on until its Avro tuples are updated.
- Nothing is deployed outside the local stack. The AWS mapping is a paper design.
