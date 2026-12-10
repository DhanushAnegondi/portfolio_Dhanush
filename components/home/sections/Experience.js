// Experience (V14): 4 roles and 2 degrees from getTimeline() (kb through content/), grouped by start year.
// The h2 and the timeline reveal once; everything is visible from first paint (Reveal).
import Reveal from "../Reveal";
import Timeline from "../Timeline";
import { getTimeline } from "@/lib/home/content";
import { groupByYear, markFor } from "@/lib/home/timeline";

export default function Experience() {
  const groups = groupByYear(getTimeline()).map((g) => ({
    ...g,
    entries: g.entries.map((e) => ({ ...e, mark: markFor(e) })),
  }));
  return (
    <section id="experience" aria-labelledby="experience-title">
      <Reveal>
        <h2 id="experience-title" className="text-h2">Experience</h2>
      </Reveal>
      <Reveal className="mt-8">
        <Timeline groups={groups} />
      </Reveal>
    </section>
  );
}
