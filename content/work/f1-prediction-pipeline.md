---
slug: f1-prediction-pipeline
title: F1 prediction pipeline
summary: A Formula 1 warehouse in DuckDB, fed by fastf1 and OpenF1, that feeds a five-model bake-off for race winner, pole and podium, served through Observable and Streamlit dashboards.
kind: Personal portfolio project
repo: https://github.com/DhanushAnegondi/F1_Prediction_pipeline
highlights:
  - "Laps, results, weather, stints and pit data for 2023 to 2026 come in from independent sources, fastf1 and the OpenF1 REST API, and are never blended."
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

I wanted an end-to-end project with real data from independent sources that stay separate, a proper warehouse model, and a prediction step that sits on top of it with features that cannot see the race they are predicting.

## What I built

- Ingestion of laps, results, weather, stints and pit data for 2023 to 2026 from independent sources, fastf1 and the OpenF1 REST API. They are never blended: every fact row carries a `source` tag and analytics choose one explicitly.
- A third-normal-form DuckDB warehouse with driver, team, circuit and session dimensions and result, lap, stint, pit and weather facts. Read-optimized marts sit on top for standings, sector delta against the session best, race progression, stint strategy and tyre degradation. The transforms are plain SQL, run in order.
- Driver identity keyed on the stable driver code, not the car number, because car numbers are reused across seasons. A regression test enforces it.
- Leakage-safe features. Season-form aggregates use only rounds strictly before the target round, plus practice pace.
- A five-model bake-off (LightGBM, XGBoost, RandomForest, GradientBoosting, LogisticRegression) for race winner, pole and podium. The best model per target is chosen by leave-one-round-out cross-validation, and the winner is Platt-calibrated.
- An incremental, idempotent orchestrator that detects which sessions of a race weekend exist and runs the matching phase.
- An Observable Framework site and a Streamlit app.

## Architecture

The flow, left to right: laps, results, weather, stints and pit data come in from fastf1 and OpenF1 and are never blended; a third-normal-form DuckDB warehouse holds dimensions and facts; marts serve reads; leakage-safe features feed the bake-off; and the marts and predictions feed the Observable Framework site and the Streamlit app. The repository draws this as a Mermaid flowchart and has no image of it, so none is shown here.

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| The bake-off compares models fairly on a small sample | 5 models for race winner, pole and podium, each judged by leave-one-round-out cross-validation so no round is scored by a model that saw it | README |

This project has no published score. The training data is a small sample from the current season, so a score from it would not say how the model does on future races. An experimental deep time-series track is in the repo for comparison, and the README says it does not beat the simpler models.

## Stack

Python, fastf1, OpenF1, Parquet, DuckDB, SQL, scikit-learn, LightGBM, XGBoost, SHAP, MLflow, Observable Framework, Streamlit, pytest.

## Honest limits

- The training sample is small, so cross-validated scores from it should not be read as accuracy on future races.
- I do not claim a predicted-versus-actual result for any race.
- I focused on the 2026 season on purpose because of the regulation reset. Older seasons are context, not predictors.
- The cloud version in the README is a migration design. It was not built.
