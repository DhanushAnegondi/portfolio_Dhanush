---
slug: talanton-liberty-mutual
kind: experience
sources:
  - owner-notes:liberty-mutual-insurance-source-synthesis
  - owner-notes:liberty-mutual-insurance-impacts
  - owner-notes:liberty-mutual-insurance-interview-points
  - owner-notes:liberty-mutual-insurance-system-design
  - owner-notes:liberty-mutual-insurance-provenance
  - owner-notes:liberty-mutual-evidence-boundaries
  - owner-notes:experience-scope
  - docs/v3/decisions.tsv (D49, D50)
  - drive:Experience_KB_foundation/profile/timeline.md
---

# Talanton Technologies, Liberty Mutual engagement (Sept 2025 to present)

## The engagement
- Employer: Talanton Technologies. Title: Senior Data Engineer. He works as a consultant on Liberty Mutual's shared data platform team.
- Dates: Sept 2025 to present. Work mode: remote.
- The team is a shared platform team, not a product team. Engineers own domains (claims, policy and premium), not pipelines for one consumer.
- The platform builds the governed analytical layer for claims, premium and reserve data. Consumers are internal business teams: claims operations, finance, actuarial and regulatory reporting.
- The platform team supplies data for regulatory reporting. It does not file with regulators.

## What he owned (designed, built, maintained, answered for in production)
- Bronze to silver PySpark ingestion and merge logic for the claims domain.
- Delta MERGE behaviour for mutable claims in the current-state claims table, including a timestamp guard so a stale re-delivery cannot overwrite newer state, and partition-scoped reruns.
- Append-only claim status history and claim financial transaction tables, which keep reserve movement and cycle-time data.
- A PySpark conformance pipeline that reconciles policy admin and billing data into one conformed policy and premium table.
- A PySpark Structured Streaming consumer for the claim-activity event feed, and the downstream silver processing.
- Airflow DAGs for claims ingest, silver merge, reconciliation, gold publish, premium conformance, partition backfill and a regulatory-reporting support workflow.
- dbt gold models for claims, reserves, cycle time, open-claim aging, workload, loss ratio and premium.
- Source-to-target and business-rule validation before a gold publish.
- Production incident response for claims-domain pipelines.

## What he contributed to without sole ownership
- The landing-zone design and ingestion metadata standard: a team artifact he reviewed and contributed to.
- A review-gated workflow that prepares data for a regulatory reporting team: he contributed to the review-state design and the Airflow structure.
- Data access control and PII masking design for the claims domain: a shared responsibility he contributed to.

## What he supported (BAU, on-call, incident response)
- Ingestion cycles outside his primary ownership.
- Pipeline failure triage across the claims domain during on-call rotations.
- Helping a BI team with connection issues from their Tableau data sources to the warehouse. This was connection support, not dashboard development.

## Engineering decisions and why
- Claims are mutable, so the silver layer is a Delta MERGE target plus separate append-only history tables. One table cannot serve both current-state reporting and audit or movement analysis.
- Bronze is append-only so an incident investigation can always start from what arrived and when.
- Reserve movement is derived from the event history, not from subtracting two snapshots of current-state reserve totals. Snapshot differencing breaks on same-day multiple adjustments, same-day close and reopen, and late corrections.
- Claim cycle time comes from status history, not closed date minus reported date. A reopened claim has two close dates in history.
- Loss ratio is incurred loss divided by earned premium. Incurred loss is on a case basis (paid plus change in case reserves). IBNR is applied by actuarial outside the platform.
- Metric definitions live in dbt gold models with schema tests that gate the publish, not in BI-tool calculated fields.
- Streaming is used only for the event feed. Other sources arrive as daily batch extracts, so a stream in front of them would add operations work with no benefit.
- Data prepared for regulatory reporting carries an immutable as-of date, passes a review step before delivery and is logged in an audit trail, so a draft is never delivered as if it were approved.

## Outcomes (qualitative)
- Late-arriving corrections no longer overwrite newer claim state after the merge guard.
- Claims leadership gained a daily reserve-delta view that the old snapshot approach could not produce.
- A failing dbt test blocks the gold publish, so dashboards do not read an untested model.
- No measured performance figures are recorded for this role.

## Four stories from the work

### Making the loss-ratio denominator one governed figure
- Situation: the loss ratio is incurred loss over earned premium. Policy admin and billing recorded premium differently and disagreed in periods with mid-term endorsements or cancellations, because billing had not always posted the matching reversal in the same extract cycle. Actuarial questioned the numbers because the earned-premium denominator was unstable across reporting periods.
- Action: he built a PySpark conformance pipeline that joins the two systems' events and gives every row a stable event class (new business, mid-term coverage change, cancellation, reinstatement, renewal) regardless of which system's terminology produced it. Cancellation reversals are applied at conformance time, not in each downstream model.
- Outcome: he walked the actuarial team through the logic and they validated it against their own reserve methodology and signed off. The denominator went from contested to governed. It became a single figure used by pricing reviews, producer profitability analysis and regulatory-reporting data, and a new endorsement type is one mapping change in one place.

### Rules tables instead of copied SQL for state and report-type variation
- Situation: data prepared for regulatory reporting had no data-cutoff stamp, no review state, and state and report-type layout differences were implemented as separate SQL files per state, which made extending to a new state or report type brittle.
- Design: he contributed to the design and built the pipeline that enforces it. A rules table keyed on state and report type drives the output layout at run time, so the gold model generates state- and report-type-specific rows from rules, not from branched SQL files. Adding a state or report type is a rules-table insert, not a SQL file copy. The same pipeline stamps an immutable as-of date and holds each extract in a draft state until the regulatory reporting team approves it. That team owns the human review.

### On-call: a source field rename
- Situation: a source application team renamed a field in its claims extract without notice. Schema validation at the bronze boundary rejected the file, so no new rows arrived for that source, the reconciliation step flagged a zero-row delta, and the publish gate blocked. Business users saw stale data for that source that morning.
- Action: he confirmed with the source team that the rename was intentional and that the field kept the same meaning, then applied the change upstream-first: the ingestion schema, then the merge and history logic, then the gold models and their tests, then the serving views and the BI connection. He reprocessed the affected partition with the partition-scoped backfill.
- Outcome: the quarantine meant no mis-mapped column reached the analytical layer; the pipeline failed loudly instead. That change order is the documented schema-change standard for the platform.

### On-call: a sensor error that never raised the SLA alarm
- Situation: a morning dashboard had not refreshed. The publish DAG showed a completed run, but the data was a day old. The BI team's first instinct was to refresh the extract by hand, which would have hidden the cause.
- Action: he traced layer by layer. A file sensor on one source's late extract had errored instead of timing out cleanly, so Airflow classified it as a task error, not an SLA miss, and the SLA alarm never fired.
- Fix: he changed the task dependency so a sensor timeout ends in a clear failed state that routes to the SLA-miss handler, and added a second alarm on the absence of a publish completion by a set time, checked independently of Airflow's task state. He told claims leadership and the BI team the cause was a late source extract, and let the pipeline republish through the normal path instead of refreshing by hand.

## Stack he worked in
- AWS S3, Databricks with Delta Lake, PySpark, dbt Core, self-managed Apache Airflow, Kafka for one event feed, PostgreSQL as an operational source, and Tableau on the consumption side.
