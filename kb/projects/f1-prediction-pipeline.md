---
slug: f1-prediction-pipeline
kind: project
sources:
  - owner-notes:f1-readme
  - owner-notes:f1-cv-results
  - owner-notes:f1-model-leaderboard
  - owner-notes:f1-train-test-info
  - owner-notes:f1-deep-ts-metrics
  - owner-notes:f1-ledger-changes
---

# F1 prediction pipeline

## What it is
- A personal portfolio project built end to end: data engineering plus a modelling step. Not employer work (README footer: "Built as an end-to-end data-engineering portfolio project").
- Repo visibility: public. GitHub: https://github.com/DhanushAnegondi/F1_Prediction_pipeline
- Built in June 2026. The measured files below are dated 2026-06-12 (ledger/2026-06-12/changes.md).

## What it does
- Ingests laps, results, weather, stints and pit data for 2023 to 2026 from two independent sources, fastf1 and the OpenF1 REST API. The sources are never blended: every fact row carries a `source` tag and analytics choose one explicitly (README).
- Models the data in a third-normal-form DuckDB warehouse (driver, team, circuit and session dimensions; result, lap, stint, pit and weather facts), then builds read-optimized marts such as standings, sector delta against the session best, race progression, stint strategy and tyre degradation (README).
- Builds leakage-safe features: season-form aggregates use only rounds strictly before the target round, plus practice pace (README).
- Runs a 5-model bake-off (LightGBM, XGBoost, RandomForest, GradientBoosting, LogisticRegression) for three targets: race winner, pole position and podium. The best model per target is chosen by leave-one-round-out cross-validation, and the winning model is Platt-calibrated on out-of-fold predictions (README).
- Serves the results through an Observable Framework site (seven pages) and a Streamlit app (README).
- The orchestrator is incremental and idempotent. It detects which sessions of a race weekend exist and runs the matching phase: baseline after practice, after qualifying, after the race (README).
- Track B in the README is a paper migration map (S3, Snowflake, dbt, Airflow or Prefect, MLflow). It is a design, not something that was built or run.

## Measured results (files dated 2026-06-12; training data is rounds 2 to 6 of the 2026 season)
- Training set: 110 rows from rounds 2 to 6, leave-one-round-out cross-validation, 5 models, 3 targets. Positives in the training set: podium 15, win 5, pole 5. Predicted event: 2026 Spanish GP (Round 7), 23 drivers (proof F1_Prediction_pipeline/data/models/train_test_info.json).
- Podium, LightGBM, leave-one-round-out CV: AUC 0.8611, log-loss 0.3271 (proof data/models/cv_results.json).
- Bake-off leaderboard, cross-validated AUC, best per target: podium LogisticRegression 0.8793; race winner RandomForest 0.9867; pole XGBoost 0.9695 (proof data/models/model_leaderboard.parquet).
- Experimental deep time-series track, backtest on 78 evaluation points, MAE in finishing positions: DLinear 4.347, NHITS 5.034, PatchTST 4.174. The README states these models do not beat the calibrated gradient-boosting and linear models on this small problem, and they are included for comparison (proof data/models/deep_ts_metrics.parquet).
- Tests: 15 passing after the driver-identity fix, including a regression test that VER appears in the 2025 standings (ledger/2026-06-12/changes.md). The tests cover dimension uniqueness, no fact fan-out, source separation, the feature-leakage guard, driver identity and the bake-off output contract (README).

## A bug worth telling
- Driver identity was first keyed on car number. The reigning champion runs number 1, so the number is reused across seasons, and VER (2025 runner-up) was mislabelled and collapsed into NOR. The fix keys `dim_driver` on the stable driver code and adds the regression test. After the fix the 2025 standings read NOR P1 (394 points), VER P2 (389 points, 8 wins), PIA P3 (ledger/2026-06-12/changes.md).

## Stack (README)
- Python 3.12, fastf1, OpenF1 REST, Parquet, DuckDB, SQL transforms run in order with row-count validations, scikit-learn, LightGBM, XGBoost, MLflow (local), SHAP, Observable Framework with Observable Plot, Streamlit, pytest.

## Honest limits
- The training sample is small: 5 rounds, 110 rows, and only 5 race-winner positives. The cross-validated AUCs of 0.9867 and 0.9695 come from that sample and should not be read as accuracy on future races.
- The repo records the predictions but no predicted-versus-actual result for the Spanish GP. No such number is claimed.
- The 2026 season focus is deliberate because of a regulation reset, so older seasons are context, not predictors (README).
- Track B (cloud) was not built.
- No architecture image exists in the repo. The README draws it as a Mermaid flowchart, so no image is published on this site for this project.
