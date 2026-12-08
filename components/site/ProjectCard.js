"use client";

import { useState } from "react";
import { FileText, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import ReadmeSheet from "@/components/site/ReadmeSheet";
import { ASSISTANT_EVENT } from "@/components/site/labels";

// Project card (owner pick 2026-11-16, after Uiverse "red-stingray-37" by Javierrocadev, MIT; the
// styles are .pcard in app/globals.css): title, the kind label, the one-line summary, at most four
// stack badges, and a bar of three buttons. GitHub links only to a real repo URL from
// content/work/<slug>.md; a private repo shows the same button disabled and says so. README opens
// the paper sheet. The third asks the assistant about this project.
const GITHUB = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a10.98 10.98 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
  </svg>
);

export default function ProjectCard({ project }) {
  const { title, kind, summary, repo, stack } = project;
  const [readme, setReadme] = useState(false);

  const ask = () =>
    window.dispatchEvent(
      new CustomEvent(ASSISTANT_EVENT, { detail: { question: `Tell me about the ${title} project` } })
    );

  return (
    <article className="pcard">
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3>{title}</h3>
          <p className="mt-1 text-sm font-medium">{kind}</p>
        </div>
        <p className="text-[0.9375rem] leading-relaxed text-ink-2">{summary}</p>
        <ul className="m-0 mt-auto flex list-none flex-wrap gap-1.5 p-0 pt-1" aria-label={`${title} stack`}>
          {stack.slice(0, 4).map((s) => (
            <li key={s}>
              <Badge variant="outline">{s}</Badge>
            </li>
          ))}
        </ul>
      </div>

      <div className="pcard-bar" data-avoid-launcher>
        {repo ? (
          <a href={repo} className="pcard-btn" aria-label={`${title} on GitHub`}>
            {GITHUB}
            GitHub
          </a>
        ) : (
          <button type="button" className="pcard-btn" aria-disabled="true" aria-label={`${title} on GitHub: private repository`}>
            {GITHUB}
            Private
            <span className="pcard-tip" aria-hidden="true">
              Private repository
            </span>
          </button>
        )}
        <button type="button" className="pcard-btn" aria-haspopup="dialog" aria-label={`Read the README for ${title}`} onClick={() => setReadme(true)}>
          <FileText aria-hidden="true" />
          README
        </button>
        <button type="button" className="pcard-btn" aria-label={`Ask the assistant about ${title}`} onClick={ask}>
          <MessageCircle aria-hidden="true" />
          Ask
        </button>
      </div>

      {readme && <ReadmeSheet project={project} onClose={() => setReadme(false)} />}
    </article>
  );
}
