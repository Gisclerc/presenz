import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/marketing/HeroSection";
import { StatsSection } from "@/components/marketing/StatsSection";
import { PlatformOverview } from "@/components/marketing/PlatformOverview";
import { HowItWorksSection } from "@/components/marketing/HowItWorksSection";
import { IntroDemoSection } from "@/components/marketing/IntroDemoSection";
import { ThreePillarsSection } from "@/components/marketing/ThreePillarsSection";
import { HomeFaqSection } from "@/components/marketing/HomeFaqSection";
import { CTABanner } from "@/components/marketing/CTABanner";

export default function HomePage() {
  return (
    <main className="relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.25)_0%,transparent_60%)] pointer-events-none" />
      <Nav />
      <HeroSection />
      <ThreePillarsSection />
      <StatsSection />
      <PlatformOverview />
      <HowItWorksSection />
      <IntroDemoSection />
      <HomeFaqSection />
      <CTABanner />
      <Footer />
    </main>
  );
}
