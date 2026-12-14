---
slug: indiana-university-hubmap-knowledge-graph-search-handoff
kind: project
role: indiana-university-hubmap
title: Knowledge graph and search hand-off with RDF, JSON-LD and ID checks
tags: [hubmap, indiana university, knowledge graph, rdf, json-ld, sparql, cypher, neo4j, opensearch, search facets, ontology, canonical id, hand-off, python, human reference atlas, graph database]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/projects.md
---
# Knowledge graph and search hand-off with RDF, JSON-LD and ID checks

## Summary
At Indiana University, on the HuBMAP and Human Reference Atlas data work, the knowledge graph and the HuBMAP search service belonged to the platform team, and both are only as good as their IDs. Un-normalized labels would fragment graph traversal and split OpenSearch facets. He serialized his curated crosswalk and ASCT+B rows for their loads and checked the result with SPARQL and Cypher constraint checks. His delivery boundary was the curated asset plus the ID check.

## How it worked
- Curated rows became RDF triples and JSON-LD digital objects carrying `CL_ID` and Uberon values and the SKOS match type. The platform team loaded them into the graph (Neo4j with a SPARQL endpoint).
- He confirmed that canonical IDs in the graph matched his curated layer's `canonical_id` and `organ_id` values, and that any row differing from its source file's `CL_ID` had an author line in the normalization table. A hand-off counted as complete only when they matched.
- For search he supplied the canonical `CL_Label` and `CL_ID` as the primary cell-type facet and `Organ_Level` and `Organ_ID` (Uberon) as the organ facet, instead of tool labels like `PT-S3`. A filter on a canonical cell type then returned annotations from every tool that mapped to the same CL ID.
- Rolling a term up to its parent terms was the platform graph's job, not his.
- When a graph check showed an unexpected canonical ID, he traced it back through validation and normalization and returned a corrected snapshot to the platform team. He changed nothing in the graph or the index.
- The check stayed as a standing step on every hand-off.
- Stack: RDF, JSON-LD, SPARQL, Cypher, Neo4j, OpenSearch, Python.

## Result
- Graph and search consumers received ontology-linked, canonical inputs from one curated source.
- Cross-tool queries resolved to the same ontology node.
- The public HRA release 2.2 lists 71 organs, 5,800 anatomical structures, 2,268 cell types, 10,064,033 nodes and 171,250,177 edges. Those are the HRA's published figures, not the scale of his work.

## Details
- Who owned the graph and the search index? -> The platform team. His delivery boundary was the curated asset plus the ID check, and corrections flowed back through a new snapshot.
- What did the check compare against? -> Two references: his curated layer's `canonical_id` and `organ_id`, and the source file's `CL_ID`.
- Why supply canonical facets instead of tool labels? -> Tool labels would split one cell type across several facets. A canonical ID lets one filter return annotations from every tool that mapped to it.
