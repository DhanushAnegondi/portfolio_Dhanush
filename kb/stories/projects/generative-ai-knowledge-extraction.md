---
slug: projects-genai-knowledge-extraction
kind: project
role: projects
title: Generative AI knowledge extraction: FastAPI, LangChain and OpenAI GPT over documents (personal project)
tags: [genai, generative ai, llm, rag, retrieval, fastapi, langchain, openai, gpt, embeddings, chunking, aws lambda, airflow, snowflake, microservices, document search, rest api, personal project, ai, sub-second latency]
sources:
  - drive:Experience_KB_foundation/portfolio-projects/projects.md
  - drive:Experience_KB_foundation/portfolio-projects/bullets.md
  - kb/projects/genai-knowledge-extraction.md
---
# Generative AI knowledge extraction: FastAPI, LangChain and OpenAI GPT over documents (personal project)

## Summary
Generative AI Knowledge Extraction is an independent portfolio project from February 2025 to March 2025. It is not job work. The problem was to extract answers from large document collections quickly. The system accepts documents, breaks them into retrievable pieces and returns context-aware answers.

## How it worked
- Flow: document upload through a REST API, chunking, embedding generation, retrieval, then a GPT answer.
- He built FastAPI REST APIs and microservices for document upload, chunking, embedding generation and context-aware retrieval.
- A LangChain retrieval chain with OpenAI GPT writes the answer.
- Airflow and AWS Lambda run ingestion, model inference and retraining as new data arrives, so new documents become searchable without a manual load. Results persist in Snowflake for downstream analytics.
- Chunk size and retrieval context drive both latency and answer quality, so chunking and retrieval are separate services that can be tuned alone.
- Stack: Python, FastAPI, LangChain, OpenAI GPT, AWS Lambda, Airflow, Snowflake.

## Result
- The portfolio notes state sub-second query latency across millions of documents, with automated ingestion and continuous retraining as new data arrives.
- These are stated results. No benchmark run, proof file or answer-quality evaluation is recorded.
- It is a learning and portfolio build, not a production system.

## Details
- Why separate chunking and retrieval services? -> Chunk size and retrieval context drive both latency and answer quality, so he could tune each alone.
- Why event-driven Lambda ingestion? -> It keeps new documents searchable without a manual load.
- Is the sub-second latency measured? -> It is the figure his notes state. No benchmark is recorded.
