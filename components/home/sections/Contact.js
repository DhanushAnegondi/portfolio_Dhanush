// Stub for the Contact section (V9b). Its own ticket replaces the body; id and heading stay.
import Reveal from "../Reveal";
import ContentSkeleton from "../ui/content-skeleton";

export default function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-title">
      <Reveal>
        <h2 id="contact-title" className="text-h2">Contact</h2>
      </Reveal>
      <Reveal>
        <ContentSkeleton />
      </Reveal>
    </section>
  );
}
