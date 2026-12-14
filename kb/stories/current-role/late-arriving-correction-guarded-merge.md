---
slug: current-role-guarded-merge-stale-tpa-file
kind: story
role: current-role
title: Late-arriving correction: a guarded Delta MERGE after a stale TPA file
tags: [delta lake, merge, idempotency, late-arriving data, data correctness, tpa, bordereau, incident, backfill, replay, databricks, pyspark, airflow, claims, reserves, order key]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-002.md
---
# Late-arriving correction: a guarded Delta MERGE after a stale TPA file

## Summary
On 14 October 2025, about six weeks after he joined, a TPA partner re-sent last week's correction file. Ingest accepted it and the unconditional update applied every row, so reserves for Texas and Oklahoma small commercial dropped by $1.38M overnight. He traced the drop from gold to silver to bronze, replaced the overwrite with a guarded Delta MERGE that updates only when the incoming order key is strictly greater than the stored one, and repaired the data in a set order. Gold was rebuilt and published by noon.

## How it worked
- Three TPA partners send claim files: a weekly bordereau at 06:00 ET (about 60,000 claim rows across the three) plus 3 to 8 correction files a week of 500 to 20,000 rows. The only ordering signal in a file is a valuation timestamp.
- The trailer total matches a resend, because the partner computes it from the same export, and nothing compared a file's valuation with what silver stored. No alarm of his fired. Claims finance saw the drop.
- Trace: reserve by state in the gold summary table, then 214 claims in `silver.claims_current` whose `last_event_ts` had gone backwards, then bronze, which is append-only and still held both the resend and the newer rows.
- Replaying only the resend would have repaired nothing, because the target already held the stale values and equal keys are no-ops. He seeded `src_order_key` from each row's stored valuation, froze the 214 keys by pausing the TPA merge for the repair window, replayed the bronze files with the newer valuations, then let the guard quarantine the resend as 214 stale rows.
- Each batch is split before the MERGE: rows older than the stored key are stale, newer rows are updates, equal rows are no-ops, absent keys are inserts.
- The order key is the valuation timestamp in UTC with millisecond precision, left-padded to 35 characters. Keys are compared only inside one source namespace.
- Rejected alternatives: greater-or-equal, a dedup after the write, a time-travel restore of silver, rolling gold back to the prior release.

## Result
- The merge refuses an older valuation, so a resend cannot undo newer state, and a rerun of the same partition changes nothing.
- Claims operations gold was low from the overnight publish until noon, then recovered the same day. Claims finance gold was rebuilt in the same repair and published by noon.
- The old Tableau overwrite table took the resend too and was not repaired. It retired at the BI cutover on 8 December.
- A stale-skip alert fires to Slack, not the pager, when stale skips exceed 0.5% of the rows in a batch.
- Limits: a partner that restamps genuinely old values defeats any order key. Quarantining an equal key with a different hash across batches is proposed, not built. A future-dated valuation check is proposed, not built.

## Details
- Why strict greater-than and not greater-or-equal? -> Equal keys mean the same event replayed, so updating only rewrites identical data. The rerun test compares batch id and ingest time too, so greater-or-equal would fail it.
- Why not dedupe after the fact? -> It hides stale writes, and every reader needs the window query. The guard stops the bad write.
- Two different payloads on one key? -> Inside one batch the collapse step quarantines it as `IDENTITY_CONFLICT`. Across batches it is skipped, with quarantine proposed.
- What if the valuation is NULL? -> The contract rejects the batch, so a NULL never inserts and cannot poison later comparisons.
- Why does the order key differ by source? -> Each source has its own trustworthy order: a valuation timestamp for TPA files, the DMS change sequence for CDC. Keys are compared only inside one namespace.
- Could the replay itself hurt? -> Not on ordering: a rerun changes nothing and an older row never wins. A replay counts its own stale rows, so the 0.5% alert is expected to fire.
