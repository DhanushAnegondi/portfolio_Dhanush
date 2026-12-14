---
slug: law-firm-rag-qa
kind: project
sources:
  - owner-notes:foundation-portfolio-projects-pf-p-011
  - owner-notes:foundation-portfolio-bullets-pf-b-025
  - owner-notes:foundation-ai-context
---

# Law-firm RAG question-answering prototype

## What it is
- An academic prototype, not employer work. Stack: Python, transformers, retrieval-augmented generation.
- It answers questions over law-firm documents.

## How it works
- Documents are chunked and embedded. Retrieval runs over the embedded chunks, and a transformer model answers from the retrieved passages. Grounding each answer in retrieved passages keeps responses tied to the source documents.

## Result and limits
- The result is a working question-answering prototype. No metric, evaluation set or dataset size is recorded, so none is stated.
