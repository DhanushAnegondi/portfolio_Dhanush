---
slug: current-role-governed-gold-publish-gate
kind: story
role: current-role
title: One governed gold layer: dbt metrics and a publish gate
tags: [dbt, data quality, metric definitions, testing, bi governance, tableau, release control, publish gate, databricks, delta lake, airflow, reconciliation, stakeholder alignment, claims, kpi]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-003.md
---
# One governed gold layer: dbt metrics and a publish gate

## Summary
KPI logic lived in Tableau calculated fields, so claims operations and finance showed different numbers for the same metric. He wrote one contract card per metric with its owner (grain, keys, definition, acceptance query), built the dbt Core gold models on silver, and added a release path that stages tables in `gold_candidate` and publishes only after a gate passes. Old and new ran side by side for four weeks with a daily diff before the BI cutover on 8 December 2025.

## How it worked
- Contract card per metric, written with the definition owner in claims operations, finance or actuarial. He writes the card; the owner decides what the metric means. Where two owners differed, the number settled it and the agreed definition went into the card.
- dbt Core gold models on silver include `claims_summary_daily`, `reserve_movement_daily`, `claim_cycle_time_daily`, `open_claim_aging_daily`, `adjuster_workload_daily` and `loss_ratio_monthly`. Tests cover uniqueness on the grain, reserve roll-forward, valid status sequence, and earned never above written.
- A reconciliation DAG runs at 04:15: Q09 disposition accounting per batch, and Q10, a paid-loss ledger control that compares signed paid loss by business date with zero tolerance. Claims finance owns the control definition.
- The gold publish DAG runs at 04:45. dbt builds `gold_candidate` and tests it on real data. A failed gate stops before any copy. The publish step writes a manifest, copies each table from its pinned version into `gold`, and moves one release pointer in a single MERGE.
- A reader check runs before Tableau extracts refresh. Tableau points only at `gold.*` and holds no KPI logic.
- The copy is per table, so a mid-copy failure leaves a mixed state for direct SQL readers. Rerunning the same release id skips finished tables and completes the rest. A version-keyed view per release would remove the window; he did not build it because the copy takes about 3 minutes before 06:00 ET.
- Known gap he did not close: Q09 and the dbt build can read slightly different silver inputs when a merge commits between them. The manifest records the silver versions read.

## Result
- One tested definition per KPI, and a failed check keeps the prior release. Gold publishes by 06:00 ET, extracts by 06:30, dashboards by 07:00.
- Actuarial signed off `loss_ratio_monthly` as authoritative on 22 May 2026. The old overwrite table was dropped on 15 January 2026.
- November 2025: a TPA column rename was rejected at ingest and the gate kept `claims_ops` on the prior release until the fix published at 11:40 on 4 November. Finance was not on hold.
- Saturday 27 June 2026: the join-key incident had no failed check, so he put `claims_finance` on hold by hand at 09:55. The controller signed off at 16:10 on Monday. `claims_ops` published without the deferred legacy claims until the backfill. `premium` was never on hold.

## Details
- Why a candidate schema and a pointer? -> dbt writing straight to `gold` can show a half-failed build. Staging, copying pinned versions and moving one pointer lets the set roll back together.
- Does moving the pointer roll back `gold`? -> No. A rollback is the same publish for the prior release: copy each table from its pinned versions, move the pointer in one MERGE, run the reader check.
- Can readers see a mix of releases? -> Yes, in a failed or running copy, direct SQL readers and the live review workbook can. Extracts cannot, because they wait for the reader check.
- How did you get owners to agree on definitions? -> One card per metric, written with the owner: grain, formula, an acceptance query. Where two owners differed, the number settled it and the pinned definition went into the contract card.
- What does a failure look like to consumers? -> The product whose check failed keeps its prior release. The November rename kept `claims_ops` back, the product carrying the renamed column.
- Who accepts a release? -> On a normal day nobody signs it; the gate decides. A manual hold is on-call's. A restating backfill needs the controller and the engineering manager.
