---
slug: projects-real-time-fraud-detection
kind: project
role: projects
title: Real-time fraud detection with Spark, Kafka and Cassandra (academic project)
tags: [fraud detection, real-time, streaming, spark, spark streaming, kafka, cassandra, airflow, machine learning, scoring, transactions, academic project, nosql, model refresh]
sources:
  - drive:Experience_KB_foundation/portfolio-projects/projects.md
  - drive:Experience_KB_foundation/portfolio-projects/bullets.md
---
# Real-time fraud detection with Spark, Kafka and Cassandra (academic project)

## Summary
The real-time fraud detection pipeline is an academic project, not job work. The problem was to score card transactions as they arrive and flag likely fraud. He built it on Spark, Kafka and Cassandra, with Airflow for scheduled model refresh and housekeeping.

## How it worked
- Flow: transactions into Kafka, Spark streaming scoring, then Cassandra for serving and history. Airflow schedules batch retraining and maintenance.
- He built the Kafka topics for the transaction stream and the Spark job that scores each transaction.
- He built the Cassandra tables for scored results and lookups. Cassandra gave fast writes keyed by account for serving, and Spark handled the stateful scoring.
- He built Airflow DAGs for model refresh and housekeeping.
- Stack: Spark, Kafka, Cassandra, Airflow.

## Result
- The record states 1M+ transactions per day and 98% accuracy.
- The record gives no dataset, no definition of the accuracy measure and no proof file, so treat both as stated figures from an academic project.

## Details
- Why Cassandra? -> It gave fast writes keyed by account for serving scored results.
- What did Spark do? -> It handled the stateful scoring of each transaction.
- What did Airflow do? -> It scheduled model refresh and housekeeping.
