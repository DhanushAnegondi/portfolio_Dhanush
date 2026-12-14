---
slug: cognizant-etrade-compliance-mart-reversal-matching
kind: project
role: cognizant-etrade
title: Compliance mart with reversal matching in the PySpark load
tags: [cognizant, etrade, compliance, reversal matching, pyspark, postgresql, sql window functions, lag, lead, materialized views, sox, audit, reconciliation, suspicious activity, data mart, finance]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/projects.md
---
# Compliance mart with reversal matching in the PySpark load

## Summary
At Cognizant, on the enterprise data platform side of the E*Trade engagement, a compliance analyst ran a 400-line SQL script saved locally. It took 45 minutes to run, broke on every upstream schema change, and different teams got different numbers from raw tables. The weekly reconciliation took 6 to 8 hours. He moved the logic from that script into the PySpark compliance ETL and built materialized views for the top compliance queries.

## How it worked
- Flow: the PySpark compliance ETL at load time, then a pre-computed fact with resolved reversal chains, then five materialized views, then compliance team reporting for SOX and internal audit.
- He deduplicated transactions in the ETL.
- He matched reversals with `LAG` and `LEAD` window functions, pairing debits with credits inside 24-hour windows and linking them through `reversal_txn_id`. The link back to the earlier row is an UPDATE keyed on `(date_id, txn_id)`, which prunes to one monthly partition.
- He flagged suspicious patterns as transactions more than 2 standard deviations from the customer's 90-day average.
- The five materialized views cover weekly reconciliation, daily suspicious activity, monthly branch summaries, product mix and channel failure rates.
- Moving the logic from an analyst's local script into the pipeline means schema changes are handled in one place.
- Stack: PySpark, PostgreSQL, SQL window functions, materialized views.

## Result
- Weekly reconciliation went from 6 to 8 hours to 20 minutes (95%).
- Reconciliation discrepancy investigation went from hours to minutes, and KPI accuracy went up 20%.

## Details
- Why move the logic out of the analyst's script? -> The script broke on every upstream schema change and gave different teams different numbers. In the pipeline, schema changes are handled in one place.
- How were reversals paired? -> `LAG` and `LEAD` window functions pair debits with credits inside 24-hour windows, linked through `reversal_txn_id`.
