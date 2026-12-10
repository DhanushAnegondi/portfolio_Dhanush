// Stub for the Experience section (V9b). Its own ticket replaces the body; id and heading stay.
import Reveal from "../Reveal";
import ContentSkeleton from "../ui/content-skeleton";

export default function Experience() {
  return (
    <section id="experience" aria-labelledby="experience-title">
      <Reveal>
        <h2 id="experience-title" className="text-h2">Experience</h2>
      </Reveal>
      <Reveal>
        <ContentSkeleton />
      </Reveal>
    </section>
  );
}
