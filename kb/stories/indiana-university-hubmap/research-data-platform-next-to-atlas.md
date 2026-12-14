---
slug: indiana-university-hubmap-research-data-platform-breadth
kind: story
role: indiana-university-hubmap
title: Research data platform work next to the atlas
tags: [indiana university, spark, sql, postgresql, airflow, docker, git, ci/cd, aws s3, boto3, genomics, proteomics, breadth, tools, batch processing, dimensional modeling, research computing]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-007.md
---
# Research data platform work next to the atlas

## Summary
Next to the HuBMAP atlas work at Indiana University, he worked on the research-data platform of the same research-computing group. The data was genomic sequencing and proteomics data from instrument and facility uploads, for reporting and self-service analytics users. He worked on Spark and SQL workloads, dimensional schemas in PostgreSQL, Airflow orchestration, Docker images with Git-based CI/CD, and AWS S3 with boto3. It is a separate flow from the HuBMAP reference-data path, and he presents it as breadth, not as a deep story.

## How it worked
- Spark and SQL workloads ran batch transformations that fed curated analytical layers.
- Schemas in PostgreSQL followed dimensional-modeling practice so reporting queries read a small slice of a table instead of scanning all of it. Examples are a `genomic_samples` table with a processing-status lifecycle and a `variant_annotations` table partitioned by chromosome.
- Airflow handled dependencies between tasks, backfills for missed intervals, retries for transient failures and SLA monitoring for late runs. Failures reached Slack and quality reports went out by email.
- Tools were packaged as Docker images so the same environment ran everywhere, and pipeline code lived in Git behind a CI/CD flow.
- Uploads landed in S3 with lifecycle rules moving older data to Glacier, and Python scripts using boto3 started the processing.
- On the atlas path, the Airflow ingest workflows belonged to the consortium platform team and his work started when a finished workflow left its completion marker. Airflow was part of his own work on the research platform.
- He does not tell this as an incident or a decision story. For depth he moves to the atlas work.

## Result
- Breadth across a named set of tools. The figures recorded for this platform work are 99.5% pipeline uptime, 2+ TB per week of genomic data and 500 GB per day of proteomics data (data volume, in the batch workloads), a 40% reduction in batch execution time, 50,000+ records on the PostgreSQL schemas (a record count), and 35% fewer environment-related failures.
- For reporting and self-service analytics users, reporting queries read a small slice of a table.

## Details
- What did he do on the research platform? -> He worked on Spark and SQL workloads, dimensional schemas in PostgreSQL, Airflow orchestration with backfills, retries and SLA monitoring, Docker images and Git-based CI/CD, and AWS S3 with boto3.
- Is this the same as the atlas work? -> No. The atlas path is reference-data normalization, validation and serving, and the Airflow workflows ahead of it were the platform team's.
- Who used the research platform? -> Reporting and self-service analytics users.
- Why dimensional schemas? -> So reporting queries read a small slice instead of scanning whole tables.
- Why Docker? -> So the same image ran everywhere and the environment did not differ between machines.
- What did Airflow add? -> Dependencies between tasks, backfills for missed intervals, retries for transient failures and SLA monitoring for late runs.
