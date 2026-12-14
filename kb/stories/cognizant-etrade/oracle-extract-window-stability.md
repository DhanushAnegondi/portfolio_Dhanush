---
slug: cognizant-etrade-oracle-extract-window-stability
kind: story
role: cognizant-etrade
title: Oracle extract window stability with a stored high-water mark
tags: [cognizant, etrade, oracle, incremental extract, high-water mark, performance, source system load, root cause analysis, idempotent rerun, python, s3, sql, last_modified_ts, incremental load, windowed extract, batch]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-003.md
---
# Oracle extract window stability with a stored high-water mark

## Summary
At Cognizant, the orders and accounts extracts out of E*Trade's Oracle system of record used windows that were too wide. Every run re-read rows that had not changed, loaded the production system and mixed reporting periods in one file, so reruns were slow and Power BI refreshes unpredictable. He rewrote the extract as a parameterized query on `last_modified_ts`, with the start taken from the stored end of the last successful run and the end set to the scheduled run time. Oracle load per run dropped, and the extract row count became a signal he could monitor.

## How it worked
- A Python control script computes the window and passes `:start_ts` and `:end_ts` into the query. The start is the stored end of the last successful run, the high-water mark. The end is the scheduled run time.
- The query is `WHERE last_modified_ts >= :start_ts AND last_modified_ts < :end_ts`. The upper bound is exclusive and the next run starts on that same value, so one value belongs to exactly one window. That works because the extract runs after the Oracle nightly batch closes.
- The extract is raw columns only. Dimension joins, status normalization and derived fields moved to the reconciliation stage, so a rerun never depends on reference data.
- Each run writes one object under `oracle-extracts/business_date=YYYY-MM-DD/`. One date partition is the unit of a rerun, and landed objects are not edited afterward.
- Staging validation sends bad rows to a bad-records path and checks that extract count minus quarantined minus staged equals zero.
- A window holds the orders Oracle changed in that window, not a full snapshot. That is the price of the design.
- A low count did not automatically mean the extract was wrong. Two causes gave an empty or short extract: an end timestamp earlier than the start, and the Oracle batch not yet closed. Logged window timestamps answered the first. The E*Trade DBA team confirmed batch close time for the second, since they own the batch.
- A rerun covers one landed object and one date partition. He does not go back to Oracle for an old window, because a row modified again since then falls out of that window.

## Result
- The mechanism is the narrow window and the stored high-water mark.
- Oracle load per run dropped. The extract row count became a monitoring signal, where a zero or low count pointed at the window or the batch close.
- Power BI refreshed from inputs that no longer mixed reporting periods.

## Details
- Why not just add more compute? -> The problem was the window. More hardware makes a wrong window faster and does nothing for correctness or for the load on the source.
- What if the end timestamp is before the start? -> The extract returns zero rows. That is one of two causes of an empty extract, and the other is the Oracle batch not being closed. The logged window timestamps tell them apart.
- What stops a bad run from advancing the high-water mark? -> The start is the stored end of the last successful run. A run that fails its staging check, or one he judges low and sends back, leaves it unchanged.
- What breaks at ten times the volume? -> The single Oracle read and the single Python staging job. He would split the window by key range and stage the parts in parallel, after checking `last_modified_ts` has an index.
- How much did the Oracle load drop? -> By the rows read per run. He can't give a percentage.
