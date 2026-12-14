---
slug: current-role-claims-cdc-join-failure
kind: story
role: current-role
title: Claims CDC stalled downstream: a join-key bug, a hold on finance, and a backfill
tags: [incident, on-call, root cause, debugging, pyspark, spark, join, data skew, aws dms, cdc, delta lake, databricks, airflow, backfill, claims, insurance, production issue]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-001.md
---
# Claims CDC stalled downstream: a join-key bug, a hold on finance, and a backfill

## Summary
On Saturday 27 June 2026, claims change data capture kept landing but the silver layer stopped updating just before six in the morning. The cause was a join key he had changed on 9 June. He was primary on call, put the finance product on hold by hand, shipped a NULL-safe key and a hot-key guard as an emergency change, then backfilled three load dates after the legacy team supplied an alias extract. The controller signed off on Monday 29 June.

## How it worked
- The claim-to-policy join in PySpark died on one task. His 9 June key used `regexp_extract`, which returns an empty string, not NULL, when nothing matches. The 6,108,442 pre-2016 legacy term rows all got the empty key.
- At 06:00 on 27 June the legacy-book first notices moved to the intake. One batch had 3,914 header rows, 1,286 with the empty key. Each matched 2,874,316 term rows, so one task held about 276 million joined rows and ran out of memory three times.
- His first guess, volume, was wrong: the batch was half a normal weekday hour. A hot catastrophe policy was also wrong. Regrouping by the derived key found the cause.
- He put `claims_finance` on hold by hand at 09:55, on its last good release, and told the controller, the claims operations lead and his manager what stayed on and what was short.
- The hotfix wrapped the key in `nullif(..., '')` on both sides, deferred NULL-key claims and added `assert_no_hot_key`, which fails above 50,000 term rows per key. His secondary reviewed it and his manager approved the emergency change. It deployed at 12:35.
- A NULL key only defers a legacy claim. He requested an alias crosswalk from the legacy platform team, then ran a term-history rebuild and a bounded reprocess of deferred claims.

## Result
- Silver was stale from 05:59 to 13:40 ET on the Saturday. His lag alarm fired before any consumer reported a problem.
- Finance stayed on its last good release until sign-off, so the controller saw no wrong number.
- Claims operations kept publishing with claim counts short the deferred legacy claims, until the Monday backfill.
- The producer loss ratio was understated for legacy-book producers until the backfill.
- Term rebuild: 141.6 million term rows in 1 hour 35 minutes. Alias crosswalk: 41,870 display numbers to 38,612 policies.
- Backfill matched 5,204 deferred header rows (1,931 claims), 2,412 financial and 4,105 status rows, with 0 ambiguous.
- Prevention: NULL for unknown, never a sentinel; a CI lint that flags a `regexp_extract` join key without `nullif`; a Spark-versus-Python test per predicate; a fixture with legacy policy numbers; the hot-key guard; a runbook step to watch the first two merges after a cutover.

## Details
- Why didn't adaptive skew handling fix it? -> It splits one side, and in a left outer join only the claim side can be split. The skew was on the term side.
- How did a 35 MB term side broadcast? -> The adaptive broadcast threshold is 64 MB, so the pruned side went as a broadcast hash join with no hint. At about 1 GB it fell back to sort-merge.
- What are 6.1 million, 2.87 million, 3.7 billion and 214,700? -> All versions of legacy terms; versions known at the cutoff; key-equal pairs; pairs per claim after the valid-time predicate.
