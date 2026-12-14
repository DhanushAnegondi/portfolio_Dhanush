---
slug: cognizant-etrade-uat-executed-order-null-timestamp
kind: story
role: cognizant-etrade
title: UAT caught an EXECUTED order with a null executed timestamp
tags: [cognizant, etrade, uat, testing, data quality, business rules, validation, publish gate, python, sql, ownership, counts matched but data wrong, reconciliation, power bi, kafka, oracle, test account]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-002.md
---
# UAT caught an EXECUTED order with a null executed timestamp

## Summary
At Cognizant, on the E*Trade order reporting, one pipeline run finished fully green and the row counts matched across the layers, and he still did not trust it. In the UAT environment he created a test account, wrote down what the curated row had to look like, and submitted an order by hand through PENDING to EXECUTED. The curated row came out EXECUTED with a null execution timestamp. The cause was his own reconciliation rule, which took the status from the Kafka event, and the event carries no execution time. Counts could never show that.

## How it worked
- He owned the reconciliation layer, the validation suite and executing UAT. The QA and UAT partner designed the scenario and signed off.
- Expected state was written first: one curated row, `curated_status = EXECUTED`, `executed_ts` not null, `order_id` and `account_id` preserved.
- In UAT he ran the same jobs by hand, Oracle extract, Kafka staging, staging validation, SQL reconciliation, validation and publish gate, and ended with a query of the curated table.
- The event payload is `event_type`, `order_id`, `account_id`, `previous_status`, `new_status`, `event_ts` and `source`. It has no execution time, and Oracle had captured the order as PENDING with no `executed_ts`.
- The counts agreed because staged Oracle rows to curated rows is one to one, and neither count reads a column value.
- The fix in SQL: EXECUTED requires non-null `executed_ts`, otherwise `executed_ts_flag = 'REVIEW'`. Ahead of that, when the winning event is EXECUTED and Oracle has no time, `executed_ts` takes the event's `event_ts`. That time is a proxy, since the event time can trail the fill.
- The fix in Python: `validate_order_snapshot` returns `("missing_execution_time", order_id)`, and `check_and_gate` blocks the publish above one configurable threshold. One untimeable order should not put every report on the prior batch.
- He reran in UAT, the suite's four rules passed and the partner signed off. The rerun left nothing for the gate to block, so this order never exercised the block.

## Result
- The defect was caught in UAT before production, and no production Power BI report showed it, so no consumer saw a wrong number from it.
- The rule runs on every later batch, and UAT is the standing gate for any change to the reconciliation SQL or the suite.
- A status rule that left `executed_ts` null passed a gate that cannot see column values, so the check on a value has to live where the value is decided.

## Details
- What does UAT look like for a data pipeline? -> Create a test account, submit an order, run the pipeline and compare the curated row with the state written down first. He knows the ground truth because he created the order.
- Where did `executed_ts` come from after the fix? -> From the event. When the latest event is EXECUTED and Oracle has no execution time, SQL takes the event's `event_ts`. It is a proxy that can trail the fill. Ideally E*Trade adds a true execution-time field, which is a request to them.
- Why a SQL flag and a Python rule, not a count check? -> A count knows only that a row exists. Status is decided in reconciliation and business rules live in the suite, so the check belongs in both.
- How does he know the gate blocks? -> Not from this order, because after the fallback it failed no rule. The gate compares the suite's failures with the threshold and stops the publish step. He would add a fixture case.
