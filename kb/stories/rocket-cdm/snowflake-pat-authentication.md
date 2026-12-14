---
slug: rocket-cdm-snowflake-pat-authentication
kind: story
role: rocket-cdm
title: Snowflake programmatic access token authentication across shared libraries
tags: [security, snowflake, authentication, secrets manager, aws iam, boto3, python, shared library, change management, risky change, credential rotation, service users, eventbridge, snowsql, airflow]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/stories/RK-S-006.md
---
# Snowflake programmatic access token authentication across shared libraries

## Summary
Snowflake was deprecating password-only authentication for service users, and the team's passwords sat in `.snowsql/config` files and environment variables on EC2 hosts. He mapped every consumer, generated a programmatic access token (PAT) per service user and stored each in AWS Secrets Manager. He wrote one boto3 function in the shared `cdm_db_utils` library, so everything that connects through it inherited the change. It ran a week in QA before prod, with the old passwords removed last so a revert stayed possible.

## How it worked
- This was in his last months at Rocket, after Snowflake released PATs on 30 April 2025. Consumers were the 10+ production Airflow DAGs he ran, plus `etl_verify`, `piggy`, the SnowSQL CLI, ad hoc scripts and warehouse scale DAGs.
- The path: `db_launcher`, then `cdm_db_utils`, then `fn_build_connect`, then `CONNECTION_SECRET_MAP`, then `get_snowflake_pat(secret_arn)`, then Snowflake. He wrote the impact map, the secret map, the function and the expiry alert.
- One PAT per service user, separate per environment, stored with DBRE and SecOps. EC2 and Lambda roles read only their own secret ARN. A user-level network policy, applied by DBRE and SecOps, allows the egress addresses of the EC2 hosts.
- At runtime the PAT goes into `SNOWSQL_PWD` for SnowSQL, and into the password argument of the Python connection functions, because a token stands in for a password.
- Why not an environment variable: it is static on the host, with no audit trail and no expiry. Why a PAT and not key-pair: a PAT fits the existing password argument with one library change, where key-pair needs key files and SnowSQL config changes on every old host.
- The snag in dev: older EC2 instance profiles lacked `secretsmanager:GetSecretValue`. The failure was an access error before any Snowflake connection. He built a checklist of every instance and worked with DBRE, the DBA team and Infrastructure to fix IAM before cutover.
- A PAT lives 90 days. An EventBridge scheduled rule sends an SNS email 30 days before expiry. Renewal is manual, and there is no native auto-rotation.
- Rollout order: impact map, PATs stored, IAM, library change, every impacted DAG in dev, a week in QA, prod, old passwords removed last.

## Result
- Every service user across the DAGs and shared utilities moved from passwords to PATs with one central change, a per-environment secret map and audited credential access.
- Proof was every impacted DAG running in dev and a week in QA on production-equivalent workloads.
- Secrets Manager adds one `GetSecretValue` call per connection. He did not cache it and did not measure it against the Snowflake login.

## Details
- Why centralize in `cdm_db_utils`? -> Every DAG goes through the same connection path. One change beats 10+ edits, with one test surface and no inconsistent copies.
- What was the risk of that? -> A subtle bug in the connection function fails every pipeline at once, so every impacted DAG ran in dev and a week in QA followed.
- Why Secrets Manager rather than environment variables? -> IAM-scoped access, an audit trail and expiry. An environment variable on EC2 is static and updated by hand.
- What went wrong in dev? -> Older instance profiles lacked `GetSecretValue`. He listed every instance running Airflow or pipeline scripts and had IAM fixed before cutover.
- Why a hardcoded `CONNECTION_SECRET_MAP`, and what is the cleaner design? -> A fixed set of about one service user per environment made an explicit map fast and auditable under the deadline. The cleaner step is a naming-convention lookup so a new user needs no library release, with scheduled rotation.
- How do you handle expiry? -> A 90-day expiry and an EventBridge rule with SNS email 30 days before it. Renewal is a rotate, then a secret update, then the date moves.
- What would you improve? -> Automate the renewal, and check that a rebuilt host gets its role grant back.
