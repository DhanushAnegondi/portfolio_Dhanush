---
slug: rocket-cdm-ga-bigquery-gcp-ingestion
kind: project
role: rocket-cdm
title: Google Analytics and BigQuery ingestion into Snowflake (GCP work)
tags: [gcp, google cloud, bigquery, cloud storage, gcs, google analytics, ga4, google tag manager, gtm, google search console, python, snowflake, ingestion, session data, idempotent load, marketing analytics, sql]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stack.md
---
# Google Analytics and BigQuery ingestion into Snowflake (GCP work)

## Summary
Marketing and session-level reporting needed Google Analytics event data and external data in the warehouse. He wrote Python scripts that move BigQuery data into Snowflake, and mapped the GA fields into staging and final tables. This is his GCP work at Rocket. It sits beside his AWS work and fed the pre-aggregated reporting views used by Power BI.

## How it worked
- GTM triggers decide when GA events fire, and under or over-firing changes downstream counts. GA events land in BigQuery as the GA4 export.
- A Python extract pulls a rolling 3-day window, matching the days GA4 late events can still land. It loads by delete-and-insert per date, so a rerun is idempotent.
- External data came through a Cloud Storage landing layer. He used BigQuery SQL to pull RocketMortgage data from external companies and load it into Snowflake.
- Snowflake staging and final tables feed the pre-aggregated reporting views.
- Tracked fields include event name, event ID, timestamps, page details, session ID, scroll depth, visitor ID, marketing click ID, inquiry ID and source ID.
- GCP services in his record: BigQuery (pulled GA and external RocketMortgage data into Snowflake), Cloud Storage (GCP landing layer for external data), Google Analytics and Google Tag Manager. Google Search Console is on his marketing platform list in the stack record. The record gives no further detail on it.
- Credentials: BigQuery and Snowflake credentials for the extract script. UAL sits over the warehouse and is not his, and the GA datasets read his views directly with no UAL in between.
- Ownership: end to end for the extract and views. The project ran from Nov 2024 to Jan 2025 in the record's build-period column.

## Result
- Session-level GA and external data available in the warehouse.
- It fed the pre-aggregated reporting views behind the Power BI datasets.
- The record gives no volume figure for this ingestion.

## Details
- Why a rolling 3-day window? -> GA4 late events can still land in the export for that many days, so the extract re-pulls them.
- Why delete-and-insert per date? -> A rerun leaves one row per session and date, which matters because the views count rows.
- What did GTM have to do with data quality? -> Firing rules shape source quality. Under or over-firing changes downstream counts.
- How do you rerun it? -> Rerun the extract for the dates and reload staging. The views recompute on every read, so they follow at the next refresh.
- What first response for a wrong GA number? -> A layer walk from Power BI back through the views, final tables, staging and the BigQuery extract.
