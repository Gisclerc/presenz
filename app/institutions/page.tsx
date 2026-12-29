import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  GraduationCap,
  Info,
  Mic,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import InstitutionInquiryForm from "./InstitutionInquiryForm";

export const metadata: Metadata = {
  title: "For Teams & Institutions",
  description:
    "Deploy Presenz across corporate L&D teams, university career centers, high schools, and workforce programs. Three-pillar AI readiness starting at $15/seat/year.",
  alternates: {
    canonical: "https://presenz.tech/institutions",
  },
  openGraph: {
    title: "Presenz for Teams & Institutions",
    description:
      "Scale interview readiness, paraverbal voice coaching, and high-stakes simulations across your entire team or cohort starting at $15/seat/year.",
    url: "https://presenz.tech/institutions",
  },
};

const AUDIENCES = [
  {
    icon: GraduationCap,
    title: "University Career Centers",
    desc: "Give every undergraduate and grad student unlimited interview and presentation coaching ahead of recruiting season — without bottlenecking counselor hours.",
  },
  {
    icon: Sparkles,
    title: "High Schools & Prep Programs",
    desc: "Prepare seniors for college admissions interviews, scholarship panels, and leadership presentations with constructive, judgment-free practice.",
  },
  {
    icon: Users,
    title: "Workforce & Veteran Programs",
    desc: "Help career switchers, fellows, and transitioning service members translate real-world experience into confident, clear answers.",
  },
  {
    icon: Briefcase,
    title: "Corporate L&D Teams",
    desc: "Sharpen client pitches, executive briefings, and high-pressure stakeholder conversations for rising managers and sales teams.",
  },
];

const PILLARS = [
  {
    badge: "Recruitment",
    color: "text-signal",
    border: "border-signal/25",
    icon: Briefcase,
    title: "Interview Readiness at Scale",
    body: "Role-tailored AI mock interviews with immediate feedback on answer structure, impact framing, and clarity.",
  },
  {
    badge: "Development",
    color: "text-clean",
    border: "border-edge/20",
    icon: Mic,
    title: "Paraverbal & Voice Coaching",
    body: "Targeted speaking drills measuring pacing, filler words, vocal projection, and presence cues.",
  },
  {
    badge: "Learning",
    color: "text-cleared",
    border: "border-cleared/25",
    icon: Zap,
    title: "High-Stakes Scenarios",
    body: "Realistic pressure simulations covering skeptical panels, negotiations, and critical communications.",
  },
];

const HIGHLIGHTS = [
  "Automatic .edu email domain recognition for student cohorts",
  "Institutional pilot pricing starting at $15/seat/year",
  "Browser-based access — zero app installs or complex IT setup",
  "Privacy-first safeguards: recordings are encrypted and never sold",
  "Optional local-first camera preview — no stored student video files",
  "Direct onboarding support from the Presenz team",
];

export default function InstitutionsPage() {
  return (
    <main className="min-h-screen bg-obsidian overflow-x-hidden relative">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.44)_0%,transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_80%_90%,rgba(13,59,153,0.25)_0%,transparent_55%)]" />

      <Nav />

      {/* Hero */}
      <section className="relative pt-36 sm:pt-40 pb-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 bg-chamber/80 border border-signal/25 rounded-full px-4 py-1.5 mb-6 backdrop-blur-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-signal animate-pulse" />
            <span className="text-xs font-semibold text-edge tracking-widest uppercase">
              For Teams &amp; Institutions · Schools · Workforce
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-clean mb-6 leading-[1.06] tracking-tight">
            Scale interview &amp; speaking readiness{" "}
            <span className="text-signal">across every cohort.</span>
          </h1>

          <p className="text-edge text-base sm:text-lg md:text-xl max-w-2xl mx-auto leading-relaxed mb-9">
            Give every student, fellow, and team member on-demand practice
            across Recruitment, Development, and Learning — with privacy-first
            safeguards and institutional pilots starting at $15/seat/year.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <a
              href="#request-pilot"
              className="group inline-flex items-center justify-center gap-2 w-full sm:w-auto px-8 py-4 rounded-full bg-signal hover:bg-depth text-white text-sm sm:text-base font-semibold transition-all duration-200 hover:shadow-xl hover:shadow-signal/25"
            >
              Request a Pilot or Demo
              <ArrowRight
                size={18}
                aria-hidden="true"
                className="group-hover:translate-x-1 transition-transform"
              />
            </a>
            <Link
              href="/security"
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-8 py-4 rounded-full border border-edge/25 hover:border-signal/60 text-clean text-sm sm:text-base font-medium transition-colors"
            >
              <ShieldCheck size={18} aria-hidden="true" />
              Review Data Safeguards
            </Link>
          </div>

          {/* What This Page Is For — Buyer vs. Individual Callout */}
          <div className="mt-10 text-left rounded-2xl bg-chamber/85 border border-signal/30 p-5 sm:p-6 backdrop-blur-sm shadow-xl shadow-black/30">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-edge/10">
              <Info className="w-4 h-4 text-signal shrink-0" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-widest text-signal">
                What This Page Is For
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {/* Organization Buyers */}
              <div className="rounded-xl bg-obsidian/70 border border-edge/10 p-4 sm:p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Building2
                      className="w-4 h-4 text-signal shrink-0"
                      aria-hidden="true"
                    />
                    <h2 className="text-sm sm:text-base font-bold text-clean">
                      For Teams, Schools &amp; Organization Buyers
                    </h2>
                  </div>
                  <p className="text-edge text-sm leading-relaxed">
                    This page is for career centers, universities, workforce
                    programs, and company leaders purchasing group access or
                    setting up a team pilot.
                  </p>
                </div>
              </div>

              {/* Solo Interviewees */}
              <div className="rounded-xl bg-obsidian/85 border border-cleared/30 p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <UserCheck
                      className="w-4 h-4 text-cleared shrink-0"
                      aria-hidden="true"
                    />
                    <h2 className="text-sm sm:text-base font-bold text-clean">
                      Practicing for an interview yourself?
                    </h2>
                  </div>
                  <p className="text-edge text-sm leading-relaxed">
                    You don&apos;t need to submit the inquiry form below —
                    create a free account to launch AI Mock Interviews in
                    Recruitment right away.
                  </p>
                </div>
                <div>
                  <Link
                    href="/sign-up"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-full bg-signal hover:bg-depth text-white text-sm font-semibold transition-all duration-200 hover:shadow-lg hover:shadow-signal/25"
                  >
                    Start Individual Practice Free →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Who It's Built For */}
      <section className="relative py-16 border-t border-edge/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-3">
              Built for Organizations
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-clean">
              One platform for every career &amp; training program
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {AUDIENCES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-chamber/65 border border-edge/10 p-6 hover:border-signal/30 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-signal" aria-hidden="true" />
                  </div>
                  <h3 className="text-clean font-bold text-base mb-2">
                    {item.title}
                  </h3>
                  <p className="text-edge text-sm leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Pillar Readiness */}
      <section className="relative py-16 bg-chamber/25 border-t border-edge/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-3">
              Three-Pillar System
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-clean mb-3">
              More than mock interviews
            </h2>
            <p className="text-edge text-base max-w-2xl mx-auto">
              Every seat includes full access to all three training pillars so
              learners build content, vocal delivery, and poise together.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.badge}
                  className={`rounded-2xl bg-obsidian/90 border ${pillar.border} p-7`}
                >
                  <div className="flex items-center justify-between mb-5">
                    <span
                      className={`text-xs font-bold uppercase tracking-widest ${pillar.color}`}
                    >
                      {pillar.badge}
                    </span>
                    <Icon className={`w-5 h-5 ${pillar.color}`} aria-hidden="true" />
                  </div>
                  <h3 className="text-clean font-bold text-xl mb-2.5">
                    {pillar.title}
                  </h3>
                  <p className="text-edge text-sm leading-relaxed">
                    {pillar.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pilot Program Highlights + Pricing Snapshot */}
      <section className="relative py-20 border-t border-edge/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-5 gap-8 items-start">
            <div className="lg:col-span-2 rounded-2xl bg-chamber/75 border border-signal/30 p-7">
              <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-2">
                Institutional Pricing
              </p>
              <div className="flex items-baseline gap-1.5 mb-2">
                <span className="text-4xl font-black text-clean">$15</span>
                <span className="text-edge text-sm">/ seat / year</span>
              </div>
              <p className="text-edge text-sm leading-relaxed mb-6">
                Starting volume rate for universities, high schools, and
                workforce cohorts. Custom pilot terms available for semester or
                annual rollouts.
              </p>
              <div className="p-4 rounded-xl bg-obsidian/80 border border-edge/10 text-xs text-edge space-y-1.5">
                <p className="text-clean font-semibold">
                  Fast Campus Onboarding
                </p>
                <p>
                  Students sign in with their <span className="font-mono text-signal">.edu</span>{" "}
                  or organization email in any modern browser — no desktop
                  software or hardware needed.
                </p>
              </div>
            </div>

            <div className="lg:col-span-3 rounded-2xl bg-chamber/45 border border-edge/10 p-7">
              <h2 className="text-2xl font-black text-clean mb-5">
                What&apos;s included in every institutional pilot
              </h2>
              <ul className="space-y-3.5">
                {HIGHLIGHTS.map((point) => (
                  <li key={point} className="flex items-start gap-3">
                    <CheckCircle2
                      className="w-5 h-5 text-cleared shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="text-edge text-sm leading-relaxed">
                      {point}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Pilot Request Form */}
      <section
        id="request-pilot"
        className="relative py-20 border-t border-edge/10 scroll-mt-24"
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-3">
              Start a Conversation
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-clean mb-3">
              Bring Presenz to your campus or team
            </h2>
            <p className="text-edge text-base max-w-xl mx-auto">
              Tell us about your cohort size and timeline. Our team will set up
              a tailored walkthrough and pilot plan.
            </p>
          </div>

          <InstitutionInquiryForm />
        </div>
      </section>

      <Footer />
    </main>
  );
}
