---
slug: current-role-silver-merge-tuning
kind: story
role: current-role
title: Silver merge tuning: read the plan, prune the term table (71 to 19 minutes at month-end)
tags: [spark, performance tuning, pyspark, databricks, delta lake, join, broadcast join, sort-merge join, data skew, small files, optimize, z-order, dms, query plan, month-end, sla, claims]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-008.md
---
# Silver merge tuning: read the plan, prune the term table (71 to 19 minutes at month-end)

## Summary
After a hail event in Texas on 2026-04-28, the hourly silver merge ran 52 to 71 minutes against a 50-minute target, and on 4 May gold went out at 07:40 instead of 06:00. He read the Spark plan before changing any setting. The enrichment join shuffled and sorted the whole term-history table to match a claim batch of a few MB. He semi-joined the term table against the batch's distinct policy keys so Spark ran a broadcast join. Month-end `merge_silver` fell from 71 to 19 minutes.

## How it worked
- The enrichment step is a LEFT OUTER join, claims on the left, to `silver.policy_term_history`: 141.6 million rows and 48 GB on disk. The plan was a sort-merge join with an exchange and sort on both sides. That one exchange was 34 of the 52 minutes.
- The team guessed skew. He ran a key-frequency query. The hot dealer policy had 5,812 change rows in one batch, on the small claim side, under the 256 MB adaptive split floor, so salting would have fixed a problem he did not have. He rejected it.
- The fix: build the key set from the final claim input (at most about 2 MB), put a broadcast hint on that key set, and semi-join it against the term table. The pruned term side is about 35 MB on a normal hour, under the 64 MB adaptive broadcast threshold, so Spark runs a broadcast hash join. He set the threshold as a Spark conf on the job.
- He rejected a forced `broadcast()` hint on the term table, because a backfill-size batch prunes to over 1 GB and would run the driver out of memory.
- Around it: DMS file sizing in the platform squad's repo (`CdcMaxBatchInterval` 60 to 300 seconds, `CdcMinFileSize` 32,000 to 65,536 KB), bronze `optimizeWrite` and `autoCompact`, a Z-order on the term table, and a weekly maintenance job at Sunday 02:00.
- The prune shipped in a Tuesday window inside the month-end freeze as an approved exception. He showed it was output-neutral by running the old and new plans on the same batch and getting identical rows.
- The cost: the prune keeps every term row for any key in the batch. A week after release he changed the join key, and on 2026-06-27 an empty key pulled 2,874,316 term rows into the pruned side. Follow-ups: a per-key guard, NULL-safe keys, and a blank-key plan test.

## Result
- Month-end `merge_silver` went from 71 to 19 minutes. The term-history shuffle per run went from about 48 GB to about 35 MB (not zero). Bronze files per claim table-hour went from about 60 to about 12.
- Gold on 4 May went out late and not wrong, with no rerun.
- Not a controlled comparison: the cluster autoscales, and DMS sizing, auto-compaction, weekly maintenance, the Z-order and a later stored-key rebuild shipped around the prune. He credits the 71 to 19 to the set of changes and the shuffle drop to the prune.
- 48 GB is the table on disk, 2 MB is the key list, and 35 MB is what Spark measured as the broadcast input.

## Details
- How did you rule out skew? -> A key-frequency query. The hot policy had 5,812 change rows on the claim side but joined a few term rows, so the skewed side was small and under the 256 MB split floor.
- Does the join strategy change the output? -> No. Both give the same LEFT OUTER result. Only row order differs, and the guard makes order irrelevant.
- Would your checks catch a prune that dropped matching rows? -> Not as an error. Those claims would defer and key accounting still passes. Only a lower matched share shows it. The old and new plan on one frozen batch would show it.
- How did OPTIMIZE stay off the MERGE? -> By start time, Sunday at 02:00, outside the close window and ahead of the 04:15 reconciliation and 04:45 gold build.
- Why not salt the hot policy? -> The hot key sat on the small claim side, under the split floor, so salting would have fixed nothing.
- Why keep the LEFT OUTER join? -> An inner join plus an anti-join cannot broadcast the claims side and would change the deferral path.
