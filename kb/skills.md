---
slug: skills
kind: skills
sources:
  - kb/experience/current-role.md
  - kb/experience/rocket-cdm.md
  - kb/experience/indiana-university-hubmap.md
  - kb/experience/cognizant-etrade.md
  - kb/projects/streaming-platform.md
  - kb/projects/ride-lab.md
  - kb/projects/pipeline-patterns-cdc.md
  - kb/projects/weatherwise.md
  - kb/projects/f1-prediction-pipeline.md
  - kb/projects/rag-learning.md
  - owner-notes:master-profile
---

# Skills: where each was used

Labels:
- production: used in one of the four roles (the role file says what he did with it).
- learning: used only in a personal or learning project. It is not part of his employment history.
Role files: current-role (Current), rocket-cdm (Rocket), indiana-university-hubmap (IU), cognizant-etrade (Cognizant). Project files: streaming-platform, ride-lab, pipeline-patterns-cdc, weatherwise, f1-prediction-pipeline, rag-learning.
A skill used in both a role and a project is labelled production, and the projects are listed after the roles.

## Languages
| Skill | Label | Where |
|---|---|---|
| Python | production | Current, Rocket, IU, Cognizant; all projects |
| SQL | production | Current (dbt and Databricks SQL), Rocket (Snowflake), IU, Cognizant (reconciliation layer); ride-lab, pipeline-patterns-cdc, weatherwise, f1-prediction-pipeline |
| Linux and shell | production | Cognizant (production support over PuTTY), Rocket (stack); Docker-based projects |

## Processing and storage
| Skill | Label | Where |
|---|---|---|
| PySpark (batch) | production | Current (bronze to silver ingestion, MERGE, conformance) |
| Spark Structured Streaming | production | Current (the claim-activity event consumer); streaming-platform |
| Delta Lake and Delta MERGE | production | Current; streaming-platform |
| Databricks | production | Current |
| Medallion layout (bronze, silver, gold) | production | Current; streaming-platform |
| Snowflake | production | Rocket (functions, tasks, streams, procedures, pre-aggregated views, auth change) |
| PostgreSQL | production | Rocket (Oracle to Postgres migration work), Current (as an operational source); ride-lab, weatherwise, streaming-platform |
| Oracle | production | Cognizant (incremental extracts); Rocket (migration source) |
| BigQuery | production | Rocket (pulling external data into Snowflake) |
| DuckDB | learning | f1-prediction-pipeline, weatherwise (sprint 01) |
| Apache Iceberg, Trino | learning | pipeline-patterns-cdc |
| Dimensional modelling, SCD Type 2 | learning | ride-lab (driver dimension), pipeline-patterns-cdc (silver history), f1-prediction-pipeline (3NF and marts). In the current role he built append-only history tables, which is a different pattern from SCD2 |

## Orchestration, streaming and change capture
| Skill | Label | Where |
|---|---|---|
| Apache Airflow | production | Rocket (10+ DAGs, config-driven template), Current (claims and premium DAGs); streaming-platform, pipeline-patterns. Not authored at IU, not claimed at Cognizant |
| dbt | production | Current (gold models and tests); pipeline-patterns-cdc |
| Apache Kafka | production | Current (consumer for one feed), Rocket (producer code), Cognizant (event staging); streaming-platform, ride-lab, pipeline-patterns-cdc |
| Debezium, Redpanda | learning | pipeline-patterns-cdc |
| Apache Flink | learning | pipeline-patterns-cdc add-on (Flink SQL SLA alerts). No production Flink |
| ClickHouse | learning | pipeline-patterns-cdc add-on |
| Transactional outbox, idempotent consumers | learning | ride-lab, pipeline-patterns-cdc |
| Data quality gates, reconciliation, UAT | production | Rocket, Current, Cognizant, IU (semantic validation); streaming-platform, ride-lab, pipeline-patterns-cdc |

## Cloud and infrastructure
| Skill | Label | Where |
|---|---|---|
| AWS S3 | production | Current, Rocket, Cognizant; ride-lab (archive) |
| AWS Kinesis, Firehose, Lambda, API Gateway, EventBridge | production | Rocket (event pipeline into Snowflake) |
| AWS Secrets Manager | production | Rocket (token retrieval at run time) |
| AWS DMS | production | Rocket (Oracle to Postgres migration support) |
| AWS Athena, Glue-style tables | learning | ride-lab (optional cloud parity check) |
| Terraform | production | Rocket (Kinesis and Firehose for one integration) |
| Docker and Docker Compose | production | Rocket (migration work); all projects |
| GitLab CI/CD | production | Rocket (an automated regression suite as a merge gate) |
| GitHub Actions | learning | streaming-platform, pipeline-patterns |
| Prometheus, Grafana | learning | pipeline-patterns-cdc |

## BI and visualization
| Skill | Label | Where |
|---|---|---|
| Power BI | production | Rocket (reports and assets), Cognizant (curated inputs only), IU (dashboard datasets) |
| Tableau | production | Current: connection support only, not dashboard development |
| D3.js, Observable HQ | production | IU (one tool per deliverable); f1-prediction-pipeline uses Observable Framework |
| Metabase | learning | ride-lab |
| Streamlit | learning | f1-prediction-pipeline |

## Domain and modelling work
| Skill | Label | Where |
|---|---|---|
| Insurance claims, premium and reserve data | production | Current |
| Marketing, lead and cost data (EDW) | production | Rocket |
| Ontology normalization (Cell Ontology, ASCT+B, crosswalks) | production | IU |
| Brokerage order and account reconciliation | production | Cognizant |
| Machine learning (scikit-learn, LightGBM, XGBoost, SHAP, MLflow) | learning | f1-prediction-pipeline, weatherwise |
| Time-series forecasting and error calibration | learning | weatherwise, f1-prediction-pipeline (deep time-series track) |

## LLM and agent work
| Skill | Label | Where |
|---|---|---|
| Claude API, tool-calling agents (LangGraph) | learning | weatherwise (planning assistant) |
| Retrieval-augmented generation, corrective RAG | learning | rag-learning |
| LLM output checks (number and citation grounding), eval sets | learning | weatherwise, streaming-platform (analyst eval), rag-learning (experience-copilot) |
| LLM in a pipeline-analyst role with an approval gate | learning | streaming-platform |

## No evidence in the KB
These are not claimed. The assistant should say so plainly and bridge to the closest real evidence:
- Azure, Prefect, Amazon Redshift, Hadoop or YARN, Apache Beam, Kubernetes, Java, Scala, Looker, Fivetran, Meltano.
- Production Flink: none. Flink exists only in the pipeline-patterns-cdc learning add-on.
- Production Spark outside the current role: none.
