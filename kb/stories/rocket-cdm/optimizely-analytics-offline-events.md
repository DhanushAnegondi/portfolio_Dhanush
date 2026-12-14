---
slug: rocket-cdm-optimizely-offline-events
kind: project
role: rocket-cdm
title: Optimizely analytics and offline events into the warehouse
tags: [optimizely, experimentation, a/b testing, python, api integration, snowflake, etl, attribution, offline events, power bi, ual, marketing analytics, rest api, event data]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
---
# Optimizely analytics and offline events into the warehouse

## Summary
Experiment decisions had to link to sessions and to downstream business events, so tests could be judged on revenue and not just clicks. He loaded Optimizely decisions into the Snowflake warehouse, enriched them by API, and pushed offline events back to Optimizely. He owned a component of this work.

## How it worked
- Engineering stores decisions in the `ORA_ANALYTICS.EVENTS` schema. An ETL loads them into `TABLES.OPTIMIZELY_DECISIONS`. Optimizely exports carry IDs only, so metadata is pulled from the Optimizely API and joined back.
- He wrote `data_prep.py` (`build_optimizely_events_dataset`), which loops visitor-level events, builds the snapshot and appends the visitor payload into an enriched dictionary.
- He pushed offline events by API: marketing inquiries, revenue, Pre-Approval Letters and application starts.
- He updated the UAL integration for the new tables and views. Phase 1 reported in the Optimizely UI. Phase 2 reported in Power BI with experiment-level metrics.
- He also integrated Optimizely, Google Analytics and affiliate platform REST APIs and events into the warehouse pipelines.
- Rerun design: a date is rerun by delete then insert on the date, so a rerun cannot double rows. The offline-event push is an API call, so a rerun that includes it resends the events. Optimizely's Event API keeps one of any events that share the same entity id, UUID and timestamp, so a rerun resends only the date being fixed, with the source event's own timestamp.
- Partner and Optimizely credentials sit in Secrets Manager and are read through boto3.
- Stack: Python, Optimizely API, ETL, Snowflake, UAL.

## Result
- Experiment-level revenue attribution.
- REST and event integrations processing millions of events per day for experimentation, marketing attribution and customer behavior reporting.

## Details
- Why a metadata pull by API? -> Optimizely exports only carry IDs, so metadata had to be pulled by API and joined back.
- What did UAL have to do with it? -> UAL is the semantic layer over the warehouse and is not his. He updated the integration so the new tables and views appeared in it.
- Can a rerun double the offline events? -> A rerun that resends the same entity id, UUID and timestamp is stored once by Optimizely's Event API. A rerun that changes the timestamp is a different event.
- Does a revert undo pushed events? -> No. Offline events already pushed to Optimizely stay there.
