// Contact (V20, DESIGN.md "Contact", "Hover card"). Ground only: the one line from content/home.md
// "## Contact line", then email, GitHub and LinkedIn as links with hover cards, no form. Links and handles
// come from getProfileLinks (kb/profile.md). Each card's one line is read from a kb/profile.md bullet; a
// bullet the kb no longer holds leaves the card without a line, never a typed one:
//   email    "What he is looking for" bullet (Summary)
//   github   the "Personal and learning projects" bullet (Summary), two sentences joined
//   linkedin the "Data engineer who works on ..." bullet (Summary)
// Marks are local, no external request: the GitHub mark is the simple-icons path, email is the lucide icon the
// dock uses. simple-icons (v16) and lucide ship no LinkedIn mark, so LinkedIn gets a monogram tile (D14's rule
// for a mark we do not hold). Server component; the client island is SocialLinks.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Mail } from "lucide-react";
import { siGithub } from "simple-icons";
import Reveal from "../Reveal";
import { SocialLinks } from "../SocialHoverCard";
import { getProfileLinks } from "@/lib/home/content";

const read = (rel) => readFileSync(join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");
const firstMatch = (text, re) => text.match(re);

function cardLines(kb) {
  const looking = firstMatch(kb, /^- What he is looking for: (.+?)$/m);
  const work = firstMatch(kb, /^- Personal and learning projects are in kb\/projects\/\. They are labelled as (.+?) and are not employer work\.$/m);
  const summary = firstMatch(kb, /^- (Data engineer who works on .+?)$/m);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  return {
    email: looking ? cap(looking[1]) : null,
    github: work ? `Personal and learning projects, labelled as ${work[1]}, not employer work.` : null,
    linkedin: summary ? summary[1] : null,
  };
}

const MARKS = {
  email: <Mail size={20} className="text-fg-subtle" />,
  github: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" className="text-fg-subtle">
      <path d={siGithub.path} />
    </svg>
  ),
  linkedin: (
    <span className="flex size-5 items-center justify-center rounded-1 border border-border-strong text-caption font-medium leading-none text-fg-subtle">in</span>
  ),
};

export default function Contact() {
  const line = read("content/home.md").match(/^## Contact line\n(.+)$/m);
  const lines = cardLines(read("kb/profile.md"));
  const byId = Object.fromEntries(getProfileLinks().map((l) => [l.id, l]));
  const items = ["email", "github", "linkedin"]
    .filter((id) => byId[id] && byId[id].href)
    .map((id) => ({ id, label: byId[id].label, href: byId[id].href, handle: byId[id].text, line: lines[id], mark: MARKS[id] }));
  return (
    <section id="contact" aria-labelledby="contact-title">
      <Reveal>
        <h2 id="contact-title" className="text-h2">Contact</h2>
      </Reveal>
      <Reveal>
        {line ? <p data-contact-line="" className="mt-4 max-w-measure text-body text-fg">{line[1].trim()}</p> : null}
        <div className="mt-6">
          <SocialLinks items={items} />
        </div>
      </Reveal>
    </section>
  );
}
