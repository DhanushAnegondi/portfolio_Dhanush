---
slug: current-role-regulatory-review-gate-pii
kind: story
role: current-role
title: The regulatory review gate and PII controls in Unity Catalog
tags: [governance, security, compliance, unity catalog, pii, column masks, row filter, access control, audit, databricks, airflow, dbt, sha-256, s3, regulatory reporting, sign-off, design trade-offs]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-012.md
---
# The regulatory review gate and PII controls in Unity Catalog

## Summary
The regulatory reporting team files state reports, and their support extracts were ad hoc: no as-of date, no review state, no audit, a copied SQL file per state. He built a gate around them. Every extract carries an as-of date and starts as a draft. A reviewer approves through a Databricks job, and the approval binds the draft id and a SHA-256 of the draft file's bytes. On the same platform he wrote the Unity Catalog masks and a business-unit row filter for claimant data, while Data Governance owned the policy and the groups.

## How it worked
- Scale: 2 report types by 23 states a quarter, 46 extracts, for two business units. Claimant PII was visible to anyone with table access. Data Governance and Stewardship is a team of three.
- A DAG on cron `0 6 12 1,4,7,10 *` (06:00 ET) builds all 46 drafts, writes each to a staging prefix, computes the SHA-256 and records a DRAFT row that shows in a live review-queue workbook owned by BI and Reporting.
- A reviewer acts through a Databricks job that allows only DRAFT to APPROVED or REJECTED. No person has UPDATE grants on the status table. The job runs as a service principal, so its first task reads its own run through the Jobs API, takes the triggering user as the reviewer and rechecks that user's group membership.
- The approval binds one draft id and one hash, not a date and not an S3 version id. The delivery job checks the hash against the approval and writes with `If-None-Match: *`, so a second write to the same key fails with 412. Every delivery leaves an audit row.
- A rejected draft becomes a new draft with a new as-of date, through the same gate.
- The DAG waits on the status table with a sensor in reschedule mode, poke interval 1,800 seconds, timeout 14 days. He rejected a deferrable sensor (needs a triggerer process on the platform team's Airflow) and delivery triggered from the review job (it would give the reviewer-identity job a write path to delivery).
- Masks cover claimant name, SSN last four and contact on silver and bronze claims tables. A PII group and the pipeline principal see values. One row filter on business unit serves both units without copies.
- Masked tables cannot use time travel or clones. His way back for silver is a backfill from bronze, and for bronze a replay from the landing archive (Parquet for 90 days in S3, then Glacier Deep Archive).
- Pipeline compute is standard access mode on DBR 15.4 LTS, because dedicated mode reads a masked table but cannot write it. The row filter went live 2026-07-14.

## Result
- Delivery is blocked until a reviewer approves through the job. The delivery job writes only an object that matches the approved draft id and hash.
- The audit shows exactly what was sent and who approved it.
- The reviewers decide what to submit. He never decided, and the platform does not decide what is filed.
- Costs: review delay, and no version restore on masked silver and bronze.

## Details
- Why a job and not table UPDATE grants? -> Functions cannot run DML and direct updates have no transition check. A job enforces legal transitions, checks the caller and logs the reviewer.
- Who can approve, who delivers, who submits? -> A reviewer in the regulatory reviewers' group approves through the job. The constrained delivery principal writes only the prefix. The regulatory team submits and decides on supersession. On-call escalates and cannot approve.
- Why a new draft on rejection? -> A changed cutoff must never look like a minor correction, and the old extract stays as what was sent on that date.
- The audit insert crashes after delivery succeeds? -> The task fails and pages. The retry finds the object by draft id and hash, skips the write and inserts the audit row.
- What did the masks cost you? -> Time travel and clones on the masked tables. For silver the way back is a backfill from bronze. For bronze, a replay from landing.
- How does a pipeline write a masked table? -> Standard access mode on DBR 15.4 LTS as the Airflow principal, which the mask functions pass clear. Dedicated mode reads but cannot write.
