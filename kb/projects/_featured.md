---
slug: featured
kind: site-note
sources:
  - docs/redesign/SPEC.md
  - kb/projects/streaming-platform.md
  - kb/projects/ride-lab.md
  - kb/projects/pipeline-patterns-cdc.md
  - kb/projects/weatherwise.md
  - kb/projects/f1-prediction-pipeline.md
  - kb/projects/rag-learning.md
---

# Featured projects on the home page (site-only note; not compiled into the chatbot prompt)

Order on the page, and why each is there. All five are personal or learning projects and are labelled that way on the page.

1. streaming-platform. Live exchange data through Kafka, Spark and Delta, with a gated AI analyst. It has the densest evidence in the set: eight dated claims, each with a proof ticket. Diagram: yes (light and dark). Repo private, so no link.
2. ride-lab. Event-driven correctness: transactional outbox, idempotent effects, late events held pending, replay equal to live. Verified against a hand-typed oracle (69 checks), with latency, replay and cloud-parity runs. Diagram: yes (light and dark, plus the star schema). Repo private, so no link.
3. pipeline-patterns, CDC_Pipeline. Log-based change data capture into an Iceberg lakehouse with drills, alerts and add-ons. It is the closest match to production lakehouse work in the set. Diagram: yes (light and dark). Repo private, so no link.
4. weatherwise. Applied analysis with an honest scorecard: how wrong published forecasts are, what a correction buys on a held-out year, and a planning assistant that is not allowed to state a number the database does not hold. Diagrams: yes (pipeline and assistant, light and dark). Code is public on the add/weather-prediction branch of RAG_Learning: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction
5. F1 prediction pipeline. A two-source warehouse feeding a 5-model bake-off. Its repo is public (https://github.com/DhanushAnegondi/F1_Prediction_pipeline). weatherwise is also linked, to its branch of RAG_Learning. Its evidence is the thinnest of the five (a small training sample, and no image diagram), and the page says so.

Not featured: rag-learning (corrective-rag and experience-copilot). The CRAG evaluation has not been run, and the copilot has one live run on the author's own small corpus. It stays in the KB so the assistant can discuss it, and the repo is public (https://github.com/DhanushAnegondi/RAG_Learning).

The mix covers streaming, event-driven correctness, change data capture and applied modelling, so a reader sees breadth without any project carrying a claim its evidence does not support.
