---
slug: cognizant-etrade-first-ci-cd-pipeline-jenkins-docker
kind: story
role: cognizant-etrade
title: First CI/CD pipeline for the team with Jenkins and Docker
tags: [cognizant, etrade, ci/cd, jenkins, docker, git, pytest, pyspark, airflow, deployment, release management, reliability, change management, initiative, process improvement, incidents, on-call, testing, python]
sources:
  - drive:Experience_KB_foundation/companies/04-cognizant-etrade/stories/CG-S-009.md
---
# First CI/CD pipeline for the team with Jenkins and Docker

## Summary
At Cognizant, on the enterprise data platform side of the E*Trade engagement, deployments of the PySpark jobs were midnight SSH pushes. Over six weeks, 7 of 18 turned into production incidents: 3 missing Python packages, 2 wrong config files and 2 Spark version mismatches. Each cost on-call 2 to 3 hours at 2 to 3 AM. The common cause was packages installed by hand, differently on different machines. He built the team's first Jenkins multibranch pipeline.

## How it worked
- A Git webhook on a feature branch builds a Docker image from a shared Python 3.8 and PySpark 3.1 base with a pinned `requirements.txt`. Each job adds only its own code, so staging and production run the same interpreter, Spark and packages.
- pytest unit tests cover schema validation, null handling, deduplication and reversal matching, the transform logic that carried the most risk. Integration tests run against a staging PostgreSQL instance he configured, so loads run against a real database in CI.
- On the main branch the pipeline pushes the image to the internal registry, deploys to staging Airflow, waits for the tech lead's manual approval and deploys to production Airflow.
- The pipeline and the pytest suite were his. The tech lead owned the overall design and gave the production approval. The client's cluster and S3 provisioning were theirs. He took the design to the tech lead before building.
- For the two wrong-config incidents, the pipeline builds from a git commit and goes to staging before approval, so config travels with the commit and is exercised before production.
- All seven incidents sorted to one fault, a machine that was not the same as the one before it.
- When the team adopted it, he documented the branch flow and reviewed the first merges with them.
- This covered the PySpark deployments on the enterprise data platform side. The brokerage reconciliation ran on the enterprise scheduler and never went through this pipeline.

## Result
- Coverage went from 0% to 65% in the first sprint.
- The deployment incident rate went from about 40% to under 5% (87% down).
- The 3 AM firefights stopped for the on-call engineers who had been paged by the manual pushes.

## Details
- Why Docker? -> The incidents came from environment differences. An image pins the interpreter, Spark and packages, so staging and production run the same thing.
- Why a manual approval before production? -> The tech lead signed off on promotion, which fit a client environment where releases needed an accountable approver.
- What did the tests cover? -> Schema validation, null handling, deduplication and reversal matching in unit tests, and end-to-end loads against staging PostgreSQL in integration tests.
- How did he get 65% in one sprint? -> The suite targeted the transform logic that carried the most risk, so the first tests covered the code that mattered most.
- Was there a rollback? -> Not an automated one. He would add a step keyed to the previous image tag, and data-level checks as a pipeline stage.
- What does a redeploy not fix? -> Data a bad deploy already wrote. That slice is replaced by rerunning the batch.
- How did the team adopt it? -> The pipeline removed their night work. He documented the branch flow and reviewed the first merges with them.
