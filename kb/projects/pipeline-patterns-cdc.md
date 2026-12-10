---
slug: pipeline-patterns-cdc
kind: project
sources:
  - owner-notes:pipeline-patterns-readme
  - owner-notes:pipeline-patterns-cdc-pipeline-readme
  - owner-notes:pipeline-patterns-cdc-pipeline-results-s05-exit
---

# pipeline_patterns, CDC_Pipeline (QuickBite)

## What it is
- A personal learning project. pipeline_patterns is a hands-on repository where each project implements one pipeline pattern end to end on a local Docker stack, with tests, captured evidence and a write-up of what it proves and what it does not (pipeline_patterns README).
- The other projects in the repo cover an incremental load with an idempotent upsert, replication (full refresh and PII-dropping), compaction of small files across several table formats, a central warehouse, and a production-style pipeline with contract-checked partner files and a publish gate. Their statuses are "first working version" or in progress (pipeline_patterns README).
- Repo visibility: private. No GitHub link is published. The case study is on this site only.
- Not employer work.
- Status: first working version. All planned sprints closed, one passing run per gate at minimal load. `make demo` passed end to end on 2026-11-11 (CDC_Pipeline README).

## What it does
- Change data capture of a food-delivery order domain from Postgres into an Iceberg lakehouse, all on Docker. Debezium reads the write-ahead log, Redpanda carries Avro events, an Iceberg sink lands a bronze changelog, and dbt on Trino builds silver current state, SCD2 history and gold facts (CDC_Pipeline README).
- Each CDC problem and its handling (CDC_Pipeline README table):
  - Capture every change and survive restarts: Debezium `pgoutput` slot, durable Redpanda, Connect offsets; bronze compared offset by offset with the topic.
  - Personal data must not reach the broker: a salted SHA-256 masking transform in Connect, with the salt on a read-only volume; a capture check with a cleartext canary.
  - Out-of-order and duplicate events: the silver MERGE keeps a row only if strictly newer by log position and offset; deletes become tombstones.
  - History and business facts: SCD2 history; gold order lifecycle, city KPIs and SLA breaches, late events.
  - Schema change, rebuild, replay and erasure: expand and contract drills, incremental snapshot, silver rebuild from bronze, bronze replay, GDPR-style erasure down to S3 bytes.
  - Knowing it is healthy: exporter, Prometheus rules (slot lag, consumer lag, connector down, silver stale) and Grafana.
- Optional add-ons on the same stream: MySQL catalog CDC with a transactional outbox, Flink SQL SLA alerts with exactly-once delivery, and ClickHouse serving.
- Every stack check has a negative control that must fail (README, "Tests and CI").

## What the runs showed (one run per gate; status as of 2026-11-11)
- Headline number: bronze lost nothing after the storage service was killed for running out of memory. After recovery, `bronze-check` passed with zero loss across about 1.4 million rows, compared by distinct offsets per table (S5 run, 2026-11-10/11, proof pipeline_patterns/CDC_Pipeline/results/s05/exit.md).
- Silver is checked for idempotency (`make reconcile dbt-idempotency`) and by dbt unit tests (CDC_Pipeline README).
- The Flink SLA alert add-on delivers exactly-once, and ClickHouse serves the city KPIs (CDC_Pipeline README).
- `make demo` runs capture, load, bronze, dbt, reconcile, gold, lifecycle and alerts end to end, and passed on 2026-11-11 (CDC_Pipeline README).

## Stack (CDC_Pipeline README)
- Postgres, Debezium, Redpanda, Iceberg (Lakekeeper catalog, SeaweedFS storage), Trino, dbt, Prometheus and Grafana, MySQL, Flink, ClickHouse, Docker Compose.

## Honest limits (CDC_Pipeline README, "Known limits")
- Every gate ran once on one host. Repeat counts and timing variance are unknown.
- Throughput is not proven: stock durable commits are slow on this host, and the faster runs relaxed `synchronous_commit` on the simulator session.
- The soak ran shorter than its planned gate. Default alert thresholds are proven by promtool only and alerts have no routing.
- Erased customers stay in Redpanda until retention expires.
- A new column on orders or restaurants silently stops the ClickHouse add-on until its Avro tuples are updated.
- Nothing is deployed outside the local stack. The AWS mapping is a paper design (results/s12/exit.md).
