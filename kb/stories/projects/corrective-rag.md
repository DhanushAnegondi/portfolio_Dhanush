---
slug: projects-corrective-rag
kind: project
role: projects
title: corrective-rag: a LangGraph pipeline that grades retrieval and rewrites weak queries (personal project)
tags: [corrective rag, crag, rag, retrieval augmented generation, langgraph, llm, ai, genai, relevance grading, query rewriting, web search fallback, chroma, nvidia nim, vector store, embeddings, personal project, learning project]
sources:
  - kb/projects/rag-learning.md
  - drive:Experience_KB_foundation/resume-rules/AI/context.md
---
# corrective-rag: a LangGraph pipeline that grades retrieval and rewrites weak queries (personal project)

## Summary
corrective-rag is a personal learning project, not employer work. It is a self-correcting retrieval pipeline built as a LangGraph state machine. It grades each retrieved chunk for relevance. If too few chunks are relevant, it rewrites the query and falls back to web search before generating. The point is not to trust blindly what is retrieved. It sits in his public RAG_Learning repository next to the Experience Copilot, and both were first committed on 2026-06-11.

## How it worked
- Flow: question, retrieve, grade, decide. If enough chunks are relevant, it generates. Otherwise it transforms the query, runs a web search and then generates.
- Stack: LangGraph, NVIDIA NIM (`meta/llama-3.3-70b-instruct` for chat and `nv-embedqa-e5-v5` for embeddings), Chroma and duckduckgo-search, with one API key.
- Tests are mocked, so no key is needed. The `decide()` routing is covered exhaustively.
- The sample corpus is lending-style documents, meant to be replaced with the user's own.
- The Experience Copilot reuses this package as its grounding engine.

## Result
- No measured metric is claimed. The planned evaluation with ragas has not been run.
- It is a learning build, not production AI work.

## Details
- What happens when retrieval is weak? -> The pipeline rewrites the query and runs a web search before it generates.
- Which models and vector store does it use? -> NVIDIA NIM for chat and embeddings, and Chroma for the vector store.
- How is the routing tested? -> With mocked tests that cover the `decide()` routing exhaustively, so no key is needed.
- Has it been evaluated? -> No. The ragas evaluation has not been run, so no accuracy number exists.
