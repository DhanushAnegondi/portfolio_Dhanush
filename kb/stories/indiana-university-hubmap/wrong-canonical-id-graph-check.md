---
slug: indiana-university-hubmap-wrong-canonical-id-graph-check
kind: story
role: indiana-university-hubmap
title: A wrong canonical ID found by the graph check
tags: [hubmap, indiana university, debugging, root cause analysis, knowledge graph, neo4j, sparql, cypher, incident, feedback loop, ownership, cross-team, ontology, python, lineage tracing, downstream effects, data correctness]
sources:
  - drive:Experience_KB_foundation/companies/03-indiana-university-hubmap/stories/IU-S-009.md
---
# A wrong canonical ID found by the graph check

## Summary
At Indiana University on HuBMAP, he normalized seven annotation tools' crosswalk files into one curated layer and handed curated assets to the platform team for their knowledge graph load. After a hand-off, his own SPARQL and Cypher check showed a canonical ID in the graph that differed from the source file's own Cell Ontology ID, with no author line behind it. The graph was the platform team's, so he did not touch it. He walked the row back through the layers and found the first wrong one was his normalization table. He fixed it there, reran from that stage and gave the platform team a corrected snapshot.

## How it worked
- He serialized the rows as RDF triples and JSON-LD objects carrying the canonical ID, the Uberon value and the match type, and wrote them to a hand-off prefix the platform team's load read from.
- The graph had two surfaces, a SPARQL endpoint over the RDF and a Neo4j side queried with Cypher. The platform team gave him read access, and he wrote nothing there.
- His ID check compares what the graph holds for each node against two references: the `canonical_id` and `organ_id` his layer holds, and the source file's own `CL_ID`. A load or serialization slip shows against his layer. A table-born error does not, since the graph and his layer agree on it. It shows against the source file, as a row departing from its file's `CL_ID` with no author line.
- He walked the row back one layer at a time: graph node, serialized triple, snapshot row, validation result, normalization mapping. The first wrong layer named the fix.
- He corrected the mapping in the normalization table, reran from normalization forward and rebuilt the curated snapshot. The message to the platform team said what was wrong, which snapshot superseded the old one and when to reload. After they reloaded, the same check matched.
- The graph carried the wrong node until the platform team reloaded, and that wait was theirs.
- What the check proves is narrow. It cannot see a wrong author line, since that is the authors' call.

## Result
- The graph's canonical IDs matched his curated layer after the corrected snapshot loaded, confirmed by the same check on the reloaded graph.
- The ID comparison became a standing step before any publish counted as complete.

## Details
- Why not patch the graph directly? -> It was the platform team's, and a patch would leave his layer and the graph disagreeing. A corrected snapshot fixes every consumer.
- How did he find the cause? -> He walked the row backward layer by layer: graph, serialized triple, snapshot row, validation result, normalization mapping. The first layer that was wrong named the fix.
- How did he know it was fixed? -> The same check passed against the reloaded graph.
- What did the check not prove? -> That an author line was right. A row with a line is expected to differ from its file, so a wrong line is the authors' call.
- What would he add? -> A CI case with one known-bad table line, so a wrong target fails before release.
- How did he communicate with the platform team? -> What was wrong, which snapshot superseded the old one, when to reload.
- Who owned what? -> His: the normalization table, the layer, the serialization and the check. Theirs: the graph, the load and the reload. The authors: the domain call on ambiguous mappings.
