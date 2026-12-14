---
slug: rocket-cdm-click-offer-event-enrichment
kind: project
role: rocket-cdm
title: Click-offer event enrichment with marketing, session and inquiry identifiers
tags: [snowflake, sql, update join, data enrichment, attribution, click events, deterministic updates, data modeling, qualify, row number, event data, marketing analytics]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
---
# Click-offer event enrichment with marketing, session and inquiry identifiers

## Summary
Event-level click-offer data needed marketing, session and inquiry identifiers. He wrote the Snowflake SQL UPDATE statements that join the event tables to the session, inquiry and click tables and fill those columns. He owned a component of this work.

## How it worked
- Event, session and inquiry tables feed SQL UPDATE joins into `clicks_offer_event_detail` and `clicks_offer_presentation`.
- The UPDATEs fill `original_lead_id`, `inquiry_id`, `session_id`, `product_id`, `marketing_click_id`, `marketing_status_cd`, `marketing_sub_status_cd`, `browser`, `browser_version` and `raw_revenue_click_id`.
- Event-level data is the largest family in the warehouse. When an UPDATE join matches several rows, Snowflake picks one (`ERROR_ON_NONDETERMINISTIC_UPDATE` is FALSE by default). So the lookup side is deduplicated to one row per key with `QUALIFY ROW_NUMBER() OVER (PARTITION BY key ORDER BY updated_ts DESC, <unique row id> DESC) = 1`. The second ordering column breaks ties on equal `updated_ts`, so the winner is defined and not arbitrary.
- The session setting `ERROR_ON_NONDETERMINISTIC_UPDATE = TRUE` is set in the job as a backstop. It sees only the surviving row, so a check over the whole join before the update, where any key with more than one lookup row fails the run, is what proves one row per key.
- Each UPDATE is bounded to a date range that matches the table's clustering, which bounds the scan and supports pruning. He read partitions scanned against total in the query profile before claiming how little is rewritten.
- A rerun for the affected dates sets each column from the same join, so unchanged inputs leave the same values. A revert only affects later runs, because an UPDATE overwrites what it matched.

## Result
- Click-offer events are linked to inquiries and sessions for attribution reporting.
- The record gives no volume or timing figure.

## Details
- Why dedupe the lookup side? -> Snowflake picks one matching row when an UPDATE join matches several, so he made the pick defined and not arbitrary.
- Why both a session setting and a pre-check? -> The setting sees only the surviving row. The pre-check over the whole join proves one row per key.
- Why bound each UPDATE by date? -> It bounds the scan and supports pruning, matched to the table's clustering.
- How does a rerun behave? -> Rerun the UPDATE for the affected dates. On unchanged inputs it leaves the same values.
