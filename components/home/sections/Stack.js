// Stack (V16, O1-C; DESIGN.md "Stack grid"). Tools only, from content/stack.json through getStack() (each tile
// a kb/skills.md row), in two groups: "At work" and "In projects". One AWS tile (components/home/AwsTile.js) and
// one GCP tile (GcpTile.js, beside it) carry the service icons in their cards. A simple-icons mark in its brand colour at rest: lib/logos.js
// brandColours() gives a colour per theme (the brand where it holds 2:1 on that theme's --bg, else --fg),
// set as --brand-light and --brand-dark and picked by the dark variant; hover only adds the --surface fill. A
// tool with no mark is a text tile. The tooltip is one short line of what he did with the tool: the company-free
// sentence of the kb's Where cell (lib/logos.js usageLine), never a company, employer, client or role name (owner
// 2026-12-14). Server component; client islands: the tooltip, roving-group (one Tab stop per group, arrow keys,
// the tap line for touch; D70) and the AWS and GCP tiles. Items are buttons, 40px at
// least (44px on a coarse pointer, V25-16), the name clamped to two lines (the full name stays the accessible
// name). V23-1: the Reveal wraps the section's inner content, never the <section id="stack"> itself, so the
// dock jump target is not inside a translated wrapper (Lenis measured it 12px low).
// V16-2: the tooltip label is two spans, the full name (hidden and aria-hidden; the roving-group island shows it
// for an item whose name is clamped) and the use line, so the aria-describedby text stays the use line only. The
// same line is data-where, which roving-group shows in the touch bar.
import Reveal from "../Reveal";
import AwsTile from "../AwsTile";
import GcpTile from "../GcpTile";
import { Tooltip } from "../ui/tooltip";
import { RovingGroup } from "../ui/roving-group";
import { getStack } from "@/lib/home/content";
import { logoFor, brandColours, readGrounds, usageLine } from "@/lib/logos";

const GROUPS = [
  { label: "work", title: "At work" },
  { label: "project", title: "In projects" },
];

function Item({ skill, grounds, first }) {
  const use = usageLine(skill.where);
  const logo = logoFor(skill.skill);
  const brand = logo.kind === "icon" ? brandColours(logo.hex, grounds) : null;
  return (
    <li className="[&>span]:flex [&>span]:w-full">
      <Tooltip
        label={
          <>
            {/* The full name, first line. Hidden until roving-group measures this item's name as clamped. Out of
                the accessible description (the button's own name is already the full name). */}
            <span data-tip-name="" hidden aria-hidden="true" className="block text-fg [&[hidden]]:hidden">{skill.name}</span>
            <span data-tip-where="" className="block text-fg-muted">{use}</span>
          </>
        }
      >
        <button
          type="button"
          tabIndex={first ? 0 : -1}
          data-stack-item=""
          data-name={skill.name}
          data-where={use}
          data-logo={logo.kind}
          style={brand ? { "--brand-light": brand.light || "var(--fg)", "--brand-dark": brand.dark || "var(--fg)" } : undefined}
          className="flex min-h-10 [@media(pointer:coarse)]:min-h-11 w-full items-center gap-2 rounded-2 px-2 py-1 text-left text-small text-fg transition-colors duration-1 ease-out [@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface"
        >
          {logo.kind === "icon" ? (
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="currentColor"
              className="size-5 shrink-0 text-[color:var(--brand-light)] dark:text-[color:var(--brand-dark)]"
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
  const stack = getStack();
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
              {stack[g.label].map((t, i) =>
                t.aws ? (
                  <AwsTile key="aws" tile={t} first={i === 0} />
                ) : t.gcp ? (
                  <GcpTile key="gcp" tile={t} first={i === 0} />
                ) : (
                  <Item key={`${g.label}-${t.skill}`} skill={t} grounds={grounds} first={i === 0} />
                ),
              )}
            </RovingGroup>
          </div>
        ))}
      </div>
      </Reveal>
    </section>
  );
}
