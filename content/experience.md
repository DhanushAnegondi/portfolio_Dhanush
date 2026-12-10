---
slug: experience
derived_from:
  - kb/experience/talanton-liberty-mutual.md
  - kb/experience/rocket-cdm.md
  - kb/experience/indiana-university-hubmap.md
  - kb/experience/cognizant-etrade.md
---

# Experience

## Talanton Technologies, Liberty Mutual engagement
Sept 2025 – present. Senior Data Engineer, remote, shared data platform team.

- I own the claims-domain PySpark ingestion and Delta merge logic, the history tables behind reserve movement and claim cycle time, and the Airflow DAGs and dbt gold models that publish them.
- Late-arriving corrections no longer overwrite newer claim state, and a failing dbt test blocks a publish.
- I also contributed to the landing-zone standard and a regulatory-reporting support workflow, own the claim-activity streaming consumer, and take on-call shifts.

## Rocket Companies, Core Digital Media
Sep 2024 – Sep 2025. Data engineer.

- I designed and implemented 10+ Airflow DAGs for marketing, lead and cost data, including a config-driven template that makes a new partner file feed a configuration change.
- I moved heavy Power BI reads onto pre-aggregated Snowflake views and built Power BI reports for business users. Partner data reached them soon after download, replacing a manual process.
- I also worked on an AWS event pipeline into Snowflake, an Oracle to Postgres migration, token-based Snowflake authentication, and an automated regression suite as a CI merge gate.

## Indiana University, HuBMAP
Jan 2023 – May 2024. Data engineer, graduate research assistantship.

- Scientific data engineering for the Human Reference Atlas: I mapped annotation-tool labels to canonical Cell Ontology terms and kept the source label for lineage.
- I made semantic validation a gate before publishing, then built curated datasets for the graph, search and portal consumers.
- Airflow ran the upstream workflows. My work sat downstream of it.

## Cognizant, client E*Trade
Oct 2020 – Jul 2022. Data engineer.

- I reconciled Oracle batch snapshots with Kafka order-status events using a point-in-time rule at the reporting cutoff, so Power BI order counts stopped disagreeing.
- I built the incremental Oracle extracts and Python business-rule checks, ran UAT with test accounts, and supported production over Linux.
