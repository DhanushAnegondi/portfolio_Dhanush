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
  - kb/projects/genai-knowledge-extraction.md
  - kb/projects/law-firm-rag-qa.md
  - owner-notes:master-profile
  - owner-notes:foundation-rocket-stack
  - owner-notes:foundation-current-role-stack
  - owner-notes:foundation-ai-context
  - owner-notes:foundation-base-resume-databricks
---

# Skills: where each was used

Labels:
- production: used in one of the four roles (the role file says what he did with it).
- learning: used only in a personal or learning project. It is not part of his employment history.
Role files: current-role (Current), rocket-cdm (Rocket), indiana-university-hubmap (IU), cognizant-etrade (Cognizant). Project files are the names under kb/projects/.
A skill used in both a role and a project is labelled production, and the projects are listed after the roles.
Where cell: the first sentence names the roles and projects. The sentence after it is a short line about what he did, written without employer names.

## Languages
| Skill | Label | Where |
|---|---|---|
| Python | production | Current, Rocket, IU, Cognizant; all projects. Pipeline code, DAG logic, validators and API scripts |
| SQL | production | Current (dbt and Databricks SQL), Rocket (Snowflake), IU, Cognizant (reconciliation layer); ride-lab, pipeline-patterns-cdc, weatherwise, f1-prediction-pipeline. Transformations, merge statements and reconciliation queries |
| Linux and shell | production | Cognizant (production support over PuTTY), Rocket (Airflow hosts); Docker-based projects. Log reading, file checks and safe reruns on Linux hosts |

## Processing and storage
| Skill | Label | Where |
|---|---|---|
| PySpark (batch) | production | Current (bronze to silver ingestion, MERGE, conformance), Cognizant (a nightly ETL on YARN), IU (research data platform), Rocket (Java and Spark batch jobs). Claims ingestion and merge logic, and a 200+ GB per day nightly ETL |
| Spark Structured Streaming | production | Current (the claim-activity event consumer), Cognizant (Kafka-to-S3 streaming); streaming-platform. A streaming consumer with idempotent writes |
| Delta Lake and Delta MERGE | production | Current; streaming-platform. A guarded MERGE so late corrections cannot overwrite newer state, plus history tables |
| Databricks | production | Current. Jobs, SQL warehouses and Asset Bundles for a claims platform |
| Medallion layout (bronze, silver, gold) | production | Current; streaming-platform. Append-only bronze, current and history silver, tested gold |
| Snowflake | production | Rocket (functions, tasks, streams, procedures, pre-aggregated views, token authentication). Tasks, streams, procedures and pre-aggregated views behind Power BI |
| PostgreSQL | production | Rocket (Oracle to Postgres migration), Cognizant (Kimball star schema), IU (genomics schemas), Current (as an operational source); ride-lab, weatherwise, streaming-platform. Migration, star-schema and operational-source work |
| Oracle | production | Cognizant (incremental extracts), Rocket (migration source). Windowed incremental extracts and migration impact analysis |
| BigQuery | production | Rocket (pulling the Google Analytics export and external data into Snowflake; an academic GCP trip-data pipeline also used it). Python and SQL extracts from BigQuery into the warehouse |
| DuckDB | learning | f1-prediction-pipeline, weatherwise (sprint 01). A local analytical warehouse |
| Apache Iceberg, Trino | learning | pipeline-patterns-cdc. A table format and query engine for a CDC lakehouse |
| Dimensional modelling, SCD Type 2 | production | Rocket (SCD2 fact and dimension models), Cognizant (Kimball star schema); ride-lab, pipeline-patterns-cdc, f1-prediction-pipeline (the current role uses append-only history tables, a different pattern). Fact, dimension and history tables |

## Orchestration, streaming and change capture
| Skill | Label | Where |
|---|---|---|
| Apache Airflow | production | Rocket (10+ DAGs, a config-driven template), Current (claims and premium DAGs), Cognizant (enterprise data platform DAGs), IU (research data platform DAGs; the HuBMAP workflows were platform-run, not authored); streaming-platform, pipeline-patterns. DAGs with retries, backfills and alerts |
| dbt | production | Current (gold models and publish-gating tests); pipeline-patterns-cdc. Gold models with tests that block a bad publish |
| Apache Kafka | production | Current (consumer for one feed), Rocket (producer), Cognizant (consumers, lag monitoring); streaming-platform, ride-lab, pipeline-patterns-cdc. Consumers, a producer and lag monitoring |
| Debezium, Redpanda | learning | pipeline-patterns-cdc. Change data capture in a lakehouse build |
| Apache Flink | production | Cognizant (Apache Beam pipelines on the Flink runner); pipeline-patterns-cdc (Flink SQL SLA alerts). Streaming jobs and SLA alerts |
| ClickHouse | learning | pipeline-patterns-cdc (add-on). A low-latency serving store |
| Transactional outbox, idempotent consumers | learning | ride-lab, pipeline-patterns-cdc. Idempotent effects and replay checks |
| Data quality gates, reconciliation, UAT | production | Rocket, Current, Cognizant, IU (semantic validation); streaming-platform, ride-lab, pipeline-patterns-cdc. Quarantine, publish gates, reconciliation and UAT |

## Cloud and infrastructure
| Skill | Label | Where |
|---|---|---|
| AWS S3 | production | Current, Rocket, Cognizant; ride-lab (archive). Landing, backup and lake storage |
| AWS Kinesis, Firehose, Lambda, API Gateway, EventBridge | production | Rocket (browser-event pipeline into Snowflake), Current (an event-contract endpoint on Lambda and API Gateway). Event ingestion with schema validation and a failure backup |
| AWS Secrets Manager | production | Rocket (token retrieval at run time), Current. Run-time secret reads instead of stored passwords |
| AWS DMS | production | Current (claims change data capture), Rocket (Oracle to Postgres migration support). Change data capture into S3 |
| AWS Athena, Glue-style tables | production | Rocket (triage over dead-letter objects); ride-lab (optional cloud parity check). SQL over files in S3 for incident triage |
| Terraform | production | Rocket (Kinesis and Firehose for one integration), Current (IAM roles). Infrastructure as code for streams and roles |
| Docker and Docker Compose | production | Rocket (migration work), Cognizant (CI images), Current (CI image); all projects. Reproducible environments and CI images |
| GitLab CI/CD | production | Rocket (a regression suite as a merge gate), Current (lint, test and release stages). Merge gates and release stages |
| Google Cloud Storage | production | Rocket (landing layer for external data). A landing layer for external data before the warehouse load |
| Google Analytics | production | Rocket (the BigQuery export mapped into Snowflake and reporting views). Event data mapped into the warehouse and pre-aggregated reporting views |
| Google Search Console | production | Rocket (named among the marketing platforms; no further detail is recorded). A marketing data platform in his tool list |
| GitHub Actions | learning | streaming-platform, pipeline-patterns. CI for project test gates |
| Prometheus, Grafana | learning | pipeline-patterns-cdc. Metrics and dashboards for a CDC pipeline |

## BI and visualization
| Skill | Label | Where |
|---|---|---|
| Power BI | production | Rocket (reports and report assets), Cognizant (templates and curated report inputs), IU (dashboard datasets). Reports and curated datasets for business users |
| Tableau | production | Current (connection support only, not dashboard development; an academic crops dashboard also used it). Support for data-source connections |
| D3.js, Observable HQ | production | IU (one tool per deliverable); f1-prediction-pipeline (Observable Framework). Interactive dashboard views |
| Metabase | learning | ride-lab. Dashboards over event data |
| Streamlit | learning | f1-prediction-pipeline. A small app for model results |

## Domain and modelling work
| Skill | Label | Where |
|---|---|---|
| Insurance claims, premium and reserve data | production | Current. Claims, premium and reserve data |
| Marketing, lead and cost data (EDW) | production | Rocket. Marketing, lead and cost data |
| Ontology normalization (Cell Ontology, ASCT+B, crosswalks) | production | IU. Ontology normalization |
| Brokerage order and account reconciliation | production | Cognizant. Order and account reconciliation |
| Machine learning (scikit-learn, LightGBM, XGBoost, SHAP, MLflow) | learning | f1-prediction-pipeline, weatherwise (the training datasets he built in two roles are data preparation, not model training). Model bake-offs and calibration |
| Time-series forecasting and error calibration | learning | weatherwise, f1-prediction-pipeline (deep time-series track). Forecast error scoring and calibration |

## LLM and agent work
AI is production in two roles (Current: LLM-assisted incident triage and versioned training datasets; Rocket: a Strands-based Slack RAG assistant and curated training datasets) and also appears in his own projects (rag-learning, weatherwise, streaming-platform). Never say his AI work is personal only.

| Skill | Label | Where |
|---|---|---|
| LLMs and RAG | production | Current (LLM-assisted incident triage over logs, alerts and runbooks), Rocket (a Slack assistant using RAG over runbooks and incident tickets; no further detail recorded); rag-learning, weatherwise (also genai-knowledge-extraction, law-firm-rag-qa). LLM-assisted triage and retrieval-grounded answers |
| AWS Strands Agents | production | Rocket (the Slack assistant; no design detail recorded). The agent framework behind a Slack assistant |
| LangGraph | learning | rag-learning (corrective-rag, experience-copilot), weatherwise (the planning assistant). Agent and retrieval graphs |
| Embeddings | learning | rag-learning (also genai-knowledge-extraction, law-firm-rag-qa). Embedding and retrieving document chunks |
| Prompt engineering | learning | rag-learning (persona, length and tone controls), weatherwise (assistant instructions); no role card describes prompt work. Assistant instructions and tone controls |
| Claude Code | learning | Listed among his AI skills; no specific work with it is recorded. An AI-assisted development tool |
| Claude API, tool-calling agents (LangGraph) | learning | weatherwise (planning assistant). A tool-calling assistant with number checks |
| Retrieval-augmented generation, corrective RAG | learning | rag-learning (corrective RAG specifically). Retrieve, grade, rewrite and answer |
| LLM output checks (number and citation grounding), eval sets | learning | weatherwise, streaming-platform (analyst eval), rag-learning (experience-copilot). Checks on every number and citation an answer states |
| LLM in a pipeline-analyst role with an approval gate | learning | streaming-platform. An analyst agent that cannot write without approval |

## Other portfolio and academic tools (no project file)
- Meltano with dbt Core and Airflow (a marketing-attribution pipeline, portfolio), Mage with BigQuery and Looker (a trip-data pipeline on GCP, academic), Cassandra (a card-fraud scoring pipeline, academic). All learning.

## No evidence in the KB
These are not claimed. The assistant should say so plainly and bridge to the closest real evidence:
- Azure, Prefect, Hive, Scala, Fivetran, Looker in a role, Hadoop beyond a YARN cluster that ran batch jobs.
- Kubernetes: Airflow ran on EKS in the current role, but the platform team operated it.
- Amazon Redshift: only in a personal insurance lakehouse reference build, not in a role.
- Fine-tuning or training a model beyond the f1-prediction-pipeline project, MCP servers, and vector database products.
- A formal evaluation harness (golden set, judge, Recall@k) for the two production AI assistants: none is recorded.
- Production Flink outside Beam pipelines on the Flink runner in the Cognizant role.
