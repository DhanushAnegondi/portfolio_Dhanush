// The hero (DESIGN.md Hero, Composition B, D59). A server component: every word comes from kb/ and content/
// through the getters, and the h1 is plain, visible, full-opacity text in the SSR html (it is the LCP node,
// never wrapped in Reveal). The client pieces (intro blur-reveal, gaze, Ask click, character) are in
// HeroShell.js (section, gaze, Ask click, character) and ui/blur-reveal.js (intro). The title line is the
// title and the kb location in words ("in"), no middle dot (DESIGN.md Hero).
import { getHero, getProfileLinks } from "@/lib/home/content";
import { Button } from "../ui/button";
import BlurReveal from "../ui/blur-reveal";
import HeroShell from "../HeroShell";

export default function Hero() {
  const { name, title, location, intro } = getHero();
  const titleLine = title && location ? `${title} in ${location}` : title;
  const email = getProfileLinks().find((l) => l.id === "email");
  return (
    <HeroShell>
      <div className="md:col-span-7 md:col-start-1 md:row-start-1">
        <h1 id="top-title" className="m-0 text-display text-balance text-fg">
          {name}
        </h1>
        {titleLine ? <p className="mt-3 text-small text-fg-muted">{titleLine}</p> : null}
        <BlurReveal text={intro} className="mt-4 max-w-measure text-body text-fg text-pretty" />
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="primary" data-hero-ask="" data-gaze-target="">
            Ask
          </Button>
          {email?.href ? (
            <Button variant="secondary" asChild>
              <a href={email.href}>Email</a>
            </Button>
          ) : null}
        </div>
      </div>
    </HeroShell>
  );
}
