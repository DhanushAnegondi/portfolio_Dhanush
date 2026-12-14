---
slug: cognizant-etrade-curated-reporting-tables-power-bi
kind: project
role: cognizant-etrade
title: Curated reporting views for Power BI with one definition per KPI
tags: [cognizant, etrade, power bi, sql views, curated layer, kpi definitions, dax, single source of truth, reporting, orders, accounts, bi analyst, data contract, semantic layer]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/projects.md
---
# Curated reporting views for Power BI with one definition per KPI

## Summary
At Cognizant, on the E*Trade order and account reporting, Power BI reports each carried their own filters and DAX for the same KPIs, producing different numbers for the same question. He built curated SQL views over the reconciled order data and moved all metric logic upstream into SQL, so the reports read pre-computed fields.

## How it worked
- Flow: `reconciled_orders`, then the views `orders_reporting` and `accounts_reporting`, then Power BI reports built by the BI analyst over those views.
- The views carry a canonical `curated_status` and `business_date`, with dimensions pre-joined and one definition per KPI.
- Power BI read pre-computed fields with no DAX for core KPIs and no joins.
- He enforced upstream-first sequencing with the BI analyst. The curated schema was stable and tested before the BI data source moved.
- He gave the BI analyst batch completion signals and field definitions.
- He chose a single curated definition over per-report fixes, so any discrepancy has one traceable SQL path.
- Stack: SQL views, Oracle and ANSI DDL, Power BI.

## Result
- One answer per KPI across every report.
- Schema changes reached Power BI only after tests passed.

## Details
- Why move metric logic into SQL and not fix it in each report? -> He chose a single curated definition over per-report fixes, so any discrepancy has one traceable SQL path.
- How did schema changes reach Power BI? -> Only after the tests passed, because the curated schema was stable and tested before the BI data source moved.
