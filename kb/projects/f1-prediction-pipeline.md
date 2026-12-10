---
slug: f1-prediction-pipeline
kind: project
sources:
  - owner-notes:f1-readme
---

# F1 prediction pipeline

## What it is
- A personal portfolio project built end to end: data engineering plus a modelling step. Not employer work (README footer: "Built as an end-to-end data-engineering portfolio project").
- Repo visibility: public. GitHub: https://github.com/DhanushAnegondi/F1_Prediction_pipeline

## What it does
- Ingests laps, results, weather, stints and pit data for 2023 to 2026 from two independent sources, fastf1 and the OpenF1 REST API. The sources are never blended: every fact row carries a `source` tag and analytics choose one explicitly (README).
- Models the data in a third-normal-form DuckDB warehouse (driver, team, circuit and session dimensions; result, lap, stint, pit and weather facts), then builds read-optimized marts such as standings, sector delta against the session best, race progression, stint strategy and tyre degradation (README).
- Driver identity is keyed on the stable driver code, not the car number, because car numbers are reused across seasons. This is enforced and regression-tested (README).
- Builds leakage-safe features: season-form aggregates use only rounds strictly before the target round, plus practice pace (README).
- Headline number: a 5-model bake-off (LightGBM, XGBoost, RandomForest, GradientBoosting, LogisticRegression) for race winner, pole position and podium. The best model per target is chosen by leave-one-round-out cross-validation, and the winning model is Platt-calibrated on out-of-fold predictions (README).
- Serves the results through an Observable Framework site and a Streamlit app (README).
- The orchestrator is incremental and idempotent. It detects which sessions of a race weekend exist and runs the matching phase: baseline after practice, after qualifying, after the race (README).
- An experimental deep time-series track (DLinear, NHITS, PatchTST) is included for comparison. The README states these models do not beat the calibrated gradient-boosting and linear models on this small problem (README).
- Tests cover dimension uniqueness, no fact fan-out, source separation, the feature-leakage guard, driver identity and the bake-off output contract (README).

## Stack (README)
- Python, fastf1, OpenF1 REST, Parquet, DuckDB, SQL transforms run in order, scikit-learn, LightGBM, XGBoost, MLflow (local), SHAP, Observable Framework with Observable Plot, Streamlit, pytest.

## Honest limits
- The training sample is small: the README calls the current-season data a small sample, which is why it uses leave-one-round-out validation. Cross-validated scores from it should not be read as accuracy on future races.
- No predicted-versus-actual result for a race is claimed here.
- The 2026 season focus is deliberate because of a regulation reset, so older seasons are context, not predictors (README).
- The cloud version (Track B) is a design for swapping the local stack for cloud services. It was not built.
- No architecture image exists in the repo. The README draws it as a Mermaid flowchart, so no image is published on this site for this project.
