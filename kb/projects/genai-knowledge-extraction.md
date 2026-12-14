---
slug: genai-knowledge-extraction
kind: project
sources:
  - owner-notes:foundation-portfolio-projects-pf-p-003
  - owner-notes:foundation-portfolio-bullets-pf-b-013-014
  - owner-notes:foundation-ai-context
---

# Generative AI knowledge extraction

## What it is
- An independent portfolio project, Feb 2025 to Mar 2025. Not employer work. Stack: Python, FastAPI, LangChain, OpenAI GPT, AWS Lambda, Airflow, Snowflake.
- The problem: answer questions from large document collections quickly. Accept documents, break them into retrievable pieces and return context-aware answers.

## How it works
- Flow: document upload through a REST API, chunking, embedding generation, retrieval, then a GPT answer.
- FastAPI microservices handle upload, chunking, embedding and retrieval. Chunking and retrieval are separate services, so each can be tuned alone.
- A LangChain retrieval chain with OpenAI GPT writes the answer.
- Airflow and AWS Lambda run ingestion and model inference as new data arrives, so new documents become searchable without a manual load. Results persist in Snowflake for downstream analytics.

## Result as stated
- Sub-second query latency across millions of documents, with automated ingestion and continuous retraining as new data arrives.
- These are the figures his portfolio notes state. No benchmark run or proof file is recorded, so they are stated results, not measured ones.

## Limits
- No evaluation set or answer-quality score is recorded. It is a portfolio build, not a production system.
