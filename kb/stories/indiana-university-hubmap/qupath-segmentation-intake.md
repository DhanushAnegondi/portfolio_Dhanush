---
slug: indiana-university-hubmap-qupath-segmentation-intake
kind: project
role: indiana-university-hubmap
title: QuPath segmentation output intake and metadata gate
tags: [hubmap, indiana university, qupath, segmentation, globus, python, boto3, intake, metadata check, publish gate, tissue mapping center, data ingestion, tissue images, quality gate]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/projects.md
---
# QuPath segmentation output intake and metadata gate

## Summary
At Indiana University, on the HuBMAP and Human Reference Atlas data work, tissue mapping center staff segmented tissue images in QuPath, drawing regions of interest and assigning classes, and returned the outputs through Globus. Those outputs needed the same readiness discipline as the reference files before joining the atlas pipeline. He built the intake boundary and a segmentation-specific metadata gate. The segmentation itself belonged to the tissue mapping center.

## How it worked
- Flow: the tissue mapping center retrieved the image through Globus, drew regions of interest locally and assigned classes, then returned the outputs through Globus to hybrid storage. An intake check and a metadata gate came next, then the atlas pipeline.
- He confirmed the returning output had arrived in the target prefix.
- He applied a segmentation-specific metadata check for organ context, segmentation class labels and tissue mapping center provenance.
- When metadata was missing, he told the tissue mapping center what was absent and kept the asset at the gate until it was supplied.
- Complete outputs passed into the atlas pipeline under the same publish boundary as the hybrid transfer intake. An output with missing metadata stayed at the gate with `publish-ready` false, so no consumer saw it.
- Segmentation outputs did not pass through the crosswalk normalization table, which holds label decisions for crosswalk and ASCT+B files. They went through intake, their own metadata check and the gate.
- Escalation by cause: missing organ context, class labels or provenance went back to the tissue mapping center. Storage and transfer blockers went to the infrastructure engineers.
- He read and wrote only the prefixes the infrastructure engineers granted. The path carries public reference tables and a dataset inventory (HuBMAP IDs, organ, assay), with no donor-level fields in the model.
- Stack: QuPath outputs, Globus, Python, boto3.

## Result
- Segmentation outputs entered the atlas pipeline only with organ context, class labels and provenance attached.

## Details
- Whose step was the segmentation? -> The tissue mapping center's. His step was the intake boundary and the metadata gate.
- What happened when metadata was missing? -> He told the center what was absent and held the asset at the gate until it was supplied.
- Did these outputs go through the normalization table? -> No. They went through intake, their own metadata check and the gate.
