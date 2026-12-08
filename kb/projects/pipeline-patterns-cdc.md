---
slug: pipeline-patterns-cdc
kind: project
sources:
  - owner-notes:pipeline-patterns-readme
  - owner-notes:pipeline-patterns-cdc-pipeline-readme
  - owner-notes:pipeline-patterns-cdc-pipeline-results-s04-exit
  - owner-notes:pipeline-patterns-cdc-pipeline-results-s05-exit
  - owner-notes:pipeline-patterns-cdc-pipeline-results-s10-exit
  - owner-notes:pipeline-patterns-cdc-pipeline-results-s11-exit
  - owner-notes:pipeline-patterns-cdc-pipeline-results-s12-exit
---

# pipeline_patterns, CDC_Pipeline (QuickBite)

## What it is
- A personal learning project. pipeline_patterns is a hands-on repository where each project implements one pipeline pattern end to end on a local Docker stack, with tests, captured evidence and a write-up of what it proves and what it does not (pipeline_patterns README). CDC_Pipeline is the largest of its six projects.
- The other five projects in the repo are Incremental_Load (watermark window, idempotent upsert, Airflow 3), Replication (full-refresh and PII-dropping, Spark `.drop` versus SQL pushdown), Compaction (small files across Parquet, Delta, Iceberg, Hudi and Kafka log compaction), Warehouse (one Postgres, one schema per project) and Production (contract-checked partner drops, medallion with quarantine and a publish gate). Their statuses are "first working version" or in progress (pipeline_patterns README).
- Repo visibility: private. No GitHub link is published. Case study is on this site only.
- Not employer work.
- Status: first working version. Sprints S00 to S12 closed, one passing run per gate at minimal load. `make demo` passed end to end on 2026-11-11 in 722 s (CDC_Pipeline README; results/s12/exit.md).

## What it does
- Change data capture of a food-delivery order domain from Postgres into an Iceberg lakehouse, all on Docker. Debezium reads the write-ahead log, Redpanda carries Avro events, an Iceberg sink lands a bronze changelog, and dbt on Trino builds silver current state, SCD2 history and gold facts (CDC_Pipeline README).
- Each CDC problem and its handling (CDC_Pipeline README table):
  - Capture every change and survive restarts: Debezium `pgoutput` slot, durable Redpanda, Connect offsets; bronze compared offset by offset with the topic.
  - PII must not reach the broker: a salted SHA-256 masking transform in Connect, with the salt on a read-only volume; a capture check with a cleartext canary.
  - Out-of-order and duplicate events: the silver MERGE keeps a row only if strictly newer by (LSN, offset); deletes become tombstones.
  - History and business facts: SCD2 history; gold order lifecycle, 5-minute city KPIs and SLA breaches (over 40 min).
  - Schema change, rebuild, replay and erasure: expand and contract drills, incremental snapshot, silver rebuild from bronze, bronze replay, GDPR-style erasure down to S3 bytes.
  - Knowing it is healthy: exporter, Prometheus rules (slot lag, consumer lag, connector down, silver stale) and Grafana.
- Optional add-ons on the same stream: MySQL catalog CDC with a transactional outbox, Flink SQL SLA alerts with exactly-once delivery, and ClickHouse serving.
- Every stack check has a negative control that must fail (README, "Tests and CI").

## Measured results (copied from the sprint exit records; one run per gate)
- Bronze loses nothing after a storage out-of-memory kill: SeaweedFS was OOM-killed at 00:42:12Z under 10 orders/s plus maintenance; after recovery `bronze-check` passed at 00:59:17Z with zero loss on 7 tables (distinct offsets): orders 606568, payments 246847, deliveries 442869, order_items 138013, menu_items 1173, restaurants 53, customers 46 (S5 run 3, 2026-11-10/11, proof pipeline_patterns/CDC_Pipeline/results/s05/exit.md).
- Silver is idempotent: `make dbt-idempotency` run 1 equals run 2 on 9 silver tables, and a full refresh equals the incremental result; the negative control compared unequal as required (22:14:24-22:18:04Z, 2026-11-10, rc 0, proof results/s04/exit.md).
- Flink SLA alerts: set A exact with 2 alerts, 0 missing, 0 duplicate, 0 unexpected; breach to alert 4268 ms by record timestamp and 9042 ms until visible to a `read_committed` consumer, against a 60 s limit; the job resumed from checkpoint 6 after a TaskManager kill with 4 alerts exact (15:11:07Z-15:12:56Z, 2026-11-11, proof results/s10/exit.md).
- ClickHouse serving: 200 runs, p50 15 ms, p95 17 ms, max 19 ms against a 100 ms limit over 148,380 rows (2026-11-11, proof results/s11/exit.md). Mirror lag, n=60 marker orders: p50 941 ms, p95 2253 ms, max 2831 ms against a 10 s limit.
- End-to-end demo: `make demo` passed on attempt 4, 722 s, 8 steps PASS with the erasure step skipped; 148,887 Postgres orders equal 148,887 gold orders with 0 duplicates and 0 mismatches (16:24:13-16:36:15Z, 2026-11-11, proof results/s12/exit.md). Attempts 1 to 3 failed and are kept as logs.
- Tests: 168 passed, 5 skipped for `make test`, and `make lint` rc 0. The S12 record says these were reported by the coordinator and not re-run in that capture (results/s12/exit.md).

## Stack (CDC_Pipeline README)
- Postgres, Debezium, Redpanda, Iceberg (Lakekeeper catalog, SeaweedFS storage), Trino, dbt (99 models and tests), Prometheus and Grafana, MySQL, Flink, ClickHouse, Docker Compose. The core stack runs inside about 4.3 GiB of container limits.

## Honest limits (CDC_Pipeline README, "Known limits")
- Every gate ran once on one host. Repeat counts and timing variance are unknown.
- Throughput is not proven: stock durable commits reach about 2 to 3 orders per second on this host. The 10 to 50 per second runs used `synchronous_commit=off` on the simulator session.
- The 2-hour soak ran 45 minutes. Default alert thresholds are proven by promtool only and alerts have no routing.
- Erased customers stay in Redpanda until retention expires.
- A new column on orders or restaurants silently stops the ClickHouse add-on until its Avro tuples are updated.
- Nothing is deployed outside the local stack. The AWS mapping (about $384 per month for the core path, prices fetched 2026-11-10) is a paper design (results/s12/exit.md).
