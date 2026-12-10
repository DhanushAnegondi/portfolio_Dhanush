"use client";

// On rotation (D19): one track, picked by a five-minute time bucket computed after mount so the server
// HTML and the first client render match (a skeleton holds the place, D18). Re-ticks at the next
// boundary and when the tab becomes visible again. No audio, no "listening now", no Spotify API.
import { useEffect, useState } from "react";
import { bucketIndex, delayToNext } from "@/lib/rotation";
import FadeThrough from "./ui/fade-through";

function Track({ row }) {
  return (
    <div className="flex items-center gap-4">
      {row.cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- covers are remote Spotify thumbnails at a fixed 48px
        <img data-rotation-cover="" src={row.cover} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-2" />
      ) : (
        <div
          data-rotation-cover=""
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2 bg-surface text-h3 text-fg-muted"
        >
          {row.title.trim().charAt(0).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <p data-rotation-title="" className="truncate text-body text-fg">{row.title}</p>
        <p className="truncate text-small text-fg-muted">{row.artist}</p>
        {row.url ? (
          <a
            href={row.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-small text-fg underline decoration-1 decoration-border-strong underline-offset-[3px] transition-colors duration-1 ease-out [@media(hover:hover)_and_(pointer:fine)]:hover:text-accent [@media(hover:hover)_and_(pointer:fine)]:hover:decoration-accent"
          >
            Open on Spotify
          </a>
        ) : null}
      </div>
    </div>
  );
}

// Height sizer (the link line is inline, like the real anchor, so its line box matches): the tallest row shape (cover, title, artist and the link line), rendered invisible in the same
// grid cell as the live content. The card is always as tall as this, so the skeleton, a row with a link and a row
// without one all occupy the same box and mounting never moves the content below (CLS).
function Sizer() {
  return (
    <div data-rotation-sizer="" aria-hidden="true" className="invisible flex items-center gap-4">
      <div className="h-12 w-12 shrink-0" />
      <div className="min-w-0">
        <p className="truncate text-body">Title</p>
        <p className="truncate text-small">Artist</p>
        <span className="text-small underline underline-offset-[3px]">Open on Spotify</span>
      </div>
    </div>
  );
}

export default function OnRotationCard({ rows }) {
  const [index, setIndex] = useState(null);

  useEffect(() => {
    let timer = null;
    const tick = () => {
      clearTimeout(timer);
      const now = Date.now();
      setIndex(bucketIndex(now, rows.length));
      timer = setTimeout(tick, delayToNext(now));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [rows.length]);

  const row = index === null ? null : rows[index];
  return (
    <div data-on-rotation="" className="flex flex-col gap-4">
      <h3 className="text-h3">On rotation</h3>
      <div className="grid">
        <div className="col-start-1 row-start-1"><Sizer /></div>
        <FadeThrough id={index === null ? "pending" : `row-${index}`} className="col-start-1 row-start-1 h-full">
          {row ? <Track row={row} /> : <div aria-hidden="true" className="content-skeleton h-full" />}
        </FadeThrough>
      </div>
    </div>
  );
}
