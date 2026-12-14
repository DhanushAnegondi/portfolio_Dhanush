---
slug: indiana-university-hubmap-researchers-ambiguous-labels
kind: story
role: indiana-university-hubmap
title: Working with researchers on ambiguous labels
tags: [hubmap, indiana university, collaboration, disagreement, conflict, influence without authority, scientists, domain experts, ambiguous mappings, escalation, ownership, quarantine, cell ontology, stakeholder management, communication, behavioral]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-008.md
---
# Working with researchers on ambiguous labels

## Summary
At Indiana University on HuBMAP, the semantic validation gate kept flagging two kinds of rows. One was a source label that resolved to two different Cell Ontology IDs. The other was a biomarker whose gene did not line up with the cell type in its row. Neither was a code defect. They were biology questions, and the people who could answer them were the tool developers and table authors. He gave them the exact rows, the competing targets and what each choice would do to a facet or a graph node. Their answer decided the target, and he recorded it in the normalization table and reran from that stage.

## How it worked
- The gate was his. The meaning of a label was not. Crosswalk rows went to that tool's developer and ASCT+B rows went to the table author.
- For each tool and organ he wrote a short list: the exact rows, the two competing targets and the consumer effect, meaning which facet or graph node would split or merge under each choice. He asked what distinction they were protecting before proposing anything.
- A sub-type stays as `skos:narrowMatch` under the broader term and a synonym is `exactMatch`. Azimuth's `hAd3` in adipose tissue maps to subcutaneous adipocyte as a narrow match. Picking between two `CL_ID` values settles a duplicate, and the match type says how precise the chosen mapping is.
- His first design treated one canonical label as the whole answer. The domain side objected that a narrower tool label is not a synonym and that collapsing labels for tidy counts can erase a real distinction. He conceded and kept the source label and match type beside the canonical term. Had the replacement shipped, the graph would have shown a narrow match as a synonym.
- Once a decision came back, he applied it in the normalization table, not downstream. He reran from the normalization stage, keyed by the file's tool, `release_version` and `snapshot_date`, and checked that the duplicate count dropped.
- The cost was time on the release. Rows still unresolved stayed in quarantine with a reason and were excluded from that release rather than published on a guess. Consumers got a validated scope and an exclusion list, and kept reading the last accepted snapshot.

## Result
- The people who owned the biology settled the ambiguous mappings, and each decision was recorded against its row.
- Search facets showed canonical values only for rows that passed. The platform team's graph received a curated asset without the excluded rows. Dashboards counted excluded and unmapped rows under their own counts, so nothing was dropped silently.

## Details
- How did he present it? -> Rows and consequences, not opinions: the label, both targets, and which graph node or facet would split or merge under each.
- What was reasonable about their position? -> Sub-type precision matters. Collapsing labels for tidy counts can erase a real distinction.
- Who decided? -> The tool developer for a crosswalk row, the table author for an ASCT+B row. He owned the check, the quarantine, the recorded decision and the rerun.
- What if no answer came in time? -> The row stayed quarantined and out of that release, with a reason. A guess would have put a wrong node in the graph.
- How did he commit after the decision? -> He applied it in the normalization table, reran from that stage and checked the duplicate count dropped.
