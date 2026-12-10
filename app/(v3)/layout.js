// v3 root layout (sibling route group to app/(site)). Face: Google Sans Flex, self-hosted at build
// by next/font (DESIGN.md, "Type"). Preview only: noindex until the swap (V24).
import { Google_Sans_Flex } from "next/font/google";
import "./v3.css";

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
    <html lang="en" className={sans.variable}>
      <body className={sans.className}>{children}</body>
    </html>
  );
}
