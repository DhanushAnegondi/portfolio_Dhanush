---
slug: projects-f1-race-prediction-pipeline
kind: project
role: projects
title: F1 race prediction pipeline: DuckDB warehouse, leakage-safe features and a model bake-off (personal project)
tags: [f1, formula 1, race prediction, machine learning, duckdb, lightgbm, xgboost, shap, calibration, platt, feature engineering, data leakage, pytest, fastf1, openf1, idempotent pipeline, 3nf, data warehouse, personal project, python]
sources:
  - drive:Experience_KB_foundation/resume-rules/base/resume-databricks.tex
  - kb/projects/f1-prediction-pipeline.md
---
# F1 race prediction pipeline: DuckDB warehouse, leakage-safe features and a model bake-off (personal project)

## Summary
The F1 prediction pipeline is a personal portfolio project built end to end, data engineering plus a modelling step. It is not employer work. It loads four F1 seasons from fastf1 and the OpenF1 REST API into a third-normal-form DuckDB warehouse, builds leakage-safe features and runs a five-model bake-off to forecast race winner, pole position and podium. It is a personal build, not production work.

## How it worked
- The pipeline is incremental and idempotent. Every fact row is tagged by source, so the two feeds never blend, and analytics choose one source explicitly.
- Driver identity is keyed on the stable driver code, not the car number, because car numbers are reused across seasons. This is enforced and regression-tested.
- Season-form features use only rounds strictly before the target round, plus practice pace. pytest guards enforce the leakage rule.
- The bake-off compares LightGBM, XGBoost, RandomForest, GradientBoosting and LogisticRegression. The best model per target is picked by leave-one-round-out cross-validation, and the winning model is Platt-calibrated on out-of-fold predictions.
- Results are served through an Observable Framework site and a Streamlit app. An experimental deep time-series track (DLinear, NHITS, PatchTST) is included for comparison, and the README states these models do not beat the calibrated gradient-boosting and linear models on this small problem.
- Stack: Python, SQL, DuckDB, LightGBM, XGBoost, SHAP, MLflow (local), pytest.

## Result
- The training sample is small. The README calls the current-season data a small sample, which is why it uses leave-one-round-out validation.
- Cross-validated scores should not be read as accuracy on future races. No predicted-versus-actual result for a race is claimed.
- The cloud version is a design, not a build.

## Details
- Why leave-one-round-out validation? -> The current-season sample is small.
- How does it prevent leakage? -> Season-form features use only rounds strictly before the target round, and pytest guards enforce it.
- Why key drivers on the driver code? -> Car numbers are reused across seasons.
- Does it claim a prediction accuracy? -> No. No predicted-versus-actual result for a race is claimed.
