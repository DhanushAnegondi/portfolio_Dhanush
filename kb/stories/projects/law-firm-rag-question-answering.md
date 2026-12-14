---
slug: projects-law-firm-rag-qa
kind: project
role: projects
title: Law-firm question answering with retrieval-augmented generation (academic prototype)
tags: [rag, retrieval augmented generation, question answering, transformers, embeddings, chunking, retrieval, law firm, legal documents, nlp, llm, ai, academic project, prototype, python]
sources:
  - drive:Experience_KB_foundation/portfolio-projects/projects.md
  - drive:Experience_KB_foundation/portfolio-projects/bullets.md
  - kb/projects/law-firm-rag-qa.md
---
# Law-firm question answering with retrieval-augmented generation (academic prototype)

## Summary
The law-firm question-answering project is an academic prototype, not employer work. It answers questions over law-firm documents using retrieval-augmented generation. Documents are chunked and embedded, retrieval runs over the embedded chunks, and a transformer model answers from the retrieved passages.

## How it worked
- Flow: documents, then chunking and embeddings, then retrieval, then transformer-based answer generation.
- He built the document chunking and embedding, the retrieval over the embedded chunks, and the transformer step that answers from retrieved passages.
- Each answer is grounded in the retrieved passages.
- Stack: Transformers, RAG, Python.

## Result
- A working question-answering prototype over law-firm documents.
- No metric, evaluation set or dataset size is recorded, so none is stated.

## Details
- Why ground each answer in retrieved passages? -> It keeps responses tied to the source documents.
- Was it evaluated? -> No evaluation set or metric is recorded.
- Is it production work? -> No. It is an academic prototype.
