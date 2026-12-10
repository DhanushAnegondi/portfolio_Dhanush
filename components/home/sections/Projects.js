// Projects (V15b): the six folder cards of getProjects() (D53 order) in a grid. The one README sheet they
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
          {projects.map((p) => (
            <ProjectCard key={p.slug} project={p} />
          ))}
        </div>
      </Reveal>
    </section>
  );
}
