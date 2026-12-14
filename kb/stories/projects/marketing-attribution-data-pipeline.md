---
slug: projects-marketing-attribution-pipeline
kind: project
role: projects
title: Marketing attribution data pipeline with Meltano, Snowflake and dbt Core (personal project)
tags: [marketing attribution, meltano, snowflake, dbt, dbt core, airflow, terraform, aws, elt, ingestion, google analytics, facebook ads, postgresql, data warehouse, taps and targets, personal project]
sources:
  - drive:Experience_KB_foundation/portfolio-projects/projects.md
  - drive:Experience_KB_foundation/portfolio-projects/bullets.md
---
# Marketing attribution data pipeline with Meltano, Snowflake and dbt Core (personal project)

## Summary
The Marketing Attribution Data Pipeline is an independent portfolio project from February 2024 to April 2024. It is not job work. A marketing attribution pipeline ran on manual scripts, and he rebuilt it so data from each marketing and internal source reached Snowflake the same way every day.

## How it worked
- Sources are Google Analytics, the Facebook Ads API and an internal PostgreSQL database. Meltano extracts and loads them into Snowflake, and dbt Core builds the attribution models on top.
- He replaced the manual scripts with Meltano taps and targets for the three sources and standardized delivery into Snowflake raw schemas.
- One Airflow DAG schedules the run, and Terraform provisions the AWS and Snowflake resources.
- He chose Meltano so each source is configuration, not custom code.
- He kept raw loads separate from the dbt models, so attribution logic can change without reloading data.
- Stack: AWS, Snowflake, dbt Core, Meltano, Terraform, Airflow.

## Result
- The manual scripts were replaced by one scheduled, standardized ingestion path into Snowflake.
- No volume, latency or accuracy figure is recorded for this project.

## Details
- Why Meltano? -> Each source becomes configuration, not custom code.
- Why keep raw loads apart from the dbt models? -> Attribution logic can change without reloading data.
- Which sources did it ingest? -> Google Analytics, the Facebook Ads API and an internal PostgreSQL database.
