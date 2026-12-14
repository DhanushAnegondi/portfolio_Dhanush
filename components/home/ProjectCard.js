"use client";

// O1-D: the project card (DESIGN.md "Project card"). A plain surface: cover box, title, kind, summary, stack, then the
// actions row. Owner correction 2026-12-10: no Files tab, no file tree, no flap, no hover transform and no card-level hover
// fill (the card is not clickable; the buttons keep their own hover). The README sheet keeps the file tree.
import { cn } from "@/lib/ui/cn";
import { emit, EVENTS } from "@/lib/nav/events";
import { monogram } from "@/lib/home/timeline";
import { repoAction, cardStack } from "@/lib/home/tree";
import { Button } from "./ui/button";
import { Tooltip } from "./ui/tooltip";

// The README sheet (V15b) listens for this on document; the payload names the project.
export const README_OPEN = "readme:open";

// The cover is the card-size derivative of the first diagram (scripts/make-covers.mjs, 1280x800 = 16:10). The box has
// the same fixed aspect, so a late image never shifts layout, and object-cover then trims nothing: the script keeps
// the full diagram width and the top 16:10 of it (diagrams wider than 16:10 are kept whole and padded in their own
// ground colour), which shows a readable part of the architecture at card size. Both themes are lazy and stacked
// with opacity, not display: none, because a lazy image in a display:none element is never fetched and the first
// theme toggle would show an empty box; an opacity-0 image is laid out, so it loads when the card nears the viewport.
const COVER_SIZE = { width: 1280, height: 800 };
const COVER_IMG = "absolute inset-0 size-full object-cover object-top";

function Cover({ featured, title, cover, coverDark }) {
  if (!cover) {
    return (
      <div data-cover="type" aria-hidden="true" className={cn("grid aspect-[16/10] w-full place-items-center rounded-2 bg-bg text-h2 text-fg-muted", featured && "md:row-span-2")}>
        {monogram(title)}
      </div>
    );
  }
  return (
    <div data-cover="image" className={cn("relative aspect-[16/10] w-full overflow-hidden rounded-2 bg-bg", featured && "md:row-span-2")}>
      {/* Decorative: the project's title is the h3 below. */}
      {/* eslint-disable @next/next/no-img-element */}
      <img src={cover} alt="" {...COVER_SIZE} loading="lazy" decoding="async" className={cn(COVER_IMG, coverDark && "dark:opacity-0")} />
      {coverDark && <img src={coverDark} alt="" {...COVER_SIZE} loading="lazy" decoding="async" className={cn(COVER_IMG, "opacity-0 dark:opacity-100")} />}
      {/* eslint-enable @next/next/no-img-element */}
    </div>
  );
}

// The Private tooltip is left-aligned: the button is first in the row, and a centred tooltip would pass the
// container edge, which the page clips.
// `project` is one getProjects() entry (lib/home/content.js).
export default function ProjectCard({ project, featured = false }) {
  const action = repoAction(project);
  const names = cardStack(project.stack);
  const detail = { source: "project-card", project: project.slug };

  return (
    <article id={`project-${project.slug}`} data-project-card="" data-featured={featured ? "" : undefined} data-slug={project.slug} className="relative flex h-full scroll-mt-4 flex-col">
      <div
        data-card-body=""
        className={cn("flex flex-1 flex-col rounded-4 bg-surface p-2", featured && "md:grid md:grid-cols-2 md:grid-rows-[1fr_auto] md:gap-x-2")}
      >
        <Cover featured={featured} title={project.title} cover={project.cover} coverDark={project.coverDark} />
        <div data-info="" className={cn("flex flex-1 flex-col gap-3 p-4", featured && "md:p-6")}>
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
        <div data-actions="" className={cn("flex flex-wrap items-center gap-2 px-4 pb-4 pt-2", featured && "md:px-6 md:pb-6")}>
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
