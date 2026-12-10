---
slug: ride-lab
kind: project
sources:
  - owner-notes:ride-lab-readme
  - owner-notes:ride-lab-results
  - owner-notes:ride-lab-evidence-s05-60
  - owner-notes:ride-lab-evidence-s05-63
  - owner-notes:ride-lab-evidence-s07-18
  - owner-notes:ride-lab-evidence-s06-25
---

# ride_lab (Uber-inspired ride-hailing data platform; repo name uber_data_model)

## What it is
- A personal learning project. All riders, drivers, trips, payments and zones are synthetic. It is an independent educational design, not a reproduction of Uber's internal systems (README).
- Status on 2026-11-08: local platform complete; AWS archive verified (README).
- Repo visibility: private. No GitHub link is published. The case study is on this site only.
- Not employer work.

## What it does
- A ride simulator whose every committed action flows through a transactional outbox and Kafka into a dimensional warehouse in PostgreSQL, a live Metabase dashboard, a Parquet archive, and optionally Amazon S3 with Athena (README).
- One API command writes the state change, a command receipt and an outbox row in a single PostgreSQL transaction. A relay publishes outbox rows to a Kafka topic keyed by request id. A Python projector validates, dedupes, holds out-of-order versions as pending and applies facts. It commits the database transaction first and then the Kafka offset (README).
- Guarantees stated in the README: at-least-once transport with idempotent effects (duplicates are no-ops), late and out-of-order events stay pending and are never dropped, conflicting events are quarantined and block that request, money is integer USD cents. Exactly-once is never claimed.
- Data model: fact tables for ride requests and trips (accumulating snapshots) and for payment attempts and ride events (transactions), with dimensions for date, zone, rider (Type 1) and driver (Type 2, resolved as of assignment time) (README). A star-schema diagram is generated from the live PostgreSQL catalog.
- Every result is checked against a hand-typed golden oracle. The golden scenario is a small fixed set of ride events, and pickup waits and fares are compared with hand-derived values (README; docs/results.md).
- A Metabase dashboard with demand, money and pipeline-health tabs reads read-only mart views (README).
- The archive is Parquet with a SHA-256 manifest. It can be rebuilt into a fresh schema and compared with live (README).
- Not used on purpose: Spark, Flink, Airflow, dbt and Debezium. At the event rate one machine produces, they add services without solving a measured problem (README).

## What the runs showed (README "Results"; detail in docs/results.md)
- Headline number: the golden run against the hand-typed oracle passes 69 checks with none failing or pending, live and from empty volumes (verify run 2026-11-07, proof uber_data_model/docs/results.md section 1).
- A sustained load run and a short burst both stayed inside the freshness target with no events lost (proof evidence/sprint-05/60-baseline-30min-rps2_5-workers8.txt and 63-burst-60s-rps10-after-multi-request-ticks.txt).
- Replay from reversed raw events and from Parquet gives no differences in any fact table (proof docs/results.md section 2).
- The Athena copy of the S3 archive matches PostgreSQL on every archived event, with least-privilege denials holding (proof docs/results.md section 6, evidence/sprint-06/25-compare-athena-vs-postgres.txt).
- Unplanned failures (Postgres recreated, Docker VM out of memory, Kafka log tail lost) were recovered, and verify passed after each (proof docs/results.md section 3).
- The full test gate passed (ci/verify.ps1 run 2026-11-08, proof evidence/sprint-07/18-full-verify.txt).

## Stack (README)
- Python, FastAPI, PostgreSQL, Apache Kafka (KRaft), PyArrow, Metabase, Docker Compose. Optional: Amazon S3 and Athena. Versions and digests are in STACK.md.

## Honest limits
- One Kafka broker with no replication, local disk, a small Docker VM, synthetic data. A recoverable lab, not a highly available system (README).
- Athena parity is at id and count level (event id, request id, version, type, counts, NULLs). Other column values are covered by the uploaded file's SHA-256 matching the archive's (docs/results.md section 6).
