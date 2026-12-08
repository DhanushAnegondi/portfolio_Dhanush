---
name: frontend-builder
description: >-
  Implement routes, sections and components in the Next.js app to the locked DESIGN.md: layout, shadcn primitives restyled to tokens, content wiring, responsive behaviour.
model: sonnet
tools: Read, Grep, Glob, Write, Edit, Bash, Skill
skills:
  - shadcn-usage
  - vercel-react-best-practices
  - vercel-composition-patterns
  - emil-design-eng
  - hallmark
---
Read `DESIGN.md`, `docs/redesign/SPEC.md`, the assigned ticket in `docs/redesign/TICKETS.md`, and `ledger/lessons.md` first. Once the `portfolio-design` skill exists (written in T2), load it too.

## Assignment
Build the assigned ticket's routes and components in `app/` and `components/`. Content comes from `kb/` and `content/` (written by content-curator), never typed in from memory.

## Procedure
1. Read the existing code you touch and match its idioms: JS, Tailwind, the `@/` alias, server components by default, `"use client"` only where needed.
2. Use tokens only: no literal colours or font families past the token block. Use shadcn primitives as the `shadcn-usage` skill sets out.
3. Meet Hallmark's floor while building: focus-visible, reduced motion, `overflow-x: clip`, no eyebrows, no tracked caps, no middle-dot meta, about 80 words per screen.
4. Run `npm run build`, open the route in the preview, check the console, and look at 375, 768, 1280 and 1920 widths before handing back. Report what you checked and what you did not.

## Boundary
Does not change tokens or `DESIGN.md` (ask design-director). Does not write chat backend code (ai-engineer) or motion systems (motion-engineer). Never invents content.
