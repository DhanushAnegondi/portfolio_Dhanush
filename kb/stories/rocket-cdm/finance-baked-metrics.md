---
slug: rocket-cdm-finance-baked-metrics
kind: project
role: rocket-cdm
title: Finance baked metrics: forecast and actual contribution factors
tags: [snowflake, sql, finance reporting, baked metrics, contribution factors, revenue attribution, budget planning, truncate load, fallback logic, monthly files, data quality]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
---
# Finance baked metrics: forecast and actual contribution factors

## Summary
Finance consumed baked metrics that compare forecast and actual contribution factors for revenue attribution and budget planning. Revenue is close rate times loan amount times contribution factors. He loaded the monthly factor files and wrote the baked-metric SQL. This was business-as-usual work with authored SQL.

## How it worked
- Monthly factor files load into `TABLES.LENDING_CONTRIBUTION_FACTORS`, where forecast and actual are marked by a marketing flag, and `TABLES.MARKETING_VERTICAL_GROUPS`.
- He mapped marketing vertical groups to creative verticals.
- He wrote `truncate_load_CLOSED_ENROLL_BAKED_CALCULATIONS.sql`. It has a fallback to marketing factors when actuals are absent, to avoid zero values.
- The file runs through DB Launcher statement by statement in autocommit, so there is a short window between the truncate and the finished insert in which the table is empty and a Finance read would see no rows.
- A rerun after loading a corrected monthly file rebuilds the whole table from the factor tables, so the same inputs give the same result. A revert and rerun leaves the table as the reverted logic computes it, and the factor tables are untouched.
- Snowflake credentials sit in Secrets Manager per environment.
- Stack: SQL, Snowflake, monthly files.

## Result
- Finance baked metrics stay populated month to month.
- The same factors drive the Meta CAPI values in his separate conversion redesign work.

## Details
- Why a fallback rule? -> It was chosen so missing actuals never zero out finance metrics.
- Is there a gap during the reload? -> Yes. The truncate and the insert are separate autocommit statements, so a Finance read in that window would see an empty table.
- How do you rerun it? -> Load the corrected monthly file, then rerun the truncate-load. It gives the same result for the same inputs.
- What is the first response if a figure looks wrong? -> It is a Tier 1. He starts from what the business sees and walks back layer by layer.
