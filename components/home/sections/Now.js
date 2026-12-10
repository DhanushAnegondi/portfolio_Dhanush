// Stub for the Now section (V9b). Its own ticket replaces the body; id and heading stay.
import Reveal from "../Reveal";
import ContentSkeleton from "../ui/content-skeleton";

export default function Now() {
  return (
    <section id="now" aria-labelledby="now-title">
      <Reveal>
        <h2 id="now-title" className="text-h2">Now</h2>
      </Reveal>
      <Reveal>
        <ContentSkeleton />
      </Reveal>
    </section>
  );
}
