---
slug: cognizant-etrade
kind: experience
sources:
  - owner-notes:foundation-cognizant-overview
  - owner-notes:foundation-cognizant-bullets
  - owner-notes:foundation-profile-timeline
  - owner-notes:cognizant-source-synthesis
  - owner-notes:cognizant-impacts
  - owner-notes:experience-scope
---

# Cognizant, client E*Trade (Oct 2020 to Jul 2022)

## Role at a glance
- Employer: Cognizant Technology Solutions. Client: E*Trade Financial. Keep them apart: Cognizant employed him, E*Trade was the client.
- Title: Data Engineer, his first professional data engineering role. Dates: Oct 2020 to Jul 2022. Hyderabad, India, on site.
- Two lines of work for the same client: the brokerage order and account reporting chain, and the enterprise data platform (banking transactions, compliance and KPI reporting).
- E*Trade operated the source systems (Oracle, Kafka, the trading platform) and the Power BI service. Cognizant's team built, tested and operated the ETL layer between them.

## Brokerage order and account reporting
- The problem: Oracle held the authoritative batch snapshot of orders and accounts, fixed when the extract window closed. Kafka carried fresher status-change events that arrived after the window closed. Oracle could say PENDING while Kafka had a later EXECUTED event for the same order, so Power BI showed different totals depending on the path a report read, and numbers changed overnight.
- Oracle incremental extracts with narrow `:start_ts` and `:end_ts` windows from a stored high-water mark, kept raw with no enrichment. That lowered load on the source and isolated every rerun to one window.
- A Python Kafka consumer landed order and account events raw in date-partitioned S3, and redelivered duplicates collapsed on order id, event time and event type at the staging load.
- A point-in-time reconciliation SQL layer: for each order, the latest valid Kafka event at or before the reporting cutoff is joined to the Oracle snapshot, so a late event cannot rewrite a closed batch and totals for a window are reproducible. Curated order and account tables carried one definition per KPI, so Power BI held no metric logic.
- Python validation of business rules (status derivation, null business keys, executed-order timestamp consistency) and a row-count publish gate that blocks the Power BI refresh.
- UAT with test accounts and hand-submitted orders. It caught an EXECUTED order with a null timestamp that row-count checks passed. The permanent fix was a SQL rule plus a Python rule that blocks publish.
- Production support over Linux and PuTTY: read logs, check S3 files and SQL row counts, find the failing layer and rerun safely with idempotent delete-then-insert.

## Enterprise data platform (same client)
- A nightly PySpark batch over 200+ GB per day of financial transactions from Oracle core banking and CRM, SFTP flat files and a Kafka transaction stream, into an S3 data lake and a PostgreSQL star schema. The nightly DAG went from 3+ hours to 48 minutes (73%) with predicate pushdown, an account-hash repartition, broadcast joins and coalesced writes. SLA compliance rose from about 70% to 99%+.
- Kafka-to-S3 streaming with Apache Beam on Flink and PySpark Structured Streaming, delivering 99.9% data completeness and sub-second event delivery on the streaming path to operational dashboards.
- A PostgreSQL 13 Kimball star schema with monthly range partitions and three data marts. KPI accuracy rose 20% (about 80% to about 100%) from a single source of truth.
- Compliance reversal matching moved from a compliance analyst's local 400-line SQL script into the PySpark ETL, with LAG and LEAD window functions and five materialized views for the top compliance queries, cutting weekly reconciliation from 6 to 8 hours to 20 minutes.
- Five parameterized Power BI templates for 40+ stakeholders took standard requests from a 3-week backlog to same-day.
- The team's first Jenkins and Docker CI/CD pipeline with pytest stages and an approval gate. Deployment incident rate fell from about 40% to under 5% and test coverage rose from 0% to 65% in the first sprint.
- Kafka consumer-lag monitoring on the transaction stream, with a PagerDuty alert at 5,000 messages.

## Production practice
- Incident loop: confirm the alert, state the likely root cause before opening a query, trace layer by layer, fix at the origin layer, rerun idempotently, then add a permanent gate and a short incident note.

## Stack
- Oracle, Apache Kafka, Python, SQL, AWS (S3, EMR, Transfer Family, CloudWatch), PySpark on a Hadoop YARN cluster, Apache Beam on Flink, Apache Airflow (enterprise data platform side), PostgreSQL, Jenkins, Docker, Power BI (as a consumer of his tables), Linux and PuTTY.
- Not his: org-wide platform design, the Power BI server, and the client's AWS environment.
