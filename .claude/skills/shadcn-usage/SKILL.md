---
name: shadcn-usage
description: "When and how this portfolio uses shadcn/ui: which primitives, how they are added, and how they are restyled so nothing ships with the default shadcn look. Use when adding or changing an interactive component."
---

# shadcn usage

shadcn gives us accessible behaviour (focus traps, keyboard handling, ARIA) for free. It never gives us the look. `PRODUCT.md` names "an untouched shadcn starter" as an anti-reference.

## Use shadcn for behaviour

| Need | Primitive |
|---|---|
| Chat panel on small screens | `sheet` |
| Case-study quick view, boot-sequence skip confirm | `dialog` |
| Suggested questions, command-style search in the lineage map | `command` |
| Term definitions in case studies | `tooltip` (never the only place information lives) |
| Role and project switchers | `tabs` |

Add with `npx shadcn@latest add <name>` so the source lands in `components/ui/` and is ours to edit. Check `components.json` (style, aliases, `tailwind.cssVariables: true`) before adding. Read the generated file before using it.

## Never ship the default look

- Every colour, radius, font and shadow comes from our tokens (`DESIGN.md`). Map shadcn's CSS variables (`--background`, `--primary`, `--ring`, ...) to our tokens in one place; never leave the default zinc/slate palette or indigo primary.
- Remove the stock `Card` look (border + shadow + rounded rectangle on every block). Prefer type, rules and spacing; a card only when the content is a discrete object you can open.
- No card inside a card. No icon-in-a-circle feature grid. No `transition-all`.
- Buttons: at most one filled primary per screen.
- Focus rings use our token and appear instantly.

## Check

After adding or restyling, look at the component in the running app in light and dark, tab through it with the keyboard, and run Hallmark's sloplint on the route.
