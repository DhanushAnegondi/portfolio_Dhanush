---
slug: indiana-university-hubmap
kind: experience
sources:
  - owner-notes:foundation-iu-overview
  - owner-notes:foundation-iu-bullets
  - owner-notes:foundation-profile-timeline
  - owner-notes:foundation-ai-context
  - owner-notes:hubmap-iu-source-synthesis
  - owner-notes:blueprint-agents
  - owner-notes:experience-scope
---

# Indiana University, HuBMAP (Jan 2023 to May 2024)

## Role at a glance
- Organization: Indiana University, School of Medicine, Research Computing Division, supporting the HuBMAP consortium and the Human Reference Atlas (HRA) program.
- Title: Data Engineer. Dates: Jan 2023 to May 2024. Bloomington, IN. It was a graduate research assistantship that ran alongside the M.S. program.
- He worked with PhD researchers, bioinformaticians and medical professionals. The work was scientific reference-data engineering.

## The problem
- Atlas workflows and annotation tools produce structured biology data such as cell-type labels, anatomical structure identifiers and biomarker associations. The tools label the same biology with different names and identifiers, so a researcher searching for one canonical cell type missed everything labelled the other way.
- Labels that do not agree fragment graph queries, add search noise and overcount near-duplicate labels in dashboards.

## What he owned
- Crosswalk normalization: 8 crosswalk files from 7 annotation tools (Azimuth, Pan-human Azimuth, CellTypist, popV, FR-Match, Deep Cell Types, Ribca) mapped to canonical Cell Ontology terms. He kept the source label for lineage and the mapping type (exact or narrow match).
- ASCT+B table normalization: Uberon, Cell Ontology and HGNC identifiers extracted from wide hierarchical tables.
- Semantic validation as a production gate: 7 checks (ontology ID coverage, hierarchy consistency, duplicate mappings, unmapped or ambiguous rows and others) with a quarantine path. A pipeline can finish without errors and still produce unusable atlas data, so the checks look at meaning, not only row counts. Failures moved from found in production to caught before release.
- A curated, stable-grain dataset with 4 pre-serving checks, versioned by release and snapshot date. One dataset fed his three dashboard deliverables and the hand-off for the platform team's graph and search load.
- A 4-condition publish gate that separated a finished Globus transfer from publish readiness. No consumer was pointed at a raw arrival.
- Organ-tracking Power BI dashboards (available HuBMAP datasets, assays, cell types), plus D3.js and Observable HQ views, one tool per deliverable.
- Stages were checkpointed and idempotent, so a rerun with the same inputs gave the same outputs.

## Research data platform work (separate from the HuBMAP path)
- Spark and SQL workloads, dimensional schemas, Airflow orchestration with backfills, retries and SLA monitoring, Docker and Git CI/CD, AWS S3 with boto3.
- Figures as stated: 2+ TB per week of genomic data and 500 GB per day of proteomics data; batch execution time cut by 40% through partitioning, join optimization and resource tuning; 99.5% pipeline uptime; Docker and Git CI/CD cut environment-related failures by 35%.

## What he worked with but did not own
- Apache Airflow ran the upstream HuBMAP ingest and analysis workflows as a platform service. His work sat downstream. He did not author those DAGs.
- The HRA knowledge graph (Neo4j), OpenSearch, Globus transfer and the hybrid AWS, Pittsburgh Supercomputing Center and on-prem infrastructure. He published curated assets to them and did not administer them.
- The HuBMAP Portal and Vitessce consumed his outputs. He did not build them.

## Production AI and ML data work
- The curated, ontology-backed dataset was the data foundation that the consortium's knowledge graph, search and portal read from. This was reference-data work, not model work.

## Stack
- Python with boto3, ASCT+B tables, crosswalk files, Cell Ontology, Uberon and CCF vocabularies, D3.js, Observable HQ, Power BI, Git, Docker. For the research data platform work: Spark, SQL, Airflow, PostgreSQL, AWS S3.
