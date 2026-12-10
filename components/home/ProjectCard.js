"use client";

// V15a: the folder card (DESIGN.md "Project card: the folder card", D53, D49). A surface with a tab on the top
// left edge joined to the body. The flap holds the cover, title, kind, summary and stack; behind it sits the
// paper sheet with the repo's top-level tree. The sheet shows on tab press, card hover (fine pointer) or
// keyboard focus anywhere in the card: the flap tilts back 10deg about its bottom edge and fades out while the
// sheet fades in with a 4px rise. Reduced motion: opacity only. The actions row sits outside the stage, so it
// never moves and is never covered. No hover or focus state changes its size, so a row never shifts layout.
// The tree is real text in the DOM (opacity, not display: none) and aria-hidden until the tab is pressed.
import { useId, useState } from "react";
import { cn } from "@/lib/ui/cn";
import { emit, EVENTS } from "@/lib/nav/events";
import { monogram } from "@/lib/home/timeline";
import { treeRows, repoAction, cardStack } from "@/lib/home/tree";
import { Button } from "./ui/button";
import { Tooltip } from "./ui/tooltip";
import FileTree from "./FileTree";

// The README sheet (V15b) listens for this on document; the payload names the project.
export const README_OPEN = "readme:open";

// Open triggers, written out whole for Tailwind: tab pressed, keyboard focus inside, fine-pointer hover.
// Focus uses :focus-visible so a mouse or touch tap on a button never pins the card open.
const SHEET_OPEN = [
  "group-data-[open=true]/card:opacity-100 group-has-[:focus-visible]/card:opacity-100",
  "[@media(hover:hover)_and_(pointer:fine)]:group-hover/card:opacity-100",
  "motion-safe:group-data-[open=true]/card:translate-y-0 motion-safe:group-has-[:focus-visible]/card:translate-y-0",
  "motion-safe:[@media(hover:hover)_and_(pointer:fine)]:group-hover/card:translate-y-0",
].join(" ");
const FLAP_OPEN = [
  "group-data-[open=true]/card:opacity-0 group-has-[:focus-visible]/card:opacity-0",
  "[@media(hover:hover)_and_(pointer:fine)]:group-hover/card:opacity-0",
  "motion-safe:group-data-[open=true]/card:[transform:rotateX(10deg)] motion-safe:group-has-[:focus-visible]/card:[transform:rotateX(10deg)]",
  "motion-safe:[@media(hover:hover)_and_(pointer:fine)]:group-hover/card:[transform:rotateX(10deg)]",
].join(" ");

// The cover is the card-size derivative of the first diagram (scripts/make-covers.mjs, 960x256: full width, top rows,
// 3.75:1 for the narrowest 240x64 slot), never the full PNG. The slot has a fixed height, so the image can load
// late without a shift. Both themes load eagerly at low priority: the server cannot tell which is hidden, and a
// lazy image in a display:none element is never fetched, so the first theme toggle would show an empty slot.
const COVER_SIZE = { width: 960, height: 256 };

function Cover({ title, cover, coverDark }) {
  if (!cover) {
    return (
      <div data-cover="type" aria-hidden="true" className="grid h-16 place-items-center rounded-2 bg-bg text-h2 text-fg-muted">
        {monogram(title)}
      </div>
    );
  }
  return (
    <div data-cover="image" className="relative h-16 overflow-hidden rounded-2 bg-bg">
      {/* Decorative: the project's title is the h3 below. */}
      {/* eslint-disable @next/next/no-img-element */}
      <img
        src={cover}
        alt=""
        {...COVER_SIZE}
        loading="eager"
        fetchPriority="low"
        decoding="async"
        className={cn("absolute inset-0 size-full object-cover object-left-top", coverDark && "dark:hidden")}
      />
      {coverDark && (
        <img
          src={coverDark}
          alt=""
          {...COVER_SIZE}
          loading="eager"
          fetchPriority="low"
          decoding="async"
          className="absolute inset-0 hidden size-full object-cover object-left-top dark:block"
        />
      )}
      {/* eslint-enable @next/next/no-img-element */}
    </div>
  );
}

// The Private tooltip is left-aligned: the button is first in the row, and a centred tooltip would pass the
// container edge, which the page clips.
// `project` is one getProjects() entry (lib/home/content.js).
export default function ProjectCard({ project }) {
  const [open, setOpen] = useState(false);
  const treeId = useId();
  const rows = treeRows(project.tree);
  const action = repoAction(project);
  const names = cardStack(project.stack);
  const detail = { source: "project-card", project: project.slug };

  return (
    <article
      id={`project-${project.slug}`}
      data-project-card=""
      data-slug={project.slug}
      data-open={open ? "true" : "false"}
      className="group/card relative flex h-full scroll-mt-4 flex-col pt-8 [@media(pointer:coarse)]:pt-11"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={treeId}
        aria-label={`${project.title} files`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "absolute left-0 top-0 inline-flex h-8 items-center rounded-t-3 bg-surface px-3 text-small text-fg-muted",
          "transition-colors duration-1 ease-out [@media(pointer:coarse)]:h-11",
          "[@media(hover:hover)_and_(pointer:fine)]:hover:text-fg",
          "aria-expanded:text-fg",
        )}
      >
        Files
      </button>
      <div data-card-body="" className="flex flex-1 flex-col rounded-4 rounded-tl-none bg-surface p-2">
        <div data-stage="" className="grid flex-1 [perspective:800px]">
          <FileTree
            id={treeId}
            rows={rows}
            hidden={!open}
            className={cn(
              "col-start-1 row-start-1 opacity-0 transition-opacity duration-3 ease-out",
              "motion-safe:translate-y-1 motion-safe:transition-[opacity,transform]",
              SHEET_OPEN,
            )}
          />
          <div
            data-flap=""
            className={cn(
              "col-start-1 row-start-1 flex origin-bottom flex-col gap-3 p-4",
              "transition-opacity duration-3 ease-out motion-safe:transition-[opacity,transform]",
              FLAP_OPEN,
            )}
          >
            <Cover title={project.title} cover={project.cover} coverDark={project.coverDark} />
            <div>
              <h3 className="text-h3 text-fg">{project.title}</h3>
              {project.kind && (
                <p data-kind="" className="m-0 text-small text-fg-muted">
                  {project.kind}
                </p>
              )}
            </div>
            {project.summary && (
              <p data-summary="" className="m-0 text-body text-fg">
                {project.summary}
              </p>
            )}
            {names.length > 0 && (
              <ul data-stack="" className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-small text-fg-muted">
                {names.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div data-actions="" className="flex flex-wrap items-center gap-2 px-4 pb-4 pt-2">
          {action.kind === "github" ? (
            <Button asChild variant="secondary">
              <a data-action="github" href={action.href} target="_blank" rel="noopener noreferrer" aria-label={`${project.title} on GitHub, opens in a new tab`}>
                GitHub
              </a>
            </Button>
          ) : (
            <Tooltip label="This repository is private. The README has the proof, quoted from it." className="left-0 translate-x-0 origin-bottom-left">
              <Button
                variant="secondary"
                data-action="private"
                aria-disabled="true"
                onClick={(e) => e.preventDefault()}
                className="cursor-not-allowed opacity-60 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-transparent"
              >
                Private
              </Button>
            </Tooltip>
          )}
          <Button variant="secondary" data-action="readme" onClick={() => emit(document, README_OPEN, { slug: project.slug })}>
            README
          </Button>
          <Button variant="secondary" data-action="ask" onClick={() => emit(document, EVENTS.ASSISTANT_OPEN, detail)}>
            Ask
          </Button>
        </div>
      </div>
    </article>
  );
}
