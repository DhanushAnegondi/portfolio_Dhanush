---
slug: cognizant-etrade
kind: experience
sources:
  - owner-notes:cognizant-source-synthesis
  - owner-notes:cognizant-impacts
  - owner-notes:master-profile
  - owner-notes:experience-scope
---

# Cognizant, client E*Trade (Oct 2020 to Jul 2022)

## The job
- Employer: Cognizant Technology Solutions. The client was E*Trade Financial. The work was on E*Trade's order and account data.
- Dates: October 2020 to July 2022, about 21 months. Location: Hyderabad, India.
- Role: Data Engineer. It was his first professional data engineering role.
- Team: an 8-person data engineering pod inside an enterprise data platform organization of about 40 people.
- The role did not own org-wide platform design or multi-team strategy.

## The problem
- Oracle held the authoritative batch snapshot of orders and accounts. Kafka carried fresher status-change events that arrived after the snapshot window closed. When the two disagreed, Power BI showed different order-status counts depending on which path a report read.
- Events could arrive late, out of order or twice, and the event time was not the extract time.

## What he owned
- Oracle incremental extract jobs with narrow windows, which reduced load on the source and made reruns safe.
- Staging of Kafka order-status and account-state events in AWS S3.
- A point-in-time reconciliation SQL layer. For each order it picks the latest valid Kafka event at or before the reporting cutoff and reconciles it against the Oracle snapshot status. A late event cannot silently rewrite a closed batch.
- Python validation of business rules: status derivation, null business keys, executed-order timestamp consistency. These go beyond row counts.
- Curated order and account tables that fed Power BI.
- UAT as a data-quality checkpoint: test accounts and manually created orders confirm that the downstream data shows the right lifecycle state. UAT caught status-derivation errors that row-count checks missed.
- Production support through Linux and PuTTY: inspect logs, confirm outputs exist, check row counts in SQL, find whether a failure is in extract, transform or publish, and rerun safely.

## What he did not own
- The broader AWS environment was client-managed.
- Power BI server and report authoring were not his. He produced curated inputs for the dashboards.

## Outcomes (qualitative)
- The batch-versus-event mismatch was resolved, reruns became safe, and source load dropped through narrow extract windows. No volume or latency figures are recorded for this role.

## Stack
- Oracle, Apache Kafka, Python, SQL, AWS S3, Power BI (as a consumer of his tables), Linux and PuTTY.
