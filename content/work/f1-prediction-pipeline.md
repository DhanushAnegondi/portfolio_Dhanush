---
slug: f1-prediction-pipeline
title: F1 prediction pipeline
summary: A two-source Formula 1 warehouse in DuckDB that feeds a five-model bake-off for race winner, pole and podium, served through Observable and Streamlit dashboards.
kind: Personal portfolio project
repo: https://github.com/DhanushAnegondi/F1_Prediction_pipeline
highlights:
  - "Laps, results, weather, stints and pit data for 2023 to 2026 come in from two independent sources, fastf1 and the OpenF1 REST API, and are never blended."
  - "A third-normal-form DuckDB warehouse holds the dimensions and facts, with read-optimized marts on top."
  - "A five-model bake-off (LightGBM, XGBoost, RandomForest, GradientBoosting, LogisticRegression) for race winner, pole and podium picks the best model per target by leave-one-round-out cross-validation."
stack:
  - Python
  - DuckDB
  - SQL
  - scikit-learn
  - LightGBM
  - XGBoost
  - Observable Framework
  - Streamlit
derived_from: kb/projects/f1-prediction-pipeline.md
diagrams: []
---

# F1 prediction pipeline

A personal portfolio project, not employer work. The code is public: https://github.com/DhanushAnegondi/F1_Prediction_pipeline

## Problem

I wanted an end-to-end project with real data from two independent sources that stay separate, a proper warehouse model, and a prediction step that sits on top of it with features that cannot see the race they are predicting.

## What I built

- Ingestion of laps, results, weather, stints and pit data for 2023 to 2026 from two independent sources, fastf1 and the OpenF1 REST API. They are never blended: every fact row carries a `source` tag and analytics choose one explicitly.
- A third-normal-form DuckDB warehouse with driver, team, circuit and session dimensions and result, lap, stint, pit and weather facts. Read-optimized marts sit on top for standings, sector delta against the session best, race progression, stint strategy and tyre degradation. The transforms are plain SQL, run in order, with row-count validations.
- Leakage-safe features. Season-form aggregates use only rounds strictly before the target round, plus practice pace.
- A five-model bake-off (LightGBM, XGBoost, RandomForest, GradientBoosting, LogisticRegression) for three targets: race winner, pole and podium. The best model per target is chosen by leave-one-round-out cross-validation, and the winner is Platt-calibrated.
- An incremental, idempotent orchestrator that detects which sessions of a race weekend exist and runs the matching phase.
- An Observable Framework site with seven pages and a Streamlit app.

## Architecture

The flow, left to right: fastf1 and OpenF1 land as raw Parquet, staging views clean them, dimensions and facts hold the 3NF model, marts serve reads, features feed the bake-off, and the marts and predictions feed the dashboards. The repository draws this as a text diagram and has no image of it, so none is shown here.

## Evidence

Measured on 2026-06-12, on rounds 2 to 6 of the 2026 season.

| Claim | Measured | Proof |
|---|---|---|
| The podium model discriminates in cross-validation | LightGBM, leave-one-round-out: AUC 0.8611, log-loss 0.3271, on 110 training rows from rounds 2 to 6 | `data/models/cv_results.json` |
| The bake-off picks a model per target | best cross-validated AUC: podium LogisticRegression 0.8793, race winner RandomForest 0.9867, pole XGBoost 0.9695 | `data/models/model_leaderboard.parquet` |
| The training sample is small | positives in training: podium 15, win 5, pole 5. Predicted event: 2026 Spanish GP (Round 7), 23 drivers | `data/models/train_test_info.json` |
| Deep time-series models do not beat the simpler ones | backtest MAE in finishing positions on 78 points: DLinear 4.347, NHITS 5.034, PatchTST 4.174 | `data/models/deep_ts_metrics.parquet` |
| A data-truth bug was found and pinned by a test | driver identity was keyed on car number, which the champion reuses, so VER was collapsed into NOR; keyed on driver code instead, 2025 standings read NOR 394 points, VER 389 | `ledger/2026-06-12/changes.md` |

15 tests passed after that fix, covering dimension uniqueness, no fact fan-out, source separation, the feature-leakage guard and driver identity.

## Stack

Python 3.12, fastf1, OpenF1, Parquet, DuckDB, SQL, scikit-learn, LightGBM, XGBoost, SHAP, MLflow, Observable Framework, Streamlit, pytest.

## Honest limits

- Five rounds and 110 rows is a small sample, with only 5 race-winner positives. The cross-validated AUCs of 0.9867 and 0.9695 come from that sample and should not be read as accuracy on future races.
- The repo records predictions but no predicted-versus-actual result for the Spanish GP, so I claim none.
- I focused on the 2026 season on purpose because of the regulation reset. Older seasons are context, not predictors.
- The cloud version in the README (S3, Snowflake, dbt, Airflow) is a migration map. It was not built.
