---
slug: weatherwise
kind: project
sources:
  - owner-notes:rag-learning-weather-prediction-readme
  - owner-notes:rag-learning-weather-prediction-results-sprint-03-meta
  - owner-notes:rag-learning-weather-prediction-results-sprint-04-run-resume
---

# weatherwise

## What it is
- A personal learning and portfolio project, not employer work. It answers one question with real data: How often does a published forecast miss what actually happened, and what should you plan for instead? (README).
- Default city: Torrance, California. Other cities are one config line (README).
- Code: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction (the weather-prediction folder on the add/weather-prediction branch of the public RAG_Learning repository).
- Data: Open-Meteo, free and with no API key. Actuals come from the ERA5 archive, published forecasts from the previous-runs archive (as issued days earlier), live forecasts from the forecast API (README).

## What it does
- Collects what weather models forecast and what happened, measures the gap by days ahead, corrects the forecast where the data shows a correction helps, and gives every value a measured likely range (README).
- Headline number: the published forecast is off by 3 C or more about one day in twelve, even for tomorrow's high (README, "What it found for Torrance"; daily data since 2022, run 2026-11-15, proof RAG_Learning/weather-prediction/results/sprint-03/meta.json).
- Short range: per lead time, several methods compete (published as is, fixed correction by season, recent-bias correction, model average, a blend). A rolling test inside the training data picks one. A correction must beat the published forecast by a set margin or the published forecast is kept (README).
- On the last year of data, which the models had not seen, the correction helps lows far more than highs. At longer lead times, the published low runs too warm at night in Torrance, and the correction learns that and removes it (README).
- Further out: a seasonal normal with a warming trend plus a decaying anomaly. No public model has day-level skill that far out, so this is a seasonal expectation with a range, and for highs it is no better than the plain seasonal average (README).
- Storage and cleaning: Postgres in Docker with plain SQL files. Loads are repeatable. Cleaning rules reject impossible values, and rejected rows are listed (README).
- A site where the user types a temperature they saw and compares it with every forecast made for that day. The first live forecast issued each day is stored before the day happens (README).
- A planning assistant built with LangGraph that calls Claude through the API. It reads only fixed, typed SQL tools through a read-only database role with a query time limit. After the model answers, code compares every number and date in the answer with the tool results and the user's own words. A missing one gets one rewrite, then a refusal. Conversation state is saved after every step, so a killed run resumes without repeating a finished tool call (README; resume run 2026-11-15, proof results/sprint-04/run/resume.out).
- A daily run fetches data, checks how late it is and whether forecasts have drifted, and then forecasts. If drift is found it stops and waits for a person to approve or decline, even across restarts. Faults were injected on purpose (weather API down, late actuals, database restart) and each run ends where the README says it should (README, "Running it every day").
- A scored question set puts fixed questions to the live model and grades answers against the database. Its first run withheld correct answers because the number check treats a rounded figure as invented, and the instructions were then changed (README).

## Stack
- Python, Postgres in Docker, plain SQL, gradient boosting and linear correction with rolling-origin cross-validation, an LSTM for the longer range, LangGraph, the Claude API, a small web page, uv, pytest, ruff, sqlfluff (README).

## Honest limits (README, "Honest limits")
- "What happened" is a gridded analysis, not a thermometer in the user's yard. Readings can differ from what a thermometer there would show.
- One held-out year. Very small differences are noise.
- The method list was revised once after seeing the held-out numbers, so the fair evidence from here on is the live forecast log, which started on 2026-11-14.
- The likely range runs a little narrow.
- Temperature only. Rain is fetched but not modelled.
- The assistant's number check matches digits, not meaning. It stops invented figures but not a correct figure attached to the wrong day.
- The question set is small and written by the same hands as the assistant, so it shows that stored figures are quoted correctly, not that the advice is good.
- Drift is measured mostly on replayed forecasts so far. One local user.
