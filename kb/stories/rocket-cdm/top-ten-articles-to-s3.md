---
slug: rocket-cdm-top-ten-articles-s3
kind: story
role: rocket-cdm
title: Top-ten articles to S3: a first ticket in unfamiliar territory
tags: [airflow, python, sql, snowflake, s3, boto3, api, json, initiative, learning, first ticket, schema design, dag design, onboarding, mentoring, dev qa prod]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-011.md
---
# Top-ten articles to S3: a first ticket in unfamiliar territory

## Summary
In his first months at Rocket he got a ticket for work he had not done before: a JSON file with the top ten articles, written to S3. The articles came from a SQL file and each article's post metadata came from a `post_endpoint_api` call. He asked a senior engineer how they would approach it, took the nudge to define the output first, then owned the ticket end to end through dev, QA and prod. The weak point was that nothing checked the file before it was written, so a bad run could overwrite the last good file with a partial one.

## How it worked
- He wrote the output schema first and worked backwards to the SQL and the API call. He chose the fields from what the readers of the JSON needed and dropped the rest, so the schema stayed small and stable. He never had the readers in the room, so it was his best guess from the ticket.
- The DAG is thin and runs over three single-purpose SQL files: schema, transformation and landing table. The DAG file only orchestrates and holds no SQL.
- The transformation SQL ranks the top ten articles by page views over the last seven days. A Python task calls `post_endpoint_api` once per article, so about ten calls a run. The landing-table SQL joins the metadata to the ranked ten on article id.
- A Python task writes the JSON to S3 with boto3, in the folder for the environment: ten entries per file, in rank order, with title, URL, publish date and rank. The write overwrites the same object.
- He ran it repeatedly in dev, then QA, and opened the JSON in that folder each time. The repository sits under the Sentinel gate, whose cases covered the SQL files and none could cover the Python write step.
- The weak point: a connection error or timeout failed the task, but an error status or an empty body was not checked. Nothing between the metadata step and the write checked what it was handed.

## Result
- The top-ten article JSON landed in S3 from a modular DAG, with a defined schema and small SQL files that were easy to change.
- A ranking change touches the transformation SQL only, and a schema change touches the schema and landing files.
- The ticket was small, and it set the pattern for the larger jobs that followed: define the contract, keep files single-purpose, run every environment, open the output.

## Details
- How did you start with something unfamiliar? -> He asked a senior how they would approach it. The nudge was to define the output first, then work backwards to the SQL and the API call.
- How did you pick the fields? -> What the readers of the JSON needed from the articles and the metadata. He dropped the rest so the schema stayed small and stable.
- How did you test it? -> He ran it repeatedly in dev, then QA, and opened the JSON in that folder each time. He had no count or schema check that fails the run.
- What happens if a metadata call fails halfway? -> As built, nothing checked what the write step was handed, so a short result went out as it was and could replace a good file. A connection error or timeout failed the task. An error status or an empty body did not.
- How do you undo a bad file? -> Fix and rerun, which overwrites the object. Reverting the code does not touch what is already in S3.
- What would you change? -> A status check and a non-empty guard on the metadata step, and a content check before the S3 write that fails the task. Then write to a temporary key and copy to the final key only after the check passes. None of it was built.
