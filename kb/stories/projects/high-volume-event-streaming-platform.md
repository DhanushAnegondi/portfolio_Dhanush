---
slug: projects-high-volume-event-streaming
kind: project
role: projects
title: High-volume event streaming platform on Kafka, Kinesis and Flink (personal project)
tags: [streaming, event streaming, kafka, kinesis, flink, terraform, docker, python, fault tolerance, replay, checkpointing, real-time, throughput, events per second, aws, infrastructure as code, personal project]
sources:
  - drive:Experience_KB_foundation/portfolio-projects/projects.md
  - drive:Experience_KB_foundation/portfolio-projects/bullets.md
---
# High-volume event streaming platform on Kafka, Kinesis and Flink (personal project)

## Summary
The High-Volume Event Streaming Platform is an independent portfolio project from November 2024 to December 2024. It is not job work. It is a generic backbone to ingest and process user and system events at high volume without losing events when a component fails. It is a different project from his streaming-platform learning build, which started in 2026.

## How it worked
- Flow: event producers, then Kafka and Kinesis streams, then Flink processing, then downstream sinks.
- He built Python producers and processors, with Flink jobs for stream processing, and Kafka and Kinesis ingestion paths.
- Docker packages the services and Terraform provisions the cloud resources, so the environment rebuilds the same way every time.
- He designed for fault tolerance first, with replayable streams and checkpointed Flink processing, so a failed component would not lose events.
- He kept the backbone generic, so new event types plug in without changes to the core.
- Stack: Kafka, Kinesis, Flink, Python, Docker, Terraform.

## Result
- 50,000+ events per second. This is a stated figure in his portfolio notes. No proof file is recorded for it.

## Details
- How does it avoid losing events when a component fails? -> It uses replayable streams and checkpointed processing.
- How do new event types get added? -> The backbone is generic, so new event types plug in without changes to the core.
- How is the environment reproduced? -> Docker images and Terraform modules rebuild it the same way every time.
- Is the 50,000+ events per second measured? -> It is a stated figure. No benchmark run is recorded.
