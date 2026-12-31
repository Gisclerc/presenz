import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { AuthAwareLink } from "@/components/auth/AuthAwareLink";
import { ArrowRight, Sparkles } from "lucide-react";

export const metadata: Metadata = {
  title: "Learning — Pressure exposes everything. Train for it first.",
  description:
    "Learning — High-stakes pressure simulations that score your decisions, composure, paraverbal tone, and body language under stress. Included free during Beta.",
};

const scenarios = [
  {
    title: "Conflict with a manager on Day 1",
    outcome: "Learning puts you in the room. Now handle it.",
  },
  {
    title: "An investor asks a question you hate",
    outcome: "Run it 20 times. Find your answer.",
  },
  {
    title: "The speech is going off the rails",
    outcome: "Learning reads the room. You adapt.",
  },
  {
    title: "Panel interview, 6 people, 8 minutes",
    outcome: "Pressure-tested. Every response scored.",
  },
  {
    title: "Scholarship final — three judges waiting",
    outcome: "You've done this before. In Learning.",
  },
  {
    title: "Crisis communication — team conflict escalation",
    outcome: "You made the call. Learning grades the decision.",
  },
];

const audiences = [
  "Law school applicants",
  "Medical school interviews",
  "MBA programs",
  "Executive function training",
  "Scholarship finals",
  "Championship debate",
  "Corporate leadership roles",
  "Crisis communication training",
];

export default function LearningProductPage() {
  return (
    <main className="relative overflow-hidden">
      {/* Page-level ambient glow — consistent with other Presenz pages */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(34,197,94,0.12)_0%,transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(34,197,94,0.06)_0%,transparent_55%)]" />

      <Nav />

      {/* Hero */}
      <section className="relative pt-40 pb-24 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(34,197,94,0.1)_0%,transparent_60%)]" />
        {/* Command terminal visual effect */}
        <div className="absolute top-20 right-0 w-1/2 h-full opacity-5 hidden lg:block">
          <div className="font-mono text-xs text-cleared leading-6 p-8">
            {["SCENARIO_LOAD: board_crisis_v3", "PRESSURE_LEVEL: MAXIMUM", "RESPONSE_TIME: 8.2s", "DECISION_QUALITY: 72/100", "COMPOSURE_SCORE: 65/100", "ESCALATION: TRIGGERED", "DEBRIEF: PENDING"].map((line, i) => (
              <div key={i}>{`> ${line}`}</div>
            ))}
          </div>
        </div>

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-block text-xs font-black tracking-widest uppercase text-cleared bg-cleared/10 px-3 py-1 rounded mb-6">
              LEARNING
            </span>
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-black text-clean mb-6 leading-tight">
              Pressure exposes
              <br />
              everything.
              <br />
              <span className="text-cleared">Train for it first.</span>
            </h1>
            <p className="text-edge text-xl mb-6 max-w-xl">
              Learning puts you under pressure before your most critical moments.
              High-stakes scenarios that test your decisions, paraverbal tone, and
              body language under stress — so the real thing feels like a rehearsal.
            </p>

            {/* Free Beta badge */}
            <div className="inline-flex items-center gap-2 bg-cleared/10 border border-cleared/20 rounded-full px-4 py-2 mb-8">
              <Sparkles size={12} className="text-cleared" />
              <span className="text-cleared text-xs font-semibold">
                Included Free During Beta · Full Scenario Access
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <AuthAwareLink
                href="/sign-up?module=learning"
                signedInHref="/dashboard/learning"
                className="group inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold px-8 py-4 rounded-full transition-all hover:shadow-xl hover:shadow-signal/25"
                signedInChildren={
                  <>
                    Open Learning
                    <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </>
                }
              >
                Start Your First Scenario Free
                <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
              </AuthAwareLink>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 border border-edge/30 hover:border-signal/50 text-clean font-medium px-8 py-4 rounded-full transition-all hover:bg-chamber/50"
              >
                See Pricing
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* What Learning is */}
      <section className="py-12 bg-chamber/40">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-6 rounded-xl border border-cleared/20 bg-cleared/5">
            <span className="text-cleared text-xs font-bold uppercase tracking-widest">What Learning is</span>
            <h3 className="text-clean font-black text-xl mt-2 mb-2">
              Cognitive, Communication & Critical Situation Training
            </h3>
            <p className="text-edge text-sm">
              Built for what high-stakes moments demand: clear decisions, steady
              paraverbal control, and composed body language when the pressure spikes.
            </p>
          </div>
        </div>
      </section>

      {/* Scenarios */}
      <section className="py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-4xl font-black text-clean mb-4 text-center">
            Scenarios you&apos;ll face
          </h2>
          <p className="text-edge text-center mb-12">
            Learning puts you in the room before the room puts you to the test.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scenarios.map((sc) => (
              <div key={sc.title} className="p-6 rounded-xl bg-chamber/60 border border-cleared/10 hover:border-cleared/30 transition-all">
                <p className="text-clean font-medium text-sm mb-2">{sc.title}</p>
                <p className="text-cleared text-xs flex items-center gap-2">
                  <ArrowRight size={12} />
                  {sc.outcome}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* IP moat section */}
      <section className="py-24 bg-chamber/20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-4xl font-black text-clean mb-4">
            No other platform runs this.
          </h2>
          <p className="text-edge text-lg max-w-2xl mx-auto mb-6">
            Scenario simulation at this depth doesn&apos;t exist for this audience.
            Learning is proprietary. The pressure is ours. The readiness is yours.
          </p>
          <div className="p-6 rounded-xl border border-cleared/20 bg-cleared/5 text-left max-w-xl mx-auto">
            <div className="font-mono text-xs text-cleared/80 space-y-1">
              <div>DECISION_POINT_1 → ✓ Correct (4.2s response)</div>
              <div>DECISION_POINT_2 → ✓ Correct (6.8s response)</div>
              <div>DECISION_POINT_3 → ✗ Hesitated (12.1s — critical)</div>
              <div>COMPOSURE_TREND → DECLINING</div>
              <div className="text-cleared font-bold mt-2">DEBRIEF: Point 3 cost you the room. Here&apos;s how to fix it.</div>
            </div>
          </div>
        </div>
      </section>

      {/* Who it's for */}
      <section className="py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-black text-clean mb-2">Not for everyone. Yet.</h2>
            <p className="text-edge">Learning is for performers who demand the highest level of preparation.</p>
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            {audiences.map((aud) => (
              <span key={aud} className="bg-chamber/60 border border-cleared/20 text-edge text-sm px-4 py-2 rounded-full">
                {aud}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 text-center">
        <div className="max-w-xl mx-auto px-4">
          <h2 className="text-3xl font-black text-clean mb-2">
            The real thing is coming.
          </h2>
          <p className="text-edge mb-8">
            Everything is unlocked during Free Beta. Run your first scenario now.
          </p>
          <AuthAwareLink
            href="/sign-up?module=learning"
            signedInHref="/dashboard/learning"
            className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-8 py-4 rounded-full transition-all"
            signedInChildren={
              <>
                Open Learning <ArrowRight size={16} />
              </>
            }
          >
            Start Free Beta — Run Your First Scenario <ArrowRight size={16} />
          </AuthAwareLink>
        </div>
      </section>

      <Footer />
    </main>
  );
}
