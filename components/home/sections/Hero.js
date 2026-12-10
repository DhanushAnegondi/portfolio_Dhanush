// Stub for the hero (V9b). V13b builds the real one. The h1 comes from kb through getHero() and is
// server-rendered visible: never wrapped in Reveal.
import { getHero } from "@/lib/home/content";

export default function Hero() {
  const { name, title } = getHero();
  return (
    <section id="top" aria-labelledby="top-title">
      <h1 id="top-title" className="text-display">
        {name}
      </h1>
      {title ? <p>{title}</p> : null}
    </section>
  );
}
