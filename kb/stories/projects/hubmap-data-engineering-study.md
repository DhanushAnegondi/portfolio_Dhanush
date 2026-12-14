---
slug: projects-hubmap-data-engineering-study
kind: project
role: projects
title: HuBMAP data-engineering study: a local ingestion and publication reference (personal study project)
tags: [hubmap, study project, personal project, airflow, mysql, postgresql, neo4j, cypher, sparql, rdf, metadata contracts, validation, schema evolution, rollback, lineage, sha256, hdf5, h5ad, json schema, orchestration, reference implementation, 2026]
sources:
  - drive:Experience_KB_foundation/portfolio-projects/projects.md
  - drive:Experience_KB_foundation/portfolio-projects/bullets.md
---
# HuBMAP data-engineering study: a local ingestion and publication reference (personal study project)

## Summary
This is a personal study project from 2026, run entirely on his own machine and not tied to any employer. HuBMAP publishes tissue datasets with metadata, scientific files, lineage and release rules spread across several services. He wanted to understand one dataset from submission to downstream use and prove each stage locally. The result is a local ingestion and publication reference across MySQL, PostgreSQL, Neo4j and Airflow.

## How it worked
- Flow: provider submission, metadata contract and validation, transfer, processing, review, release, search, consumer download.
- MySQL owns UUID allocation, aliases, registered paths, ancestry references and file hashes. Entity Neo4j owns current entity metadata and lineage. Operations PostgreSQL owns immutable metadata revisions, transfer and validation evidence, review decisions and release attempts. Airflow keeps its own PostgreSQL database.
- Four HTTP services run on Windows loopback. A WSL Airflow scheduler calls a Windows worker that invokes them. Transfer is a local staged copy that models the Globus boundary.
- Steps he built: a public request lab of 13 connected public requests, inspection of real JSON QC and HDF5/H5AD files, metadata contracts (50 dataset specifications and 12 submission sections), validation exercises with 12 invalid copies and three accepted variants, a four-task ETL DAG, the upstream ingest simulation and the production-system reference.
- He also completed schema evolution and reindexing, metadata, file and config restore with rollback, and a HuBMAP-to-HRA normalization, RDF and SPARQL trace, plus a native Neo4j journey of a publisher dataset.
- Stack: Python, MySQL, PostgreSQL, Neo4j (Cypher), Apache Airflow, SQLite, HDF5/H5AD, JSON Schema, SQL, SHA256 file hashing, RDF and SPARQL.

## Result
- Production System run: 73/73 full-run checks, 187/187 independent evidence and file-byte checks, 104 Python tests, 9 genuine Airflow DAG runs.
- Independent verification of the remaining exercises: 138/138 checks and 8 regression tests.
- Two releases were searchable and a downloaded file matched its release SHA256.
- 13 connected public API requests, replayed with 106 checks. 50 dataset specifications and 12 submission sections documented.

## Details
- Why does each validation boundary have its own contract? -> Validation lives at several boundaries (submission metadata, file checks, review), so each has its own contract and saved evidence.
- How are corrections handled? -> Metadata revisions are immutable in PostgreSQL, so a correction is a new revision with its audit row, not an update in place.
- What about transactions across the three stores? -> No distributed transaction spans MySQL, Neo4j and PostgreSQL. The runner delivers durable workflow intents sequentially and reconciles afterward, and the search index is rebuilt from the stores.
- Why model grain explicitly? -> A dataset record is not a cell row. One dataset object stands for measurements across many cells.
