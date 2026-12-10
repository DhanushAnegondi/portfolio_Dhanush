// Faces: Host Grotesk (prose) and Atkinson Hyperlegible Mono (measured values), self-hosted
// from npm (DESIGN.md, "Type"). Family names match the stacks in globals.css.
import "@fontsource-variable/host-grotesk";
import "@fontsource-variable/atkinson-hyperlegible-mono";
import "./globals.css";

export const metadata = {
  title: "Dhanush Anegondi, Senior Data Engineer",
  description:
    "Senior Data Engineer in Los Angeles, building batch and streaming pipelines. Ask the assistant about his work.",
};

// Graphite (dark) is the default colourway; data-theme="light" switches to Console's paper
// colourway. The toggle writes localStorage.theme; this script applies it before first paint, so
// there is no flash. suppressHydrationWarning: the script may change data-theme before React
// hydrates.
const THEME_BOOT = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
