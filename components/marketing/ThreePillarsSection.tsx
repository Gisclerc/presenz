"use client";

import Image from "next/image";

const pillars = [
  {
    id: "interview",
    name: "Recruitment",
    appName: "Recruitment",
    appTagline: "LAND",
    description: "AI-coached mock interviews. Answer sharp. Land the offer.",
    colorHex: "#1A6EFF",
  },
  {
    id: "scenario",
    name: "Learning",
    appName: "Learning",
    appTagline: "PERFORM",
    description: "High-pressure simulations. Perform when it counts.",
    colorHex: "#22C55E",
  },
  {
    id: "speaking",
    name: "Development",
    appName: "Development",
    appTagline: "SPEAK",
    description: "Real-time speech coaching. Own every room.",
    colorHex: "#C8C8C8",
  },
];

function PillarCard({ pillar }: { pillar: (typeof pillars)[0] }) {
  return (
    <div
      className="relative flex flex-col rounded-2xl bg-chamber/70 border overflow-hidden transition-all duration-300"
      style={{ borderColor: `${pillar.colorHex}25` }}
    >
      {/* Content */}
      <div className="flex flex-col flex-1 p-7">
        {/* App badge */}
        <span
          className="inline-block self-start text-xs font-black tracking-widest uppercase mb-4 px-2.5 py-1 rounded-md"
          style={{
            color: pillar.colorHex,
            background: `${pillar.colorHex}18`,
            border: `1px solid ${pillar.colorHex}30`,
          }}
        >
          {pillar.appTagline} · {pillar.appName}
        </span>

        {/* Pillar name */}
        <h3 className="text-xl font-black text-clean mb-3 leading-tight">
          {pillar.name}
        </h3>

        {/* Description */}
        <p className="text-edge text-sm leading-relaxed">
          {pillar.description}
        </p>

        {/* Bottom accent line */}
        <div
          className="mt-6 h-0.5 w-8 rounded-full"
          style={{ background: pillar.colorHex, opacity: 0.5 }}
        />
      </div>
    </div>
  );
}

export function ThreePillarsSection() {
  return (
    <section className="py-24 bg-obsidian relative overflow-hidden">
      {/* Subtle top radial glow */}
      <div
        className="absolute top-0 inset-x-0 h-64 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at 50% 0%, rgba(26,110,255,0.1) 0%, transparent 70%)",
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section header */}
        <div className="text-center mb-16">
          {/* Eyebrow */}
          <span className="inline-block text-xs font-black tracking-widest uppercase text-signal mb-4 px-3 py-1 rounded-full border border-signal/20 bg-signal/8">
            What We Train
          </span>
          <h2 className="text-4xl sm:text-5xl font-black text-clean mb-4 leading-tight">
            The 3 Pillars of Presenz
          </h2>
          <p className="text-edge text-lg max-w-lg mx-auto">
            Every skill that matters. One platform.
          </p>
        </div>

        {/* Hero image — unified 3 Pillars visual */}
        <div className="relative w-full flex justify-center mb-12">
          <div
            className="relative rounded-2xl overflow-hidden"
            style={{
              background: "radial-gradient(ellipse at 50% 50%, rgba(26,110,255,0.08) 0%, transparent 70%)",
            }}
          >
            <Image
              src="/images/three-pillars.png"
              alt="The 3 Pillars of Presenz — Recruitment, Learning, Development"
              width={900}
              height={500}
              className="object-contain w-full max-w-3xl mx-auto"
              unoptimized
              priority
            />
          </div>
        </div>

        {/* Pillar label cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {pillars.map((pillar) => (
            <PillarCard key={pillar.id} pillar={pillar} />
          ))}
        </div>

        {/* Connective footnote */}
        <p className="text-center text-edge/40 text-xs mt-12 tracking-wide">
          Recruitment &nbsp;·&nbsp; Learning &nbsp;·&nbsp; Development &nbsp;—&nbsp; Presenz
          Platform
        </p>
      </div>
    </section>
  );
}
