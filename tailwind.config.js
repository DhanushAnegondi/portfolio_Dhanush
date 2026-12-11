/** @type {import('tailwindcss').Config} */

// v3 Tailwind names (DESIGN.md Grammar, Colour, Type, Layers, Motion). Loaded by app/(v3)/v3.css
// through @config (D54); there is one Tailwind config and it is this one.
// Roles only: every colour is a CSS variable from v3.css, there is no literal colour here, and
// Tailwind's default palette is replaced rather than extended.

const role = (name) => `var(--${name})`;
const ROLES = [
  "bg", "surface", "surface-hover", "border", "border-strong", "fg", "fg-muted", "fg-subtle",
  "accent", "accent-fg", "focus", "ok", "bad", "mark-tile",
  "cal-0", "cal-1", "cal-2", "cal-3", "cal-4", // contribution calendar greens (v3.css)
];
const colors = Object.fromEntries(ROLES.map((r) => [r, role(r)]));

module.exports = {
  darkMode: ["selector", '[data-theme="dark"]'],
  // v3 sources only. The parentheses in the route group are escaped so the glob reads them literally.
  content: [
    "./app/*v3*/**/*.{js,jsx,mjs}",
    "./components/home/**/*.{js,jsx}",
    "./lib/**/*.{js,jsx}",
  ],
  corePlugins: { container: false },
  theme: {
    colors: { transparent: "transparent", current: "currentColor", ...colors },
    borderColor: { ...colors, DEFAULT: role("border"), transparent: "transparent", current: "currentColor" },
    borderRadius: {
      none: "0",
      1: "var(--r-1)",
      2: "var(--r-2)",
      3: "var(--r-3)",
      4: "var(--r-4)",
      full: "var(--r-full)",
    },
    boxShadow: { none: "none", elev: "var(--elev)" },
    boxShadowColor: {},
    fontFamily: { sans: ["var(--font-ui)"], mono: ["var(--font-code)"] },
    fontSize: {
      display: ["var(--text-display)", { lineHeight: "1.05", fontWeight: "560", letterSpacing: "-0.02em" }],
      h2: ["var(--text-h2)", { lineHeight: "1.2", fontWeight: "520", letterSpacing: "-0.01em" }],
      h3: ["var(--text-h3)", { lineHeight: "1.35", fontWeight: "500", letterSpacing: "0" }],
      body: ["var(--text-body)", { lineHeight: "1.6", fontWeight: "400", letterSpacing: "0" }],
      small: ["var(--text-small)", { lineHeight: "1.5", fontWeight: "400", letterSpacing: "0" }],
      caption: ["var(--text-caption)", { lineHeight: "1.4", fontWeight: "400", letterSpacing: "0" }],
      mono: ["var(--text-mono)", { lineHeight: "1.4", fontWeight: "400", letterSpacing: "0" }],
    },
    fontWeight: { normal: "400", medium: "500" },
    maxWidth: { container: "var(--container)", measure: "var(--measure)", full: "100%", none: "none" },
    zIndex: {
      0: "0",
      pills: "var(--z-pills)",
      dock: "var(--z-dock)",
      tooltip: "var(--z-tooltip)",
      chat: "var(--z-chat)",
      palette: "var(--z-palette)",
      skip: "var(--z-skip)",
    },
    transitionDuration: {
      DEFAULT: "var(--dur-1)",
      1: "var(--dur-1)",
      2: "var(--dur-2)",
      3: "var(--dur-3)",
      4: "var(--dur-4)",
      5: "var(--dur-5)",
      theme: "var(--dur-theme)",
    },
    transitionTimingFunction: {
      DEFAULT: "var(--ease-out)",
      out: "var(--ease-out)",
      "in-out": "var(--ease-in-out)",
    },
    // No transition-all utility: the property list names what moves (DESIGN.md Motion).
    transitionProperty: {
      none: "none",
      colors: "color, background-color, border-color, text-decoration-color, fill, stroke",
      opacity: "opacity",
      transform: "transform",
      "opacity-transform": "opacity, transform",
    },
    extend: {
      spacing: {
        gutter: "var(--gutter)",
        gap: "var(--gap)",
        section: "var(--section-gap)",
      },
    },
  },
  plugins: [],
};
