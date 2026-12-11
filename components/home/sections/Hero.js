// The hero (DESIGN.md Hero, owner correction O1). A server component: every word comes from kb/ and content/
// through the getters, and the h1 is plain, visible, full-opacity text in the SSR html (it is the LCP node,
// never wrapped in Reveal). The client pieces (the ASCII field, the Ask click) are in HeroShell.js. The title
// line is the title, a comma and the kb location; the second line is the content/home.md hero sentence.
import { getHero, getProfileLinks } from "@/lib/home/content";
import { Button } from "../ui/button";
import HeroShell from "../HeroShell";

export default function Hero() {
  const { name, title, location, intro } = getHero();
  const titleLine = title && location ? `${title}, ${location}` : title;
  const email = getProfileLinks().find((l) => l.id === "email");
  return (
    <HeroShell>
      <div className="flex flex-col items-center">
        <h1 id="top-title" className="m-0 text-display text-balance text-fg">
          {name}
        </h1>
        {titleLine ? <p className="mt-3 text-body text-fg-muted">{titleLine}</p> : null}
        {intro ? <p className="mt-2 max-w-measure text-body text-fg text-pretty">{intro}</p> : null}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="primary" data-hero-ask="">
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
