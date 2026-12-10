// Stack (V16, DESIGN.md "Stack grid"). Every row of kb/skills.md through getStack(), in two groups: "At work"
// (production) and "In projects" (learning). A simple-icons mark in --fg-subtle, brand colour on hover or
// focus only where lib/logos.js says it holds 3:1 on every ground (else --fg); a skill with no mark is a text
// tile. The "where used" tooltip names the roles and projects of the kb's Where cell, nothing else
// (lib/logos.js expandWhere). Server component; two client islands: the tooltip, and roving-group (one Tab
// stop per group, arrow keys, the tap line for touch; D70). Items are buttons, 40px at least (44px on a coarse pointer, V25-16), the name clamped
// to two lines (the full name stays the accessible name). V23-1: the Reveal wraps the section's inner content,
// never the <section id="stack"> itself, so the dock jump target is not inside a translated wrapper (Lenis
// measured it 12px low).
// V16-2: the tooltip label is two spans, the full name (hidden and aria-hidden; the roving-group island shows it
// for an item whose name is clamped) and the where line, so the aria-describedby text stays the where line only.
import Reveal from "../Reveal";
import { Tooltip } from "../ui/tooltip";
import { RovingGroup } from "../ui/roving-group";
import { getStack } from "@/lib/home/content";
import { logoFor, brandColour, readGrounds, expandWhere } from "@/lib/logos";

const GROUPS = [
  { label: "work", title: "At work" },
  { label: "project", title: "In projects" },
];

function Item({ skill, grounds, first }) {
  const where = expandWhere(skill.where);
  const logo = logoFor(skill.name);
  const brand = logo.kind === "icon" ? brandColour(logo.hex, grounds) : null;
  return (
    <li className="[&>span]:flex [&>span]:w-full">
      <Tooltip
        label={
          <>
            {/* The full name, first line. Hidden until roving-group measures this item's name as clamped. Out of
                the accessible description (the button's own name is already the full name). */}
            <span data-tip-name="" hidden aria-hidden="true" className="block text-fg [&[hidden]]:hidden">{skill.name}</span>
            <span data-tip-where="" className="block text-fg-muted">{where}</span>
          </>
        }
      >
        <button
          type="button"
          tabIndex={first ? 0 : -1}
          data-stack-item=""
          data-name={skill.name}
          data-where={where}
          data-logo={logo.kind}
          style={{ "--brand": brand || "var(--fg)" }}
          className="group flex min-h-10 [@media(pointer:coarse)]:min-h-11 w-full items-center gap-2 rounded-2 px-2 py-1 text-left text-small text-fg transition-colors duration-1 ease-out [@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface"
        >
          {logo.kind === "icon" ? (
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="currentColor"
              className="size-5 shrink-0 text-fg-subtle transition-colors duration-2 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-[color:var(--brand)] group-focus-visible:text-[color:var(--brand)]"
            >
              <path d={logo.path} />
            </svg>
          ) : null}
          <span data-name-text="" className="line-clamp-2 min-w-0 break-words">{skill.name}</span>
        </button>
      </Tooltip>
    </li>
  );
}

export default function Stack() {
  const grounds = readGrounds();
  const skills = getStack();
  return (
    <section id="stack" aria-labelledby="stack-title">
      <Reveal>
      <h2 id="stack-title" className="text-h2">Stack</h2>
      <div className="mt-8 flex flex-col gap-8">
        {GROUPS.map((g) => (
          <div key={g.label} data-group={g.label}>
            <h3 id={`stack-${g.label}`} className="text-h3">{g.title}</h3>
            <RovingGroup
              labelledBy={`stack-${g.label}`}
              className="mt-4 grid list-none gap-2 p-0 [grid-template-columns:repeat(auto-fill,minmax(9rem,1fr))]"
            >
              {skills.filter((s) => s.label === g.label).map((s, i) => (
                <Item key={`${g.label}-${s.name}`} skill={s} grounds={grounds} first={i === 0} />
              ))}
            </RovingGroup>
          </div>
        ))}
      </div>
      </Reveal>
    </section>
  );
}
