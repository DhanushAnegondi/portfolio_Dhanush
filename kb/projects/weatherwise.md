---
slug: weatherwise
kind: project
sources:
  - owner-notes:rag-learning-weather-prediction-readme
  - owner-notes:rag-learning-weather-prediction-results-sprint-03-meta
  - owner-notes:rag-learning-weather-prediction-results-sprint-03-metrics-04-short-range-eval-tmax
  - owner-notes:rag-learning-weather-prediction-results-sprint-03-metrics-04-short-range-eval-tmin
  - owner-notes:rag-learning-weather-prediction-results-sprint-03-run-green
  - owner-notes:rag-learning-weather-prediction-results-sprint-04-run-green
  - owner-notes:rag-learning-weather-prediction-results-sprint-04-run-mutation
  - owner-notes:rag-learning-weather-prediction-results-sprint-04-run-resume
  - owner-notes:rag-learning-weather-prediction-results-sprint-04-run-live
  - owner-notes:weatherwise-readme
  - owner-notes:weatherwise-results-sprint-01-meta
---

# weatherwise

## What it is
- A personal learning and portfolio project, not employer work. It answers one question with real data: "The forecast said 28. It hit 31. How often does that happen, and what should you plan for instead?" (README).
- Two copies of the work exist. The weather-prediction folder is the later one (Torrance, California, Postgres, a site and a planning assistant). The standalone weatherwise folder is the earlier DuckDB sprint 1 (Bengaluru). The numbers below name which one they come from.
- Code: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction (the weather-prediction folder on the add/weather-prediction branch of the public RAG_Learning repository).
- Data: Open-Meteo, free and with no API key. Actuals come from the ERA5 archive (daily high and low, 1995 to yesterday). Published forecasts come from the previous-runs archive (hourly, as issued 1 to 7 days earlier). Live forecasts come from the forecast API (README).

## What it does
- Collects what weather models forecast and what happened, measures the gap by days ahead, corrects the forecast where the data shows a correction helps, and gives every value a measured likely range (p10 to p90, meant to hold the real value 8 times in 10).
- Next 7 days: per lead time, several methods compete (published as is, fixed correction by season, recent-bias correction, model average, a blend). A rolling test inside the training data picks one. A correction must beat the published forecast by at least 2% or the published forecast is kept (README).
- Days 8 to 30: seasonal normal with a warming trend plus a decaying anomaly, with a fading-anomaly candidate, an LSTM and their average. The choice is made on a validation year. No public model has day-level skill that far out, so this is a seasonal expectation with a range (README).
- Storage and cleaning: Postgres with plain SQL files. Loads are repeatable. Cleaning rules reject impossible values, days where the high is below the low, and forecast days without all 24 hours. Rejected rows are listed (README).
- Site with six tabs. One of them, "Check a day", lets the user type a temperature they saw and compares it with every forecast made for that day. The first live forecast issued each day is stored before the day happens (README).
- A planning assistant built with LangGraph that calls Claude through the API. It reads only fixed, typed SQL tools through a read-only database role with a 10-second limit. After the model answers, code compares every number and date in the answer with the tool results and the user's own words. A missing one gets one rewrite, then a refusal. Conversation state is saved to Postgres after every step, so a killed run resumes without repeating a finished tool call (README).

## Measured results, Torrance (RAG_Learning/weather-prediction; sprint 03 run 2026-11-15T05:53:49Z; test window starts 2025-11-14)
- Published day-ahead max-temperature forecasts for Torrance, 2022-01-01 to 2026-11-13 (1756 days): missed by 1.243 C on average; 20% of days off by 2 C or more and 8% by 3 C or more (worst 7.4 C) (proof RAG_Learning/weather-prediction/results/sprint-03/meta.json).
- Published forecasts issued 7 days ahead missed by 1.748 C on average; 16% of days off by 3 C or more (same file).
- Daily high, 1 to 7 days ahead on the held-out 12 months: published forecast missed by 1.58 C on average, weatherwise by 1.33 C (-16%) (same file).
- Daily low, 1 to 7 days ahead: published 2.87 C, weatherwise 0.94 C (-67%) (same file).
- Per lead, highs, published to weatherwise mean absolute error in C: lead 1 1.29 to 1.14 (11.8%); lead 3 1.45 to 1.08 (25.1%); lead 7 2.04 to 1.77 (13.0%) (proof results/sprint-03/metrics/04_short_range_eval_tmax.csv).
- Per lead, lows: lead 1 1.53 to 0.70 (54.3%); lead 2 3.16 to 0.76 (75.8%); lead 7 2.97 to 1.28 (56.9%) (proof results/sprint-03/metrics/04_short_range_eval_tmin.csv). The published low runs about 3 C too warm at night from two days out, and the correction learns that.
- Likely range coverage against an 80% target: highs 72.9% to 78.4% of days, lows 72.9% to 79.7% (meta.json). The range runs a little narrow.
- Days 8 to 30, high at lead 30: model 2.91 C, climatology 2.86 C, persistence 4.09 C. Low at lead 30: model 2.1 C, climatology 2.3 C, persistence 2.45 C (meta.json). The long-range high is no better than the seasonal average.
- For Torrance, Open-Meteo's best_match forecast equals gfs_seamless on 100.0% of rows, so the blend has three independent weather models, not four (meta.json).
- Tests: 132 passed in sprint 03 (results/sprint-03/run/green.out); 184 passed in 441.16 s in sprint 04 (results/sprint-04/run/green.out), against a real Postgres. Mutation check on the assistant's files: 52/52 mutations killed by a failing test (results/sprint-04/run/mutation.out).
- Kill and resume: a process was killed inside its second tool call, a new process resumed the thread, the first tool was not run again; 8 checks PASS (run 2026-11-15T19:54:15Z, results/sprint-04/run/resume.out).
- Live questions to Claude on the real data: five questions, four answers passed the number check, one was refused because a figure ("60") was not in any tool result (results/sprint-04/run/live.out).

## Measured results, Bengaluru (standalone weatherwise folder, sprint 01 run 2026-11-15T02:23:14Z)
- Published day-ahead max-temperature forecasts, 2022-01-01 to 2026-11-13 (1757 days): missed by 0.965 C on average; 12% of days off by 2 C or more and 3% by 3 C or more (worst 4.9 C) (proof weatherwise/results/sprint-01/meta.json).
- Max temperature, test window from 2025-11-14: kept the published forecast at leads 1 to 4 because no correction beat it in cross-validation; correction lowered error at leads 5 to 7 (same file).
- Min temperature at lead 7 got worse with the correction: 0.85 to 1.41 C (-66.5%) (same file).
- Tests: 59 test lines marked PASSED and 0 FAILED (results/sprint-01/run/green.out, counted by line); 29/29 mutations killed by a failing test (results/sprint-01/run/mutation.out).

## Stack
- Python, DuckDB (sprint 01) and Postgres 18 in Docker (later sprints), plain SQL, gradient boosting and linear correction with rolling-origin cross-validation, an LSTM for days 8 to 30, LangGraph, the Claude API, a small web page, uv, pytest, ruff, sqlfluff (README).

## Honest limits (README, "Honest limits")
- "What happened" is a gridded analysis, not a thermometer in the user's yard. Readings can sit 1 to 3 C away.
- One held-out year. Differences under about 0.1 C are noise.
- The method list was revised once after seeing the held-out numbers, so the fair evidence from here on is the live forecast log. The live log started on 2026-11-14.
- Temperature only. Rain is fetched but not modelled.
- The assistant's number check matches digits, not meaning. In one live answer a difference the model computed itself passed because the same digits appeared elsewhere.
- One local user.
