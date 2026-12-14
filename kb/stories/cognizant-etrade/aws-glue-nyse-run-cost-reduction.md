---
slug: cognizant-etrade-aws-glue-nyse-run-cost
kind: story
role: cognizant-etrade
title: Cutting the NYSE Glue jobs' run cost, about $5,000 a year worked out from DPU hours
tags: [cognizant, etrade, aws glue, pyspark, cost optimization, cloud cost, dpu hours, nyse, market data, spark tuning, repartition, parquet, finops, validation, savings, impact]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-010.md
---
# Cutting the NYSE Glue jobs' run cost, about $5,000 a year worked out from DPU hours

## Summary
At Cognizant, on the E*Trade engagement, he cut the run cost of the AWS Glue PySpark jobs that processed NYSE market data. The jobs already existed. They ran on the larger default capacity and read more data than each run used. He started from the Glue run history, cut the work first and right-sized the workers last, then ran old and new jobs on the same dates and compared results before switching. The saving is about $5,000 a year. It is a calculation from lower DPU hours per run across the schedule over a year, not a figure read from a bill.

## How it worked
- Glue bills in DPU hours, which is capacity multiplied by run time, so run time and worker count are the two levers.
- Step 1: read run time and capacity per job from the Glue job runs, to see where the cost sat before touching anything.
- Step 2: filter and select early, so each job reads and carries only the columns and rows the run needs.
- Step 3: reuse an intermediate result where the same input was scanned more than once. Each extra scan is billed in DPU hours.
- Step 4: repartition before the partitioned write. It costs one shuffle, then each output partition gets fewer, larger files from fewer tasks instead of many small files from every task.
- Step 5: right-size the workers last, to the data volume.
- Step 6: run old and new jobs on the same dates and compare row counts and key aggregates per processing date before switching. During the comparison the new job wrote to its own output prefix, so nothing downstream read it.
- He cut the work before the workers on purpose. An unchanged job on less capacity runs longer and may fail on memory, so less work first is what made smaller capacity safe.
- The largest single lever was reading less data per run and avoiding repeated scans.

## Result
- Fewer bytes and fewer tasks per run, then fewer workers, so fewer DPU hours per run.
- About $5,000 per year on the NYSE data processing, with matching row counts and key aggregates on the dates compared.
- It covers the Glue jobs over the NYSE data only. The per-run figures came from the Glue run history when he did the work.

## Details
- How is Glue cost determined? -> By DPU hours, so run time and worker count are the levers. Shorter runs on right-sized capacity cost less.
- How did he know the output stayed the same? -> He ran old and new jobs on the same dates and compared row counts and key aggregates.
- What can that comparison miss? -> Counts and sums can match while a row differs, for example a late price correction that changes one price and no count. An anti-join on the key columns for a sample date would catch it.
- Why not just reduce capacity? -> That is why the order is work first, capacity last.
- How did he arrive at about $5,000? -> From the lower DPU hours per run multiplied across the schedule over a year. It is a calculation, so he would not call it a billing figure.
- How would he roll it back? -> Point the trigger back to the old job, then rerun any date the new job had written.
- What would he check next? -> Job bookmarks for incremental reads and the Parquet partition layout against the common filters.
