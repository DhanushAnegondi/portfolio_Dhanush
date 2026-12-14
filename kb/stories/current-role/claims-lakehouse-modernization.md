---
slug: current-role-claims-lakehouse-modernization
kind: project
role: current-role
title: Claims lakehouse modernization: guarded MERGE, history tables, governed gold
tags: [lakehouse, databricks, delta lake, pyspark, dbt, airflow, tableau, medallion, bronze silver gold, merge, idempotency, reconciliation, release control, insurance, claims, architecture]
sources:
  - drive:Experience_KB_foundation/companies/01/projects.md
---
# Claims lakehouse modernization: guarded MERGE, history tables, governed gold

## Summary
When he joined in September 2025, claims current state was a single overwrite table. A late or re-sent correction file overwrote newer values, reserve movement could not be recovered, and KPI logic sat in Tableau calculated fields, so two dashboards showed different numbers for the same metric. He built a medallion path on S3, Databricks and Delta with a guarded MERGE, append-only history, row-level reconciliation, dbt gold models and a staged publish. The platform itself was inherited and Platform Engineering owns it. The guard, the current-plus-history split and the release path are his.

## How it worked
- Landing stays immutable Parquet and CSV exactly as DMS and the partners wrote it, so any bronze table can be rebuilt from it. Bronze is append-only with a metadata contract on every table. Schema drift or a null claim or policy number quarantines the whole batch.
- The guarded MERGE on `silver.claims_current` matches on `(source_namespace, claim_number)` and updates only when the incoming order key is strictly greater. Order keys compare only inside one namespace. A stale correction is skipped, and a rerun of the same partition changes nothing. Deletes are tombstones.
- Each batch is collapsed to the latest row per key before the MERGE. The same key and order key with different payload hashes go to `IDENTITY_CONFLICT` quarantine.
- History tables append with insert-if-absent on source event ids, so one payment that arrives by CDC and by stream is one history row.
- Reconciliation does row-grain accounting per batch. Every bronze change row gets exactly one disposition: applied, superseded, duplicate, stale, deferred or quarantined. PASS means zero unexplained. Row-count equality stopped being valid once several changes per key landed.
- dbt Core gold models on Databricks, with tests on the grain, and Tableau repointed to gold only.
- Release path: dbt builds and tests `gold_candidate`, a manifest pins versions, each table is copied into `gold`, one pointer moves, and a reader check runs before Tableau refreshes. A failed gate leaves every reader on the prior release.
- A manual backfill DAG covers scoped recovery by load date, at most 31 dates and a change record.
- Four writers touch `silver.claims_current`. He chose serializable isolation and no deletion vectors, so the first commit wins and Airflow's retry reruns the loser. Correctness rests on the guard and the commit check, not on the one-slot pool.
- Stack: S3, Databricks (DBR 15.4 LTS, Photon), Delta Lake, PySpark, Spark SQL, dbt Core 1.8, Airflow, Unity Catalog, Tableau, GitLab, pytest.

## Result
- Late and resent corrections no longer overwrite newer state.
- `silver.claims_current` is 16.2 M rows (9 GB). `silver.claim_financial_transactions` is 640 M rows (85 GB). `silver.claim_status_history` is 190 M rows (22 GB). All `gold.*` is about 40 GB.
- dbt gold build takes 25 to 35 min and publish takes 3 min. Gold is published by 06:00 ET, Tableau extracts are done by 06:30 and dashboards are ready at 07:00.
- Reserve movement exists for the first time and is traceable claim by claim. There is one tested definition per KPI.
- Dual run for four weeks, BI cutover on 2025-12-08, old table dropped on 2026-01-15.

## Details
- Why current plus history in two tables? -> MERGE-only loses the path. Append-only current makes every read need a window. The extra serving copy (`gold` beside `gold_candidate`, about 40 GB and 3 minutes per publish) is the price of stale-not-wrong.
- Why a strict greater-than guard? -> Unconditional `UPDATE SET *` lets a stale file overwrite newer data, and a post-hoc dedup hides stale writes.
- Why stage in `gold_candidate` and copy by pointer? -> A failed model is never visible, and a release can be rolled back as a set.
- Which part is yours? -> The guard, the current and history split, and the release path. The platform was inherited and Platform Engineering owns it.
- Known gap? -> A reconciliation run at 04:15 and a dbt build at 04:45 can read slightly different silver if a merge commits between them. The manifest records the silver versions read. Pinned versions from reconciliation into dbt would close it and are not built.
