import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "How It Works",
  description:
    "See how Presenz works step by step — from sign-up to readiness. Train with AI, get real feedback, walk in ready.",
};

const steps = [
  {
    number: "01",
    title: "Sign up in 30 seconds",
    description:
      "No credit card required. Create your Presenz account and tell us what you're preparing for — interview, speech, or high-pressure situation.",
    subDetail: "Account setup → Goal selection → Dashboard access",
  },
  {
    number: "02",
    title: "Choose your training module",
    description:
      "Recruitment for interviews and resume strategy. Development for speech, paraverbal, and body language mastery. Learning for composure and decisions under pressure.",
    subDetail: "Recruitment · Development · Learning",
  },
  {
    number: "03",
    title: "Train with your AI coach",
    description:
      "Practice your interview answers, speeches, or high-pressure scenarios. Your AI coach evaluates what you say alongside your paraverbal delivery and body language — no generic tips.",
    subDetail: "Verbal & paraverbal analysis · Body language cues · Session playback",
  },
  {
    number: "04",
    title: "Review your session report",
    description:
      "After every session, get a clear breakdown of your content, vocal delivery, and nonverbal presence — what landed, what slipped, and how to sharpen it.",
    subDetail: "Paraverbal pacing & tone · Body language & eye contact · Filler words · Readiness score",
  },
  {
    number: "05",
    title: "Walk in ready",
    description:
      "You've trained it. You've fixed it. You've repeated it. Now the real moment feels like a rehearsal. That's Presenz.",
    subDetail: "Readiness score · Progress trend · Confidence backed by data",
  },
];

export default function HowItWorksPage() {
  return (
    <main>
      <Nav />

      <section className="relative pt-40 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)]" />
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-5xl sm:text-6xl font-black text-clean mb-4">
            How Presenz works
          </h1>
          <p className="text-edge text-lg">
            Simple steps. Real results. No fluff.
          </p>
        </div>
      </section>

      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative">
          {/* Vertical connecting line */}
          <div className="absolute left-8 top-0 bottom-0 w-px bg-gradient-to-b from-signal/50 via-signal/20 to-transparent hidden md:block" />

          <div className="flex flex-col gap-12">
            {steps.map((step, i) => (
              <div key={i} className="flex gap-8 items-start">
                {/* Step bubble */}
                <div className="flex-shrink-0 w-16 h-16 rounded-full bg-obsidian border-2 border-signal/40 flex items-center justify-center hidden md:flex">
                  <span className="text-signal font-black text-sm">{step.number}</span>
                </div>

                {/* Content */}
                <div className="flex-1 pb-8 border-b border-edge/10 last:border-0">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="text-signal font-black text-sm md:hidden">{step.number}</span>
                    <h3 className="text-2xl font-bold text-clean">{step.title}</h3>
                  </div>
                  <p className="text-edge text-base leading-relaxed mb-3">{step.description}</p>
                  <p className="text-edge/50 text-xs">{step.subDetail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 text-center">
        <div className="max-w-xl mx-auto px-4">
          <h2 className="text-3xl font-black text-clean mb-4">Ready to start?</h2>
          <p className="text-edge mb-8">
            Your first session is free. No card required. Start training today.
          </p>
          <Link
            href="/sign-up"
            className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-8 py-4 rounded-full transition-all hover:shadow-xl hover:shadow-signal/25"
          >
            Create Free Account <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <Footer />
    </main>
  );
}
