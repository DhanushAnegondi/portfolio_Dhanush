---
slug: cognizant-etrade-row-count-gates-smoke-test
kind: story
role: cognizant-etrade
title: Row-count gates and the Power BI smoke test
tags: [cognizant, etrade, data quality, validation, row counts, publish gate, release safety, python, sql, pytest, power bi, smoke test, idempotency, quarantine, reconciliation, business rules, pipeline correctness]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-004.md
---
# Row-count gates and the Power BI smoke test

## Summary
At Cognizant, on the E*Trade order reporting, a run could finish with every task green while the curated data had a wrong status or a missing field, and a Power BI refresh could succeed on an old cache. He put count invariants at each layer boundary and a publish gate that blocks the refresh when the counts drift by more than quarantined rows explain. A count only sees that a row exists, so he added a Python suite for business rules. After the refresh, a smoke test compares key dashboard totals with a SQL baseline.

## How it worked
- Staging validation sends rows with null keys or bad fields to a bad-records path, so a null key is a counted quarantine row. The invariant is that `source_count` minus `quarantine_count` minus `staged_count` equals 0.
- Staged events are deduplicated on `(order_id, event_ts, event_type)` and have their own invariant. Events are never checked against order counts, because an order has zero, one or several events.
- Reconciliation gives one curated row per staged Oracle row. The Python suite runs per-row rules: EXECUTED needs `executed_ts`, business keys present, status consistent, no UNKNOWN status. `check_and_gate` applies one configurable threshold over the failures and stops the publish step above it.
- The publish gate compares the extract count, staged counts and curated counts. On a block, Power BI keeps showing the prior batch.
- The smoke test runs after the refresh. It compares a SQL baseline on key totals from `orders_reporting` with the dashboard for the same `business_date`, and checks the refresh timestamp to catch a stale cache.
- The suite is 13 Python integration cases and 7 SQL blocks covering staging, parity, out-of-window rows, dedup and idempotent rerun.
- Blind spots he names. The gate counts from the Oracle side, so an order created and filled after the snapshot has no curated row until the next window. The smoke test reads the same curated table as the baseline, so it proves refresh and cache, not content. Content is checked by comparing key totals with the prior batch plus the expected delta, before the refresh.
- The QA and UAT partner designed scenarios and signed off. He executed the runs.

## Result
- Null keys, EXECUTED rows with a null `executed_ts`, unknown status codes and count drift between layers are the classes the gate and suite can stop before the refresh.
- The EXECUTED-without-time class was found in UAT, so no Power BI report showed it.
- When a block fires, operations, risk and compliance see the prior batch, which is stale and not wrong.

## Details
- Why a check at each boundary? -> Each layer owns its own checkpoint, so a failure points at one layer. Staging for keys and types, reconciliation for status, the suite for business rules, the gate for counts.
- Where does the expected delta come from? -> From staging, not from the curated table. It is the orders and status changes the new window staged, added to the prior batch's totals. A bad curated table cannot hide inside its own delta.
- What would he add to the gate? -> A count of events that matched no Oracle row, because the gate counts from the Oracle side.
