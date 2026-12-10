---
slug: minilake
title: minilake
summary: A small Parquet table format in Python with atomic log commits, optimistic concurrency, checkpoints and an Iceberg mirror.
kind: Personal learning project
repo: none
highlights:
  - "A JSON commit log tracks Parquet files. A commit is claimed with one put-if-absent, so readers never see a partial commit."
  - "A writer that loses a race reads the winning commits and retries or raises a conflict. Checkpoints let a snapshot replay only the log after the last one."
  - "An Iceberg mirror applies the difference between a minilake version and an Iceberg table in a single MERGE."
stack:
  - Python
  - PyArrow
  - Parquet
  - Apache Iceberg
  - Apache Spark
  - Docker Compose
derived_from: kb/projects/minilake.md
diagrams: []
---

# minilake

A personal learning project, not employer work. The repo is private, so the proof below is quoted from it. It is a library plus two demo scripts, not a service.

## Problem

A small Delta/Iceberg-style table format, built to see how the idea works and tested where it breaks: writers that race for the same version, and an object store whose retried write may already have landed.

## What I built

Data lives in Parquet files, written with PyArrow. State lives in a JSON commit log with one action per line: add, remove, metadata, protocol and transaction.

- A commit claims its version with one put-if-absent. Locally the writer links a temp file into place, which is atomic and fails if the name exists. On S3 it is one conditional PUT.
- A writer that loses a version reads every winning commit since its read version. Blind appends never conflict. Removing a file a winner also removed, or reusing a winner's transaction id, raises a conflict at once. Anything else retries at the next version.
- Commit timestamps strictly increase even when a writer's clock is behind, so a binary search gives time travel by timestamp as well as by version.
- Checkpoints: the committer writes a Parquet checkpoint every few commits, and a snapshot loads it and replays only the commits after it.
- A put that S3 reports as lost may have landed, because the SDK retried it. Each commit carries a commit id, and a losing writer looks for its own id in the log before it concludes it lost.
- An Iceberg mirror diffs minilake's live files against the files already in an Iceberg table and applies the difference in one MERGE. A rerun after a crash has nothing to undo.

I wrote the lost-acknowledgement test, the S3 store tests, the sync plan and the Spark sync test first and watched each fail before the code existed.

## Architecture

The flow, left to right: a writer prepares Parquet data files, claims the next version in the commit log, and optionally writes a checkpoint. A reader loads the latest checkpoint and replays the log after it. The Iceberg mirror reads the live file set of a version and merges the difference into an Iceberg table over the same S3-compatible store. The repo has no diagram image, so none is shown here.

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| Only one writer wins a commit | A concurrency test races 16 writers for the same commit key, and a mutation that replaces the atomic claim with check-then-put makes it fail | `STATE.md` |

The full test run on 2026-12-01 passed on the host, in Docker and for the Iceberg sync. The README also records a local benchmark showing that a checkpoint speeds up snapshot reads on a long log.

## Stack

Python with uv, PyArrow, Parquet, a JSON commit log, RustFS as the S3-compatible store, an Apache Iceberg REST catalog, Apache Spark, Docker Compose, pytest. Images are pinned, and an architecture decision record explains each choice.

## Honest limits

- Time travel to a version older than the newest checkpoint replays the log from the start.
- No schema evolution, stats pruning or vacuum. A data file whose commit conflicts stays orphaned.
- No fsync on the local store, so a power loss can drop a commit.
- S3 is tested against RustFS in Docker, never against Amazon S3. I rejected SeaweedFS as the stand-in because it let several racing writers win the same key.
- One sync job per Iceberg target. Two at once compute the same diff, and whether Iceberg rejects the second MERGE is unverified. The mirror refuses a schema change.
- Test-sized data only. It is a learning build, not run in production.
