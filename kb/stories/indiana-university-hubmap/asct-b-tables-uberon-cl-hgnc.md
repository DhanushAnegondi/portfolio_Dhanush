---
slug: indiana-university-hubmap-asctb-tables-uberon-cl-hgnc
kind: story
role: indiana-university-hubmap
title: ASCT+B tables to Uberon, Cell Ontology and HGNC IDs
tags: [hubmap, indiana university, asct+b, uberon, cell ontology, hgnc, ontology, parsing, hierarchy, python, csv, scientific data, reference data, id validation, attention to detail, human reference atlas]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-002.md
---
# ASCT+B tables to Uberon, Cell Ontology and HGNC IDs

## Summary
At Indiana University on HuBMAP, the Human Reference Atlas publishes ASCT+B tables per organ. They list anatomical structures, the cell types in each and the biomarkers that characterize them, in wide tables with repeating column groups. He wrote the reader and normalizer that skip the metadata block, walk whatever column groups a table has, pair every label with its ID at every depth and pull out Uberon, Cell Ontology and HGNC identifiers with a format check. A run that finished without error was never treated as correct, so every table went through the semantic gate before release.

## How it worked
- The tables use repeating groups `AS/1..N` for structures, `CT/1..N` for cell types and `BGene/N`, `BProtein/N`, `FTU/N` and `REF/N`, each with a `/LABEL` and an `/ID`. His code extracted the structure, cell-type and biomarker-gene groups. It did not extract the functional-tissue-unit and reference groups. For protein columns it checked only that label and ID were both present.
- He handled six tables: heart, large intestine, kidney, anatomical systems, blood vasculature and Allen brain.
- Arrival was not his. The platform team's Airflow workflows and Globus put the CSV in staging, and the table authors owned the content.
- His reader skips rows 1 to 10 (metadata) and keeps the table version and Data DOI as lineage.
- Hierarchy depth varies by organ, so he walks the groups present and not a fixed depth. A shallow organ and a deep one run the same code. Each normalized row keeps organ table, version, DOI and source row number, so he could hand an author the exact rows.
- Uberon and Cell Ontology IDs are a prefix and seven digits. HGNC IDs are `HGNC:` and an integer of no fixed length, so they have their own pattern. A format check tests shape, not existence.
- A biomarker belongs to the `CT/N` in its own row, never to a column position across rows.
- Some tables carry `FMA:` or provisional `PCL:` IDs, which the strict pattern quarantines. Because the prefix repeats, it goes to the table author once per table.
- Plain Python was enough for six small tables, so he did not use Spark.

## Result
- Each of the six organ tables became ID-complete anatomical, cell-type and biomarker rows, with version and Data DOI attached as lineage and biomarker context checked row by row.
- Consumers saw this through the gate. The graph, search and portal read accepted rows, and the dashboards counted what was left out as excluded.

## Details
- How did he handle varying hierarchy depth? -> He walks whatever `AS/N` and `CT/N` groups exist, so a shallow organ and a deep one use the same code.
- What ID formats did he check? -> Uberon, Cell Ontology and HGNC, each with its own pattern. HGNC has no fixed digit count.
- Does a format check prove the ID exists? -> No, it proves shape. An obsolete but well-formed `CL:` or `HGNC:` ID would pass. An Uberon ID that does not exist fails the hierarchy check, and a lookup for the other two is what he would add.
- Why align a biomarker with the row's cell type? -> A gene symbol only means something against the cell type it characterizes.
- What happens to `FMA:` or `PCL:` IDs? -> They go to quarantine under the strict pattern. Because the prefix repeats, it is one question to the table author per table.
- What was the main risk? -> Silent incompleteness, a successful job with null IDs that later broke graph traversal.
