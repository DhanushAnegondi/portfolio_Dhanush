// Closed vocabulary of tool and technology names for the claim check. A term in an answer must
// also appear in the KB, or the sentence must plainly deny production use (a bridge sentence).
//
// Skills listed in the KB (skills.md) need no entry here: a term the KB holds always passes.
// This list only has to cover terms the model might bring in from its own knowledge, so keep
// it broad and add to it when an eval shows a tool slipping through.
export const TECH_TERMS = [
  // streaming and messaging
  "Kafka", "Kafka Connect", "Kafka Streams", "Flink", "Spark", "PySpark", "Spark Streaming", "Structured Streaming",
  "Pulsar", "Kinesis", "Samza", "Apache Beam", "RabbitMQ", "ActiveMQ", "NATS", "Debezium", "Redpanda",
  "Confluent", "Pub/Sub", "Event Hubs", "ksqlDB",
  // batch, orchestration, transformation
  "Hadoop", "MapReduce", "Hive", "Presto", "Trino", "Impala", "Sqoop", "Flume", "NiFi", "Oozie",
  "Airflow", "Dagster", "Prefect", "Luigi", "dbt", "Azkaban",
  "Fivetran", "Airbyte", "Informatica", "Talend", "DataStage", "SSIS", "Matillion",
  // warehouses, lakes, stores
  "Snowflake", "Redshift", "BigQuery", "Databricks", "Synapse", "Teradata", "Vertica", "Oracle", "Netezza",
  "Delta Lake", "Iceberg", "Hudi", "Parquet", "Avro", "ORC", "Protobuf",
  "PostgreSQL", "Postgres", "MySQL", "SQL Server", "SQLite", "MariaDB", "MongoDB", "Cassandra", "HBase",
  "DynamoDB", "Redis", "Elasticsearch", "OpenSearch", "ClickHouse", "Druid", "Pinot", "DuckDB", "Neo4j",
  "Pinecone", "Weaviate", "Milvus", "Chroma", "pgvector", "FAISS",
  // clouds and infrastructure
  "AWS", "Azure", "GCP", "S3", "EC2", "EMR", "AWS Glue", "Athena", "AWS Lambda", "Fargate", "ECS", "EKS", "Dataflow",
  "Dataproc", "Data Factory", "Docker", "Kubernetes", "Terraform", "Ansible", "Pulumi", "CloudFormation",
  "Jenkins", "GitHub Actions", "GitLab CI", "CircleCI", "ArgoCD", "Vercel", "Nginx",
  // languages and frameworks
  "Python", "Java", "Scala", "Rust", "Kotlin", "TypeScript", "JavaScript", "Node.js", "C++", "C#", ".NET",
  "PHP", "Bash", "PowerShell", "Perl",
  "React", "Next.js", "Vue", "Angular", "Django", "FastAPI", "Spring Boot", "GraphQL", "gRPC",
  // analytics, ML, BI
  "Pandas", "NumPy", "Polars", "scikit-learn", "TensorFlow", "PyTorch", "Keras", "XGBoost", "MLflow", "Kubeflow",
  "SageMaker", "Vertex AI", "Hugging Face", "LangChain", "LlamaIndex", "OpenAI", "GPT-4", "Gemini API", "Claude API",
  "Tableau", "Power BI", "Looker", "Superset", "Metabase", "Grafana", "Prometheus", "Datadog", "Splunk",
  "Great Expectations", "Monte Carlo", "Collibra", "Alation",
];

// Closed list of employer, client and institution names the model might bring in from its own
// knowledge. Matched case-insensitively anywhere in an answer (any position, any casing); each
// must appear in the KB or the visitor's own words. Add names when an eval shows one slipping by.
export const EMPLOYERS = [
  "Google", "Alphabet", "Amazon", "Microsoft", "Meta", "Facebook", "Apple", "Netflix", "Uber", "Lyft", "Airbnb", "LinkedIn",
  "Twitter", "Stripe", "Tesla", "Nvidia", "NVIDIA", "Coinbase", "Binance", "Kraken", "Robinhood", "Intel", "IBM", "Oracle", "Salesforce", "SAP", "Adobe", "Cisco", "Dell", "VMware",
  "Walmart", "Spotify", "Shopify", "Pinterest", "PayPal",
  "TCS", "Tata Consultancy Services", "Infosys", "Wipro", "HCL", "HCLTech", "Tech Mahindra", "Cognizant", "Accenture",
  "Deloitte", "EY", "Ernst & Young", "KPMG", "PwC", "PricewaterhouseCoopers", "Capgemini", "McKinsey", "Booz Allen", "Mphasis", "LTIMindtree",
  "JPMorgan", "JP Morgan", "Chase", "Goldman Sachs", "Morgan Stanley", "Citi", "Citibank", "Citigroup", "Wells Fargo", "Bank of America",
  "Capital One", "American Express", "Fidelity", "Vanguard", "BlackRock", "Charles Schwab", "E*Trade", "ETrade", "Mastercard",
  "State Farm", "Allstate", "Progressive", "GEICO", "Liberty Mutual", "Nationwide", "MetLife", "Prudential", "AIG", "Travelers",
  "Rocket", "Rocket Companies", "Quicken Loans", "Core Digital Media", "Talanton", "Talanton Technologies",
  "Indiana University", "HuBMAP", "Purdue", "Stanford", "MIT", "Harvard",
];

// Ordinary English words that are also employer names: matched only when capitalised.
export const EMPLOYERS_CAPITALISED_ONLY = new Set([
  "Meta", "Apple", "Progressive", "Rocket", "Chase", "Citi", "Nationwide", "Fidelity", "Travelers", "Vanguard", "Intel", "Uber", "Prudential", "Stripe", "Dell",
]);
