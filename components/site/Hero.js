import HeroName from "@/components/site/HeroName";
import Terminal from "@/components/site/Terminal";
import { EMAIL } from "@/components/site/labels";
import { getProfileLinks, getTerminalData } from "@/lib/content";

// Hero (T3c, owner feedback 2026-11-16): the name, the profile line and contact links on the
// left; an interactive terminal on the right from 60rem, below the copy under it. The assistant
// is the floating launcher, not a field here. The page background is SiteBackdrop (GradientASCII).
export default function Hero() {
  const { github, linkedin } = getProfileLinks();
  return (
    <section className="relative isolate">
      <div className="container grid min-h-[min(calc(100svh-3.5rem),46rem)] grid-cols-[minmax(0,1fr)] content-center items-center gap-10 pb-[var(--section-gap-s)] pt-[calc(var(--section-gap-s)+2rem)] [@media(min-width:60rem)]:min-h-[min(calc(100svh-4rem),46rem)] [@media(min-width:60rem)]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] [@media(min-width:60rem)]:gap-x-[var(--gap-columns)]">
        <div className="hero-copy relative isolate flex min-w-0 flex-col gap-6">
          <span aria-hidden="true" className="hero-scrim" />
          <HeroName />
          <p className="lead">Senior Data Engineer in Los Angeles, making raw data trustworthy.</p>
          <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0">
            <li>
              <a href={`mailto:${EMAIL}`} className="[overflow-wrap:anywhere]">
                {EMAIL}
              </a>
            </li>
            {github && (
              <li>
                <a href={github}>GitHub</a>
              </li>
            )}
            {linkedin && (
              <li>
                <a href={linkedin}>LinkedIn</a>
              </li>
            )}
          </ul>
        </div>
        <Terminal data={getTerminalData()} />
      </div>
    </section>
  );
}
