// Projects (V15b): the cards of getProjects() (D53 order) in a grid. With an odd count the first card is featured: it spans both
// columns (wide layout in ProjectCard), so the last row never holds an orphan (W12). The one README sheet they
// open is mounted by components/home/Islands.js (V23w), loaded on first need.
import Reveal from "../Reveal";
import ProjectCard from "../ProjectCard";
import { getProjects } from "@/lib/home/content";

export default function Projects() {
  const projects = getProjects();
  return (
    <section id="projects" aria-labelledby="projects-title">
      <Reveal>
        <h2 id="projects-title" className="text-h2">Projects</h2>
      </Reveal>
      <Reveal className="mt-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {projects.map((p, i) => (
            <div key={p.slug} className={i === 0 && projects.length % 2 === 1 ? "md:col-span-2" : undefined}>
              <ProjectCard project={p} featured={i === 0 && projects.length % 2 === 1} />
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
