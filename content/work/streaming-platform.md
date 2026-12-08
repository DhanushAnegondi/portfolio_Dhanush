---
slug: streaming-platform
title: Streaming platform
summary: Live Coinbase trades through Kafka, Spark and Delta Lake, with an AI analyst that investigates failures and stops at a human approval gate.
kind: Personal learning project
repo: none
highlights:
  - "Live Coinbase trades go into Kafka, and PySpark Structured Streaming turns them into a Delta Lake with bronze, silver and gold layers and one-minute price bars."
  - "Airflow runs an hourly batch with a five-check data-quality gate that fails the run on bad data."
  - "An AI analyst reads the pipeline's own metadata, names a likely root cause with cited evidence, and stops for a person to approve or reject."
stack:
  - Apache Kafka
  - Apache Spark
  - Delta Lake
  - Apache Airflow
  - Postgres
  - Python
  - Docker
  - GitHub Actions
derived_from: kb/projects/streaming-platform.md
diagrams:
  - src: /work/streaming-platform/platform.png
    dark: /work/streaming-platform/platform-dark.png
    alt: Platform overview. Coinbase and a simulator feed Kafka, PySpark writes a Delta lake, Airflow runs an hourly gate, Postgres holds gold tables and run metadata, and the AI analyst reads them. AWS is drawn dashed as planned.
---

# Streaming platform

A personal learning project. It is not employer work and not a product. The repo is private, so the proof below is quoted from it, with the file each number came from.

## Problem

A real exchange will not give you a reconnect storm or a 30-second-late trade on demand. I built the path from the broker up, with a simulator that injects those defects and a verifier that scores the pipeline against a ground-truth manifest.

## What I built

Live Coinbase trades go into Kafka. PySpark Structured Streaming turns them into a Delta Lake with bronze, silver and gold layers and one-minute price bars. Airflow runs an hourly batch with a five-check data-quality gate that fails the run on bad data. An AI analyst reads the pipeline's own metadata, names a likely root cause with cited evidence, and stops. A person approves or rejects.

Everything runs on one laptop in Docker. No managed cloud services.

## Architecture

![Platform overview. Coinbase and a simulator feed Kafka, PySpark writes a Delta lake, Airflow runs an hourly gate, Postgres holds gold tables and run metadata, and the AI analyst reads them. AWS is drawn dashed as planned.](/work/streaming-platform/platform.png)

Four ideas hold it together:

- Kafka is the system of record for raw data. The producer forwards every exchange frame unchanged inside an envelope, so anything downstream can be rebuilt by replaying the topic.
- The Delta lake is the system of record for results. Postgres holds a copy, upserted on key, so a replayed batch changes nothing there.
- Live and simulated feeds share one contract. The simulator injects defects and writes a ground-truth manifest, and the verifier scores the pipeline against it. Synthetic data has its own topic.
- The analyst can look but not touch. It uses a read-only Postgres role, can reach one API host, and never runs a fix.

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| Live trades reach Kafka without loss | 10-minute live run: 15,636 frames, 10,835 trades, 0 lost, 0 duplicate; replay identical (run 2026-11-04) | `learnings/tickets/SP-055.md` |
| A producer crash is detected and repaired | 30 s outage left 302 missed trades; REST gap fill closed 302/302; a re-run wrote 0 (run 2026-11-04) | `learnings/tickets/SP-056.md` |
| One-minute bars survive a hard kill | 816 live bars from 68,438 trades, 0 lost, after `kill -9` and a forced replay (measured 2026-11-04) | `learnings/tickets/SP-060.md` |
| Bars agree with the exchange's own candles | 703 minutes: 537 match, 160 explained by the exchange's bucketing rule, 6 cut at range end, 0 unexplained (measured 2026-11-04) | `learnings/tickets/SP-061.md`, `SP-080.md` |
| Compaction fixes the small-file problem | silver: [-960 files (13.9 KiB average)-] to [+5 files (1.7 MiB)+] while the stream kept writing; row count unchanged (measured 2026-11-05) | `learnings/tickets/SP-062.md` |
| Re-runs and backfills are idempotent | 73 partitions identical across two 3-day backfills and a re-run | `learnings/tickets/SP-065.md` |
| The analyst halts and survives a restart | container killed mid-investigation resumes at its stored state; writes from inside are refused | `learnings/tickets/SP-084.md` |
| The analyst is scored before it is trusted | 32 seeded incidents: alert text only 0/32, rules 32/32, full evidence 16/21 recorded, 21/21 valid citations | `learnings/tickets/SP-067.md` |

Status of these numbers is as of 2026-11-08.

## Stack

Apache Kafka 3.7.0 (KRaft, single node), Apache Spark 4.1.4, Delta Lake, Postgres 16.10, Apache Airflow 3.3.2, Python 3.12, Mistral Large through NVIDIA's API behind an allowlist proxy, Docker, GitHub Actions.

## Honest limits

- One machine and a single Kafka node. AWS is planned and not built.
- The analyst's full-evidence score covers the 21 incidents recorded with the model, not all 32. The model is Mistral Large, not Claude.
- I left out MSK, Kinesis and Glue on purpose: they bill hourly for little learning gain.
