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
- A personal learning and portfolio project, not employer work and not a product (README). Started 2026-10-30. Status on 2026-11-08: layers L0 to L4 built and proven; L5 (AWS) is next and not built (README).
- Repo visibility: private. No GitHub link is published. The case study is on this site only.
- Runs on one laptop in Docker. No managed cloud services (README).

## What it does
- A real exchange will not give you a reconnect storm or a late trade on demand, so a simulator emits the same wire shape, injects defects and writes a ground-truth manifest (README, "Architecture").
- Live Coinbase trades go into Kafka. PySpark Structured Streaming turns them into a Delta Lake with bronze, silver and gold layers and one-minute price bars. Airflow runs an hourly batch with a data-quality gate that fails the run on bad data. An AI analyst reads the pipeline's own metadata, names the likely root cause of a failure with cited evidence, and stops at a human approval gate (README).
- Design ideas (README, "Architecture"):
  - Kafka is the system of record for raw data. The producer forwards every exchange frame unchanged in an envelope, so anything downstream can be rebuilt by replaying the topic.
  - The Delta lake is the system of record for results. Postgres holds a copy, upserted on key, so a replayed batch changes nothing there.
  - Live and simulated feeds share one contract. The verifier checks either feed and scores the simulator against its truth. Synthetic data has its own topic.
  - The analyst can look but not touch: a read-only Postgres role, one reachable API host, and it never runs a fix. A person approves or rejects.
- Layers: L0 durable log (Kafka, producer, simulator, verifier). L1 event time (watermarks, one-minute windows). L2 Delta lake (partitioning, compaction). L3 Airflow (idempotency when the source is a stream). L4 AI analyst. L5 AWS planned (README, "Layers and status").

## What the runs showed (README "What it does, in numbers"; proof tickets in the repo, status as of 2026-11-08)
- Headline number: a live run carried about 10,800 trades into Kafka with none lost and none duplicated, and a replay came out identical (run 2026-11-04, proof streaming-platform/learnings/tickets/SP-055.md; the number is rounded down from the ticket's count).
- After a producer outage, the REST gap fill recovered every missed trade, and a re-run wrote nothing new (live runs 2026-11-04, proof .../SP-056.md).
- One-minute bars survive a hard kill and a forced replay with no bars lost (measured 2026-11-04, proof .../SP-060.md).
- Bars agree with the exchange's own candles. The differences are explained by the exchange's bucketing rule or by the range edge, with none unexplained (measured 2026-11-04, proof .../SP-061.md and SP-080.md).
- Compaction fixes the small-file problem on silver while the stream keeps writing, and the row count does not change (measured 2026-11-05, proof .../SP-062.md).
- Re-runs and multi-day backfills give identical partitions (proof .../SP-065.md).
- The analyst halts at its approval gate, resumes from its stored state after its container is killed, and writes from inside are refused (proof .../SP-084.md).
- The analyst is scored before it is trusted, against rules and alert-text-only baselines on seeded incidents (proof .../SP-067.md).

## Stack (README "Tech stack")
- Coinbase Exchange WebSocket and REST, Apache Kafka (KRaft, single node), Apache Spark in Docker, Delta Lake, Postgres, Apache Airflow with DockerOperator, Python with psycopg, Mistral Large via NVIDIA API behind an allowlist proxy, GitHub Actions CI.

## Honest limits
- Learning project. Single-node Kafka, one machine, no cloud. AWS (L5) is planned, not built.
- The analyst's full-evidence score covers the incidents recorded with the model, not every seeded incident (SP-067). The model is Mistral Large through NVIDIA's API, not Claude.
- Deliberately not used: MSK, Kinesis and Glue, because they bill hourly for little learning gain (README).
