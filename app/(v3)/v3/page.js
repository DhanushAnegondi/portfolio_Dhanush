// v3 home. Static shell, regenerated every 15 minutes. Sections render in D09 order (lib/nav/sections.js).
// The chat panel, command palette and README sheet are one client island (Islands) loaded on first need.
import Hero from "@/components/home/sections/Hero";
import Experience from "@/components/home/sections/Experience";
import Projects from "@/components/home/sections/Projects";
import Stack from "@/components/home/sections/Stack";
import Contact from "@/components/home/sections/Contact";
import Now from "@/components/home/sections/Now";
import Dock from "@/components/home/Dock";
import Islands from "@/components/home/Islands";
import Reveal from "@/components/home/Reveal";
import { getProfileLinks, getProjects } from "@/lib/home/content";
import { treeRows } from "@/lib/home/tree";
import { SECTIONS } from "@/lib/nav/sections";

export const revalidate = 900;

export default function V3Page() {
  const projects = getProjects();
  const light = projects.map(({ slug, title, kind }) => ({ slug, title, kind }));
  const sheet = projects.map((p) => ({
    slug: p.slug,
    title: p.title,
    kind: p.kind,
    summary: p.summary,
    highlights: p.highlights,
    stack: p.stack,
    repo: p.repo,
    rows: treeRows(p.tree),
  }));
  const sections = SECTIONS.map(({ id, label }) => ({ id, label }));
  const links = getProfileLinks().map(({ id, label, href }) => ({ id, label, href }));
  return (
    <main id="main" tabIndex={-1}>
      <Hero />
      <Experience />
      <Projects />
      <Reveal>
        <Stack />
      </Reveal>
      <Contact />
      <Now />
      <Dock />
      <Islands projects={light} sheet={sheet} sections={sections} links={links} />
    </main>
  );
}
