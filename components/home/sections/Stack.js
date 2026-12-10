// Stub for the Stack section (V9b). Its own ticket replaces the body; id and heading stay.
import Reveal from "../Reveal";
import ContentSkeleton from "../ui/content-skeleton";

export default function Stack() {
  return (
    <section id="stack" aria-labelledby="stack-title">
      <Reveal>
        <h2 id="stack-title" className="text-h2">Stack</h2>
      </Reveal>
      <Reveal>
        <ContentSkeleton />
      </Reveal>
    </section>
  );
}
