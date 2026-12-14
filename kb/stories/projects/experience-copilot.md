---
slug: projects-experience-copilot
kind: project
role: projects
title: Experience Copilot: a self-correcting RAG system on LangGraph (personal project)
tags: [experience copilot, rag, retrieval augmented generation, langgraph, self-correcting rag, corrective rag, llm, ai, genai, pydantic, relevance grading, query rewriting, provenance, hallucination, personal project, applied ai, agent, interview practice]
sources:
  - drive:Experience_KB_foundation/resume-rules/base/resume-databricks.tex
  - drive:Experience_KB_foundation/resume-rules/AI/context.md
  - kb/projects/rag-learning.md
---
# Experience Copilot: a self-correcting RAG system on LangGraph (personal project)

## Summary
Experience Copilot is a personal project, not employer work. It answers questions about a person's own experience in a human voice, grounded in that person's own documents, with controls for answer length and tone. It is built as a self-correcting RAG system on a LangGraph state machine that grades retrieved chunks for relevance and rewrites weak queries. He built it for interview practice and for writing about himself. Its repo sits in his public RAG_Learning repository.

## How it worked
- The graph is acyclic by design, which guarantees termination.
- It grades each retrieved chunk for relevance and rewrites weak queries before answering.
- Stack: Python, LangGraph, Pydantic and LLMs.
- It reuses his corrective-rag package as its grounding engine and adds a persona, length and tone control, and a UI. Length options are short, medium and long. Tone options are formal, professional, conversational and humanized.
- Unlike corrective-rag it has no blind web fallback. When the knowledge base does not cover a question, it says so and asks for a few bullets before drafting. A web toggle exists for company questions only.
- He states relevance grading went from N sequential LLM calls to about one through parallel chunk evaluation and model tiering, and that provenance markers embedded at ingestion prevent cross-source hallucination. The record holds no measurement of the grading change, so no number is attached to it.
- The repo states the tool is for drafting and practice, not for reading answers verbatim in an interview.

## Result
- One live evaluation run, 2026-11-12, over 17 questions. Attribution errors, length compliance and coverage accuracy came out clean in that run. Grounding was not judged in that run.
- The questions were written against a small personal corpus by the same author, so the run shows the mechanics work, not that the answers are good.
- It is a personal project. It is not production AI work.

## Details
- Why an acyclic graph? -> The acyclic graph design guarantees termination.
- How does it avoid cross-source hallucination? -> Provenance markers are embedded at ingestion.
- What does it do when its documents do not cover a question? -> It says so and asks for a few bullets before drafting, with no blind web fallback.
- Is the grading speed-up measured? -> No. The record holds no measurement.
