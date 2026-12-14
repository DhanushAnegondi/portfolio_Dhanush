---
slug: indiana-university-hubmap-semantic-validation-before-publishing
kind: story
role: indiana-university-hubmap
title: Semantic validation before publishing atlas data
tags: [hubmap, indiana university, data quality, validation, quarantine, publish gate, python, ontology, prevention, production readiness, deadline pressure, prioritization, scientific data, null ids, release management, hardest problem]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-003.md
---
# Semantic validation before publishing atlas data

## Summary
At Indiana University, in the research-computing group behind HuBMAP and the Human Reference Atlas, a green run did not tell the team whether the atlas data was usable. A null ontology ID broke a graph node, dropped a facet or rendered a portal page wrong, and each was traced back by hand. He built seven semantic checks in front of the curated release snapshot. Two of them pull rows out of the snapshot and five flag rows for review. Before each release he sorted the quarantine by failure class.

## How it worked
- The data was eight crosswalk files from seven tools and six ASCT+B tables. A release went out per version with no clock deadline, so the pressure was a release waiting on the quarantine.
- The seven checks are each a Python function over the rows. They cover ID coverage and format, `part_of` hierarchy, duplicate mapping, unmapped rows, biomarker context, SKOS match completeness and coverage per tool and organ.
- ID coverage and unmapped rows take rows out of the accepted snapshot. Duplicate, hierarchy, biomarker and SKOS failures are flagged and kept for review. The coverage threshold sends a tool-organ pair to manual review without removing a row.
- The hierarchy test accepts ancestors, not only the direct parent, over `part_of` and `is_a` edges together. Many Uberon structures reach their parent through a subclass link, so a strict `part_of` only check over-flags.
- The biomarker check confirms the biomarker sits on its own cell type's row and that the HGNC symbol and ID agree. Whether the gene belongs with that cell type is the author's assertion, so a flagged row goes to the author.
- Failed rows are written to a quarantine prefix, one folder per release and failure class. Before each release he sorted it: systematic (fix normalization and rerun that stage), isolated (document and exclude), or needing domain judgment (escalate with the rows and competing targets).
- The four-condition publish gate needs the transfer completed, required metadata present, canonical mapping complete and every consumer path on the curated location.
- When the quarantine was not empty at release time, consumers got a validated scope and an exclusion list, and stayed on the last accepted snapshot until the new one passed.

## Result
- The gate caught null-ID graph nodes, dropped search facets and wrong portal rendering before release, where they used to be found downstream.
- Each quarantine batch had a recorded publish-or-exclude reason.
- The graph and search facets saw only accepted rows. The dashboard counted unmapped and excluded rows under their own counts, tied back to the normalized rows.

## Details
- Why block instead of warn? -> A warning on null IDs still publishes them.
- Do all seven checks remove rows? -> No. ID coverage and unmapped rows do. The others flag, and a flagged row needs a recorded decision.
- How did he decide exclude versus fix? -> Many rows sharing a cause meant a normalization gap, so fix and rerun. A few isolated rows were documented and excluded with a reason.
- Who decided on ambiguous rows? -> The table author or tool developer, because it was a domain call.
- What if a manager wanted everything published? -> He would show the affected rows and the consumer effect, then ship the reduced validated scope.
- How did he spot a gap between releases? -> Coverage per tool and organ, duplicate count and null `CL_ID` against the prior release. A jump in null IDs was the first sign.
