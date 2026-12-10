---
slug: weatherwise
title: weatherwise
summary: Measures how wrong published weather forecasts are for Torrance, corrects them where a held-out year shows it helps, and answers planning questions without stating a number the database does not hold.
kind: Personal learning project
repo: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction
highlights:
  - "It collects what weather models forecast and what actually happened, and measures the gap by how many days ahead the forecast was made."
  - "For the short range, several methods compete per lead time. A correction has to beat the published forecast by a set margin, or the published forecast is kept."
  - "A planning assistant built with LangGraph calls Claude through the API and reads through fixed, typed SQL tools on a read-only database role. Code compares every number and date in its answer with the tool results."
stack:
  - Python
  - Postgres
  - LangGraph
  - Claude API
  - Docker
  - pytest
derived_from: kb/projects/weatherwise.md
diagrams:
  - src: /work/weatherwise/architecture.png
    dark: /work/weatherwise/architecture-dark.png
    alt: weatherwise forecast pipeline. Open-Meteo's ERA5 archive, previous-runs archive and live forecast API feed ingest.py, which upserts into raw tables in Postgres. Cleaning rules produce staging tables, which pair forecasts with actuals. models.py and deep.py train on the pairs and write forecasts to a log, which site.py compares with what you saw and serves locally.
  - src: /work/weatherwise/assistant.png
    dark: /work/weatherwise/assistant-dark.png
    alt: The planning assistant. A LangGraph graph routes a question to a model that calls typed read-only tools against Postgres, then an answer check rewrites once or refuses, with conversation state saved at every step.
---

# weatherwise

A personal learning project, not employer work. The code is public: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction

## Problem

How often does a published forecast miss what actually happened, and what should you plan for instead? weatherwise answers that for Torrance, California with real data from Open-Meteo, and gives every value a measured likely range.

## What I built

- It collects what weather models forecast and what actually happened, and measures the gap by how many days ahead the forecast was made.
- For the short range, several methods compete per lead time: the published forecast as is, a seasonal correction, a recent-bias correction, a model average and a blend. A rolling test inside the training data picks one. A correction has to beat the published forecast by a set margin, or the published forecast is kept.
- Further out it uses the seasonal normal with a warming trend, plus a decaying anomaly. That is a seasonal expectation with a range, not a forecast.
- A site lets you type the temperature you saw and compares it with every forecast made for that day. The first forecast issued each day is stored before the day happens, so it cannot be changed afterwards.
- A planning assistant built with LangGraph calls Claude through the API. It can only read through fixed, typed SQL tools on a read-only database role. After the model answers, code compares every number and date in the answer with the tool results and your own words. A missing one gets one rewrite, then a refusal.
- A daily run checks how late the data is and whether forecasts have drifted. If they have, it stops and waits for a person to approve or decline before anything is retrained.

## Architecture

![weatherwise forecast pipeline. Open-Meteo's ERA5 archive, previous-runs archive and live forecast API feed ingest.py, which upserts into raw tables in Postgres. Cleaning rules produce staging tables, which pair forecasts with actuals. models.py and deep.py train on the pairs and write forecasts to a log, which site.py compares with what you saw and serves locally.](/work/weatherwise/architecture.png)

The assistant is a separate graph on top of the same tables.

![The planning assistant. A LangGraph graph routes a question to a model that calls typed read-only tools against Postgres, then an answer check rewrites once or refuses, with conversation state saved at every step.](/work/weatherwise/assistant.png)

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| Published forecasts miss often | The published high is off by 3 C or more about one day in twelve, even for tomorrow (daily data since 2022, run 2026-11-15) | `results/sprint-03/meta.json` |

On the last year of data, which the models had not seen, the correction helped lows far more than highs, because the published low runs too warm at night at longer lead times. A process killed inside the assistant's second tool call was resumed by a new process without repeating the first tool (`results/sprint-04/run/resume.out`, 2026-11-15).

## Stack

Python, Postgres in Docker with plain SQL files, gradient boosting and linear correction with rolling-origin cross-validation, an LSTM for the longer range, LangGraph, the Claude API, pytest, ruff and sqlfluff.

## Honest limits

- "What happened" is a gridded analysis, not a thermometer in your yard. Readings can differ from what a thermometer there would show.
- One held-out year. Very small differences are noise.
- I revised the method list once after seeing the held-out numbers, so the fair evidence from here on is the live forecast log, which started on 2026-11-14.
- The likely range runs a little narrow. Days further out are a seasonal expectation, not a forecast.
- Temperature only. Rain is fetched but not modelled.
- The assistant's number check matches digits, not meaning. It stops invented figures but not a correct figure attached to the wrong day.
- The question set that scores the assistant is small and written by the same hands, so it shows that stored figures are quoted correctly, not that the advice is good.
