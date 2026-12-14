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
  - kb/projects/minilake.md
  - kb/projects/rag-learning.md
---

# Featured projects on the home page (site-only note; not compiled into the chatbot prompt)

Order on the page, and why each is there (decision D53, extended by the owner on 2026-12-14 with an AI card). All seven are personal or learning projects and are labelled that way on the page. Each shows at most one high-level number, and only where a repo line backs it (decision D49).

1. experience-copilot. His strongest AI project, added on the owner's request of 2026-12-14 so the Projects section has an AI card. A self-correcting RAG system on LangGraph that grades retrieved chunks, rewrites weak queries and says so when its documents do not cover a question. Source: kb/projects/rag-learning.md. It has one live run (2026-11-12, 17 questions, the author's own small corpus) and no measured accuracy, and the card says so. Its repo is public (https://github.com/DhanushAnegondi/RAG_Learning). No diagram image, so the card shows the monogram cover. No file tree is recorded.
2. streaming-platform. Live exchange data through Kafka, Spark and Delta, with a gated AI analyst. It has the densest evidence in the set, each result with a proof ticket. Diagram: yes (light and dark). Repo private, so no link.
3. ride-lab. Event-driven correctness: transactional outbox, idempotent effects, late events held pending, replay equal to live. Verified against a hand-typed oracle. Diagram: yes (light and dark, plus the star schema). Repo private, so no link.
4. pipeline-patterns, CDC_Pipeline. Log-based change data capture into an Iceberg lakehouse with drills, alerts and add-ons. Diagram: yes (light and dark). Repo private, so no link.
5. weatherwise. Applied analysis with an honest scorecard: how wrong published forecasts are, what a correction buys on a held-out year, and a planning assistant that is not allowed to state a number the database does not hold. Diagrams: yes (pipeline and assistant, light and dark). Code is public on the add/weather-prediction branch of RAG_Learning: https://github.com/DhanushAnegondi/RAG_Learning/tree/add/weather-prediction/weather-prediction
6. F1 prediction pipeline. A warehouse feeding a five-model bake-off. Its repo is public (https://github.com/DhanushAnegondi/F1_Prediction_pipeline). Its evidence is the thinnest of the six: it publishes no score, because the training sample is small, and it has no image diagram. The page says so.
7. minilake. A small Parquet table format in Python: atomic log commits, optimistic concurrency, checkpoints and an Iceberg mirror. It adds a storage-format build that the other five do not cover. Repo private, so no link. No diagram image.

Not featured as a card: corrective-rag. Its evaluation has not been run. It stays in the KB so the assistant can discuss it, and the Experience Copilot card names it as the package the copilot reuses.

The mix covers an AI retrieval assistant, streaming, event-driven correctness, change data capture, applied modelling and a table format, so a reader sees breadth without any project carrying a claim its evidence does not support. If the minilake copy cannot be supported, System-Design-DE replaces it (D53).
