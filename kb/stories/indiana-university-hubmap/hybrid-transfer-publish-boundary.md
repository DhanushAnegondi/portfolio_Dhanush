---
slug: indiana-university-hubmap-hybrid-transfer-publish-boundary
kind: story
role: indiana-university-hubmap
title: Hybrid transfer and the four-condition publish boundary
tags: [hubmap, indiana university, globus, aws, s3, hybrid cloud, publish gate, quarantine, silent failure, cross-team handoff, ownership, python, boto3, quality gates, data intake, qupath, metadata validation]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-006.md
---
# Hybrid transfer and the four-condition publish boundary

## Summary
At Indiana University on HuBMAP, consortium files reached hybrid storage through Globus, moved by the platform team's Airflow workflows. A finished transfer only means bytes arrived, and a consumer on unready data throws no alert. His layer began at that hand-off. He built the intake check and a four-condition publish gate, added a metadata check on the file header with quarantine per arrival, and tracked two flags, transfer-complete and publish-ready. Nothing reached a consumer until all four conditions passed, QuPath outputs included.

## How it worked
- Data moved across AWS, the Pittsburgh Supercomputing Center and on-prem storage. Arrivals were crosswalk CSVs, ASCT+B organ tables and QuPath segmentation outputs from the tissue mapping center, small files on a per-version cadence with no clock deadline.
- The platform team's Airflow task left a completion marker beside the arrived file, and a small scheduled Python job of his started the run. He wrote no DAG and no sensor on this path. His Airflow DAGs were on the research data platform.
- Intake check, in Python: the Globus transfer finished and the file sits in the staging prefix. On S3 he read the prefix with boto3. On PSC and on-prem he listed it through the access the infrastructure engineers granted.
- Metadata check on rows 1 to 10: author name, Data DOI, version and date. A fail quarantines that one arrival and the others continue. QuPath outputs get their own check for organ context, class labels and center provenance.
- The four conditions are transfer completed, required metadata present, canonical mapping complete with CL and Uberon IDs populated, and downstream consumer directed to the curated snapshot only. Condition 4 covers the paths his own code controls.
- Two flags per arrived file, `transfer-complete` and `publish-ready`, sit in a small manifest that also names the accepted build.
- Ownership was explicit. Platform team: Airflow, graph, search, portal. Infrastructure engineers: storage and Globus endpoints. Authors and developers: content. Tissue mapping center: segmentation. His: intake, gate, flags.
- Two known limits. Intake did not compare file bodies, so a re-send under the same key with changed content would look identical, and a checksum would catch it. If the job does not run, consumers stay on the last accepted build, stale but safe.

## Result
- Transfer and readiness became two tracked states, so the gate could say a file had arrived but was not ready.
- Header problems were caught at intake, not as null IDs downstream.
- Power BI stayed on the last accepted snapshot during a hold. What the graph, search and portal showed during a hold was the platform team's side.

## Details
- Why two flags? -> One flag hides the difference between bytes arrived and data meaningful. Two let a file sit at transfer-complete true and publish-ready false until validation passes.
- What did the gate do on each failure? -> No transfer, no trigger. Missing metadata, quarantine. Incomplete mapping, stays quarantined. Unconfirmed routing, no exposure.
- Why is condition 4 last? -> It is a routing decision over paths he controls. Power BI's folder source points at the accepted build's files and the hand-off location is the curated one.
- What would he change? -> A checksum at intake for same-version re-sends.
- How did a gate change reach production? -> Git, then CI built and tested the Docker image, and the scheduled job ran the new tag.
- Did QuPath outputs go through the normalization table? -> No. The table holds label decisions for the crosswalk and ASCT+B files. QuPath outputs went through intake, their own metadata check and the gate.
- What changes at ten times the files? -> Files are small and each is read alone, so volume is not the first limit. The by-hand quarantine review is, and the one manifest a single job writes. He would move the flags to a table and rank the review queue.
