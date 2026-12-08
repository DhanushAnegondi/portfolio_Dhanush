---
slug: pipeline-patterns-cdc
title: Change data capture lakehouse
summary: Log-based change data capture from Postgres into an Iceberg lakehouse, with bronze changelog, silver state and history, gold facts, drills and alerts.
kind: Personal learning project
repo: none
highlights:
  - "Debezium reads the Postgres write-ahead log, Redpanda carries Avro events, and an Iceberg sink lands a bronze changelog."
  - "dbt on Trino builds silver current state, SCD2 history and gold facts: order lifecycle, five-minute city KPIs and SLA breaches."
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
    alt: Final CDC stack. A simulator writes to Postgres, Debezium with a masking transform reads the write-ahead log into Redpanda, an Iceberg sink lands a bronze changelog in Lakekeeper and SeaweedFS, dbt on Trino builds silver state and history and four gold tables, with a scheduler, Prometheus and Grafana monitoring, and optional Flink and ClickHouse add-ons.
---

# Change data capture lakehouse

A personal learning project: the CDC_Pipeline project inside my pipeline_patterns repository, where each project implements one pipeline pattern end to end on a local Docker stack. The repo is private, so the proof below is quoted from its sprint records. Every gate ran once, on one host.

## Problem

Change data capture goes wrong in familiar ways: lost changes after a restart, personal data reaching the broker, events that arrive twice or out of order, schema changes that break the sink, and no one noticing the pipeline is unhealthy. This project takes a food-delivery order domain and handles each of those, then proves each one with a check that has a negative control that must fail.

## What I built

Debezium reads the Postgres write-ahead log. Redpanda carries Avro events. An Iceberg sink lands a bronze changelog, and dbt on Trino builds silver current state, SCD2 history and gold facts: order lifecycle, five-minute city KPIs and SLA breaches.

- Capture and restarts: a Debezium slot, durable Redpanda and Connect offsets, with bronze compared offset by offset against the topic.
- Personal data: a salted SHA-256 masking transform in Connect, checked with a cleartext canary.
- Out-of-order and duplicate events: the silver merge keeps a row only if it is strictly newer by log sequence number and offset. Deletes become tombstones.
- Schema change, rebuild, replay and erasure drills, including erasure down to the S3 bytes.
- Health: an exporter, Prometheus rules for slot lag, consumer lag, connector down and silver stale, and Grafana.
- Optional add-ons on the same stream: a MySQL catalog with a transactional outbox, Flink SQL SLA alerts, and ClickHouse serving.

## Architecture

![Final CDC stack. A simulator writes to Postgres, Debezium with a masking transform reads the write-ahead log into Redpanda, an Iceberg sink lands a bronze changelog in Lakekeeper and SeaweedFS, dbt on Trino builds silver state and history and four gold tables, with a scheduler, Prometheus and Grafana monitoring, and optional Flink and ClickHouse add-ons.](/work/pipeline-patterns-cdc/architecture.png)

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| Bronze loses nothing after a storage kill | SeaweedFS was OOM-killed at 00:42:12Z; after recovery `bronze-check` passed at 00:59:17Z with zero loss on 7 tables (distinct offsets): orders 606568, payments 246847, deliveries 442869, order_items 138013, menu_items 1173, restaurants 53, customers 46 (2026-11-10/11) | `results/s05/exit.md` |
| Silver is idempotent | run 1 equals run 2 on 9 silver tables, and a full refresh equals the incremental result; the negative control compared unequal as required (2026-11-10) | `results/s04/exit.md` |
| Flink SLA alerts are exact and fast | 2 alerts, 0 missing, 0 duplicate, 0 unexpected; breach to alert 4268 ms by record timestamp, 9042 ms until visible to a `read_committed` consumer, against a 60 s limit; resumed from checkpoint 6 after a TaskManager kill (2026-11-11) | `results/s10/exit.md` |
| ClickHouse serves city KPIs fast | 200 runs: p50 15 ms, p95 17 ms, max 19 ms against a 100 ms limit, over 148,380 rows (2026-11-11) | `results/s11/exit.md` |
| The mirror keeps up | n=60 marker orders: p50 941 ms, p95 2253 ms, max 2831 ms against a 10 s limit (2026-11-11) | `results/s11/exit.md` |
| The whole thing runs end to end | `make demo` passed on attempt 4: 722 s, 8 steps PASS, erasure skipped; 148,887 Postgres orders equal 148,887 gold orders, 0 duplicates, 0 mismatches (2026-11-11). Attempts 1 to 3 failed and their logs are kept | `results/s12/exit.md` |

## Stack

Postgres, Debezium, Redpanda, Apache Iceberg with a Lakekeeper catalog and SeaweedFS storage, Trino, dbt (99 models and tests), Prometheus and Grafana, MySQL, Apache Flink, ClickHouse, Docker Compose. The core stack runs inside about 4.3 GiB of container limits.

## Honest limits

- Every gate ran once on one host, so repeat counts and timing variance are unknown.
- Throughput is not proven. Stock durable commits reach about 2 to 3 orders per second on this host. The 10 to 50 per second runs used `synchronous_commit=off` on the simulator session.
- The two-hour soak ran 45 minutes. Alert thresholds are proven by promtool only, and alerts have no routing.
- Erased customers stay in Redpanda until retention expires.
- A new column on orders or restaurants silently stops the ClickHouse add-on until its Avro tuples are updated.
- Nothing is deployed outside the local stack. The AWS mapping is a paper design.
