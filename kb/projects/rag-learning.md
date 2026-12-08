---
slug: rag-learning
kind: project
sources:
  - owner-notes:rag-learning-readme
  - owner-notes:rag-learning-corrective-rag-readme
  - owner-notes:rag-learning-experience-copilot-readme
  - owner-notes:rag-learning-experience-copilot-eval-results-live-20261112t004700z
  - docs/redesign/SPEC.md
---

# RAG_Learning: corrective-rag and experience-copilot

## What it is
- A personal learning repository: "list of projects that helps to get an idea on LLMs and agents" (RAG_Learning README). Not employer work.
- Repo visibility: public. GitHub: https://github.com/DhanushAnegondi/RAG_Learning
- It holds two projects covered here: corrective-rag and experience-copilot. Both were first committed on 2026-06-11.

## corrective-rag (CRAG)
- A self-correcting retrieval pipeline built as a LangGraph state machine. It grades each retrieved chunk for relevance. If too few chunks are relevant, it rewrites the query and falls back to web search before generating. The point is not to trust blindly what is retrieved (corrective-rag README).
- Flow: question, retrieve, grade, decide. If enough chunks are relevant it generates. Otherwise it transforms the query, runs a web search and then generates.
- Stack: LangGraph, NVIDIA NIM (`meta/llama-3.3-70b-instruct` for chat, `nv-embedqa-e5-v5` for embeddings), Chroma, duckduckgo-search. One API key.
- Tests: 19 mocked test functions, with no key needed. The `decide()` routing is covered exhaustively (README; 19 counted from the test files).
- The sample corpus is lending-style documents meant to be replaced with the user's own.
- Limits: the M5 evaluation (ragas) has not been run, and the repo says no measured metric is claimed. None is claimed here either.

## experience-copilot
- Answers questions about a person's own experience ("What data pipeline have you built that you're proud of?") in a human voice, grounded in the person's own documents, with controls for answer length (short, medium, long) and tone (formal, professional, conversational, humanized). Built for interview practice and writing about oneself (experience-copilot README).
- It reuses the corrective-rag package as its grounding engine and adds a persona, length and tone control, and a UI.
- Unlike CRAG it has no blind web fallback. When the knowledge base does not cover a question, it says so and asks for a few bullets before drafting. A web toggle exists for company questions only.
- The repo states the tool is for drafting and practice, not for reading answers verbatim in an interview.
- One live evaluation run, 2026-11-12, 17 questions (proof RAG_Learning/experience-copilot/eval/results/live_20261112T004700Z.json): attribution_error_rate 0.0, length_compliance_rate 1.0, regeneration_rate 0.29411764705882354, coverage accuracy 1.0 (both fast and graded modes). Grounding was not judged in that run (n_judged 0, grounding_mean null).
- The questions were written against a small personal corpus by the same author, so this shows the mechanics work, not that answers are good.

## Relation to this site's assistant
- The same grounding idea (answer only from the owner's documents, say so when they do not cover a question) is how this site's assistant works. This site's assistant is a separate build and does not use these two projects' code.
