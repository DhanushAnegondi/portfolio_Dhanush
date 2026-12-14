---
slug: cognizant-etrade-postgresql-kimball-warehouse-power-bi
kind: story
role: cognizant-etrade
title: PostgreSQL Kimball warehouse and Power BI for 40+ stakeholders
tags: [cognizant, etrade, postgresql, kimball, star schema, data warehouse, dimensional modeling, partitioning, power bi, data marts, materialized views, pgbouncer, compliance reporting, self-service, pyspark, window functions, stakeholder management, reporting trust]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-008.md
---
# PostgreSQL Kimball warehouse and Power BI for 40+ stakeholders

## Summary
At Cognizant, on the enterprise data platform side of the E*Trade engagement, transaction data sat in scattered Oracle databases and CSV dumps. Every analyst built their own numbers, and a compliance analyst reconciled weekly with a 400-line SQL script on a local file. He designed a Kimball star schema in PostgreSQL 13 and moved the reversal matching into the nightly PySpark load, so every mart gets the same chain. He built five parameterized Power BI templates and a field dictionary. Weekly compliance reconciliation went from six to eight hours to 20 minutes.

## How it worked
- Data came from Oracle, SFTP files and a Kafka stream, 200+ GB a day raw, into a PostgreSQL warehouse of about 6 TB. Before the warehouse, the analyst's script ran 45 minutes and broke on every schema change. The Jira BI backlog ran three weeks, 70% of it five request patterns.
- The design is `fact_daily_transactions`, range-partitioned monthly on `date_id`, five dimensions (account, product, branch, date, customer) and three marts (Financial KPI, Compliance, Operational Dashboard).
- A primary key on a partitioned table must include the partition key, so the database key is `(txn_id, date_id)`. It cannot stop one `txn_id` landing in two months, and the nightly dedup does not cross loads.
- Reversals are matched in the load with `LAG` and `LEAD`, pairing a debit and its reversal credit within 24 hours through `reversal_txn_id`. The window sees only the neighbouring row, so an interleaved transaction means a missed pair, which stays visible in the weekly reconciliation view.
- The suspicious flag is more than 2 standard deviations from the customer's 90-day average. Compliance owns what counts as suspicious beyond that rule.
- Five compliance materialized views and three general ones refresh every 30 minutes in business hours with `REFRESH MATERIALIZED VIEW CONCURRENTLY` on a unique index, so Power BI readers are not blocked.
- PgBouncer sits in front of 40+ concurrent Power BI connections. `pg_stat_statements` listed the 10 slowest queries and he added covering indexes.
- He put the logic in one place first, because a reversal chain computed in each report gives different answers when the schema or the person changes. The tech lead reviewed the design before he built.

## Result
- One source of truth meant every consumer got the same figure from the marts.
- For the compliance team, weekly reconciliation fell from six to eight hours to 20 minutes.
- For Power BI stakeholders, the Jira backlog for standard requests went from three weeks to same-day, and 80% of needs were self-served.

## Details
- How did he handle 40+ concurrent Power BI users? -> PgBouncer pooling, 30-minute view refreshes, and covering indexes for the slow `pg_stat_statements` queries.
- What does the key not stop? -> One `txn_id` landing in two months. The dedup is per load, so a revision in a later batch lands a second row. He would delete the earlier version by the incoming `txn_id`, looking up its `date_id` first.
- What if another transaction sits between a debit and its reversal? -> The window sees only the neighbouring row, so that pair is missed. A self-join on account and amount within 24 hours would catch it.
- Who owned what? -> The tech lead reviewed the design and approved production. The compliance team owned what was flagged.
- Which views read the stream and which the nightly fact? -> The Operational Dashboard views read the streaming staging tables. The Financial KPI and Compliance marts, the compliance views and the templates read the nightly fact.
- What happens when a month's partition is missing? -> The load for that month fails, so the partition has to exist before the first load of the month.
- Why compute the reversal in the load and not in the views? -> Every mart and template then reads the same chain, and the logic lives in one place.
