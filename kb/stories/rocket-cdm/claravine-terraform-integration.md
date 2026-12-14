---
slug: rocket-cdm-claravine-terraform
kind: project
role: rocket-cdm
title: Claravine campaign taxonomy flow provisioned with Terraform
tags: [terraform, infrastructure as code, docker, aws, kinesis, firehose, lambda, dynamodb, claravine, campaign taxonomy, provisioning, reproducible environments, iac]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
---
# Claravine campaign taxonomy flow provisioned with Terraform

## Summary
Claravine campaign taxonomy tagging needed to reach the data platform. He wrote the Terraform files that provision the Kinesis stream and Firehose delivery for that flow, and automated the infrastructure with Terraform and Docker. He owned the Terraform files as a component of a larger piece of work.

## How it worked
- Claravine campaign taxonomy data flows into a Kinesis stream, then a Firehose delivery.
- Terraform provisions the Kinesis stream and Firehose delivery. The same approach deploys Kinesis, Firehose, Lambda and DynamoDB streams reproducibly, with Docker in the build.
- He kept this flow separate from the Events API pipeline even though both use Kinesis and Firehose.
- Release: the Terraform and Docker files went through a merge request with one approval from a senior engineer or the team lead, outside the Sentinel gate. The merge triggered the pipeline's plan and apply.
- Rollback: revert the Terraform change and apply again. Resources come back from the same code that built them, and events already delivered stay where they landed. A Terraform apply only changes what differs from its state, so rerunning it is safe.
- Alerting: CloudWatch metrics wired to Eagle Eye, by email and PagerDuty to the weekly Tier 1 on-call.
- Stack: Terraform, Docker, Kinesis, Firehose, Lambda, DynamoDB.

## Result
- Environment setup was cut from 3 days to under 6 hours, with reproducible builds across the consumer finance pipelines.

## Details
- Why keep it separate from the Events API pipeline? -> Both use Kinesis and Firehose. The record states that he kept them separate and gives no further reason.
- How is a bad change undone? -> Revert the Terraform change and apply again. Delivered events stay where they landed.
- Is a rerun safe? -> Yes. A Terraform apply only changes what differs from its state.
