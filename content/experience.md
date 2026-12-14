---
slug: experience
derived_from:
  - kb/experience/current-role.md
  - kb/experience/rocket-cdm.md
  - kb/experience/indiana-university-hubmap.md
  - kb/experience/cognizant-etrade.md
---

# Experience

## Confidential client
Sept 2025 – present. Senior Data Engineer, remote, shared data platform team.

- Claims on-call teams adopted an LLM-assisted incident-triage tool that I designed and piloted over Airflow logs, alerts and runbooks. Median time to a first root-cause hypothesis fell from 18 to 4 minutes. I also built versioned Delta training snapshots of claims and premium histories, with event-time cutoffs tracked in MLflow, so actuarial modelers get reproducible, leakage-safe training sets across 2.2 million claims.
- Late or re-sent claim corrections no longer overwrite newer state in the 16.2M-row current claims table. I wrote the guarded Delta MERGE and the append-only history behind it, so reserve movement and cycle time for reopened claims come from events, not snapshot differences.
- Actuarial signed off one loss-ratio denominator. I conform policy admin and billing events in PySpark into a single earned-premium table, and a failing dbt test blocks the publish, so Tableau keeps the last good release.

## Rocket Companies, Core Digital Media
Sep 2024 – Sep 2025. Data engineer.

- I launched a Strands-based Slack assistant that uses RAG over runbooks and incident tickets to trace missing partner files. It resolved 41% of routine data questions without escalation, and I tracked answer accuracy in weekly reviews. I also built curated Snowflake browser-event training datasets with versioned schemas and point-in-time features. Marketing data science adopted them, and conversion-model feature preparation went from five days to one.
- Onboarding a new loan servicer or credit bureau went from 10 days to under 24 hours of build, test and review time. I built the Airflow template DAG that generates SQL at runtime from a JSON config, so a new partner feed is a config file, and I ran 10+ production DAGs.
- Browser events reached Snowflake raw in under 2 minutes in normal conditions. I owned the Lambda schema validator, the S3 failure backup and the dedupe for the click and form stream, so a new event type needs a schema registered in S3, not a code change.

## Indiana University, HuBMAP
Jan 2023 – May 2024. Data engineer, graduate research assistantship.

- Cell-type labels from 7 annotation tools resolved to one canonical Cell Ontology ID per cell type. I mapped 8 crosswalk files and kept the source label and the exact or narrow match type for lineage.
- Ontology problems were caught before release, not in production. I built a 7-check semantic validation gate with a quarantine path. Failed-ID and unmapped rows stayed out of the accepted snapshot, and duplicate mappings and broken hierarchies went to review.
- My 3 dashboard deliverables read one curated, stable-grain dataset, built with 4 pre-serving checks and a 4-condition publish gate that kept consumers off raw transfer arrivals. The same dataset fed the platform team's knowledge graph and search load.

## Cognizant, client E*Trade
Oct 2020 – Jul 2022. Data engineer.

- Power BI order counts stopped disagreeing. I built a point-in-time reconciliation layer that joins the latest valid Kafka order event at or before the reporting cutoff to the Oracle snapshot, so a late event cannot rewrite a closed batch.
- UAT with test accounts and hand-submitted orders caught an EXECUTED order with a null timestamp that the row-count checks had passed. I fixed the status rule in SQL and added a Python check that blocks the publish.
- Weekly compliance reconciliation fell from 6 to 8 hours to 20 minutes. I moved a compliance analyst's local 400-line SQL script into the PySpark ETL, matched reversals with LAG and LEAD window functions, and added five materialized views for the top compliance queries.
