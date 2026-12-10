// Root layout of the site (route group app/(v3)). Faces: Google Sans Flex and Google Sans Code (mono),
// self-hosted at build by next/font (DESIGN.md, "Type").
// next-themes writes data-theme on <html> after hydration, so the markup carries none (D12) and
// <html> suppresses the one expected attribute mismatch.
import { Google_Sans_Code, Google_Sans_Flex } from "next/font/google";
import Providers from "@/components/home/Providers";
import { siteUrl } from "@/lib/seo/policy";
import "./v3.css";
import "./shell.css";

const sans = Google_Sans_Flex({
  subsets: ["latin"],
  display: "optional",
  variable: "--font-sans",
  // Next has no metric table for this face (build warns), so its generated fallback is off and ours,
  // declared in v3.css from the real font metrics, leads the list (G2-F). Display optional (D71): the real face
  // only replaces it when it is ready for first paint, so a late font never swaps in and shifts the layout.
  adjustFontFallback: false,
  fallback: ["Google Sans Flex Fallback", "system-ui", "sans-serif"],
});

// Mono face for dates, paths and year pills (Type). v3.css reads it as --font-code through --font-mono.
const mono = Google_Sans_Code({
  subsets: ["latin"],
  display: "optional",
  variable: "--font-mono",
  weight: "variable",
  adjustFontFallback: false,
  fallback: ["Google Sans Code Fallback", "ui-monospace", "monospace"],
});

const TITLE = "Dhanush Anegondi, Senior Data Engineer";
const DESCRIPTION =
  "Senior Data Engineer in Los Angeles, building batch and streaming pipelines. Ask the assistant about his work.";

// Share and search metadata (D73): the production URL comes from the host's env (lib/seo/policy.js); no OG image,
// so the card is the text-only "summary".
export const metadata = {
  metadataBase: new URL(siteUrl()),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: "Dhanush Anegondi", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function V3Layout({ children }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Reveals only hide after hydration; with scripts off nothing is ever hidden. Belt and braces. */}
        <noscript>
          <style>{"[data-reveal]{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body className={sans.className}>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
