import { Reveal, RevealGroup, RevealItem } from "@/components/site/Reveal";
import ExperienceStack from "@/components/site/ExperienceStack";
import ProjectCard from "@/components/site/ProjectCard";
import SectionTitle from "@/components/site/SectionTitle";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { EMAIL } from "@/components/site/labels";
import { getEducation, getExperience, getProfileLinks, getProjects, getSkillGroups } from "@/lib/content";

const SECTION = "container scroll-mt-24 py-[var(--section-gap)]";

// Experience: a ScrollStack of one pinned card per role (ExperienceStack).
export function Experience() {
  return (
    <section id="experience" className={SECTION}>
      <SectionTitle>Experience</SectionTitle>
      <ExperienceStack jobs={getExperience()} />
    </section>
  );
}

// Projects: compact cards, three columns from 64rem, two from 40rem, one below. The li carries
// the id the terminal's `open` command scrolls to.
export function Projects() {
  return (
    <section id="projects" className={SECTION}>
      <SectionTitle>Projects</SectionTitle>
      <RevealGroup className="m-0 mt-10 grid list-none grid-cols-[minmax(0,1fr)] gap-5 p-0 [@media(min-width:40rem)]:grid-cols-2 [@media(min-width:64rem)]:grid-cols-3">
        {getProjects().map((p) => (
          <RevealItem
            key={p.slug}
            id={`project-${p.slug}`}
            className="min-w-0 scroll-mt-28 rounded-card outline-offset-4 outline-signal data-[found=true]:outline data-[found=true]:outline-2"
          >
            <ProjectCard project={p} />
          </RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}

export function Skills() {
  const groups = getSkillGroups();
  return (
    <section id="skills" className={SECTION}>
      <SectionTitle>Skills</SectionTitle>
      <Reveal className="mt-10">
        {groups.map((g) => (
          <div key={g.title}>
            <Separator />
            <div className="grid gap-3 py-6 [@media(min-width:48rem)]:grid-cols-[14rem_minmax(0,1fr)] [@media(min-width:48rem)]:gap-10">
              <h3 className="text-base">{g.title}</h3>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {g.skills.map((s) => (
                  <li key={s}>
                    <Badge variant="chip">{s}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </Reveal>
    </section>
  );
}

export function Education() {
  return (
    <section id="education" className={SECTION}>
      <SectionTitle>Education</SectionTitle>
      <Reveal className="mt-10">
        {getEducation().map((e) => (
          <div key={e.degree}>
            <Separator />
            <article className="grid gap-x-10 gap-y-1 py-6 [@media(min-width:48rem)]:grid-cols-[minmax(0,1fr)_auto]">
              <h3>{e.degree}</h3>
              <p className="[@media(min-width:48rem)]:text-right">{e.detail}</p>
            </article>
          </div>
        ))}
      </Reveal>
    </section>
  );
}

export function Contact() {
  const { github, linkedin } = getProfileLinks();
  return (
    <section id="contact" className={SECTION}>
      <SectionTitle>Contact</SectionTitle>
      <Reveal className="mt-6">
        <p className="lead">
          Looking for data engineering roles where I can own pipelines end to end and raise the bar on data quality.
        </p>
        <ul className="m-0 mt-6 flex list-none flex-wrap gap-x-6 gap-y-2 p-0">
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
      </Reveal>
    </section>
  );
}
