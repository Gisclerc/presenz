import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { PricingCard } from "@/components/marketing/PricingCard";
import { ChevronDown } from "lucide-react";

export const metadata: Metadata = {
  title: "Pricing — Free Beta Access | Invest 20 Minutes. Own the Room.",
  description:
    "Presenz Free Beta: Unlimited Recruitment, Development, and Learning simulations at $0 during our open testing phase. No credit card required.",
};

const faqs = [
  {
    q: "Is Learning available during Free Beta?",
    a: "Yes! During our open testing phase, Recruitment, Development, and Learning are completely free with unlimited sessions and no credit card required. Paid Ready and Pro tiers will activate after beta.",
  },
  {
    q: "What's included in a 'session'?",
    a: "A session is one complete training unit — a full mock interview, a speech coaching session, or a Learning scenario. Each session includes AI feedback, a transcript, and your performance score — and all sessions are unlimited during Free Beta.",
  },
  {
    q: "Will I be billed during Free Beta?",
    a: "No. Presenz is 100% free during our open testing phase with no credit card required and no active billing. When paid plans launch post-beta, you'll be notified well in advance and can choose whether to subscribe or cancel anytime with zero lock-ins.",
  },
  {
    q: "Is there a student discount?",
    a: "Right now, every student and tester gets full platform access for $0 during Free Beta. After beta, our planned Ready tier ($9.99/month, with 33% savings on annual billing) is built for students, alongside institutional plans for university career centers.",
  },
  {
    q: "What AI powers Presenz?",
    a: "We use a combination of leading AI models for different tasks — speech analysis, interview feedback, scenario scripting, and voice delivery. The specific models may change as we optimize, but the quality commitment doesn't.",
  },
  {
    q: "Are my audio recordings private?",
    a: "Yes. Your recordings are private, encrypted, and only used to generate your feedback. We never sell your data. You can delete your recordings at any time from your account.",
  },
];

export default function PricingPage() {
  return (
    <main className="relative overflow-hidden">
      {/* Page-level ambient glow — consistent with other Presenz pages */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.25)_0%,transparent_55%)]" />

      <Nav />

      {/* Hero */}
      <section className="relative pt-40 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)]" />
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 bg-cleared/10 border border-cleared/30 text-cleared text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full mb-6">
            <span className="w-2 h-2 rounded-full bg-cleared" />
            FREE BETA ACCESS · NO PAYMENT REQUIRED
          </div>
          <h1 className="text-5xl sm:text-6xl font-black text-clean mb-4">
            Invest 20 minutes.
            <br />
            <span className="text-signal">Own the room.</span>
          </h1>
          <p className="text-edge text-lg max-w-2xl mx-auto">
            All modules — Recruitment, Development, and Learning — are 100% free
            and unlimited during our testing phase. No credit card, no session
            caps, and no payment prompts.
          </p>
        </div>
      </section>

      {/* Pricing Cards */}
      <section className="relative py-16 px-4 sm:px-6 lg:px-8">
        <PricingCard />

        <p className="text-center text-edge/50 text-xs mt-8">
          * During Free Beta, all Recruitment, Development, and Learning features
          are unlocked for every tester at $0.
        </p>
      </section>

      {/* Learning Callout */}
      <section className="py-12 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 rounded-2xl border border-[#22C55E]/20 bg-[#22C55E]/5 text-center">
          <span
            className="inline-block text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full mb-4"
            style={{ backgroundColor: "#22C55E1A", color: "#22C55E" }}
          >
            Included Free in Beta
          </span>
          <h2 className="text-3xl font-black text-clean mb-3">
            Learning
          </h2>
          <p className="text-edge text-base max-w-xl mx-auto mb-2">
            <span style={{ color: "#22C55E" }} className="font-semibold">
              Cognitive, Communication &amp; Critical Situation Training.
            </span>{" "}
            High-stakes AI simulations: hostile negotiations, panel interviews,
            crisis communications, and executive presentations. Built for people
            who need to perform under pressure.
          </p>
          <p className="text-edge/60 text-sm mt-4">
            Free &amp; unlocked during Beta — planned for Pro and Institutional plans post-launch.
          </p>
        </div>
      </section>

      {/* Institutional */}
      <section className="relative py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 rounded-2xl bg-chamber/60 border border-edge/10 text-center">
          <span className="text-xs font-semibold text-signal uppercase tracking-widest">
            Institutions
          </span>
          <h2 className="text-3xl font-black text-clean mt-3 mb-3">
            University & School Plans
          </h2>
          <p className="text-edge text-base mb-6 max-w-xl mx-auto">
            Empower your students with a Presenz campus license. Volume pricing,
            counselor dashboards, usage analytics, and dedicated support.
            Starting at $15/seat/year.
          </p>
          <Link
            href="/institutions"
            className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold px-6 py-3 rounded-full transition-all duration-200 text-sm"
          >
            Explore Institutional Plans &amp; Request a Demo
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="relative py-16 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-black text-clean mb-10 text-center">
          Frequently asked questions
        </h2>
        <div className="flex flex-col gap-4">
          {faqs.map((faq, i) => (
            <details
              key={i}
              className="group p-6 rounded-xl bg-chamber/40 border border-edge/10 hover:border-edge/20 transition-all cursor-pointer"
            >
              <summary className="flex items-center justify-between list-none cursor-pointer">
                <span className="text-clean font-medium text-base">{faq.q}</span>
                <ChevronDown
                  size={16}
                  className="text-edge/60 group-open:rotate-180 transition-transform flex-shrink-0 ml-4"
                />
              </summary>
              <p className="text-edge text-sm mt-4 leading-relaxed">{faq.a}</p>
            </details>
          ))}
        </div>
        <div className="mt-8 text-center">
          <Link
            href="/faq"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-signal hover:text-clean transition-colors"
          >
            Have more questions? View the full FAQ &rarr;
          </Link>
        </div>
      </section>

      <Footer />
    </main>
  );
}
