---
slug: indiana-university-hubmap-research-platform-spark-airflow-ci-cd
kind: project
role: indiana-university-hubmap
title: Research data platform: Spark, SQL, Airflow, Docker and CI/CD on genomics and proteomics data
tags: [indiana university, spark, pyspark, sql, postgresql, airflow, docker, git, ci/cd, aws s3, glacier, transfer family, sftp, boto3, genomics, proteomics, kafka, nextflow, data quality, batch performance, uptime, research computing]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/projects.md
---
# Research data platform: Spark, SQL, Airflow, Docker and CI/CD on genomics and proteomics data

## Summary
At Indiana University he also worked on the research-data platform of the same research-computing group, separate from the HuBMAP path. It handled multi-terabyte datasets: sequencing output (Illumina NovaSeq 6000, Oxford Nanopore MinION, 30x human genomes of about 100 GB per sample) and LC-MS/MS proteomics output (Thermo Fisher Orbitrap and Waters SYNAPT G2-Si, mzML and MGF). It needed a dependable analytical layer for reporting and self-service analytics.

## How it worked
- Instrument and facility uploads arrived over AWS Transfer Family SFTP into S3, with lifecycle rules to Glacier. boto3 scripts triggered processing when an upload landed.
- Spark pipelines and SQL transformations built curated analytical layers and dimensional schemas in PostgreSQL. Airflow ran them with backfills, retries and SLA monitoring.
- He designed relational and analytical schemas to dimensional-modeling practice, for example a `genomic_samples` tracking table with a processing-status lifecycle and a `variant_annotations` table partitioned by chromosome.
- Data quality and observability covered MD5 checksum integrity, Phred score quality checks, contamination screening, completeness, format validity and processing latency, with Slack failure alerts, email quality reports and a status dashboard for sample processing and queue depths.
- He containerized the processing tools with Docker and put pipelines under Git-based CI/CD.
- Partitioning, join order and resource sizing were the levers for the batch reduction. Containerizing removed environment drift between machines, which was the source of the failures the 35% figure measures.
- He also worked with the genomic processing flow (FASTQ, quality control, BWA-MEM alignment to hg38, GATK variant calling, VEP annotation, analysis-ready VCF), Nextflow with Airflow orchestration, a Flask and Lambda sequencing-submit API and a Kafka event bus.
- Stack: Spark, SQL, PostgreSQL, Airflow, Docker, Git, AWS S3, Transfer Family, Glacier, boto3, Python, Nextflow, Flask, Lambda, Kafka.

## Result
- 99.5% pipeline uptime.
- 2+ TB per week of genomic data and 500 GB per day of proteomics data processed (data volume, in the batch workloads).
- 40% reduction in batch execution time.
- Referential integrity and data accuracy across 50,000+ records (the PostgreSQL schemas, a record count, not a request count).
- 35% fewer environment-related failures.
- API acknowledgment under one second at 1M+ requests per day. That is the sequencing-submit API's request figure, not samples or records.

## Details
- What drove the 40% batch reduction? -> Partitioning, join optimization and resource tuning on the Spark and SQL workloads.
- Why did Docker cut failures? -> It removed environment drift between machines, which caused the failures the 35% figure measures.
- Is the 1M+ requests per day a sample count? -> No. It is the request figure of the sequencing-submit API.
