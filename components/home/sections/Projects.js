// Projects (V15b): the six folder cards of getProjects() (D53 order) in a grid, plus the one README sheet
// they all open. The sheet is a client island that gets only the serializable fields it shows.
import Reveal from "../Reveal";
import ProjectCard from "../ProjectCard";
import ReadmeSheet from "../ReadmeSheet";
import { getProjects } from "@/lib/home/content";
import { treeRows } from "@/lib/home/tree";

export default function Projects() {
  const projects = getProjects();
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
  return (
    <section id="projects" aria-labelledby="projects-title">
      <Reveal>
        <h2 id="projects-title" className="text-h2">Projects</h2>
      </Reveal>
      <Reveal className="mt-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {projects.map((p) => (
            <ProjectCard key={p.slug} project={p} />
          ))}
        </div>
      </Reveal>
      <ReadmeSheet projects={sheet} />
    </section>
  );
}
