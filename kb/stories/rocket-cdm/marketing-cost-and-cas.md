---
slug: rocket-cdm-marketing-cost-and-cas
kind: story
role: rocket-cdm
title: Marketing cost pipelines and the CAS cost calculation
tags: [snowflake, sql, airflow, finance reporting, marketing cost, cost per lead, reconciliation, data quality, multi-source integration, deduplication, late-arriving data, allocation, domain logic, vendor files, media spend]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-009.md
---
# Marketing cost pipelines and the CAS cost calculation

## Summary
Marketing spent across more than sixteen channels, each with its own delivery, grain, pricing model and latency, and Finance needed one cost per `source_id` and date to compute cost per lead and cost per close. This was business-as-usual production work for him. He supported and maintained the cost pipelines and the CAS calculation, which runs seven cost models off lookup tables. CAS itself is a shared framework he did not write.

## How it worked
- Channels arrive by API pull, file drop, S3 or manual upload, at placement, keyword, `source_id` or date grain, priced as CPM, CPC, CPA-APP, CPL or flat, with latency from hourly to daily. Google Display runs every 30 minutes with a 7-day rolling lookback, Google Search and MSN every 3 hours, Taboola hourly over the last 4 days.
- The Host and Post hourly workflow reprocesses a 30-day lookback every hour and registers refreshed dates in `FILE_CONTROL`. That registration triggers CAS, so the two jobs are joined by `FILE_CONTROL`. A fixed schedule would give stale output on late days.
- The cleanup he applied before CAS keeps the highest `record_id` per `source_id, report_date, cost_type` and purges staging older than 180 days, so a resent file replaces rows and never doubles them.
- He maintained the allocation of placement cost to `source_id` from DFA impression shares. Allocated cost is placement cost times the impression ratio. A placement with no mapping goes to `source_id = 999`, which Marketing reviews weekly, instead of being dropped.
- He wrote the SQL that derives Revjet spend. Revjet reports no spend, so derived spend is Revjet clicks times the Google Display CPC for the same placement and date. A placement with no Display clicks gets no derived spend, so it shows as missing, not as free traffic.
- CAS writes `estimated_cost` first and sets `is_final` only when every required Host and Post file is in. `is_final` is an arrival marker, not a lock. A vendor resend that reaches CAS recomputes the dates it covers, final ones included, and the 0.1% per-channel check shows the restatement.
- The costly failure: a resent Taboola or affiliate file landed on rows already counted and doubled spend on the affected dates. The fix was to delete the affected date range before inserting, with the max `record_id` cleanup in front of CAS.
- Dates older than the 30-day window go through the backfill DAG, only with Finance's agreement, because it restates a closed number.

## Result
- Finance and Marketing got one authoritative daily cost per source across 16-plus channels, with vendor resends and late Host and Post files handled by design.
- Finance's daily cost figures use `is_final = true`. A resend restates them, and the 0.1% check shows by how much.
- Marketing reads `estimated_cost`, which can move when a late file lands, by design.
- No Sentinel case targeted the double-count. The control that stayed was the cleanup, the range delete and the check in the pipeline itself.

## Details
- How did you stop resends double-counting? -> Before CAS he keeps the max `record_id` per `source_id, report_date, cost_type`, so exact duplicates collapse and a legitimate correction replaces the old figure. For Taboola and affiliate files he also deleted the affected date range before inserting.
- Why impression ratio for allocation? -> Clicks are too sparse on many placements, so a click split is noisy. Impressions give a steadier exposure share, and the click ratio is stored for reports that want it.
- What if a placement has no mapping? -> Its whole cost goes to `source_id = 999` instead of being dropped, and Marketing reviews 999 weekly.
- When is a date final? -> `is_final` is set once all required Host and Post files are in. Until then the date carries `estimated_cost`. It is an arrival marker, not a lock.
- What happens when a vendor resends after a date is final? -> The reload recomputes the dates the file covers, so Finance's figure for them moves. The per-channel check at 0.1% shows the restatement. A date older than the window goes through the backfill DAG.
- What happens to published figures if you pause the hourly reload? -> Published `is_final` figures stay where they are and no new date reaches `is_final`, because CAS is triggered through the hourly registration. Marketing's `estimated_cost` goes stale.
- How is Revjet spend derived? -> Revjet reports no spend, so he multiplies its clicks by the Google Display CPC for the same placement and date.
