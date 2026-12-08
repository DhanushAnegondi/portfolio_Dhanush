---
name: grounded-kb
description: "Build and maintain kb/, the chatbot's and the site's ground truth about Dhanush: allowed sources, file format, provenance, banned names. Use when writing or changing any fact about his experience, projects, skills or education."
---

# Grounded KB

The KB is the only thing the chatbot may state as fact and the only source of numbers on the site. A fact without a source path does not go in.

## Sources (priority order)

Sources are owner-local notes, labelled `owner-notes:<name>`; the label-to-path map lives in the gitignored `kb/PROVENANCE.md`. A kb file's `sources:` front matter lists these labels (or repo-relative paths), never absolute local paths.

1. `owner-notes:experience-scope`: binding rule on which experiences exist. It wins every conflict about scope.
2. `owner-notes:blueprint`: the user's experience notes (user instruction, 2026-11-15). Read its `AGENTS.md` and `knowledge_base/README.md` first; respect each tree's evidence boundary (for example the hubmap-iu source synthesis). Story folders: HuBMAP, Rocket, Liberty Mutual, Cognizant.
3. `owner-notes:experience-site`: the owner's earlier site content for the in-scope roles only.
4. Project READMEs and their proof files, one `owner-notes:` label per project (streaming-platform, ride-lab, f1, pipeline-patterns, weatherwise, rag-learning).

## The four experiences (and only these)

| Role | Source tree |
|---|---|
| Talanton Technologies — Liberty Mutual engagement, Sept 2025 – present | Blueprint `knowledge_base/liberty-mutual-insurance/` and `Liberty Mutual insurance/` (respect its `00-EVIDENCE-AND-RESEARCH-BOUNDARIES.md`: research about the company is not a personal claim) |
| Rocket Companies / Core Digital Media (dates as on the site, Jul 2024 – Sep 2025; source them in T1 or drop them) | `knowledge_base/rocket/` only (see the Rocket provenance defect in `EXPERIENCE-SCOPE.md` section 3) |
| Indiana University, HuBMAP, Jan 2023 – May 2024 | `knowledge_base/hubmap-iu/`, `HuBMAP_Experience_SE/` |
| Cognizant, client E*Trade (dates as on the site, Oct 2020 – Jul 2022; source them in T1 or drop them) | `knowledge_base/cognizant/` |

**Owner decision (2026-11-15): the current role is "Talanton Technologies — Liberty Mutual engagement (Sept 2025 – present)".** Ground it in the Blueprint trees above. One of the owner's older note trees describes a retired pseudonym for this employer (listed in `lib/chat/banned.js`); never use that name on the site or in the chatbot. A fact found only in that tree is flagged to the lead, not included.

Education: M.S. Data Science, Indiana University Bloomington, 2022–2024. B.E. Electronics and Communication, JNTU Hyderabad, 2017–2021 (owner confirmed, 2026-11-15).

## Banned (build fails if present anywhere in kb/ or content/)

The names in the banned-name list in `lib/chat/banned.js` (stored encoded; `scripts/check-kb.mjs` reads it). Nothing sourced from the owner's mortgage-domain note trees.

## File format

```
kb/
  profile.md          name, location, contact, summary, education
  experience/<slug>.md one file per role
  projects/<slug>.md   one file per project
  skills.md            skill -> where it was used (role or project file), production vs learning
  PROVENANCE.md        table: fact | value | source path | date checked
```

Each file starts with a frontmatter block (`slug`, `kind`, `sources:` list). Body facts are short declarative lines; a number carries its unit, date and proof file inline, for example `<value exactly as the source writes it> (<run and date>, <proof file path>)`.

## Rules

- Copy numbers exactly. Never round, merge or upgrade one. Measured, inferred and planned stay labelled.
- `skills.md` marks every skill `production` (used in a role) or `learning` (project only). The chatbot's bridge answers depend on this label being right.
- Learning and portfolio projects are labelled as such; never presented as employer work.
- Public code is not evidence of personal contribution (Blueprint `AGENTS.md`).
- Run `node scripts/check-kb.mjs` after every change: banned names, missing `sources`, facts in `PROVENANCE.md` without a path. T1 delivers this script (with a RED run on a planted banned name); `scripts/build-kb.mjs`, which compiles `kb/` into the chatbot's prompt block, is also a T1 deliverable.
