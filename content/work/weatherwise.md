---
slug: weatherwise
title: weatherwise
summary: Measures how wrong published weather forecasts are for Torrance, corrects them where a held-out year shows it helps, and answers planning questions without stating a number the database does not hold.
kind: Personal learning project
repo: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction
highlights:
  - "It collects what weather models forecast and what actually happened, and measures the gap by how many days ahead the forecast was made."
  - "For the next seven days, several methods compete per lead time. A correction has to beat the published forecast by at least 2%, or the published forecast is kept."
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
    alt: weatherwise forecast pipeline. Open-Meteo's ERA5 archive, previous-runs archive and live forecast API feed ingest.py, which upserts into raw tables in Postgres 18. Cleaning rules produce staging tables, which pair forecasts with actuals. models.py and deep.py train on the pairs and write forecasts to a log, which site.py compares with what you saw and serves at localhost:8000.
  - src: /work/weatherwise/assistant.png
    dark: /work/weatherwise/assistant-dark.png
    alt: The planning assistant. A LangGraph graph routes a question to a model that calls typed read-only tools against Postgres, then an answer check rewrites once or refuses, with conversation state saved at every step.
---

# weatherwise

A personal learning and portfolio project, not employer work. The code is public: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction

## Problem

The forecast said 28. It hit 31. How often does that happen, and what should you plan for instead? weatherwise answers that for Torrance, California with real data from Open-Meteo, and gives every value a measured likely range.

## What I built

- It collects what weather models forecast and what actually happened, and measures the gap by how many days ahead the forecast was made.
- For the next seven days, several methods compete per lead time: the published forecast as is, a seasonal correction, a recent-bias correction, a model average and a blend. A rolling test inside the training data picks one. A correction has to beat the published forecast by at least 2%, or the published forecast is kept.
- For days 8 to 30 it uses the seasonal normal with a warming trend, plus a decaying anomaly.
- Each value carries a p10 to p90 range meant to hold the real value 8 times in 10.
- A site lets you type the temperature you saw and compares it with every forecast made for that day. The first forecast issued each day is stored before the day happens, so it cannot be changed afterwards.
- A planning assistant built with LangGraph calls Claude through the API. It can only read through fixed, typed SQL tools on a read-only database role. After the model answers, code compares every number and date in the answer with the tool results and your own words. A missing one gets one rewrite, then a refusal.

## Architecture

![weatherwise forecast pipeline. Open-Meteo's ERA5 archive, previous-runs archive and live forecast API feed ingest.py, which upserts into raw tables in Postgres 18. Cleaning rules produce staging tables, which pair forecasts with actuals. models.py and deep.py train on the pairs and write forecasts to a log, which site.py compares with what you saw and serves at localhost:8000.](/work/weatherwise/architecture.png)

The assistant is a separate graph on top of the same tables.

![The planning assistant. A LangGraph graph routes a question to a model that calls typed read-only tools against Postgres, then an answer check rewrites once or refuses, with conversation state saved at every step.](/work/weatherwise/assistant.png)

## Evidence

Torrance results come from the sprint 03 run on 2026-11-15, with the test window starting 2025-11-14.

| Claim | Measured | Proof |
|---|---|---|
| Published forecasts miss often | 1756 days, 2022-01-01 to 2026-11-13: day-ahead highs missed by 1.243 C on average; 20% of days off by 2 C or more and 8% by 3 C or more (worst 7.4 C). At 7 days ahead: 1.748 C, 16% off by 3 C or more | `results/sprint-03/meta.json` |
| A correction helps highs on a held-out year | 1 to 7 days ahead: published [-1.58 C-], weatherwise [+1.33 C+] (-16%). Lead 1: [-1.29-] to [+1.14+] (11.8%). Lead 3: [-1.45-] to [+1.08+] (25.1%). Lead 7: [-2.04-] to [+1.77+] (13.0%) | `results/sprint-03/meta.json`, `results/sprint-03/metrics/04_short_range_eval_tmax.csv` |
| A correction helps lows more | 1 to 7 days ahead: published [-2.87 C-], weatherwise [+0.94 C+] (-67%). Lead 1: [-1.53-] to [+0.70+] (54.3%). Lead 7: [-2.97-] to [+1.28+] (56.9%) | `results/sprint-03/meta.json`, `results/sprint-03/metrics/04_short_range_eval_tmin.csv` |
| The likely range is close to its target | coverage against an 80% target: highs 72.9% to 78.4% of days, lows 72.9% to 79.7% | `results/sprint-03/meta.json` |
| Beyond a week the high is no better than climatology | lead 30 high: model 2.91 C, climatology 2.86 C, persistence 4.09 C. Lead 30 low: model 2.1 C, climatology 2.3 C, persistence 2.45 C | `results/sprint-03/meta.json` |
| The assistant survives a kill | a process killed inside its second tool call was resumed by a new process, and the first tool was not run again; 8 checks PASS (2026-11-15) | `results/sprint-04/run/resume.out` |
| The number check refuses invented figures | five live questions to Claude on the real data: four passed the check, one was refused because a figure ("60") was in no tool result | `results/sprint-04/run/live.out` |
| The tests are real | 184 passed in 441.16 s against a real Postgres; 52/52 mutations of the assistant's files killed by a failing test | `results/sprint-04/run/green.out`, `mutation.out` |

## Stack

Python, Postgres 18 in Docker with plain SQL files, gradient boosting and linear correction with rolling-origin cross-validation, an LSTM for days 8 to 30, LangGraph, the Claude API, pytest, ruff and sqlfluff. The first sprint ran on DuckDB for Bengaluru.

## Honest limits

- "What happened" is a gridded analysis, not a thermometer in your yard. Readings can sit 1 to 3 C away.
- One held-out year. Differences under about 0.1 C are noise.
- I revised the method list once after seeing the held-out numbers, so the fair evidence from here on is the live forecast log, which started on 2026-11-14.
- Days 8 to 30 are a seasonal expectation with a range, not a forecast.
- Temperature only. Rain is fetched but not modelled.
- The assistant's number check matches digits, not meaning. In one live answer, a difference the model computed itself passed because the same digits appeared elsewhere.
- The daily run, drift gate and scored question set (sprint 05) were still in progress on 2026-11-15, and none of their results are used here.
