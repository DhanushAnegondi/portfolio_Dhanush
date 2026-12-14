---
slug: cognizant-etrade-power-bi-self-service-reporting
kind: project
role: cognizant-etrade
title: Power BI self-service reporting with parameterized templates and a data dictionary
tags: [cognizant, etrade, power bi, self-service, templates, slicers, postgresql, materialized views, pg_stat_statements, covering indexes, pgbouncer, confluence, data dictionary, stakeholders, reporting backlog, bi]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/projects.md
---
# Power BI self-service reporting with parameterized templates and a data dictionary

## Summary
At Cognizant, on the enterprise data platform side of the E*Trade engagement, a 3-week Jira backlog held requests where 70% were variations of 5 patterns, each built as a custom report. Analysts wrote SQL on raw tables and got different answers. He built five parameterized Power BI templates over the mart views and a data dictionary, and delivered curated datasets to dashboards used by 40+ stakeholders.

## How it worked
- Flow: mart materialized views in PostgreSQL, then 5 parameterized Power BI templates with slicers for region, product, channel and date range, then 40+ stakeholders.
- The five templates cover transaction volume by product, region and channel, revenue trends by quarter, failed-transaction rates, customer-acquisition funnels and branch-level scorecards.
- He used `pg_stat_statements` to find the 10 slowest Power BI queries and added covering indexes for the common filter combinations.
- He wrote the Confluence data dictionary with the business definition, source system and transformation for every star-schema field.
- He built the templates over mart views instead of raw tables, so every stakeholder got the same numbers.
- Stack: Power BI, PostgreSQL materialized views, pg_stat_statements, PgBouncer, Confluence.

## Result
- The Jira backlog for standard requests went from 3 weeks to same-day, and 80% of stakeholder needs were self-served.
- 25% fewer manual SQL queries by analysts, and about 80% fewer field-meaning support requests.

## Details
- Why templates over mart views and not raw tables? -> Every stakeholder gets the same numbers.
- How did he find the slow queries? -> `pg_stat_statements` listed the 10 slowest Power BI queries, and he added covering indexes for the common filter combinations.
- What did the data dictionary hold? -> The business definition, source system and transformation for every star-schema field.
