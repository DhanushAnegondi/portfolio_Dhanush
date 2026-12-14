---
slug: rocket-cdm-power-bi-reporting
kind: project
role: rocket-cdm
title: Power BI reporting: 20+ reports, GA pre-aggregation and SCD2 lifecycle models
tags: [power bi, report builder, snowflake, sql, views, scd2, dimensional modeling, fact tables, dimension tables, bi, dashboards, finance reporting, marketing reporting, import mode, ual]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
---
# Power BI reporting: 20+ reports, GA pre-aggregation and SCD2 lifecycle models

## Summary
Finance, marketing and BI users needed reports on spend, lead performance, inquiry lifecycle, cost per acquisition and creative and channel performance. He built 20+ Power BI reports and Report Builder assets and deployed them across workspaces. He also built SCD2 fact and dimension models for borrower lifecycle tracking, and replaced raw Google Analytics reads with pre-aggregated views.

## How it worked
- Google Analytics logic ran at user and session level without materialization, which made the dataset heavy and refreshes slow. He replaced raw GA reads with pre-aggregated Snowflake views at `event_date`, `traffic_source` and `campaign_id` (`sessions`, `users`, `leads`). The datasets run in Import mode and read the views directly, with no UAL in between.
- The views are plain, not materialized, because a materialized view cannot hold `COUNT(DISTINCT)` and an exact `users` needs it. `users` is not additive across rows, so reports take it at the view's grain only.
- SCD2 models track the borrower lifecycle: a surrogate key per version row, `effective_start_ts`, `effective_end_ts` and `is_current`, a hash of the tracked attributes to detect change, a close-and-insert on change, and point-in-time joins on the effective range. SCD2 over SCD1 so a lead's earlier lifecycle stage stays queryable. This work is separate from the GA views and did not produce the BI speed-up.
- Validation: he compared raw-derived and pre-aggregated totals, validated Power BI fields and aggregates, and checked dataset size and refresh behavior.
- Ownership: end to end for reports and views. UAL is shared and is not his.
- Stack: Power BI, Report Builder, Snowflake views, SQL, SCD2.

## Result
- 20+ reports and reporting assets delivered.
- The GA reporting dataset size was reduced significantly. The record gives no size figure.
- BI query time was cut from 45 seconds to 3 seconds, and refresh SLA adherence went up from 85% to 99%. These come from the pre-aggregated views, not from the SCD2 models.

## Details
- Why change the serving grain? -> It matches the reporting question. The cost is less raw-grain debugging, so lineage stays documented.
- Do the SCD2 models explain the speed-up? -> No. They are separate work from the GA views.
- What if UAL is down? -> A UAL outage does not stop a GA dataset refresh, because UAL is a separate path over the final tables.
- How is a view change undone? -> Revert the view definitions. The datasets read the views, so the next refresh returns them to earlier numbers. For the GA pre-aggregation the datasets can also be repointed to the session table, which stayed in place.
