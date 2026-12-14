---
slug: indiana-university-hubmap-crosswalk-exact-narrow-match
kind: story
role: indiana-university-hubmap
title: Crosswalk normalization to Cell Ontology: exact versus narrow match
tags: [hubmap, indiana university, cell ontology, crosswalk, ontology, data modeling, lineage, skos, python, scientific data, normalization, canonical id, design trade-offs, hardest problem, interoperability, human reference atlas]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-001.md
---
# Crosswalk normalization to Cell Ontology: exact versus narrow match

## Summary
At Indiana University, on the HuBMAP and Human Reference Atlas data work, seven annotation tools labeled cells in their own words. One cell type came out under several names, and graph queries, search facets and counts split. He built the path from the tool crosswalk files to one curated table that keeps source label, tool, match type and release on every row. His first design replaced the tool label with the canonical one. A domain objection showed that this erases the difference between a synonym and a sub-type, so match type became data and the source label stayed beside the canonical term.

## How it worked
- Input was eight crosswalk files from seven tools: Azimuth, Pan-human Azimuth, CellTypist, popV, FR-Match, Deep Cell Types and Ribca. Each tool developer authored a CSV. Rows 1 to 10 are metadata (Data DOI, date, version) and the header is row 11.
- Arrival was not his. The platform team's Airflow workflows and Globus moved the file in. His trigger was a small scheduled Python job in his Docker image that looked for the completion marker their workflow left. He wrote no DAG.
- His reader skips ten rows and reads row 11, so one reader serves every tool. `source_tool` comes from the file path because the CSV has no tool column. Version and date come from the metadata rows.
- His row normalizer cleans each `Annotation_Label`, keeps the original as `source_label`, applies the file's own `CL_Label` and `CL_ID`, then a normalization table. That table is a Git file keyed by tool, source label and organ level. An author's line in it replaces the file's target and match type.
- `curated_crosswalk_mappings` has one row per tool label per organ level per release, with `release_version` (that tool's crosswalk version) and `snapshot_date`.
- `CL_Match` is stored as a SKOS predicate. `skos:exactMatch` means the tool label and the Cell Ontology term are the same concept. `skos:narrowMatch` means the tool label is more specific. CellTypist's `PT-S3` in kidney is exact to the segment-3 proximal tubule term. Azimuth's `hAd3` in adipose is narrow to subcutaneous adipocyte.
- The semantic gate and quarantine were his. The domain calls were the authors'. A label with two targets was flagged, sent to the tool developer with both targets, and stayed out of that release until resolved.
- For consumers he serialized rows as RDF for the platform team's graph load, checked its IDs against his layer, and supplied the canonical label and ID as the search facet.

## Result
- One canonical Cell Ontology ID per biological cell type across eight crosswalk files from seven tools, with source label, tool, match type, version and date on every row.
- Per consumer: the graph's IDs were checked after one wrong ID was corrected, search got canonical facet values, and Power BI counts matched the curated layer.
- Decision trade-offs: replacing the label lost lineage and made a narrow match read as a synonym. One upstream layer beat each consumer joining the crosswalk itself, which meant three copies of the join and three chances of different counts.

## Details
- What is the difference between exact and narrow match? -> Exact is the same concept, so counts can merge. Narrow is more specific, rolling up under the term but not identical. He kept both so a query can ask for exact only.
- Why not replace the label and drop the source columns? -> It loses lineage. The source label, tool and version answer why a cell landed under a term.
- How did he show it worked? -> The labels-per-term SQL before and after, and coverage per tool and organ.
- Which release did he accept? -> The one the manifest's pointer named, a build id over each tool's latest passing file. `release_version` is that tool's own crosswalk version.
- What does the normalization table do? -> It holds the authors' decisions as lines keyed by tool, label and organ level. With no line, the file's own values stand.
- Why check the graph in both SPARQL and Cypher? -> The graph had two surfaces, and he checked both.
