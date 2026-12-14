---
slug: rocket-cdm-finance-cost-mismatch-on-call
kind: story
role: rocket-cdm
title: Finance hourly cost mismatch on call: a mistake in the order of checks
tags: [on-call, tier 1, incident, power bi, snowflake, debugging, mistake and learning, communication, stakeholders, finance reporting, data freshness, import mode, dataset refresh, working under pressure, collaboration]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-010.md
---
# Finance hourly cost mismatch on call: a mistake in the order of checks

## Summary
In an on-call week in spring 2025, Finance reported that hourly Rocket versus non-Rocket ad spend did not match. It is the report they send to the CTO and CFO, so it was a Tier 1. He had merged a SQL block into a creative-category file shortly before, so he checked that first, which was the wrong order. He told Finance plainly that he could not explain the difference yet. With another on-call engineer he compared one closed hour at each layer. The warehouse and UAL agreed, and the dashboard was behind because of the Power BI Import dataset's refresh. It was not a load defect and not his change.

## How it worked
- The chain a figure travels, in the order he walks it: source and cost tables, the final warehouse tables, UAL (the semantic layer, not his), the Power BI Import dataset, then the dashboard (Finance owns the report).
- His own change was the first suspect. A creative-category mapping gives existing rows a label. Through a left join on a unique key it can move spend between groups inside an hour but cannot change the hour's total. A duplicate key or an inner join could change the total.
- They compared the same closed hour at the cost tables, the UAL tables and the dashboard, using SnowSQL on the first two. A closed hour is used because the newest hour is incomplete at every layer until the slowest feed lands. Google Search and MSN land every 3 hours.
- The cost tables and UAL agreed, and the dashboard was behind. The dataset's refresh history showed the closed hour missing only in the Import dataset. After the next refresh started and finished, the figures matched.
- He updated Finance after each layer. He did not revert his block, which is also evidence that it was not the cause.
- No alert fired. Eagle Eye watches DAG failures, long-running DAGs, the CDC-to-warehouse mismatch and the Power BI refresh SLA, and a refresh that had not come round yet breaches none of them.
- The follow-up went into the Tier 1 ticket: symptom, failing layer (none, dataset lag), cause and the check order for the next on-call.

## Result
- The dashboard refreshed on its own schedule, behind UAL, so the data appeared to catch up every hour. When the dataset refreshed, the same hour matched at every layer.
- Finance's hourly figure was behind the warehouse by the refresh lag. It was not wrong, only older.
- His rule since: data must reach the final layer and then refresh in Power BI before Finance sees it, so he checks every layer's freshness and the dataset refresh before declaring a mismatch.
- The first-response order became the layer walk: Power BI, UAL, final tables, transforms, stage, source arrival, on one failing key through each hop.

## Details
- What would you do in a different order? -> Start with the dashboard's last refresh and each layer's latest hour, and give his own merge a quick look right after, not before.
- How did you communicate with Finance? -> He said plainly that he had no explanation yet, asked for time and reported after each layer. Committing to investigate with updates beat guessing.
- How can an hourly report be checked when some channels land every 3 hours? -> Compare a closed hour, one old enough that every feed should have it.
- Why not revert your block to be safe? -> A revert adds a second change mid-investigation and would not fix a dataset lag.
- Could the dataset have been DirectQuery? -> The model mode he read in the workspace was Import. A catch-up on the hour does not prove it. What separated the cases was the dataset's refresh history, which shows status, start time and duration per attempt, against a closed hour.
- How far behind could the dashboard run? -> A scheduled refresh targets a start within 15 minutes of its slot, a delay up to an hour can occur, and the refresh duration adds to that. So 15 minutes is a start target, not a maximum lag.
- What would you add? -> A last-refreshed time on the Finance page and a per-layer latest-hour query. Neither was built.
