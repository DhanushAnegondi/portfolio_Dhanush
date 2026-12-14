---
slug: indiana-university-hubmap-organ-dataset-dashboards
kind: story
role: indiana-university-hubmap
title: Organ, dataset and cell-type dashboards in Power BI, D3.js and Observable HQ
tags: [hubmap, indiana university, power bi, d3.js, observable, dashboards, bi, stakeholder reporting, star schema, dimensional modeling, distinct count, grain, end to end delivery, proudest project, stakeholders, data visualization]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-005.md
---
# Organ, dataset and cell-type dashboards in Power BI, D3.js and Observable HQ

## Summary
At Indiana University on HuBMAP and the Human Reference Atlas, program managers wanted one view of which organs the atlas covers, which datasets exist for each, which assays produced them and which cell types are known. He built it on the curated crosswalk data he had normalized and validated. The key choice was three grains kept apart, with dataset counts as a distinct count on the dataset key. He gave each audience one tool and kept cell-type logic in the curated layer so no tool re-derived it.

## How it worked
- The inputs were his curated layer from eight crosswalk files from seven tools and six ASCT+B tables, plus the consortium side's dataset and assay inventory. A small Python pull read the inventory into flat files inside his serving run, after the gate passed.
- The Power BI model has `dim_organ` (keyed on the Uberon ID) and `dim_assay` on unique keys, joined to `fact_dataset`, one row per accepted dataset, with an `annotated` flag. `bridge_dataset_cell_type` holds observed annotations. `fact_mapping_coverage` is the tool-level grain.
- Dataset counts are a distinct count on the dataset key, so a dataset with three cell-type rows counts once. A row count on the bridge would count it three times.
- Reference coverage (which cell types belong to an organ) and observed annotations (which a dataset contains) stayed in separate views, because belonging to an organ is not proof a dataset contains the cell type.
- One tool per audience: Power BI for managers, D3.js for researchers who needed a custom organ-hierarchy view, Observable HQ for bioinformaticians who could read and change the aggregation.
- Power BI read only the accepted snapshot, one build loaded at a time. Every page is labelled with the build id and its acceptance date.
- One flaw he names: `unmapped_count` is a tool-and-organ number, so filtered to one cell type the page still shows the whole pair's figure. He would give unmapped and excluded counts their own tool-organ table.

## Result
- Counts were defined once upstream, and distinct identity was counted at the dataset level.
- Power BI mapping counts matched the curated layer for the organs that had a structure table, and never showed partial counts from a run in progress.
- Dataset counts came from the inventory, outside the crosswalk layer, and no check tied them to the pull.
- D3.js and Observable HQ read the same dimensions and metrics, and none re-derived canonical cell types.

## Details
- What did one row represent? -> Dataset fact, one accepted dataset. Bridge, dataset plus method, method version and cell type. Coverage, tool, organ, structure and cell type per release.
- How did he stop inflated dataset counts? -> A distinct count on the unique dataset key, with the many-to-many annotation rows in their own table, so an annotation row never adds a dataset.
- Reference versus observed cell types? -> Reference coverage is which cell types belong to an organ. Observed annotations come from a dataset. They stayed in separate views with separate labels.
- What if a dataset had no annotations? -> It shows unknown cell-type coverage, not zero, through an explicit annotated flag.
- Why one tool per audience? -> Power BI for stable refreshable reports, D3.js for the custom organ-hierarchy view, Observable HQ for exploration. If a manager asked for D3, he would ask what decision it supports, because a repeatable slice is cheaper in Power BI.
- What would he change? -> An own tool-organ table for unmapped and excluded counts, and a check tying the dataset count to the pull.
