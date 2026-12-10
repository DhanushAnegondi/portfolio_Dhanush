// v3 root layout (sibling route group to app/(site)). Face: Google Sans Flex, self-hosted at build
// by next/font (DESIGN.md, "Type"). Preview only: noindex until the swap (V24).
// next-themes writes data-theme on <html> after hydration, so the markup carries none (D12) and
// <html> suppresses the one expected attribute mismatch.
import { Google_Sans_Flex } from "next/font/google";
import Providers from "@/components/home/Providers";
import "./v3.css";
import "./shell.css";

const sans = Google_Sans_Flex({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata = {
  title: "Dhanush Anegondi, Senior Data Engineer",
  robots: { index: false, follow: false },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function V3Layout({ children }) {
  return (
    <html lang="en" className={sans.variable} suppressHydrationWarning>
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
