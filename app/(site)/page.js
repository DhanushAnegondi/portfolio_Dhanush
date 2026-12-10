import ChatWidget from "@/components/site/ChatWidget";
import SiteNav from "@/components/site/SiteNav";
import SiteBackdrop from "@/components/site/SiteBackdrop";
import Providers from "@/components/site/Providers";
import Hero from "@/components/site/Hero";
import { Contact, Education, Experience, Projects, Skills } from "@/components/site/HomeSections";
import { Separator } from "@/components/ui/separator";

function Rule() {
  return (
    <div className="container">
      <Separator />
    </div>
  );
}

// T3d (owner picks 2026-11-16): the T3c page restyled to the blue family, with a GradientASCII
// background, a PillNav, split-flap section titles and project cards with a README sheet.
// T3e: Experience is a ScrollStack. T6a: the chat panel is an accessible dialog.
export default function Home() {
  return (
    <Providers>
      {/* Reveals start hidden for the animation, and the section titles are tile boards; show
          plain content when scripting is off. */}
      <noscript>
        <style>{".reveal{opacity:1!important;transform:none!important;visibility:visible!important}.flap-board{display:none!important}.flap-plain{position:static!important;width:auto!important;height:auto!important;clip-path:none!important;overflow:visible!important;white-space:normal!important}"}</style>
      </noscript>
      <div id="top" />
      <SiteBackdrop />
      <SiteNav />
      <main id="main">
        <Hero />
        <Experience />
        <Rule />
        <Projects />
        <Rule />
        <Skills />
        <Rule />
        <Education />
        <Rule />
        <Contact />
      </main>
      <ChatWidget />
    </Providers>
  );
}
