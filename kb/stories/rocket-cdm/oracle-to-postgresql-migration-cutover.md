---
slug: rocket-cdm-oracle-postgresql-cutover
kind: story
role: rocket-cdm
title: Oracle to PostgreSQL migration cutover: a dependency map and side-by-side validation
tags: [migration, oracle, postgresql, dms, sct, cutover, rollback, dependency analysis, risk management, cross-team, power bi, sql, python, airflow, snowflake, data validation, cdc]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-004.md
---
# Oracle to PostgreSQL migration cutover: a dependency map and side-by-side validation

## Summary
The LIT and ME application tables moved from Oracle to PostgreSQL. He treated it as dependency analysis, not syntax conversion. The DBA team ran the move on DMS and SCT, and he worked from their output. Nobody had a list of what read those tables, so he built one by hand: views, procedures, scripts, DAGs, UAL objects and Power BI datasets, with a risk row and a failure mode for each. He had a rollback ready that was never run.

## How it worked
- Flow: Oracle, DMS and SCT, PostgreSQL, the DBA team's landing job, `ORA_ANALYTICS` in Snowflake, staging, EDW, UAL, Power BI. `ORA_ANALYTICS` kept its Oracle name, so downstream SQL did not have to change. His boundary started at the landed Snowflake schema.
- The map was manual because text search finds SQL, not a Power BI field binding or a UAL column resolved by position. The riskiest object was a UAL snapshot view that resolved the wrong column silently.
- Semantic traps went in as rows: `''` is `NULL` in Oracle and an empty string in PostgreSQL, integer division truncates in PostgreSQL, Oracle `DATE` carries a time part (columns became `TIMESTAMP`), and `NVL`, `DECODE`, `ROWNUM` and `SYSDATE` needed rewrites.
- His changes: Oracle references to PostgreSQL, SQL rewritten, ETL workflows updated, the hardcoded CDC schema name replaced by a config variable, and Python scripts moved to `psycopg2` with `%s` placeholders. The variable let the same scripts run against both schemas during the window.
- Validation in order: full historical CDC confirmed, row-level comparison on the business key, view-output comparison at each view's grain, impacted DAGs end to end, a side-by-side window, Power BI field and aggregate checks, UAL propagation. Row counts were never the check.
- Rollback, prepared and never run: backups, tagged repos, original and updated DDL, a re-point plan to Oracle and a notice to reporting consumers.
- He wired an Eagle Eye alert on CDC-to-warehouse mismatch. What ran is a per-table count after the load window. A per-key two-way anti-join to catch an insert and a delete netting to zero was designed and did not ship.

## Result
- The LIT and ME application table flows moved across DAGs, scripts, views, UAL and reports with side-by-side validation and a rollback-ready cutover.
- The rollback was prepared, not run.
- DAGs and scripts were proven by running every impacted DAG end to end. Power BI datasets were proven by field and aggregate checks inside the window. UAL was proven by the propagation check.

## Details
- Why a manual dependency map? -> There was no inventory of consumers. Search finds SQL text but not Power BI field bindings or UAL columns resolved by position, so he went object by object and recorded the failure mode if each was missed.
- What did you not own? -> The DMS and SCT tasks, the hosts and the PostgreSQL-to-Snowflake landing job were the DBA team's. He changed the schema variable in the config files, not that job.
- Why row-level comparison and not row counts? -> A matching count misses a changed value or a swapped column, so he compared on the business key and then at each view's grain.
- Why run both paths side by side? -> A positional UAL column shifts silently, so both outputs get compared before consumers switch. The cost was two paths running for the window.
- What would you do differently? -> Start the consumer inventory before the move, so the risk-row map is the plan and not a rescue.
- Why replace the schema name with a variable? -> The name was hardcoded in the SQL. With a variable in the config files, the same scripts ran against both schemas during the window, and at cutover the variable switched.
- How did you compare a keyless table? -> With a hash of all columns, counted per hash, because a keyless table can hold identical rows and a plain set difference would not see a count difference.
