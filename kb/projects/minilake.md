---
slug: minilake
kind: project
sources:
  - owner-notes:minilake-readme
  - owner-notes:minilake-state
---

# minilake (Parquet table format with an Iceberg mirror)

## What it is
- A personal learning project, not employer work. It is item de-01 from the author's "DE Proving Ground" list: a library plus two demo scripts, no service (STATE.md, 2026-12-01).
- Repo visibility: private. No GitHub link is published. The case study is on this site only.
- A small Delta/Iceberg-style table format in one Python file. Data lives in Parquet files. State lives in a JSON commit log with one action per line (add, remove, metadata, protocol, transaction) (README).

## What it does
- Atomic commit: a version is claimed by one put-if-absent on its commit file. The local store writes a temp file and hard-links it into place, which is atomic and fails if the name exists, so readers never see a partial commit (README).
- Replay and time travel: a snapshot folds the commits up to a version into the live file map, and a read returns that version as a PyArrow table (README).
- Optimistic concurrency: a writer that loses a version reads every winning commit since its read version. Blind appends never conflict. Removing a file a winner also removed, reusing a winner's transaction id, or committing after a winner changed metadata or protocol raises a conflict straight away. Anything else retries at the next version (README).
- Commit timestamps strictly increase per table even when a writer's clock is behind. A binary search over them gives time travel by timestamp (README).
- Checkpoints: every few commits the committer writes a Parquet checkpoint and updates a pointer file. A snapshot loads the checkpoint and replays only the commits after it. If the pointer or file is missing it replays from the start. A checkpoint failure only warns (README).
- S3 store: a key is claimed with one conditional PUT. A put reported as lost may have landed because the SDK retried it, so each commit carries a commit id and a losing writer looks for its own id in the log. Its own commit is returned, never written twice and never reported as a conflict (README).
- Iceberg mirror: a sync diffs minilake's live files against the source files already in an Iceberg table and applies the difference in one MERGE. That gives one Iceberg snapshot per sync, none when nothing changed, and a rerun after a crash has nothing to undo (README).
- Docker stack: a RustFS S3 endpoint, an Iceberg REST catalog and Spark, with pinned images. An ADR records why each was chosen (README).
- Headline number: the concurrency test races 16 writers for the same commit key (STATE.md). A mutation that replaces the atomic claim with check-then-put makes that test fail with several winners for one key (STATE.md, "Tests"). SeaweedFS let several of the racing writers win one key, so it was rejected as the S3 stand-in and RustFS was used.
- Tests were written first: the lost-acknowledgement test, the S3 store tests, the sync plan and the Spark sync were seen failing before the code (STATE.md, "Tests"). Full run 2026-12-01 passed on the host, in Docker and for the lakehouse sync.
- Checkpoints make snapshot reads faster on a long log. The README records a local-disk benchmark that shows it (README, "Run").

## Stack (README)
- Python with uv, PyArrow, Parquet, a JSON commit log, RustFS (S3-compatible), Apache Iceberg REST catalog, Apache Spark, Docker Compose, pytest.

## Honest limits (README, "Limits")
- Time travel to a version older than the newest checkpoint replays from the start.
- No schema evolution, stats pruning or vacuum. A data file whose commit conflicts stays orphaned.
- No fsync on the local store, so a power loss can drop a commit.
- S3 is tested against RustFS in Docker, never against Amazon S3.
- One sync job per Iceberg target. Two at once compute the same diff, and whether Iceberg rejects the second MERGE is unverified. The mirror refuses a schema change.
- Terraform and AWS deployment are a separate project. A reader older than the commit id fails on new logs.
- Built with the author's agent-brain harness (README). A learning build on test-sized data, not run in production (STATE.md).
