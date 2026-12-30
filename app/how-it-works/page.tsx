import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import {
  Activity,
  ArrowRight,
  BookOpen,
  ShieldCheck,
  Target,
} from "lucide-react";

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

const evaluationPillars = [
  {
    icon: Activity,
    title: "Real Speech Math, Zero Guesswork",
    description:
      "We measure your pace (110–175 WPM, targeting 130–160 WPM) and run a fair two-tier filler check—catching strict verbal tics (um, uh, like) while only flagging contextual words at 3+ uses so natural speech is never penalized.",
  },
  {
    icon: BookOpen,
    title: "Proven Playbooks, Not Arbitrary AI Opinions",
    description:
      "Your feedback draws from real-world standards: SHRM & NACE hiring criteria (Recruitment), TED, Toastmasters, David JP Phillips & Vanessa Van Edwards delivery craft (Development), and Chris Voss composure with Joe Navarro & Paul Ekman FACS cluster coaching (Learning).",
  },
  {
    icon: Target,
    title: "Built Around Your Goals",
    description:
      "Each module adjusts prompts, opponent pushback, or coaching focus using your saved role, industry, career or 4-tier academic stage, audience, weaknesses, pressure preference, and goals—showing measurable progress over time.",
  },
];

const moduleBreakdowns = [
  {
    name: "Recruitment",
    title: "Before You Start: Recruitment",
    pills: ["Structure", "Clarity", "Specificity", "Relevance"],
    body: "You are scored on Structure, Clarity, Specificity, and Relevance—grounded in SHRM and NACE standards plus STAR, Problem-Solving, and Decision frameworks. Recruiters and admissions teams look for concrete evidence over vague summaries, so every note shows what earns a callback. Prompts and feedback adapt to your role, industry, career level or 4-tier academic stage, practice focus, and challenge.",
    topBarClass: "bg-signal",
    badgeClass: "bg-signal/15 border-signal/35 text-signal",
    pillClass: "bg-signal/15 border-signal/30 text-clean",
  },
  {
    name: "Development",
    title: "Before You Start: Development",
    pills: ["110–175 WPM", "Two-Tier Fillers", "Clarity", "Structure", "Presence"],
    body: "We measure Pacing (110–175 WPM; ideal 130–160 WPM) and two-tier Filler Rate (strict um/uh/like tics; contextual markers at 3+ uses) mathematically—helping listeners stay engaged and remember your point. Clarity, Structure, and Presence draw on TED, Toastmasters, David JP Phillips, and Vanessa Van Edwards craft. Optional on-device camera coaching tracks Spotlight lens anchoring and Power Zone posture and gestures against your opening 5-second baseline.",
    topBarClass: "bg-gradient-to-r from-edge via-clean to-edge/70",
    badgeClass: "bg-clean/10 border-edge/35 text-clean",
    pillClass: "bg-clean/10 border-edge/30 text-clean",
  },
  {
    name: "Learning",
    title: "Before You Start: Learning",
    pills: ["Composure", "Communication", "Decision Quality", "S–D Debrief"],
    body: "Each turn scores Composure, Communication, and Decision Quality, ending with an S/A/B/C/D debrief you can act on immediately. Inspired by Chris Voss tactical composure—plus Joe Navarro and Paul Ekman FACS clusters with optional on-device camera coaching, never single-cue lie detection—this trains calm, clear judgment under pressure. Opponent difficulty adapts to your role, industry, pressure preference, and training goals.",
    topBarClass: "bg-cleared",
    badgeClass: "bg-cleared/15 border-cleared/35 text-cleared",
    pillClass: "bg-cleared/15 border-cleared/30 text-clean",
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

      {/* Evaluation Methodology Transparency Section */}
      <section
        id="evaluation-methodology"
        className="py-20 border-t border-edge/10 scroll-mt-24"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto mb-14">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-signal/10 border border-signal/30 text-signal text-[11px] font-black uppercase tracking-widest mb-4">
              TRANSPARENT BENCHMARKS · NO BLACK-BOX SCORES
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-clean tracking-tight leading-tight">
              Know Exactly What We Measure—Before You Press Record.
            </h2>
          </div>

          {/* 3-Column Option B1 Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-12">
            {evaluationPillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl bg-chamber/80 border border-edge/15 p-6 flex flex-col"
                >
                  <div className="w-10 h-10 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center mb-4">
                    <Icon size={18} className="text-signal" aria-hidden="true" />
                  </div>
                  <h3 className="text-clean font-bold text-base sm:text-lg leading-snug mb-2.5">
                    {pillar.title}
                  </h3>
                  <p className="text-edge/85 text-sm leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Compact 3-Module Breakdown (Option B2 / B3 / B4) */}
          <div className="mb-12">
            <h3 className="text-edge text-xs font-black uppercase tracking-widest mb-4">
              How Each Training Module Evaluates You
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {moduleBreakdowns.map((mod) => (
                <div
                  key={mod.name}
                  className="relative overflow-hidden rounded-2xl bg-chamber/80 border border-edge/15 flex flex-col"
                >
                  <div className={`h-1 w-full ${mod.topBarClass}`} aria-hidden="true" />
                  <div className="p-5 sm:p-6 flex flex-col flex-1">
                    <span
                      className={`inline-flex self-start items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider mb-2.5 ${mod.badgeClass}`}
                    >
                      {mod.name}
                    </span>
                    <h4 className="text-clean font-bold text-base leading-snug mb-3">
                      {mod.title}
                    </h4>
                    <div className="flex flex-wrap gap-1.5 mb-3.5">
                      {mod.pills.map((pill) => (
                        <span
                          key={pill}
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${mod.pillClass}`}
                        >
                          {pill}
                        </span>
                      ))}
                    </div>
                    <p className="text-edge/85 text-xs sm:text-sm leading-relaxed flex-1">
                      {mod.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Prominent Your Baseline, Your Privacy Callout */}
          <div className="rounded-2xl bg-chamber/90 border border-cleared/30 p-6 sm:p-8 shadow-lg shadow-obsidian/40">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4 max-w-3xl">
                <div className="w-11 h-11 rounded-xl bg-cleared/15 border border-cleared/35 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck size={22} className="text-cleared" aria-hidden="true" />
                </div>
                <div>
                  <span className="inline-block text-cleared text-[11px] font-black uppercase tracking-widest mb-1.5">
                    Open-Science Fairness · On-Device MediaPipe
                  </span>
                  <h3 className="text-clean font-black text-xl mb-2">
                    Your Baseline, Your Privacy
                  </h3>
                  <p className="text-edge/90 text-sm leading-relaxed">
                    Optional camera coaching runs directly on your device via MediaPipe and
                    compares multi-signal patterns only against your own opening 5
                    seconds—never pseudoscientific single-cue lie detection—honoring
                    neurodiversity and diverse cultural communication styles.
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                <Link
                  href="/security"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 rounded-full bg-obsidian border border-cleared/35 hover:border-cleared text-clean text-xs sm:text-sm font-bold transition-all"
                >
                  Security &amp; Privacy Details
                  <ArrowRight size={14} className="text-cleared" aria-hidden="true" />
                </Link>
              </div>
            </div>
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
