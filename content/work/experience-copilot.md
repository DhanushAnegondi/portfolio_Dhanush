---
slug: experience-copilot
title: Experience Copilot
summary: A self-correcting RAG assistant on LangGraph that answers questions about a person's own experience from their own documents, grades what it retrieves, and says so when the documents do not cover a question.
kind: Personal learning project
repo: https://github.com/DhanushAnegondi/RAG_Learning
highlights:
  - "A LangGraph state machine grades each retrieved chunk for relevance and rewrites a weak query before it answers. The graph is acyclic by design, which guarantees termination."
  - "It reuses my corrective-rag package as its grounding engine and adds a persona, controls for answer length and tone, and a UI."
  - "When the documents do not cover a question it says so and asks for a few bullets before drafting. A web toggle exists for company questions only."
stack:
  - Python
  - LangGraph
  - Pydantic
  - LLMs
derived_from: kb/projects/rag-learning.md
diagrams:
  - src: /work/experience-copilot/architecture.png
    dark: /work/experience-copilot/architecture-dark.png
    alt: Experience Copilot flow. Your documents are ingested with provenance markers into Chroma. Inside a LangGraph state machine that is acyclic by design, a question is retrieved from Chroma, each chunk is graded for relevance, and a decision sends enough relevant chunks to generate, with controls for length and tone, or sends too few to a query rewrite and then to generate.
---

# Experience Copilot

A personal learning project, not employer work. It sits in my public RAG_Learning repository: https://github.com/DhanushAnegondi/RAG_Learning

## Problem

I built it for interview practice and for writing about myself. The answers have to come from my own documents, in a human voice, and the assistant has to say so when the documents do not cover a question.

## What I built

- It answers questions such as "What data pipeline have you built that you're proud of?" in a human voice, grounded in the person's own documents. Answer length (short, medium, long) and tone (formal, professional, conversational, humanized) are controls.
- It is built as a self-correcting RAG system on a LangGraph state machine. The graph grades each retrieved chunk for relevance and rewrites weak queries before answering, and it is acyclic by design, which guarantees termination.
- It reuses my corrective-rag package as its grounding engine. That package retrieves, grades, and rewrites the query before it generates, and it uses NVIDIA NIM models and Chroma. Experience Copilot adds the persona, the length and tone controls, and a UI.
- Unlike corrective-rag it has no blind web fallback. When the knowledge base does not cover a question, it says so and asks for a few bullets before drafting. A web toggle exists for company questions only.
- I state that relevance grading went from N sequential LLM calls to about one through parallel chunk evaluation and model tiering, and that provenance markers embedded at ingestion prevent cross-source hallucination. The repo holds no measurement of the grading change, so I attach no number to it.
- The repo states the tool is for drafting and practice, not for reading answers verbatim in an interview.

## Evidence

| Claim | Measured | Proof |
|---|---|---|
| The mechanics work on a small corpus | One live evaluation run on 2026-11-12 over 17 questions: attribution errors, length compliance and coverage accuracy came out clean. Grounding was not judged in that run. | `experience-copilot/eval/results/live_20261112T004700Z.json` in RAG_Learning |

## Stack

Python, LangGraph, Pydantic and LLMs. Through the corrective-rag package it reuses: NVIDIA NIM (`meta/llama-3.3-70b-instruct` for chat, `nv-embedqa-e5-v5` for embeddings) and Chroma.

## Honest limits

- It is a learning project, not production AI work.
- The 17 questions were written against a small personal corpus by the same author, so the run shows the mechanics work, not that the answers are good.
- The grading speed-up is a design claim. No measurement is recorded.
- The ragas evaluation planned for corrective-rag has not been run, and no accuracy number is claimed.
- My site's assistant uses the same grounding idea but is a separate build and does not use this code.
