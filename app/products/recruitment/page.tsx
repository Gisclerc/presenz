import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { AuthAwareLink } from "@/components/auth/AuthAwareLink";
import { ArrowRight, Target, FileText, DollarSign } from "lucide-react";

export const metadata: Metadata = {
  title: {
    absolute: "Recruitment — The interview is in 48 hours. | Presenz",
  },
  description:
    "AI-coached mock interviews with paraverbal delivery and body language feedback. Resume intelligence, cover letters, and salary research. Powered by Presenz.",
};

const features = [
  {
    icon: Target,
    title: "Mock Interviews",
    description:
      "AI plays the interviewer and scores your answers, paraverbal tone, and body language after every rep.",
    color: "#1A6EFF",
  },
  {
    icon: FileText,
    title: "Resume Intelligence",
    description:
      "Upload yours. Get a gap analysis in 60 seconds. Know exactly what's holding you back.",
    color: "#1A6EFF",
  },
  {
    icon: DollarSign,
    title: "Cover Letters & Salary Research",
    description:
      "Generate tailored cover letters and benchmark market compensation so you negotiate every offer with data.",
    color: "#1A6EFF",
  },
];

const problems = [
  { problem: 'You freeze on “tell me about yourself.”', solution: "We run it 10 times until it's yours." },
  { problem: "Your resume gets ignored.", solution: "We tell you exactly why." },
  { problem: "You don't know what to ask for in compensation.", solution: "Know your market rate and negotiate with confidence." },
  { problem: "You blanked. It was the dream job.", solution: "Not again." },
];

export default function RecruitmentProductPage() {
  return (
    <main className="relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.25)_0%,transparent_60%)] pointer-events-none" />
      <Nav />

      {/* Hero */}
      <section className="relative pt-40 pb-24 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_0%,rgba(26,110,255,0.3)_0%,transparent_60%)]" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-block text-xs font-black tracking-widest uppercase text-signal bg-signal/10 px-3 py-1 rounded mb-6">
              RECRUITMENT
            </span>
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-black text-clean mb-6 leading-tight">
              The interview is
              <br />
              in 48 hours.
              <br />
              <span className="text-signal">Recruitment.</span>
            </h1>
            <p className="text-edge text-xl mb-10 max-w-xl">
              AI-coached mock interviews that sharpen your answers, paraverbal delivery,
              and body language — plus resume intelligence, cover letters, and salary research.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <AuthAwareLink
                href="/sign-up?module=recruitment"
                signedInHref="/dashboard/recruitment"
                className="group inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold px-8 py-4 rounded-full transition-all hover:shadow-xl hover:shadow-signal/25"
                signedInChildren={
                  <>
                    Open Recruitment
                    <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </>
                }
              >
                Start Recruitment Free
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

      {/* Features */}
      <section className="py-24 bg-chamber/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="p-8 rounded-2xl bg-chamber/60 border border-signal/10">
                  <div className="w-12 h-12 rounded-xl bg-signal/10 flex items-center justify-center mb-4">
                    <Icon size={22} className="text-signal" />
                  </div>
                  <h3 className="text-xl font-bold text-clean mb-2">{feat.title}</h3>
                  <p className="text-edge text-sm leading-relaxed">{feat.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Problem / Solution */}
      <section className="py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-4xl font-black text-clean mb-4 text-center">
            Everyone tells you to &apos;be yourself.&apos;
            <br />
            Nobody tells you what to practice.
          </h2>
          <p className="text-edge text-center mb-12">We fixed that.</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {problems.map((p) => (
              <div key={p.problem} className="p-6 rounded-xl bg-chamber/40 border border-edge/10">
                <p className="text-edge/70 text-sm mb-2 line-through">{p.problem}</p>
                <p className="text-clean text-base font-medium flex items-start gap-2">
                  <span className="text-signal mt-1">→</span>
                  {p.solution}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Process */}
      <section className="py-24 bg-chamber/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-4xl font-black text-clean mb-4">Recruitment in action</h2>
          <p className="text-edge mb-12">20 minutes a day. Sharper every session.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { step: "1", title: "Pick your role", desc: "Tell Recruitment the job, company, and industry. It customizes everything." },
              { step: "2", title: "Practice your answers", desc: "AI plays interviewer — scoring what you say alongside your paraverbal delivery and body language." },
              { step: "3", title: "Review and repeat", desc: "Full feedback after each answer. Fix it. Say it again. Walk in ready." },
            ].map((s) => (
              <div key={s.step} className="p-6 rounded-xl bg-chamber/60 border border-signal/10">
                <div className="text-signal font-black text-2xl mb-3">{s.step}</div>
                <h3 className="text-clean font-bold mb-2">{s.title}</h3>
                <p className="text-edge text-sm">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 text-center">
        <div className="max-w-xl mx-auto px-4">
          <h2 className="text-3xl font-black text-clean mb-4">
            Your next interview starts here.
          </h2>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <AuthAwareLink
              href="/sign-up?module=recruitment"
              signedInHref="/dashboard/recruitment"
              className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-8 py-4 rounded-full transition-all"
              signedInChildren={
                <>
                  Open Recruitment <ArrowRight size={16} />
                </>
              }
            >
              Get Recruitment Free <ArrowRight size={16} />
            </AuthAwareLink>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 border border-edge/30 text-clean font-medium px-8 py-4 rounded-full transition-all hover:border-signal/50"
            >
              See Pricing
            </Link>
          </div>
          <p className="text-edge/50 text-xs mt-4">
            Getting the interview isn&apos;t enough. Train your delivery with{" "}
            <AuthAwareLink
              href="/products/development"
              signedInHref="/dashboard/development"
              className="text-signal hover:underline"
              signedInLabel="Open Development →"
            >
              Development →
            </AuthAwareLink>
          </p>
        </div>
      </section>

      <Footer />
    </main>
  );
}
