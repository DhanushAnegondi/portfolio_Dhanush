---
slug: current-role-streaming-consumer-outage-replay
kind: story
role: current-role
title: Streaming consumer outage and replay on a claim-activity stream
tags: [streaming, structured streaming, kafka, msk, spark, databricks, delta lake, idempotency, exactly-once, deduplication, replay, checkpoint, secrets rotation, observability, incident, claims]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-007.md
---
# Streaming consumer outage and replay on a claim-activity stream

## Summary
Claims operations wanted new claims within the hour, but claim activity reached the lakehouse only with the next batch, and the old consumer appended without idempotency, so it double-counted after every restart. He built the replacement: a Structured Streaming consumer reading MSK into append-only bronze, an hourly silver router, lag alarms and a replay DAG. On 14 April 2026 a SCRAM secret rotation stalled it for 38 minutes. He restarted it on the new secret and proved nothing was skipped.

## How it worked
- The stream is 420,000 events a day: 5 a second on average, 40 at the business-hours peak and 400 in a catastrophe surge. The MSK topic has 12 partitions keyed by claim number, replication factor 3 and 7-day retention. Platform Engineering owns the cluster.
- He co-designed the `claim_activity.v1` contract and wrote the Lambda validation and contract tests. A reject returns HTTP 400 and an S3 dead letter.
- The consumer uses a 60-second trigger, `failOnDataLoss=true` and its own checkpoint. Each micro-batch goes through `foreachBatch`, which parses with `from_json` and stamps `OK`, `CORRUPT` or `UNKNOWN_TYPE`, so bad rows are kept.
- Idempotent writes: Delta skips a replayed micro-batch through `txnAppId` plus `txnVersion`. Bronze is append-only with duplicates kept. The hourly `availableNow` silver router collapses to one row per history id and runs an insert-if-absent MERGE, so a replay adds nothing. Same id with a different payload hash goes to quarantine.
- Alarms: lag above 5,000 for 10 minutes, stalled 5 minutes, slow batch p90 above 50 seconds, Lambda errors above 1%, dead letters above 50 an hour. A canary producer was added after the April outage.
- The outage: the rotation moved consumers to a new secret and his consumer read its secret once at start, so it kept the old password. The stalled-stream alarm fired and the driver log showed authentication failures. He wrote the hypothesis, restarted on the new secret and the checkpoint resumed.
- Proof of no loss: committed offsets in `ops.stream_progress` sat at or above the topic's earliest offset in all 12 partitions, and the restarted checkpoint's first batch began at the next offset in each.
- Prevention: the secret name resolves from SSM at start, a rotation-order runbook, and the canary.
- Rejected: `withWatermark` plus `dropDuplicates`, because state grows with the window and offline devices replay days later.

## Result
- Bronze p95 is under 3 minutes from `event_ts`, bronze only. Offline adjuster replays land in the tail.
- The rotation outage was 38 minutes with no new activity in bronze. About 21,000 events drained in one micro-batch and none were lost.
- Claims operations saw at worst one hourly router run without those events, and the next run carried them.
- The new consumer replaced the old one on 2025-12-04 as a standard change, with sign-off from claims operations.

## Details
- How do you avoid duplicates after a replay? -> Three guards. Delta skips a replayed micro-batch through the app id and batch id. The router's event-id and history-id collapse plus the insert-if-absent MERGE remove producer re-sends and the cutover overlap. Same id with a different payload is quarantined.
- Why not watermark dedup? -> An adjuster device can replay days later, past any window, and watermark state grows with the window. A MERGE on ids is bounded and correct.
- Two event ids, one transaction id? -> `dropDuplicates` on event id passes both, so the router keeps one row per history id before the MERGE. An insert-only MERGE would insert both unmatched rows.
- Did claims operations see new claims within the hour? -> At silver, yes: bronze in minutes, then a skeletal row in the current claims table from the hourly router, a little over the hour at worst. Gold and Tableau stay hourly or daily.
- How did you prove nothing was lost? -> Committed offsets in `ops.stream_progress` before the outage against the topic's earliest and end offsets per partition, and the restarted checkpoint's first batch starting at committed plus one in each of the 12 partitions.
