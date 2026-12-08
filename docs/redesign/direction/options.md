# Direction options (checkpoint 1)

Ticket T2, first half. Hallmark dealt three themes; **you pick one**. Nothing below the pick
(DESIGN.md, tokens, hero) exists yet.

## How the deal was run

```
node .claude/skills/hallmark/scripts/theme.mjs deal --genre modern-minimal \
  --prompt "data engineer portfolio for hiring managers: measured pipeline evidence, architecture diagrams, career history, a grounded AI assistant; credibility over spectacle" \
  --log .hallmark/log.json
deal: data-engineer-portfolio-hiring-66e2·09e4e7d4·2026-11-15·r0 · genre modern-minimal
```

- **Genre:** modern-minimal. Hallmark routes "developer tool, infra" there; editorial is only
  its fallback. If none of the three fits, the options are a re-deal (`--reroll 1`) or an
  editorial deal. Neither has been run.
- **The prompt** is what the page is for, in plain nouns, not the current site's copy (Hallmark's
  redesign rule).

### Pre-flight

```
Pre-flight findings:
· Font stack: Hanken Grotesk + JetBrains Mono + Caveat (next/font/google, app/layout.js:2-21)
· Palette: shadcn HSL vars, ember primary 16 92% 58%, dark forced (app/globals.css:6-54, app/layout.js:33)
· Motion: no library in package.json; GSAP 3.12.5 + ScrollTrigger by CDN in the hybrid kit (index.html:39-40), drives the Education journey
· Spacing: Tailwind defaults, container 2rem / 1400px (tailwind.config.js:10-14), radius 0.75rem
· Framework: Next.js 14.2.33 app router, React 18, Tailwind 3.4, shadcn, lucide-react
· DESIGN.md: none · brand-spec: none · Inspo MCP: none · TOGETHER_API_KEY: unset (no comp step)
· Render tier: puppeteer-core not installed, so sloplint --render cannot run yet
Hallmark will preserve: the framework and the Tailwind/shadcn variable wiring, the Education journey, all content and wiring.
Hallmark will introduce: the theme's palette and faces, shape, gates, hero discipline, the evidence-table signature.
```

Cached in `.hallmark/preflight.json`.

## The material every option has to carry

All of it is real. Nothing here is invented.

- **Evidence tables.** streaming-platform `README.md:40-49` is already shaped Claim | Measured | Proof, e.g.
  *"Live trades reach Kafka without loss | 10-minute live run: 15,636 frames, 10,835 trades, 0 lost,
  0 duplicate; replay identical | SP-055"*. ride_lab (`Uber_data_model/README.md:16, 454-462`):
  *"Golden run 69 checks pass / 0 fail. 417 tests in the full gate."*
  The brief said "0 duplicates, 0 gaps". The README says "0 lost, 0 duplicate; replay identical".
  The README wording is the one to use.
- **Architecture diagrams, his own.** For example `streaming-platform/learnings/img/diagrams/platform-dark.png`
  and `Uber_data_model/docs/diagrams/architecture-dark.png`, each with a light twin. They are graphite
  with a faint grid, steel-blue flow lines, mono edge labels, white vendor tiles and one orange box.
- **Education journey.** Full-colour pixel sprites (teal jacket, orange backpack, a navy and mint plane).
  Scroll-scrubbed on a dark stage.
- **Four roles, the assistant, an email address.**
- **Absent:** photographs of him, logos, testimonials.

## Option 1: Console

![Console](console.jpg)

`docs/redesign/direction/console.jpg` · theme file `.claude/skills/hallmark/references/themes/console.md`

**Material:** a graphite ground in three lightness steps and pale ink, with hairline panels cut from
one surface. Host Grotesk 500 sets what a person reads. Atkinson Hyperlegible Mono sets what was
measured. Amber marks a person; cool blue marks an instrument. It also has a light colourway
(`paper`).

- **Why it fits:** its rule, sans for what a person reads and mono for what was measured, is the
  Claim | Measured | Proof split. It is also the material his diagrams are already drawn in.
- **Risk:** the dark ground keeps it close to the "before", and amber is not the old ember. It can
  read as a product dashboard rather than a person unless the hero leads with him. Both faces are
  missing from Next 14's `next/font/google` list, so they would be self-hosted through
  `next/font/local`.
- **Evidence table:** a native fit. One panel holds the table: the claim in ink, the measured value
  in mono on the cool tint, the proof as the ticket id (SP-055) linked to its run. Its "reading"
  form sets one value large, e.g. **0 duplicate** with the run under it. That is still a real row
  from his own table, not a stat block.
- **Education journey:** sits in the deepest graphite band, its own stage. The coloured sprites read
  cleanly on a neutral ground. The journey's ember sparkle and confetti turn amber. The theme's
  "no colour photograph" rule doesn't cover pixel sprites, but it gets noted on the record.
- **Lineage DAG:** its "trail" range (a spine with entries) suits the career map. Amber marks the
  roles, which are the person, and cool marks the projects and runs, which are the instruments.

## Option 2: Blueprint

![Blueprint](blueprint.jpg)

`docs/redesign/direction/blueprint.jpg` · theme file `.claude/skills/hallmark/references/themes/blueprint.md`

**Material:** a Prussian-blue sheet drenched edge to edge, with white line ink. Chakra Petch
capitals sit over IBM Plex Sans, with IBM Plex Mono for measurements. Keylines replace cards, and
square dimension strings carry figures. The white line is the only signal.

- **Why it fits:** a data engineer draws architectures, and this material treats the page as a
  drawing set. Its "table as a drawing register" is the evidence table almost exactly. All three
  faces load from `next/font/google` today.
- **Risk:** it is the loudest of the three. Uppercase techno-display on a full blue field can tip
  into costume ("engineer as architect") against "credibility over spectacle". Its own rules also
  forbid a second colour on the sheet, but his diagrams have coloured vendor tiles and the sprites
  are full colour.
- **Evidence table:** a keylined register. Ticket ids sit in mono in their own column, the claim
  one weight heavier, with a heavy rule under the head row. A dimension string can measure the real
  10-minute run between its two real ends. It must never carry an invented value.
- **Education journey:** the hard case. The coloured sprites break "one colour on the cyanotype".
  The choices are a dark `paper-3` band with a recorded exception, or tinting the sprites, which
  would ruin the art. The diagrams would need their light twins on a whiteprint sheet, or framed
  bands.
- **Lineage DAG:** strong. It would be drafted as an elevation in white keylines.

## Option 3: Rim

![Rim](rim.jpg)

`docs/redesign/direction/rim.jpg` · theme file `.claude/skills/hallmark/references/themes/rim.md`

**Material:** a warm black paper with warm off-white ink. Switzer 500 sets the heads, Geist Mono
sets every measurement, and every surface is square with hairline rules. The signal is orange, with
sky blue as a second.

- **Why it fits:** "measured and exact" is the voice of a pipeline that proves itself. It is the one
  option whose orange signal sits near the current ember (OKLCH hue 45 against roughly 40), if you
  want to keep that thread.
- **Risk:** it is nearest to the "before" (dark plus orange), so it may read as a re-skin of the
  site you called slop. Its picture leans on big display numbers in a row (180° / 360° / 6h), which
  is one step from the hero-metric template. Every time it shows needs a zone, and the READMEs give
  durations, not UTC timestamps, so its "time axis" form has little real data to use. The theme is
  also photo-led, and there are no photographs. Switzer and Geist Mono would be self-hosted.
- **Evidence table:** hairline ruled rows with the claim in Switzer and the measured value in Geist
  Mono, with the unit half-size and muted. The proof link is in ink. The current ember wiring maps
  onto its orange with little change.
- **Education journey:** the easiest port. The warm black stage is close to the current backdrop,
  and the orange backpack echoes the signal. Corner ticks can frame the stage.
- **Lineage DAG:** works as ruled rows plus a hairline graph. Orange marks the current role, sky
  blue the rest.

## The decision that sits under the pick

The hybrid DS names **Ember** as its one accent token (`tokens/colors.css`). Hallmark's redesign
rule keeps a named brand colour at every depth unless the owner releases it.

- **To release ember,** pick Console or Blueprint.
- **To keep it,** pick Rim, the only one that carries it natively.

## Recommendation (yours to overrule)

**Console.** His architecture diagrams are already drawn in its material: graphite ground,
steel-blue lines, mono for what was measured. They drop in unchanged, and the evidence table
becomes the theme's own grammar instead of a component bolted on.

Reply with a name: Console, Blueprint or Rim. You can also ask for a re-deal or an editorial deal.
After the pick come DESIGN.md, the tokens and the hero alone, for checkpoint 2.
