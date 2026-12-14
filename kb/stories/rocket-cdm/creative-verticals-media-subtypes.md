---
slug: rocket-cdm-creative-verticals-media-subtypes
kind: project
role: rocket-cdm
title: Creative verticals and media sub-types carried from dimension tables to Power BI
tags: [snowflake, sql, airflow, power bi, ual, dimension tables, taxonomy, reporting, data modeling, lookup tables, media sub-type, creative vertical, unit tests, validation]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
---
# Creative verticals and media sub-types carried from dimension tables to Power BI

## Summary
Reporting needed new creative vertical groupings and media sub-type groups (O&O, LO, CRM, H&P and Affiliate Search) carried from dimension tables through UAL to Power BI. He owned a component of this programme: the groupings, the two workflows and the checks on them. UAL and the Power BI report were not his.

## How it worked
- Flow: dimension and lookup tables, then the workflows `wf_tables_CREATIVE_VERTICALS` and `wf_load_LENDING_CONTRIB_FACTORS`, then UAL, then Power BI.
- He introduced the groupings in the dimension and lookup tables, and updated the two workflows so new verticals or sub-types need no one-off work.
- He ran warehouse unit tests and validated UAL and Power BI. Those were checks he ran, not a pipeline stage.
- Release: feature branch, runs in dev and QA, a merge request with one approval, then the Sentinel gate on `regression` before `master`.
- Rollback: revert the merge request and redeploy, which reaches everything that reads that mapping at once. Pausing the loader workflow only stops new rows. The Power BI dashboard shows the old copy until it refreshes.
- The Finance hourly cost mismatch from his on-call week touched this area. His merged SQL block to a creative-category file was the first suspect, and the cause was the Power BI Import dataset refresh lag. That story is told separately.
- Stack: SQL, dimension tables, Airflow workflows, UAL, Power BI.

## Result
- The new taxonomy is visible end to end in reports.

## Details
- Why were the workflows changed and not just the tables? -> They were updated so that new verticals or sub-types need no one-off work.
- A bad mapping versus a bad loader? -> Pausing the loader is for a bad loader. A revert is for a bad mapping.
- What does a label change cost? -> The label is stored in the rows the loader writes, so a mapping change reaches history only when the affected hours are rerun through the backfill DAG.
- Who owns what? -> UAL sits over the warehouse and is not his. He read the cost and UAL tables and the Power BI workspaces.
