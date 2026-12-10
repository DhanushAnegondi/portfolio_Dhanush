// Development-only probe for the V6c primitives (tests/ui/V6c.checks.json). 404 in production.
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/home/ui/button";
import { Field } from "@/components/home/ui/input";
import { Badge } from "@/components/home/ui/badge";
import { Separator } from "@/components/home/ui/separator";
import { Tooltip } from "@/components/home/ui/tooltip";
import DitherCharacter from "@/components/home/DitherCharacter";
import OnRotation from "@/components/home/OnRotation";
import ProjectCard from "@/components/home/ProjectCard";
import CommandPalette from "@/components/home/CommandPalette";
import Chat from "@/components/home/Chat";
import Dock from "@/components/home/Dock";
import { getProfileLinks, getProjects } from "@/lib/home/content";
import { SECTIONS } from "@/lib/nav/sections";

export const metadata = { title: "Primitives probe" };

export default async function ProbePage({ searchParams }) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = (await searchParams) || {};
  const paletteProjects = getProjects().map(({ slug, title, kind }) => ({ slug, title, kind }));
  return (
    <main id="main" tabIndex={-1} data-probe="" className="mx-auto flex max-w-container flex-col gap-6 px-gutter py-12">
      <h1 className="text-h2">Primitives probe</h1>

      {/* V13a: the dither character at its responsive size (256 from 768px, 192 under) and fixed at 192,
          with a stand-in Ask button as the gaze target. The tail spacer lets a check scroll it off screen. */}
      <section data-probe-character="" className="flex flex-wrap items-center gap-6">
        <Button variant="primary" id="probe-ask" data-gaze-target="">Ask</Button>
        <div className="flex flex-wrap items-end gap-6 md:ml-[320px]">
          <DitherCharacter />
          <DitherCharacter size={192} />
        </div>
      </section>

      {/* V19: On rotation, mounted here until V23w places it in Now. Renders placeholders outside production. */}
      <section data-probe-rotation="">
        <OnRotation />
      </section>

      {/* V15a: the six folder cards, mounted here until V15b places them in the Projects section. */}
      <section data-probe-cards="" className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {getProjects().map((p) => (
          <ProjectCard key={p.slug} project={p} />
        ))}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button variant="primary" autoFocus data-probe-focus="">Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="secondary" disabled>Disabled</Button>
        <Button variant="secondary" loading>Sending</Button>
        <Tooltip id="probe-tip" label="Search">
          <Button variant="icon" aria-label="Search" data-probe-tip-trigger="">
            <Search aria-hidden="true" width={20} height={20} />
          </Button>
        </Tooltip>
      </div>

      <Separator />

      <div className="flex max-w-measure flex-col gap-6">
        <Field label="Email" helper="Used only to reply." id="probe-email" inputProps={{ "data-probe-input": "", type: "email" }} />
        <div data-probe-error-field="">
          <Field
            label="Name"
            id="probe-name"
            error="Enter a name."
            inputProps={{ "data-probe-error": "" }}
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        <Badge>Draft</Badge>
        <Badge tone="ok">Passed</Badge>
        <Badge tone="bad">Failed</Badge>
      </div>

      <Separator decorative={false} />

      {/* V21: the command palette, mounted here until V23w places it on /v3. ?palette=open opens it on load and
          ?q=<text> types a query (tests/ui/V21.checks.json); the target below is a far-down #contact so Enter on a
          section row has somewhere to scroll. */}
      <section data-probe-palette="">
        <CommandPalette
          sections={SECTIONS}
          projects={paletteProjects}
          links={getProfileLinks()}
          initialOpen={params.palette === "open"}
          initialQuery={typeof params.q === "string" ? params.q : ""}
        />
        <div aria-hidden="true" style={{ height: 1600 }} />
        <div id="contact" data-probe-palette-target="">Palette scroll target</div>
      </section>
      {/* V22: the chat panel, mounted here until V23w places it on /v3. Only with ?chat=1 (closed) or ?chat=open, so the
          other probe checks never see it; the cards' Ask buttons above open it. ?dock=1 adds the real dock, which tests/ui/V22 needs to
          prove it hides while the chat input has focus at 390. */}
      {params.chat === "1" || params.chat === "open" ? <Chat projects={paletteProjects} initialOpen={params.chat === "open"} /> : null}
      {params.dock === "1" ? <Dock /> : null}

      <div aria-hidden="true" style={{ height: 2400 }} />
    </main>
  );
}
