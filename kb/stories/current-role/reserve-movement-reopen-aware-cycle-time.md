---
slug: current-role-reserve-movement-cycle-time
kind: story
role: current-role
title: Reserve movement and reopen-aware cycle time built from claim history
tags: [data modeling, history tables, append-only, dbt, delta lake, pyspark, insurance, claims, reserves, cycle time, metrics, data quality, guard, quarantine, domain knowledge]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-004.md
---
# Reserve movement and reopen-aware cycle time built from claim history

## Summary
Claims leadership asked how much the reserve portfolio changed yesterday and which claims drove it. The platform stored only current reserves, and closed date minus reported date misled on reopened claims. He built append-only history from the events and published reserve movement and cycle time from it. On 18 November 2025 a partner's decimal shift put a $1.24M phantom spike into reserve movement. He traced it to one row in minutes, quarantined it, fixed that one history row through the approved correction path and published the corrected release by early afternoon.

## How it worked
- `silver.claim_financial_transactions` holds one row per reserve adjustment or payment, with old and new reserve. `silver.claim_status_history` holds one row per status transition, so reported, closed, reopened, closed is four rows. Both use insert-if-absent. History runs to 640 million financial events and 190 million status events.
- Reserve movement is the sum of new reserve minus old reserve over reserve-adjustment events only, not the difference of two daily snapshots. Snapshots fail three ways: adjustments inside a day net out, a same-day close and reopen looks unchanged, and a late correction rewrites yesterday.
- Cycle time comes from status episodes that start at reported or reopened and end at the next close. He publishes first-close days, final-close days and the reopen rate together. A close followed by any open status counts as a reopen, so the model does not depend on an explicit reopened event.
- A payment lowers the case reserve too. Reserve movement counts adjustments only. Incurred for the loss ratio takes paid plus the reserve change across all event types, so a payment nets to zero.
- Legacy claims carry a completeness flag, and the cycle-time view defaults to full history so partial history does not move cohort averages.
- The bad row: a partner reserve arrived a hundred times too big, 12,500.00 as 1,250,000.00. He drilled from the gold delta to one transaction row and quarantined it. Insert-if-absent keeps the first row for an id, so a `correct_history` run replaced that one row. His manager and the claims finance lead approved it, and the original and correction are kept in a corrections table.
- Prevention is a reserve-jump rule. A row quarantines when the new reserve is above 20 times the prior applied reserve and the absolute change is above $250,000. A one-place shift passes, so the rule catches shifts of two places and more.

## Result
- Daily reserve movement by state exists, with a claim, adjuster and timestamp behind every delta.
- The phantom +$1.24M in reserve movement was removed within hours of the report. Claims operations and claims finance gold read the corrected values from 13:25.
- The old overwrite table was outside the repair.
- 12,500 to 125,000 is 10 times and passes the ratio. A two-place shift passes only if the change is under $250,000.

## Details
- Why not subtract yesterday's snapshot? -> Adjustments inside the day net out, a same-day close and reopen looks identical in both snapshots, and a late correction changes what yesterday would have shown.
- What is case incurred here? -> Paid plus the change in case reserves across all event types, gross, IBNR excluded.
- Why not reuse reserve movement for the loss ratio? -> A payment also lowers the reserve. Reserve movement counts only adjustments, so the numerator needs the reserve change across all event types.
- How do you handle a claim with no REOPENED event? -> CLOSED followed by an open status is a reopen. Migrated legacy claims carry a completeness flag and the default view filters to full history.
- Which cohort owns a cycle? -> The month of its close. The reopen rate's cohort is claims first closed in that month. Open episodes sit in aging only.
- Why replace the bad row and not reverse it? -> It was a source data error, not a financial event. A reversal adds events that never happened. The original stays in the corrections table with both approvers.
- Does the guard catch every shift? -> No. 12,500 to 125,000 is 10 times and passes the ratio. A two-place shift passes only if the change is under $250,000.
