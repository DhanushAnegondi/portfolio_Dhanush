---
slug: ride-lab
title: ride_lab
summary: A ride-hailing data platform where every action flows through a transactional outbox and Kafka into a dimensional warehouse, checked against a hand-typed oracle.
kind: Personal learning project
repo: none
highlights:
  - "One PostgreSQL transaction writes the state change, a command receipt and an outbox row, and a relay publishes outbox rows to Kafka."
  - "A Python projector validates each message, ignores duplicates, holds out-of-order versions as pending, and applies facts to a star schema."
  - "A Parquet archive can be replayed into a fresh schema and compared with live."
stack:
  - Python
  - FastAPI
  - PostgreSQL
  - Apache Kafka
  - PyArrow
  - Metabase
  - Docker Compose
derived_from: kb/projects/ride-lab.md
diagrams:
  - src: /work/ride-lab/architecture.png
    dark: /work/ride-lab/architecture-dark.png
    alt: ride_lab architecture. A rider page and simulator call a FastAPI command API, which writes ops state and an outbox row in one PostgreSQL transaction. A relay publishes to Kafka, a Python projector writes raw, control and dw schemas, Metabase reads mart views, and PyArrow exports Parquet that replays into isolated schemas and uploads to S3 for Athena.
  - src: /work/ride-lab/star-schema.png
    alt: Star schema generated from the live PostgreSQL catalog, with four fact tables and their dimensions.
---

# ride_lab

A personal learning project. The riders, drivers, trips, payments and zones are all synthetic, and it is an independent educational design, not a copy of any company's internal systems. The repo is private, so the proof below is quoted from it.

## Problem

I built it to show event-driven data engineering done carefully: idempotent effects under at-least-once delivery, late and out-of-order events that wait instead of disappearing, driver history as SCD Type 2, and every number checked against a hand-typed golden oracle.

## What I built

A ride simulator drives a command API. One PostgreSQL transaction writes the state change, a command receipt and an outbox row. A relay publishes outbox rows to Kafka. A Python projector validates each message, ignores duplicates, holds out-of-order versions as pending, and applies facts to a star schema. It commits the database transaction first and the Kafka offset second, so a crash between the two causes a redelivery that changes nothing. A Metabase dashboard reads mart views, and a Parquet archive can be replayed into a fresh schema and compared with live.

The stated guarantees: at-least-once transport with idempotent effects, late events stay pending and are never dropped, conflicting events are quarantined and block that request, and money is integer cents. Exactly-once is never claimed.

I left out Spark, Flink, Airflow, dbt and Debezium. At about 10 events per second on one machine they add services without solving a measured problem.

## Architecture

![ride_lab architecture. A rider page and simulator call a FastAPI command API, which writes ops state and an outbox row in one PostgreSQL transaction. A relay publishes to Kafka, a Python projector writes raw, control and dw schemas, Metabase reads mart views, and PyArrow exports Parquet that replays into isolated schemas and uploads to S3 for Athena.](/work/ride-lab/architecture.png)

The warehouse has four fact tables: ride request and trip as accumulating snapshots, payment attempt and ride event as transactions. Dimensions cover date, zone, rider (Type 1) and driver (Type 2, resolved as of assignment time).

![Star schema generated from the live PostgreSQL catalog, with four fact tables and their dimensions.](/work/ride-lab/star-schema.png)

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| Output matches the hand-typed oracle | 69 pass, 0 fail, 0 pending, live and from empty volumes (verify run 2026-11-07) | `docs/results.md` section 1 |
| A command reaches the warehouse fast enough | 30 min at 10.8 events/s: p50 0.47 s, p95 1.39 s, 19,464 events, 0 lost; target p95 <= 5 s (run 2026-11-07) | `evidence/sprint-05/60-baseline-30min-rps2_5-workers8.txt` |
| A burst does not lose events | 60 s at 21 events/s: p95 1.26 s, 0 lost (run 2026-11-07) | `evidence/sprint-05/63-burst-60s-rps10-after-multi-request-ticks.txt` |
| Replay rebuilds the same warehouse | from reversed raw events and from Parquet: 0 differences in all 4 facts | `docs/results.md` section 2 |
| The S3 and Athena copy matches PostgreSQL | 25 / 25 events identical, 0 NULLs, 4 least-privilege denials hold | `evidence/sprint-06/25-compare-athena-vs-postgres.txt` |
| Unplanned failures recover without double counting | Postgres recreated, Docker VM out of memory, Kafka log tail lost: recovered; verify passes after each | `docs/results.md` section 3 |
| The full test gate is green | 417 passed (docs 7, unit and contract 239, integration, sql and dq 169, e2e 2) (run 2026-11-08) | `evidence/sprint-07/18-full-verify.txt` |

## Stack

Python 3.12, FastAPI, PostgreSQL 18, Apache Kafka 4.4 (KRaft), PyArrow, Metabase, Docker Compose. Amazon S3 and Athena are an optional cloud check.

## Honest limits

- One Kafka broker, replication factor 1, local disk, a 4.8 GiB Docker VM, synthetic data. It is a recoverable lab, not a highly available system.
- Athena parity is checked at id and count level. Other column values are covered by the uploaded file's SHA-256 matching the archive's.
