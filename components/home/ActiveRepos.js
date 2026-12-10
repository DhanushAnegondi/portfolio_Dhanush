// Public repositories pushed in the last 7 days (DESIGN.md "Now and contributions", D20, D21). Server
// component. Rows: repo name (mono link), pushed date (mono, tabular, right), description (small, muted),
// separated by space, not rules. Three states from lib/calendar.js chooseNow(): the list, an honest empty
// line, or "Recent work" (kb featured projects) when GitHub could not be read. The fallback shows no fetch
// time and no error text. Rows stagger in through AnimatedList (static under reduced motion).
import AnimatedList from "./ui/animated-list";
import { FetchedAt } from "./ContributionCalendar";
import { EMPTY_REPOS_TEXT, formatPushed } from "@/lib/calendar";

const HEADING_ID = "now-repos-title";
const LIST = "m-0 mt-4 flex list-none flex-col gap-4 p-0";
const LINK = "link block min-w-0 py-1 [@media(pointer:coarse)]:py-3.5";

function RepoRow({ repo }) {
  const pushed = formatPushed(repo.pushedAt);
  return (
    <li className="min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <a data-row-title="" href={repo.url} className={`${LINK} truncate font-mono text-mono`}>
          {repo.name}
        </a>
        {pushed && (
          <span className="shrink-0 font-mono text-mono tabular-nums text-fg-muted">
            <time dateTime={repo.pushedAt}>{pushed}</time>
          </span>
        )}
      </div>
      {repo.description && <p className="m-0 mt-1 text-small text-fg-muted">{repo.description}</p>}
    </li>
  );
}

function WorkRow({ project }) {
  return (
    <li className="min-w-0">
      {project.repo ? (
        <a data-row-title="" href={project.repo} className={`${LINK} text-small font-medium`}>
          {project.title}
        </a>
      ) : (
        <p data-row-title="" className="m-0 text-small font-medium text-fg">
          {project.title}
        </p>
      )}
      {project.summary && <p className="m-0 mt-1 text-small text-fg-muted">{project.summary}</p>}
    </li>
  );
}

export default function ActiveRepos({ view, projects = [], fetchedAt }) {
  const recent = view.kind === "recent-work";
  return (
    <div data-repos="" className="min-w-0">
      <h3 id={HEADING_ID} data-repos-heading="" className="m-0 text-h3 text-fg">
        {recent ? "Recent work" : "Public repositories pushed in the last 7 days"}
      </h3>
      {!recent && <FetchedAt fetchedAt={fetchedAt} className="mt-1" />}
      {view.kind === "list" && (
        <AnimatedList data-repos-list="" aria-labelledby={HEADING_ID} className={LIST}>
          {view.repos.map((r) => (
            <RepoRow key={r.name} repo={r} />
          ))}
        </AnimatedList>
      )}
      {view.kind === "empty" && (
        <p data-repos-empty="" className="m-0 mt-4 text-small text-fg-muted">
          {EMPTY_REPOS_TEXT}
        </p>
      )}
      {recent && (
        <AnimatedList data-repos-list="" aria-labelledby={HEADING_ID} className={LIST}>
          {projects.map((p) => (
            <WorkRow key={p.slug} project={p} />
          ))}
        </AnimatedList>
      )}
    </div>
  );
}
