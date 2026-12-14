---
slug: rocket-cdm-events-api-streaming-pipeline
kind: story
role: rocket-cdm
title: Events API streaming pipeline: schema validation, S3 reject backup and dedupe
tags: [streaming, aws, api gateway, kinesis, firehose, lambda, eventbridge pipes, snowflake, s3, idempotency, deduplication, json schema, schema contract, event ingestion, failure handling, replay, cloudwatch, alerting]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-005.md
---
# Events API streaming pipeline: schema validation, S3 reject backup and dedupe

## Summary
He built the validation and failure path of a browser-event pipeline that replaced a brittle `Analytical-Service`. His mistake was a failure path nobody watched. A Web Engineering schema change broke validation for about three hours, rejected click and form events sat safe in S3, nothing paged, and a person noticed the counts were short. He traced it from the reject reasons to the affected types, then added a metric on the failure-path write rate and an alarm for unregistered schemas, so the next break pages.

## How it worked
- Browser events come through Web Engineering's `shared-bff` to one API Gateway endpoint. A request validator checks only the envelope fields (`eventType`, `version`, `idempotenceID`, `schema`, `data`). The gateway puts the body on an intake Kinesis stream, keyed by `idempotenceID`.
- An EventBridge pipe runs his Lambda validator as its enrichment step. The Lambda checks `data` against a JSON Schema from an S3 registry, so a new event type is a registration, not a deploy. It compares the `schema` value with the registry path, so a producer cannot pick its own contract.
- A rejected event goes to S3 under `eventType/date/hour/idempotenceID` with its reason, and is never retried blindly. A schema failure fails the same way next time.
- Valid events go to a second Kinesis stream keyed by `eventType`, then Firehose's Snowflake destination (Snowpipe Streaming). He chose Kinesis over SQS because Firehose reads Kinesis. No write order is promised, so funnel order is rebuilt from the event timestamp.
- His dedupe SQL job runs hourly on a watermark with an overlap. It ranks per `idempotenceID` by load timestamp, and inserts only ids absent from the target through a MERGE. He argued for dedupe in Snowflake over dedupe at Firehose, because Firehose has no key-based dedupe.
- Ownership: the validator, the S3 backup, the dedupe SQL and the alerting are his. The gateway, pipe and Firehose setup are shared. The emitters and `shared-bff` are Web Engineering's.
- The contract: registered schemas close `data` with `additionalProperties: false`. Any `data` change needs a version bump and a schema re-registration before the deploy.
- Replay: re-validate the S3 failure objects against the schema registered at replay time and put the passing ones back on the intake stream. The dedupe makes it idempotent.
- Rollout in three phases: SEO site events, lead form events, then decommission of `Analytical-Service`.

## Result
- Missing types were short in raw and deduplicated tables for the window, never inflated. The S3 copy was the only copy, and the window was replayed after the schema was registered. He told Marketing which window restated.
- Sub-2-minute delivery means arrival in the raw table in normal conditions. About 2 minutes is the measured end-to-end figure. The deduplicated table trails by the hourly job.
- The 5+ TB per day figure is the events platform as a whole across all event streams. The click and form stream he validated is about 2 to 20 GB a day.
- Sub-10-second latency is how fast a dashboard answers, a different clock from delivery to raw.

## Details
- Your S3 reject write is denied for an hour; what happens to the good records? -> The Lambda raises, the pipe retries the whole batch and the good records wait, since enrichment has no partial-batch handling. Past the retry attempts or record age set on the pipe, the batch goes to the pipe's dead-letter queue. The stream's retention is the outer limit for replay.
- What if one event type gets very hot? -> A shard takes about 1 MB a second or 1,000 records a second of writes, and a hot type can crowd other types on its shard. The fix is a suffix on the key or more shards, sized by observed peak.
- Why `eventType` as the key and not `VisitorID`? -> Consumers and replays are per type, and the average volume stayed under a shard's limit. No key gives funnel order across retries and replays.
- Why write rejects to S3 and not retry? -> A schema failure is deterministic, so a retry fails the same way and blocks the shard. If the S3 write itself fails, the Lambda raises so the event is not lost.
- What would you change? -> Alert on the failure path at launch and run a contract check before Web Engineering deploys.
