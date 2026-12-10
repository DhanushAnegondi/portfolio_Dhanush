// Now (V18): the contribution calendar with its text summary, and the public repositories pushed in the
// last 7 days with a fetch time. The data loads inside Suspense behind a skeleton of the same shape, so
// the rest of the page never waits on GitHub. The right 5 of 12 columns hold On rotation (V23w; its server gate hides the card, and the empty column).
// When GitHub fails the calendar becomes a profile link and the list becomes "Recent work" (D21); a repos
// failure at runtime throws inside getNowData, so the cached last-good page stays (lib/github/repos.js).
import { Suspense } from "react";
import Reveal from "../Reveal";
import ContentSkeleton from "../ui/content-skeleton";
import ContributionCalendar from "../ContributionCalendar";
import ActiveRepos from "../ActiveRepos";
import OnRotation from "../OnRotation";
import { getNowData } from "@/lib/github";
import { chooseNow } from "@/lib/calendar";
import { getProfileLinks, getProjects } from "@/lib/home/content";

const githubUser = (href) => (href || "").match(/github\.com\/([^/?#]+)/)?.[1] ?? null;

function NowSkeleton() {
  return (
    <div className="mt-8" aria-hidden="true">
      <ContentSkeleton height={112} />
      <div className="mt-12 grid gap-12 md:grid-cols-12 md:gap-8">
        <div className="flex flex-col gap-4 md:col-span-7">
          <ContentSkeleton height={48} />
          <ContentSkeleton height={48} />
          <ContentSkeleton height={48} />
        </div>
      </div>
    </div>
  );
}

async function NowData() {
  const profile = getProfileLinks().find((l) => l.id === "github");
  const user = githubUser(profile?.href);
  const data = user ? await getNowData(user) : {};
  const view = chooseNow(data);
  return (
    <div data-live="" aria-live="off" className="mt-8">
      <Reveal>
        <h3 className="m-0 text-h3 text-fg">Contributions</h3>
        <div className="mt-4">
          <ContributionCalendar view={view.calendar} fetchedAt={data.fetchedAt} profile={profile} />
        </div>
      </Reveal>
      <div className="mt-12 grid gap-12 md:grid-cols-12 md:gap-8">
        <div className="md:col-span-7">
          <ActiveRepos
            view={view.repos}
            projects={view.repos.kind === "recent-work" ? getProjects() : []}
            fetchedAt={data.fetchedAt}
          />
        </div>
        <div className="empty:hidden md:col-span-5">
          <OnRotation />
        </div>
      </div>
    </div>
  );
}

export default function Now() {
  return (
    <section id="now" aria-labelledby="now-title">
      <Reveal>
        <h2 id="now-title" className="text-h2">Now</h2>
      </Reveal>
      <Suspense fallback={<NowSkeleton />}>
        <NowData />
      </Suspense>
    </section>
  );
}
