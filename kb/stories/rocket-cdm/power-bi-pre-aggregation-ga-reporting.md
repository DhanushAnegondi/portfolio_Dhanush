---
slug: rocket-cdm-power-bi-pre-aggregation-ga
kind: story
role: rocket-cdm
title: Power BI pre-aggregation for Google Analytics reporting
tags: [power bi, snowflake, google analytics, ga4, bigquery, sql, views, performance tuning, serving layer, bi, grain, import mode, refresh sla, marketing analytics, dashboards, trade-offs]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-003.md
---
# Power BI pre-aggregation for Google Analytics reporting

## Summary
Power BI was reading Google Analytics at user and session level with nothing pre-computed, so the dataset was heavy and refreshes were slow. The dashboards only asked for traffic and leads by date, source and campaign. He moved the grain to one row per date, source and campaign with sessions, users and leads, in plain Snowflake views, and pointed the datasets at them. BI query time fell from 45 seconds to 3 seconds and refresh SLA adherence rose from 85% to 99%.

## How it worked
- GA4 data lands in BigQuery. His Python scripts move it into Snowflake and he mapped the GA fields into the EDW staging and final tables. The result is a session-level table with one row per user session per date.
- The extract re-pulls a rolling 3-day window, matching the days GA4 late events can still land. It replaces those dates by delete then insert in one transaction, so a rerun leaves one row per session and date.
- The views group by `event_date`, `traffic_source`, `campaign_id`. `sessions` is the row count, `users` is the distinct `user_id` in the group and `leads` is the sum of the lead flag. A missing source or campaign groups as its own row, so totals reconcile.
- The datasets run in Import mode and refresh a few times each business day. The view's query runs once per refresh and the dataset holds one row per date, source and campaign. The near-unique `user_id` and `session_id` columns, which compress worst, are gone.
- `sessions` and `leads` still add across rows. `users` does not, because a distinct count only holds at the grain of its row, so he kept it out of cards above that grain.
- The loss: no "which sessions" question in the dashboard. Analysts use the session table in Snowflake.
- Rejected: a materialized view (cannot hold `COUNT(DISTINCT)`, which an exact `users` needs), and a table rebuilt by a task (needs its own schedule and rebuild window).
- Rocket-side context: UAL is the semantic layer over the EDW and is not his. The borrower lifecycle SCD2 models he built in the same project are separate and do not contribute to these numbers.

## Result
- BI query time on those datasets fell from 45 seconds to 3 seconds.
- Refresh SLA adherence rose from 85% to 99%.
- Both figures come from the pre-aggregated views under Import mode. The impact is the GA reporting dataset and its reports, not all 20+ Power BI reports and not Finance's baked metrics.

## Details
- Why not let Power BI compute it? -> BI should consume stable metrics, not rebuild warehouse logic. In Snowflake there is one definition for every consumer, and the dataset is lighter and refreshes faster.
- How does an unmaterialized view speed up an Import dataset? -> Import mode runs the view's query at refresh and stores the result in memory. The view returns far fewer rows than the session table, so visuals query a small in-memory table.
- How did you choose the grain? -> From the business question. The dashboards asked about date, source and campaign.
- How did you prove nothing changed? -> He compared the raw-derived logic with the view at the view grain: a full outer join on the three keys, then value differences per key. After the dataset read the view he checked Power BI fields and aggregates against a SnowSQL query for the same slice.
- Why is `users` not summed in a total card? -> A user seen on two days or under two campaigns counts twice, and Power BI sums a numeric column by default. So `users` stays per row.
- What happens to a session that crosses midnight? -> It has a row on each date, so it counts on both dates in `sessions`.
- Can you get unique users over a date range from this view? -> Not from this view. It needs its own distinct-count view at that grain, or per-row HLL sketches, which are approximate. A sum of this view is wrong.
