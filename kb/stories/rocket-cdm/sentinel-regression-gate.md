---
slug: rocket-cdm-sentinel-regression-gate
kind: story
role: rocket-cdm
title: Sentinel regression gate for shared SQL on a Snowflake warehouse
tags: [testing, regression tests, ci cd, gitlab, snowflake, sql, release safety, merge gate, data quality, stakeholder buy-in, minus, airflow, test design, false positives, shared views]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-007.md
---
# Sentinel regression gate for shared SQL on a Snowflake warehouse

## Summary
Before Sentinel, a shared SQL change reached the production warehouse through a manual merge and a senior engineer reading it, and business users saw breakage first in Power BI. A typical case was a WHERE clause dropped while refactoring a shared view that three aggregations depend on, found about four hours later when Finance raised a Tier 1. Sentinel was the team's regression framework. He owned a component: the SQL test cases and part of the GitLab merge-gate integration, so a failing test blocks the promotion from `regression` to `master`.

## How it worked
- The warehouse was roughly 15 TB across about 600 tables in Snowflake, with Airflow on EC2 in dev, QA and prod. The branch path is feature branch, development, `regression`, then `master`. Promotion from `regression` to `master` is the only path with deployment permissions for the repositories under the gate. Deploy is pull-based, by a host-level job owned by DBRE and Infrastructure.
- Sentinel runs only the test cases mapped to the changed repository: 3-5 minutes for one repository, against 30+ minutes for the full suite. A slow gate gets routed around, so scoping keeps it used. The full suite runs at major release windows.
- SQL tests pass when they return zero rows, with the pattern curated `MINUS` expected baseline. He wrote `marketing_cost_daily_totals_regression` on the marketing cost table. MINUS beats `COUNT(*)` because it returns the differing rows. Where a vanished row is the failure, the case also runs the reverse direction with a row-count floor.
- Process-trigger tests were the team's harness. Phase 2, an API reconciliation against Everflow, was designed and never ran.
- Each test writes a row to `sentinel_test_run_log`. GitLab checks the log for the current `run_id` before it allows the promotion, so an older pass cannot release a newer change and a run with no rows is no pass.
- Two problems after the first suites. Early tests used baseline snapshots, and daily data legitimately changes, so they gave false positives. He helped split them: structural tests on a controlled synthetic dataset catch logic changes, and behavioral tests on a narrow rolling window are a sanity net. Separately, some engineers merged straight to master to avoid failed runs.
- With the team lead he made the gate the only deploy path, after scoping to 3-5 minutes and the split were in place. The team lead changed the GitLab protected-branch setting.
- He proved the gate by removing a WHERE clause on purpose. The structural test failed and GitLab blocked the merge.
- Not under the gate: the Lambda validator, `cdm_db_utils` and other shared libraries, the RTP producer, the Meta CAPI DAG and Terraform. They took a merge request and dev and QA runs.

## Result
- A change to a shared view could no longer reach `master` without its repository's mapped tests passing, for the repositories under the gate.
- Scoped runs finished in 3-5 minutes against 30+ for the full suite.
- The deliberate WHERE-clause removal was blocked before merge.
- Phase 1 aimed at 15% fewer historical Tier 1 issues, with 25% fewer reported Tier 1 issues expected long term. These are targets in the record, not measured outcomes.
- The gate guards logic changes, not data arrival.

## Details
- Why MINUS and not `COUNT(*)`? -> MINUS gives row-level evidence of what differs, so a data issue and a logic issue separate immediately. `COUNT(*)` says something changed, not what. The cost is stale baselines.
- What does one-way MINUS miss? -> It cannot see a row that vanished from curated, and Snowflake has no MINUS ALL, so a duplicated identical row collapses. Those cases run the reverse direction and carry a row-count floor, and add a key-uniqueness assertion or grouped count comparison where keys could trade multiplicities.
- What happens if Sentinel never runs or writes no rows for that `run_id`? -> The gate looks for a passing result for the current `run_id` and every mapped test, so no rows means no pass and the promotion stays blocked.
- How did you prove the gate worked? -> He removed a WHERE clause from a shared view on purpose. The structural test failed and GitLab blocked the merge.
- Why split structural from behavioral tests? -> Daily data legitimately changes, so baseline snapshots failed with no defect. Structural tests fix the input, so a failure is a logic change.
- Who pushed back, and on what? -> Engineers, on the lock: a slow gate and a noisy test blocking a fix. He answered with scoped runs and the structural and behavioral split before the lock went on.
