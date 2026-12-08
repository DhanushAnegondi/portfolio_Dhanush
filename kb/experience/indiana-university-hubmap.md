---
slug: indiana-university-hubmap
kind: experience
sources:
  - owner-notes:hubmap-iu-source-synthesis
  - owner-notes:hubmap-iu-impacts
  - owner-notes:blueprint-agents
  - owner-notes:master-profile
  - owner-notes:experience-scope
---

# Indiana University, HuBMAP (Jan 2023 to May 2024)

## The job
- Organization: Indiana University, supporting the HuBMAP consortium and the Human Reference Atlas (HRA) program.
- Dates: Jan 2023 to May 2024.
- Role: Data Engineer, as a graduate research assistantship that ran alongside the M.S. program.
- He worked with PhD researchers, bioinformaticians and medical professionals.
- The work was scientific data engineering for reference-data products and serving.

## The problem
- Atlas workflows and annotation tools produce structured biology data such as cell-type labels, anatomical structure identifiers and biomarker associations. The tools' labels differ, so the outputs were not ready for a shared graph, search, dashboard or portal. Labels that do not agree fragment graph queries, add search noise and overcount near-duplicate labels in dashboards.

## What he owned
- Crosswalk normalization: mapping annotation-tool labels (Azimuth, CellTypist, popV, FR-Match, Deep Cell Types, Ribca) to canonical Cell Ontology terms, keeping the source label for lineage and the mapping type (exact or narrow match).
- ASCT+B table normalization: working with the anatomical structure, cell type, biomarker, FTU and reference column structure, and making sure ontology identifiers are present and hierarchies are consistent.
- Semantic validation as a production gate: ontology ID coverage, hierarchy consistency, duplicate mapping detection, and isolation of unmapped or ambiguous rows before publish. A pipeline can finish without errors and still produce unusable atlas data, so the checks look at meaning, not only row counts.
- Curated serving datasets with a stable grain and a controlled release version, written in Python.
- Dashboard datasets for D3.js, Observable HQ or Power BI. One tool per deliverable, chosen by audience.
- The boundary between data transfer and publish readiness: a successful transfer does not mean the data may be published. Only validated, normalized outputs are exposed downstream.

## What he worked with but did not own
- Apache Airflow ran the upstream ingest and analysis workflows as a platform service. His work sat downstream of those steps. He did not author the Airflow DAGs.
- The HRA knowledge graph (Neo4j), OpenSearch, Globus transfer and the hybrid AWS, Pittsburgh Supercomputing Center and on-prem infrastructure. He published curated assets to them and did not administer them.
- The HuBMAP Portal, the exploration user interface and Vitessce consumed his curated outputs. He did not build them.
- QuPath segmentation outputs were consumed as inputs.
- Consortium-wide figures (knowledge graph size, atlas cell totals) are program facts, not his deliverables. No volume figures are recorded for his work.

## Stack
- Python, ASCT+B tables, crosswalk files, Cell Ontology, Uberon and CCF vocabularies, D3.js, Observable HQ and Power BI.
