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
- Status on 2026-11-08: sprints 00 to 07 closed; local platform complete; AWS archive verified (README).
- Repo visibility: private. No GitHub link is published. Case study is on this site only.
- Not employer work.

## What it does
- A ride simulator whose every committed action flows through a transactional outbox and Kafka into a dimensional warehouse in PostgreSQL, a live Metabase dashboard, a Parquet archive, and optionally Amazon S3 with Athena (README).
- One API command writes the state change, a command receipt and an outbox row in a single PostgreSQL transaction. A relay publishes outbox rows to the Kafka topic `ride.events.v1` (3 partitions, key `request_id`, `acks=all`). A Python projector validates, dedupes, holds out-of-order versions as pending and applies facts. It commits the database transaction first and then the Kafka offset (README).
- Guarantees stated in the README: at-least-once transport with idempotent effects (duplicates are no-ops by `event_id` plus payload hash), late and out-of-order events stay pending and are never dropped, conflicting events are quarantined and block that request, money is integer USD cents. Exactly-once is never claimed.
- Data model: four fact tables (ride request and trip as accumulating snapshots, payment attempt and ride event as transactions), and dimensions for date, zone, rider (Type 1) and driver (Type 2, resolved as of assignment time) (README).
- Every result is checked against a hand-typed golden oracle (README).
- Not used on purpose: Spark, Flink, Airflow, dbt and Debezium. At about 10 events per second on one machine they add services without solving a measured problem, and STACK.md states when to revisit that (README).

## Measured results (README "Results"; detail in docs/results.md)
- Golden run against the hand-typed oracle: 69 pass, 0 fail, 0 pending, live and from empty volumes (verify run 2026-11-07T15:52Z, proof uber_data_model/docs/results.md section 1 and evidence/sprint-05/29-verify-golden-stage5.txt).
- API command to fact, 30 min at 10.8 events/s: p50 0.47 s, p95 1.39 s, 19,464 events, 0 lost (target p95 <= 5 s; run finished 2026-11-07T21:38:54Z, proof evidence/sprint-05/60-baseline-30min-rps2_5-workers8.txt).
- Burst, 60 s at 21 events/s: p95 1.26 s, 0 lost (run finished 2026-11-07T21:42:38Z, proof evidence/sprint-05/63-burst-60s-rps10-after-multi-request-ticks.txt).
- Replay from reversed raw events and from Parquet: 0 differences in all 4 facts (proof docs/results.md section 2, evidence/sprint-03/03-replay-raw-reversed.txt, evidence/sprint-05/03-replay-from-archive.txt).
- Athena over the S3 archive against PostgreSQL: 25 / 25 events identical, 0 NULLs, 4 least-privilege denials hold (proof docs/results.md section 6, evidence/sprint-06/25-compare-athena-vs-postgres.txt).
- Unplanned failures (Postgres recreated, Docker VM out of memory, Kafka log tail lost): recovered; verify passes after each (proof docs/results.md section 3).
- Full test gate: 417 passed (docs 7, unit and contract 239, integration, sql and dq 169, e2e 2) (ci/verify.ps1 run 2026-11-08T16:36:45Z, exit 0, proof evidence/sprint-07/18-full-verify.txt).

## Stack (README)
- Python 3.12, FastAPI, PostgreSQL 18, Apache Kafka 4.4 (KRaft), PyArrow, Metabase, Docker Compose. Optional: Amazon S3 and Athena. Versions and digests are in STACK.md.

## Honest limits
- One Kafka broker, replication factor 1, local disk, a 4.8 GiB Docker VM, synthetic data. A recoverable lab, not a highly available system (README).
- Athena parity is at id and count level (event id, request id, version, type, counts, NULLs). Other column values are covered by the uploaded file's SHA-256 matching the archive's (docs/results.md section 6).
