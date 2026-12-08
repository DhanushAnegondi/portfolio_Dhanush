"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import PillNav from "@/components/PillNav";
import { EMAIL } from "@/components/site/labels";

const SECTIONS = [
  ["experience", "Experience"],
  ["projects", "Projects"],
  ["skills", "Skills"],
  ["education", "Education"],
  ["contact", "Contact"],
];
const SYNC = "themechange";

// React Bits PillNav as the site navigation (owner pick 2026-11-16): the five section links, Email
// and the theme toggle. Below the width where the pills fit it collapses into the component's own
// menu button (keyboard: Tab to it, Enter or Space opens, rows are links). Its palette is mapped
// to tokens through the --pn-* variables. A scroll spy marks the section in view.
const PN_TOKENS = {
  "--pn-surface": "color-mix(in oklab, var(--color-paper-2) 88%, transparent)",
  "--pn-solid": "var(--color-paper-2)",
  "--pn-edge": "var(--color-rule-2)",
  "--pn-rim": "color-mix(in oklab, var(--color-ink) 8%, transparent)",
  "--pn-shadow": "none",
  "--pn-text": "var(--color-ink-2)",
  "--pn-strong": "var(--color-ink)",
  "--pn-pill": "var(--color-accent)",
  "--pn-pill-ink": "var(--color-accent-ink)",
  "--pn-pill-shadow": "none",
  "--pn-dot": "var(--color-accent)",
  "--pn-ring": "var(--color-focus)",
  "--pn-row-hover": "color-mix(in oklab, var(--color-ink) 9%, transparent)",
  "--pn-tile": "var(--color-paper-3)",
  "--pn-tile-rim": "inset 0 0 0 1px var(--color-rule-2)",
};

export default function SiteNav() {
  const [light, setLight] = useState(false);
  const [active, setActive] = useState("");

  useEffect(() => {
    const read = () => setLight(document.documentElement.getAttribute("data-theme") === "light");
    read();
    window.addEventListener(SYNC, read);
    return () => window.removeEventListener(SYNC, read);
  }, []);

  useEffect(() => {
    const seen = new Map();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const current = SECTIONS.find(([id]) => seen.get(id));
        setActive(current ? current[0] : "");
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    SECTIONS.forEach(([id]) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  function toggleTheme() {
    const next = light ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("theme", next);
    } catch {}
    window.dispatchEvent(new Event(SYNC));
  }

  const items = [
    ...SECTIONS.map(([id, label]) => ({ label, href: `#${id}` })),
    { label: "Email", href: `mailto:${EMAIL}`, ariaLabel: `Email Dhanush at ${EMAIL}` },
    {
      label: "Theme",
      icon: light ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />,
      ariaLabel: light ? "Switch to dark theme" : "Switch to light theme",
      key: "theme",
    },
  ];

  return (
    <header className="nav-band fixed inset-x-0 top-0 z-nav px-3 py-3 [@media(min-width:60rem)]:px-6">
      <a
        href="#main"
        className="absolute left-4 top-2 z-tooltip -translate-y-16 rounded-control border border-edge bg-paper-2 px-4 py-2 text-sm font-medium text-ink focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <div className="mx-auto flex max-w-container justify-center">
        <PillNav
          logo={<span className="text-sm font-medium text-ink">DA</span>}
          logoAlt="Dhanush Anegondi, back to the top"
          logoHref="#top"
          items={items}
          activeHref={active ? `#${active}` : ""}
          onItemClick={(item) => item.key === "theme" && toggleTheme()}
          theme={light ? "light" : "dark"}
          layout="split"
          size="md"
          surface="glass"
          hoverEffect="fill"
          indicator="dot"
          ariaLabel="Primary"
          style={PN_TOKENS}
        />
      </div>
    </header>
  );
}
