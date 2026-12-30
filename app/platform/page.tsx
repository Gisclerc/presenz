import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Platform — Not an app. A readiness system.",
  description:
    "Three tools. One platform. One goal: walk into your most important moments prepared. Recruitment, Development, and Learning — unified under Presenz.",
};

const pillars = [
  {
    label: "GET THE JOB",
    app: "Recruitment",
    description: "Resume, strategy, and mock interviews with paraverbal & body language coaching.",
    href: "/products/recruitment",
    color: "#1A6EFF",
  },
  {
    label: "OWN THE ROOM",
    app: "Development",
    description: "Speech delivery, paraverbal communication, body language, and room presence.",
    href: "/products/development",
    color: "#C8C8C8",
  },
  {
    label: "PERFORM UNDER PRESSURE",
    app: "Learning",
    description: "High-stakes pressure scenarios tracking decisions, vocal tone, and body language.",
    href: "/products/learning",
    color: "#22C55E",
  },
];

const audiences = [
  {
    title: "College Grads (21–27)",
    items: [
      "First job hunt",
      "Graduate school interviews",
      "Networking events",
      "First 90 days at work",
    ],
  },
  {
    title: "High School Seniors (16–18)",
    items: [
      "College interviews",
      "Scholarship applications",
      "First professional presentations",
      "Debate, leadership roles",
    ],
  },
];

export default function PlatformPage() {
  return (
    <main>
      <Nav />

      {/* Hero */}
      <section className="relative pt-40 pb-24 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)]" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-5xl sm:text-6xl md:text-7xl font-black text-clean mb-6">
            Not an app.
            <br />
            <span className="text-signal">A readiness system.</span>
          </h1>
          <p className="text-edge text-xl max-w-2xl mx-auto mb-10">
            Three tools. One platform. One goal: walk into your most important
            moments prepared.
          </p>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold px-8 py-4 rounded-full transition-all duration-200 hover:shadow-xl hover:shadow-signal/25"
          >
            Explore the Platform
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* Pillars */}
      <section className="py-24 bg-chamber/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {pillars.map((p) => (
              <Link
                key={p.app}
                href={p.href}
                className="group p-8 rounded-2xl bg-chamber/60 border border-edge/10 hover:border-opacity-60 transition-all duration-300"
                style={{ borderColor: `${p.color}20` }}

              >
                <span
                  className="text-xs font-black tracking-widest uppercase block mb-3"
                  style={{ color: p.color }}
                >
                  {p.label}
                </span>
                <h3 className="text-2xl font-black text-clean mb-2">{p.app}</h3>
                <p className="text-edge text-sm mb-6">{p.description}</p>
                <span
                  className="inline-flex items-center gap-1 text-sm font-semibold"
                  style={{ color: p.color }}
                >
                  Learn more <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Dashboard preview text */}
      <section className="py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-xs font-semibold text-signal uppercase tracking-widest">Unified Dashboard</span>
          <h2 className="text-4xl font-black text-clean mt-3 mb-4">
            One login. Everything you need.
          </h2>
          <p className="text-edge text-lg mb-6">
            A single Presenz account gives you access to Recruitment, Development, and
            Learning. Your readiness score tracks progress across all three. Your
            AI coach remembers every session.
          </p>
          <div className="mt-8 p-8 rounded-2xl bg-chamber/60 border border-signal/10 text-left">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-2 h-2 rounded-full bg-signal animate-pulse" />
              <span className="text-edge text-sm">Your Presenz Dashboard</span>
            </div>
            <div className="grid grid-cols-3 gap-4">
              {["Recruitment", "Development", "Learning"].map((app, i) => (
                <div key={app} className="p-4 rounded-xl bg-obsidian/80 border border-edge/10">
                  <div className="text-xs font-bold text-edge/60 uppercase tracking-widest mb-1">{app}</div>
                  <div className="text-2xl font-black text-clean">{[72, 65, 58][i]}</div>
                  <div className="text-xs text-edge/50 mt-1">Readiness Score</div>
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 rounded-lg bg-signal/10 border border-signal/20">
              <span className="text-signal text-sm font-semibold">Overall Readiness: 67 / 100</span>
              <span className="text-edge text-xs ml-3">— Keep training. You&apos;re close.</span>
            </div>
          </div>
        </div>
      </section>

      {/* Who it's for */}
      <section className="py-24 bg-chamber/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-black text-clean mb-4">Who it&apos;s for</h2>
            <p className="text-edge">Wherever you&apos;re going next — we get you ready.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {audiences.map((aud) => (
              <div key={aud.title} className="p-8 rounded-2xl bg-chamber/60 border border-edge/10">
                <h3 className="text-xl font-bold text-clean mb-6">{aud.title}</h3>
                <ul className="flex flex-col gap-3">
                  {aud.items.map((item) => (
                    <li key={item} className="flex items-center gap-3 text-edge text-sm">
                      <span className="text-signal">→</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
