---
slug: streaming-platform
kind: project
sources:
  - owner-notes:streaming-readme
  - owner-notes:streaming-sp-055
  - owner-notes:streaming-sp-056
  - owner-notes:streaming-sp-060
  - owner-notes:streaming-sp-061
  - owner-notes:streaming-sp-062
  - owner-notes:streaming-sp-065
  - owner-notes:streaming-sp-067
  - owner-notes:streaming-sp-080
  - owner-notes:streaming-sp-084
---

# streaming-platform (Coinbase streaming platform)

## What it is
- A personal learning and portfolio project, not employer work and not a product (README line 13). Started 2026-10-30. Status on 2026-11-08: layers L0 to L4 built and proven; L5 (AWS) is next and not built (README).
- Repo visibility: private. No GitHub link is published. Case study is on this site only.
- Runs on one laptop in Docker. No managed cloud services (README).

## What it does
- A real exchange will not give you a reconnect storm or a 30-second-late trade on demand, so a simulator emits the same wire shape, injects defects and writes a ground-truth manifest (README, "Architecture").
- The Airflow hourly gate runs 5 data-quality checks and fails the DAG run before anything reads a bad hour (README, "How data flows").
- Live Coinbase trades go into Kafka. PySpark Structured Streaming turns them into a Delta Lake with bronze, silver and gold layers and one-minute price bars. Airflow runs an hourly batch with a 5-check data-quality gate. An AI analyst reads the pipeline's own metadata, names the likely root cause of a failure with cited evidence, and stops at a human approval gate (README).
- Design ideas (README, "Architecture"):
  - Kafka is the system of record for raw data. The producer forwards every exchange frame unchanged in an envelope, so anything downstream can be rebuilt by replaying the topic.
  - The Delta lake is the system of record for results. Postgres holds a copy, upserted on key, so a replayed batch changes nothing there.
  - Live and simulated feeds share one contract. The simulator injects defects and writes a ground-truth manifest. The verifier checks either feed and scores the simulator against its truth. Synthetic data has its own topic.
  - The analyst can look but not touch: read-only Postgres role, one reachable API host, and it never runs a fix. A person approves or rejects.
- Layers: L0 durable log (Kafka, producer, simulator, verifier). L1 event time (watermarks, one-minute windows). L2 Delta lake (partitioning, compaction). L3 Airflow (idempotency when the source is a stream). L4 AI analyst. L5 AWS planned (README, "Layers and status").

## Measured results (README "What it does, in numbers"; each row copied from the README as of its 2026-11-08 status)
- Live trades reach Kafka without loss: 10-minute live run: 15,636 frames, 10,835 trades, 0 lost, 0 duplicate; replay identical (run 2026-11-04 00:02-00:14Z, proof streaming-platform/learnings/tickets/SP-055.md).
- A producer crash is detected and repaired: 30 s outage left 302 missed trades; REST gap fill closed 302/302; a re-run wrote 0 (live runs 2026-11-04 03:54-04:01Z, proof .../learnings/tickets/SP-056.md).
- One-minute bars survive a hard kill: 816 live bars from 68,438 trades, 0 lost, after `kill -9` and a forced replay (measured 2026-11-04, proof .../learnings/tickets/SP-060.md).
- Bars agree with the exchange's own candles: 703 minutes: 537 match, 160 explained by the exchange's bucketing rule, 6 cut at range end, 0 unexplained (measured 2026-11-04, proof .../learnings/tickets/SP-061.md and SP-080.md).
- Compaction fixes the small-file problem: silver: 960 files (13.9 KiB average) to 5 files (1.7 MiB) while the stream kept writing; row count unchanged (measured 2026-11-05, proof .../learnings/tickets/SP-062.md).
- Re-runs and backfills are idempotent: 73 partitions identical across two 3-day backfills and a re-run (proof .../learnings/tickets/SP-065.md; the ticket also records 2,632,316 rows on each side and 0 duplicate keys).
- The analyst halts and survives a restart: container killed mid-investigation resumes at its stored state; writes from inside are refused (proof .../learnings/tickets/SP-084.md).
- The analyst is scored before it is trusted: 32 seeded incidents: alert text only 0/32, rules 32/32, full evidence 16/21 recorded, 21/21 valid citations (proof .../learnings/tickets/SP-067.md).
- Offline test suite: about 1,210 passed and about 83 deselected (the integration tier) in about a minute (README, measured 2026-11-08).

## Stack (README "Tech stack")
- Coinbase Exchange WebSocket and REST, Apache Kafka 3.7.0 (KRaft, single node), Apache Spark 4.1.4 in Docker, Delta Lake, Postgres 16.10, Apache Airflow 3.3.2 with DockerOperator, Python 3.12 with psycopg 3, Mistral Large via NVIDIA API behind an allowlist proxy, GitHub Actions CI.

## Honest limits
- Learning project. Single-node Kafka, one machine, no cloud. AWS (L5) is planned, not built.
- The analyst's full-evidence row covers 16/21 for the 21 incidents recorded, not all 32 (SP-067). The model is Mistral Large through NVIDIA's API, not Claude.
- Deliberately not used: MSK, Kinesis and Glue, because they bill hourly for little learning gain (README).
