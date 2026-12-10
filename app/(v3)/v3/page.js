// v3 home. Static shell, regenerated every 15 minutes. Sections render in D09 order (lib/nav/sections.js).
import Hero from "@/components/home/sections/Hero";
import Experience from "@/components/home/sections/Experience";
import Projects from "@/components/home/sections/Projects";
import Stack from "@/components/home/sections/Stack";
import Contact from "@/components/home/sections/Contact";
import Now from "@/components/home/sections/Now";
import Dock from "@/components/home/Dock";

export const revalidate = 900;

export default function V3Page() {
  return (
    <main id="main" tabIndex={-1}>
      <Hero />
      <Experience />
      <Projects />
      <Stack />
      <Contact />
      <Now />
      <Dock />
    </main>
  );
}
