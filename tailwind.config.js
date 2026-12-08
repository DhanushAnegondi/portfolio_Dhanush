/** @type {import('tailwindcss').Config} */

// Every colour is a token from app/globals.css (DESIGN.md is the rule). color-mix keeps
// Tailwind's opacity modifiers (bg-primary/10) working on OKLCH variables.
const token = (name) => `color-mix(in oklab, var(${name}) calc(<alpha-value> * 100%), transparent)`;

module.exports = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
    "./data/**/*.{js,jsx}",
  ],
  // The Hallmark .container (globals.css) owns the width: 1440px cap, gutters grow past it.
  corePlugins: { container: false },
  theme: {
    // Replaces Tailwind's scale: no shadow-sm/md/lg/xl/2xl utilities exist (DESIGN.md, Shape).
    boxShadow: { none: "none", card: "var(--shadow-card)" },
    boxShadowColor: {},
    extend: {
      fontFamily: {
        sans: ["var(--font-body)"],
        display: ["var(--font-display)"],
        mono: ["var(--font-outlier)"],
      },
      fontSize: {
        display: ["var(--text-display)", { lineHeight: "1.04" }],
        "display-s": ["var(--text-display-s)", { lineHeight: "1.05" }],
        section: ["var(--text-section)", { lineHeight: "1.05" }],
        title: ["var(--text-title)", { lineHeight: "1.2" }],
        lead: ["var(--text-lead)", { lineHeight: "1.45" }],
      },
      letterSpacing: { display: "var(--tracking-display)" },
      colors: {
        // Console roles (blue family). signal = the accent (primary actions, current role); cool = an instrument.
        paper: { DEFAULT: token("--color-paper"), 2: token("--color-paper-2"), 3: token("--color-paper-3") },
        ink: { DEFAULT: token("--color-ink"), 2: token("--color-ink-2") },
        rule: { DEFAULT: token("--color-rule"), 2: token("--color-rule-2") },
        edge: token("--color-edge"),
        focus: token("--color-focus"),
        signal: {
          DEFAULT: token("--color-accent"),
          ink: token("--color-accent-ink"),
          soft: token("--color-accent-soft"),
        },
        cool: { DEFAULT: token("--color-cool"), soft: token("--color-cool-soft") },
        ok: { DEFAULT: token("--color-ok"), soft: token("--color-ok-soft") },
        bad: { DEFAULT: token("--color-bad"), soft: token("--color-bad-soft") },

        // shadcn names (their own meanings: accent = hover surface, muted = quiet background).
        border: token("--border"),
        input: token("--input"),
        ring: token("--ring"),
        background: token("--background"),
        foreground: token("--foreground"),
        primary: { DEFAULT: token("--primary"), foreground: token("--primary-foreground") },
        secondary: { DEFAULT: token("--secondary"), foreground: token("--secondary-foreground") },
        destructive: { DEFAULT: token("--destructive"), foreground: token("--destructive-foreground") },
        muted: { DEFAULT: token("--muted"), foreground: token("--muted-foreground") },
        accent: { DEFAULT: token("--accent"), foreground: token("--accent-foreground") },
        popover: { DEFAULT: token("--popover"), foreground: token("--popover-foreground") },
        card: { DEFAULT: token("--card"), foreground: token("--card-foreground") },
      },
      borderRadius: {
        card: "var(--radius-card)",
        control: "var(--radius-pill)",
        chip: "var(--radius-chip)",
        xl: "var(--radius-card)",
        lg: "var(--radius-card)",
        md: "var(--radius-pill)",
        sm: "var(--radius-chip)",
      },
      maxWidth: { container: "var(--container)" },
      zIndex: {
        raised: "var(--z-raised)",
        dropdown: "var(--z-dropdown)",
        sticky: "var(--z-sticky)",
        nav: "var(--z-sticky-nav)",
        modal: "var(--z-modal)",
        toast: "var(--z-toast)",
        tooltip: "var(--z-tooltip)",
      },
      transitionDuration: { micro: "var(--dur-micro)", short: "var(--dur-short)", long: "var(--dur-long)" },
      transitionTimingFunction: { out: "var(--ease-out)", in: "var(--ease-in)", "in-out": "var(--ease-in-out)" },
      // shadcn's accordion keyframes animated height (Floor 2); an accordion, if ever added,
      // fades and translates instead.
    },
  },
  plugins: [require("tailwindcss-animate")],
};
