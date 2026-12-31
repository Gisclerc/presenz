import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { AuthAwareLink } from "@/components/auth/AuthAwareLink";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Development — You know what to say. Now say it like you mean it.",
  description:
    "AI-powered speech coaching. Real-time feedback on delivery, paraverbal communication, body language, and presence. Train until the room is yours.",
};

const metrics = [
  "Filler word detection in real time",
  "Pace, vocal tone, and paraverbal rhythm",
  "Body language, eye contact, and posture cues",
  "Pause detection — strategic vs. hesitant",
  "Confidence and presence scoring per session",
  "Vocabulary diversity score",
  "Session-over-session trend tracking",
  "AI clarity rating after each session",
];

const audiences = [
  { title: "Class Presentations", sub: "High School + College" },
  { title: "Job Interviews", sub: "Development + Recruitment together" },
  { title: "Scholarship Pitches", sub: "High stakes, 5 minutes" },
  { title: "Leadership Roles", sub: "Clubs, events, student orgs" },
];

export default function DevelopmentProductPage() {
  return (
    <main className="relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.25)_0%,transparent_60%)] pointer-events-none" />
      <Nav />

      {/* Hero */}
      <section className="relative pt-40 pb-24 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_0%,rgba(200,200,200,0.1)_0%,transparent_60%)]" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-block text-xs font-black tracking-widest uppercase text-edge bg-edge/10 px-3 py-1 rounded mb-6">
              DEVELOPMENT
            </span>
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-black text-clean mb-6 leading-tight">
              You know what to say.
              <br />
              Now say it like
              <br />
              <span className="text-edge">you mean it.</span>
            </h1>
            <p className="text-edge text-xl mb-10 max-w-xl">
              AI-powered speech coaching. Real-time feedback on paraverbal communication,
              body language, pace, and filler words — until the room is yours.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <AuthAwareLink
                href="/sign-up?module=development"
                signedInHref="/dashboard/development"
                className="group inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold px-8 py-4 rounded-full transition-all hover:shadow-xl hover:shadow-signal/25"
                signedInChildren={
                  <>
                    Open Development
                    <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </>
                }
              >
                Practice Your First Speech Free
                <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
              </AuthAwareLink>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 border border-edge/30 hover:border-signal/50 text-clean font-medium px-8 py-4 rounded-full transition-all hover:bg-chamber/50"
              >
                Compare Plans
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Waveform visual + tagline */}
      <section className="py-16 bg-chamber/20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Simulated waveform */}
          <div className="flex items-center justify-center gap-1 mb-8 h-20">
            {Array.from({ length: 40 }).map((_, i) => {
              const heights = [20, 35, 60, 80, 55, 40, 70, 90, 65, 45, 30, 75, 55, 40, 85, 60, 35, 70, 50, 80, 45, 65, 30, 55, 75, 40, 60, 85, 50, 35, 70, 45, 80, 60, 40, 55, 30, 75, 50, 65];
              return (
                <div
                  key={i}
                  className="w-1.5 rounded-full bg-signal/60"
                  style={{ height: `${heights[i % heights.length]}%` }}
                />
              );
            })}
          </div>
          <p className="text-edge/70 text-sm italic">
            The difference between the first take and the tenth. That&apos;s Development.
          </p>
        </div>
      </section>

      {/* What Development does */}
      <section className="py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-start">
            <div>
              <h2 className="text-4xl font-black text-clean mb-4">
                Your words aren&apos;t the problem.
                <br />
                <span className="text-edge">Your delivery is.</span>
              </h2>
              <p className="text-edge text-base mb-6 leading-relaxed">
                Presenz Development evaluates how you show up — not just what you say. It tracks
                paraverbal cues like vocal tone, pace, and fillers alongside body language like
                eye contact and posture, then tells you exactly what to fix.
              </p>
            </div>
            <div>
              <ul className="flex flex-col gap-3">
                {metrics.map((m) => (
                  <li key={m} className="flex items-center gap-3 text-sm">
                    <span className="text-signal font-bold">✓</span>
                    <span className="text-edge">{m}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Who uses Development */}
      <section className="py-24 bg-chamber/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-4xl font-black text-clean mb-12 text-center">
            Who uses Development
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {audiences.map((aud) => (
              <div key={aud.title} className="p-6 rounded-xl bg-chamber/60 border border-edge/10 text-center">
                <h3 className="text-clean font-bold text-sm mb-1">{aud.title}</h3>
                <p className="text-edge/60 text-xs">{aud.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Development + Recruitment combo */}
      <section className="py-20 text-center">
        <div className="max-w-xl mx-auto px-4">
          <h2 className="text-3xl font-black text-clean mb-4">
            Start speaking free.
          </h2>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <AuthAwareLink
              href="/sign-up?module=development"
              signedInHref="/dashboard/development"
              className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-8 py-4 rounded-full transition-all"
              signedInChildren={
                <>
                  Open Development <ArrowRight size={16} />
                </>
              }
            >
              Start Speaking Free <ArrowRight size={16} />
            </AuthAwareLink>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 border border-edge/30 text-clean font-medium px-8 py-4 rounded-full transition-all hover:border-signal/50"
            >
              Compare Plans
            </Link>
          </div>
          <p className="text-edge/50 text-xs mt-4">
            Ready to put it under pressure?{" "}
            <AuthAwareLink
              href="/products/learning"
              signedInHref="/dashboard/learning"
              className="text-signal hover:underline"
              signedInLabel="Open Learning →"
            >
              Try Learning →
            </AuthAwareLink>
          </p>
        </div>
      </section>

      <Footer />
    </main>
  );
}
