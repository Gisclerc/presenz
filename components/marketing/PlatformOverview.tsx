"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useState } from "react";

const apps = [
  {
    id: "recruitment",
    name: "Recruitment",
    tagline: "LAND",
    description:
      "AI mock interviews, resume intelligence, and paraverbal & body language coaching. Get the offer.",
    href: "/products/recruitment",
    colorHex: "#1A6EFF",
    features: ["Mock interviews & presence cues", "Resume analysis", "Job strategy"],
  },
  {
    id: "development",
    name: "Development",
    tagline: "SPEAK",
    description:
      "Real-time coaching on paraverbal tone, pace, filler words, and body language. Own the room.",
    href: "/products/development",
    colorHex: "#C8C8C8",
    features: ["Paraverbal tone & pacing", "Body language & eye contact", "Filler word detection"],
  },
  {
    id: "learning",
    name: "Learning",
    tagline: "PERFORM",
    description:
      "High-stakes pressure scenarios tracking decisions, composure, and nonverbal cues under fire.",
    href: "/products/learning",
    colorHex: "#22C55E",
    features: ["Scenario simulation", "Composure & body language", "Decision analysis"],
  },
];

function AppCard({ app }: { app: (typeof apps)[0] }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="group relative p-8 rounded-2xl bg-chamber/60 border transition-all duration-300 cursor-pointer overflow-hidden"
      style={{
        borderColor: hovered ? `${app.colorHex}60` : `${app.colorHex}20`,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Subtle corner glow */}
      <div
        className="absolute top-0 right-0 w-32 h-32 transition-opacity duration-500 rounded-bl-full"
        style={{
          opacity: hovered ? 1 : 0,
          background: `radial-gradient(circle at top right, ${app.colorHex}20, transparent)`,
        }}
      />

      {/* Tag */}
      <span
        className="inline-block text-xs font-black tracking-widest uppercase mb-4 px-2 py-0.5 rounded"
        style={{ color: app.colorHex, background: `${app.colorHex}15` }}
      >
        {app.tagline}
      </span>

      <h3 className="text-2xl font-black text-clean mb-3">{app.name}</h3>
      <p className="text-edge text-sm leading-relaxed mb-6">{app.description}</p>

      {/* Features */}
      <ul className="flex flex-col gap-2 mb-8">
        {app.features.map((feat) => (
          <li key={feat} className="flex items-center gap-2 text-xs text-edge/80">
            <span style={{ color: app.colorHex }}>✓</span>
            {feat}
          </li>
        ))}
      </ul>

      <Link
        href={app.href}
        className="inline-flex items-center gap-2 text-sm font-semibold transition-all duration-200"
        style={{ color: app.colorHex }}
      >
        Explore {app.name}
        <ArrowRight
          size={14}
          className="group-hover:translate-x-1 transition-transform"
        />
      </Link>
    </div>
  );
}

export function PlatformOverview() {
  return (
    <section className="py-24 relative overflow-hidden">
      <div className="absolute inset-0 bg-obsidian">
        <div
          className="absolute inset-0 bg-center bg-cover bg-no-repeat"
          style={{ backgroundImage: "url('/images/hero-background.jpg')", opacity: 0.25 }}
        />
        <div className="absolute inset-0 bg-obsidian/80" />
      </div>
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-16">
          <h2 className="text-4xl sm:text-5xl font-black text-clean mb-4">
            One platform. Three weapons.
          </h2>
          <p className="text-edge text-lg max-w-xl mx-auto">
            Recruitment gets you the offer. Development wins the room. Learning keeps you
            sharp under fire.
          </p>
        </div>

        {/* App cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {apps.map((app) => (
            <AppCard key={app.id} app={app} />
          ))}
        </div>

        {/* CTA */}
        <div className="text-center mt-12">
          <Link
            href="/platform"
            className="inline-flex items-center gap-2 border border-edge/30 hover:border-signal/50 text-clean font-medium px-6 py-3 rounded-full transition-all duration-200 hover:bg-chamber/50 text-sm"
          >
            Explore the Full Platform
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </section>
  );
}
