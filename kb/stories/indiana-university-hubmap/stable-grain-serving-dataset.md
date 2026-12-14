---
slug: indiana-university-hubmap-stable-grain-serving-dataset
kind: story
role: indiana-university-hubmap
title: A stable-grain dataset that prevented inflated counts
tags: [hubmap, indiana university, data modeling, grain, reconciliation, double counting, serving layer, python, sql, power bi, snapshot, data quality, dashboards, curated layer, aggregation]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-004.md
---
# A stable-grain dataset that prevented inflated counts

## Summary
At Indiana University on HuBMAP and the Human Reference Atlas, raw atlas outputs carried tool-specific labels and no written grain. A dashboard counted one cell type several times under different tool names. He wrote the grain first, one row per source tool, organ, anatomical structure and canonical cell type per release. A Python step aggregates the curated snapshot to that grain, with mapped and unmapped counts defined once upstream. The counts are crosswalk rows, one per tool label, not cells.

## How it worked
- His layer sat in the middle: normalization, validation, the curated snapshot, then serving datasets. The input was small, eight crosswalk files from seven tools plus six ASCT+B tables, with no clock SLA. Consumers were Power BI, D3.js and Observable HQ views, plus the platform team's graph and search.
- `organ` comes from the Uberon organ ID. `anatomical_structure` comes from the ASCT+B `AS/N/LABEL` hierarchy, joined on the Cell Ontology ID within that organ's table. `source_tool` comes from ingestion.
- `mapped_count` counts normalized crosswalk rows, exact and narrow matches together. `unmapped_count` is a tool and organ number, rows whose `CL_Label` or `CL_ID` is null, so a measure takes it once per pair and never sums it down the rows.
- Four checks run before serving. Required keys are populated. `canonical_cell_type` carries the Cell Ontology label. `mapped_count + unmapped_count + excluded_count` ties to the row count of the normalized crosswalk, and a difference stops serving. The dataset reads the accepted curated snapshot, never live raw files.
- The tie runs per tool and organ before the structure attach, because after it one crosswalk row can sit under several structures and the sum could never match the file.
- He rejected serving the row-level canonical layer straight to the tools, because that pushes grouping logic into each tool and the numbers drift.
- His run wrote the serving files as CSV into one shared folder, Power BI imported them and he refreshed it. The graph and search were the platform team's loads.
- The tie check could fire on his own aggregation. He traced the aggregation step layer by layer, patched the grain construction and rebuilt the serving snapshot.

## Result
- Counts had one definition for every consumer and an explicit grain, and the tie check caught aggregation errors before serving.
- Power BI mapping counts matched the curated layer for the organs that had a structure table, and never showed partial counts from a run in progress.
- Dataset totals come from the dataset inventory, which sits outside this serving grain.

## Details
- What does one row mean? -> One source tool, organ, structure and canonical cell type in one release, with mapped, unmapped and excluded counts.
- Are the counts cells? -> No, crosswalk rows, meaning how many tool labels mapped to that cell type.
- How did the reconciliation work? -> Mapped plus unmapped plus excluded per tool and organ must equal the normalized crosswalk's row count. A difference stops serving.
- Why tie before the structure attach? -> One crosswalk row lands under several structures, so a per-structure sum never matches the file.
- What can the grain not answer? -> Exact-only counts. A tool-organ pair with no mapped rows has no grain row, so its unmapped count shows only in the coverage report. A crosswalk organ with none of the six tables has no served row.
- What would he change? -> Declare a key on the grain so duplicates fail loudly, and give unmapped and excluded counts their own tool-organ table.
