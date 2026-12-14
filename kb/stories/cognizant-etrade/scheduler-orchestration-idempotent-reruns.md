---
slug: cognizant-etrade-scheduler-orchestration-idempotent-reruns
kind: project
role: cognizant-etrade
title: Scheduler orchestration and idempotent reruns for the order reporting chain
tags: [cognizant, etrade, orchestration, scheduler, cron, python, s3, dependencies, retries, sla, alerts, idempotent, rerun, file arrival, config-driven, batch pipeline, on-call]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/projects.md
---
# Scheduler orchestration and idempotent reruns for the order reporting chain

## Summary
At Cognizant, on the E*Trade order and account reporting, stages started on time delays that could fire before the extract landed, and failed stages needed resubmission without hand-editing and without corrupting data already written for the batch. He wired the dependency chain on the enterprise scheduler with Linux cron and Python control scripts, and made each stage idempotent.

## How it worked
- The chain runs in this order: Oracle extract (after the Oracle nightly batch closes), Kafka staging sweep, staging validation (waits on S3 file presence), SQL reconciliation (waits on both staging paths), Python validation, publish gate, Power BI refresh.
- Each stage ran on the previous stage's success signal.
- He added retry on transient Oracle connection and S3 write failures in the control scripts, resubmitting through the scheduler without manual intervention.
- He added a file-arrival check that polled S3 for the extract before triggering staging, replacing fragile time-delay scheduling.
- He configured SLA windows with breach alerts to the on-call engineer, so reconciliation started inside the window needed for the Power BI refresh.
- Idempotency per stage: the extract is parameterized by window, SQL reconciliation is DELETE then INSERT on the curated partition, and validation is read-only.
- Job definitions were config-driven: dependencies, SLA window, retry policy, file-arrival gate and an idempotent-rerun flag, so a new job was a configuration change.
- Stack: enterprise scheduler, Linux cron, Python, S3.

## Result
- Failed batches rerun through the scheduler with the same output.

## Details
- What replaced the time-delay scheduling? -> A file-arrival check that polled S3 for the extract before triggering staging.
- What made reruns safe? -> Each stage is idempotent. The extract is parameterized by window, reconciliation is DELETE then INSERT on the curated partition, and validation only reads.
- How did new jobs get added? -> Config-driven job definitions kept a new job a configuration change.
