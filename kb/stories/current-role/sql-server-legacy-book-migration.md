---
slug: current-role-sql-server-legacy-book-migration
kind: project
role: current-role
title: SQL Server legacy book migration into the same medallion path
tags: [migration, sql server, sftp, pyspark, delta lake, airflow, bronze silver gold, data integration, acquired book, policy, billing, premium, mapping, backfill, insurance]
sources:
  - drive:Experience_KB_foundation/companies/01/projects.md
---
# SQL Server legacy book migration into the same medallion path

## Summary
An acquired book keeps policy and billing records in SQL Server 2019. A separate pipeline would have created two sources of truth for premium data, and policies split across legacy and current systems would have needed a merge layer anyway. He normalized the legacy data at the bronze boundary and ran the same conformance code on both sources. The legacy-book track ran from 2026-04-06 to 2026-06-26.

## How it worked
- A SQL Server nightly delta export (CSV gzip plus a control file, daily 02:00 ET) goes by SFTP to S3 under `source=sql_server_legacy`. The ingest DAG (`30 2 * * *`) waits on the control file with an `S3KeySensor` and a 10,800 second timeout, keyed on `data_interval_end` because for a daily cron `ds` is the previous day.
- Source-aware column mapping sits in a config file at the bronze boundary, so legacy rows share the columns of current-system rows after mapping. A column change is a reviewed merge request.
- Legacy rows land in the same bronze policy and billing tables, tagged `source_system='sql_server_legacy'`, and flow through the same silver and gold models.
- Business-key resolution matches on policy number and term number. Legacy display numbers resolve through an alias table, so one policy has one key across namespaces.
- The order key puts a source rank ahead of the timestamp: a current-system row has rank 2 and a legacy row rank 1. A current-system record always beats a legacy record for the same policy and term. Inside one source, the later extract wins. A later legacy export does not overwrite a current-system row.
- The conformed event class runs on normalized columns, so gold does not know the origin system.
- The one-time history load was 92 M rows in April 2026 (9.4 M term versions). The daily delta is 45,000 rows.
- `LEGACY_ACQ` enters the conformed denominator from the June close. For the May close, finance carried its earned premium as a manual line from the legacy platform team's file.

## Result
- Legacy and current books flow through one medallion path with no merge layer.
- 6,108,442 pre-2016 legacy term rows sit in `silver.policy_term_history`.
- The alias table `silver.legacy_policy_alias` holds 41,870 display numbers over 38,612 policies.

## Details
- Why not a second pipeline? -> Two pipelines would make two sources of truth for premium data. He normalized at the bronze boundary and ran the same conformance code on both sources.
- What if a legacy and a current row exist for one policy term? -> The current-system row wins, because the source rank leads the order key.
- What happens on a rerun of the same file? -> It carries the same keys and changes nothing.
- How does a bad column mapping roll back? -> The mapping file lives in the repository, so it goes back with the previous release tag, and gold goes back as a set by publishing the prior release again.
- What alerts? -> A failed completeness check fails the DAG, and a control-file sensor timeout goes to the failure callback and pages.
