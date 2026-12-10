// Stub for the Projects section (V9b). Its own ticket replaces the body; id and heading stay.
import Reveal from "../Reveal";
import ContentSkeleton from "../ui/content-skeleton";

export default function Projects() {
  return (
    <section id="projects" aria-labelledby="projects-title">
      <Reveal>
        <h2 id="projects-title" className="text-h2">Projects</h2>
      </Reveal>
      <Reveal>
        <ContentSkeleton />
      </Reveal>
    </section>
  );
}
