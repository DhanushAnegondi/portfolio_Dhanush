---
slug: current-role-tpa-schema-rename-decimal-shift
kind: story
role: current-role
title: TPA bordereau incidents: a schema rename and a decimal shift
tags: [vendor data, data quality, quarantine, schema drift, schema contract, incident response, tpa, bordereau, delta lake, databricks, pyspark, airflow, claims, backfill, guardrails, approvals]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-006.md
---
# TPA bordereau incidents: a schema rename and a decimal shift

## Summary
In November 2025, about two months after he joined, two vendor problems hit the TPA files in two weeks. On 4 November TPA03 renamed a column with no notice and his schema check rejected the whole file. On 18 November a reserve of 12,500.00 arrived as 1,250,000.00 and reserve movement for small commercial in Texas showed $1.24M extra. He fixed both and added a rule that quarantines a reserve jump above 20 times and $250,000.

## How it worked
- Files arrive by SFTP, one prefix per partner, with a trailer holding row count, paid sum and reserve sum. The partner computes it from the same export as the rows, so it proves the file arrived whole, not that a value is right.
- The ingest DAG runs every 30 minutes from 06:00 to 22:30. A header, null-key or trailer failure rejects the whole file and nothing reaches bronze. `assert_quarantine_rate` fails above 2% for TPA.
- The rename: TPA03 sent `adjuster_id` for `adjuster_code`. The quarantine-rate check paged him on 4 November and the publish gate kept `claims_ops` on the previous release. He fixed it upstream first: contract revision 2 with an explicit rename, then silver, the workload gold table, the dbt tests, then the BI side. `mergeSchema` would have added a column and left the old one null, so workload would have lost its key without an error.
- The rejected file was reselected, validated against revision 2 and rerun through a backfill. TPA01 and TPA02 stayed on revision 1, because the mapping is per partner and versioned. A ten-business-day change notice then went into the TPA data agreement.
- The decimal shift: a person reported it and no check raised it. He drilled from gold by state, to claims ranked by reserve change, to one transaction row exactly a hundred times too big.
- He quarantined the row first. Bronze is append-only, so the quarantine is a record with reason code, namespace, transaction id, file and row hash, and the merge left-anti-joins against it.
- `correct_history` then replaced that one history row. His manager and the claims finance lead approved it. The original and the correction are kept in a corrections table.
- The reserve-jump rule is row-local: new reserve above 20 times the prior applied reserve and an absolute change above $250,000. With no prior reserve, the dollar cap alone applies.

## Result
- Rename: no TPA03 row reached bronze. `claims_ops` stayed on the previous release until 11:40 on 4 November. Finance was not held, because only `claims_ops` carried the renamed column.
- Decimal shift: the wrong history row was replaced under approval and gold published at 13:25 on 18 November. Claims finance and claims operations gold showed the extra $1.24M until that rebuild. The old table behind Tableau was outside the repair.
- The rule would have caught this shift. A one-place shift is only 10 times, and a two-place shift on a small reserve stays under $250,000.
- `sum_reserve` joined the trailer check on 19 November, after the second incident.

## Details
- Why replace the row and not post a reversal? -> It was a source data error, not a financial event. A reversal would add an event that never happened. The original stays in the corrections table.
- How does quarantine work on append-only bronze? -> The row stays in bronze. A reject-path record holds the reason code, namespace, transaction id, file and row hash, and the merge left-anti-joins bronze against it. The corrected row has the same transaction id and a different hash, so it passes.
- Why did the trailer and the gate miss it? -> The trailer comes from the same export, and the gate compares layers built from the same rows. A value wrong in the export is wrong everywhere.
- How did the renamed file load without breaking the other partners? -> Contract revision 2 maps the new name for TPA03 only. TPA01 and TPA02 stayed on revision 1.
- Would the jump rule have caught a one-place shift? -> No. 12,500 read as 125,000 is 10 times, under the ratio.
- Why did one quarantined row not page? -> One row is far under the 2% TPA rate. In a 500-row file it is 0.2%.
- Why not the normal backfill? -> History is insert-if-absent and the guard never takes an older valuation, so a corrected row for the same transaction needs its own mode.
