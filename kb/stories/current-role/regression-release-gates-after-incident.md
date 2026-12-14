---
slug: current-role-regression-release-gates
kind: story
role: current-role
title: Regression and release gates that catch the incident class
tags: [testing, ci cd, release safety, regression tests, lint, pytest, pyspark, spark, blameless review, learning from failure, test realism, quality gate, change management, claims]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-011.md
---
# Regression and release gates that catch the incident class

## Summary
In June 2026 a join-key change of his passed review, unit tests and QA, and broke production on the first morning legacy policy numbers arrived. His unit test compared against a Python twin of the regex, and the twin returns `None` where Spark's `regexp_extract` returns an empty string. QA, a masked 90-day subset, had no pre-2016 legacy number. After the incident he asked why it reached production. Each answer became a control in CI, an alarm or a runbook.

## How it worked
- The join lint, `tools/lint_inner_joins.py`, flags a `regexp_extract` join key without `nullif`. Spark returns an empty string on no match, so every non-matching row gets the same key and piles onto one hot key. `nullif` makes them NULL, which never matches.
- The twin rule: every Python predicate twin has a test that runs the Spark expression on the same inputs and compares.
- The plan test uses a blank-key fixture and asserts the executed plan shows `BroadcastHashJoin LeftOuter` with the pruned term side under the 64 MB broadcast setting.
- A QA fixture, `legacy_policy_numbers.json`, was added to the curated edge cases.
- A non-retryable hot-key guard, `assert_no_hot_key`, fails above 50,000 term rows per key.
- He ran the lint report-only for a week, fixed the existing hits himself, then made it blocking.
- The lag alarm tightened in release `rel-2026.07.16-1`: sampled every 15 minutes, Slack at 75, page at 90.
- CI stages on every merge request: lint (ruff, mypy, sqlfluff, bandit, detect-secrets), tests on local Spark 3.5 with a DAG import check and contract tests, a build in a pinned image, then validate (`bundle validate`, `dbt compile`, `terraform plan`). He contributes gates and does not run the runners.
- Production is a manual job behind a change record, Tuesday or Thursday 10:00 to 12:00 ET, with a month-end freeze for finance products. An emergency fix still passes lint, tests, build and validate.
- Why the tests missed it: for 18 days nothing on the claim side produced an empty key, so the term prune removed those rows every hour and every run looked normal.

## Result
- A regex join key that returns an empty string is now caught at review by the lint, in CI by the twin-against-Spark test and the blank-key plan test, on a QA sample by the legacy fixture, and at run time by the hot-key guard.
- The guard pages in about 6 minutes instead of burning three 40-minute attempts.
- Every incident review produces a control with an owner and a due date.
- For consumers in June: finance saw no wrong number and waited. Claims operations and premium's producer loss ratio were short the deferred claims until the Monday backfill.

## Details
- What did your local test assert that Spark did differently? -> That a non-matching input gives `None`. Spark gives an empty string. The parity test runs the real Spark expression on the same inputs, including the missing-format fixture.
- How does the prevention stop it on an ordinary QA sample? -> The lint flags the code, the plan test uses a blank-key fixture that does not depend on the QA data, and the QA fixture adds legacy numbers. The production guard is the last layer.
- What does the plan test assert? -> The executed plan shows a broadcast hash join with the pruned term side under the threshold, using the blank-key fixture.
- Why not roll back to the previous tag? -> The previous tag is the one carrying the empty key. The hotfix and replay were the way back.
- Your hotfix is urgent during close; what still runs? -> Lint, tests, build and validate. The secondary reviews, the manager's approval in the ticket replaces the change record, a release-group member runs the prod job, smoke runs after, and CAB reviews next Thursday. The data hold and the controller's sign-off are separate.
- Why did the lint need a report-only week? -> Existing code had hits, and a blocking lint would have stopped unrelated merges.
- What do you not own here? -> The runners, the cluster and the scheduler. He contributes the gates.
