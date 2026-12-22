const steps = [
  {
    number: "01",
    title: "Choose your moment",
    description:
      "Interview tomorrow? Speech next week? Pressure test coming? Tell Presenz what you're preparing for.",
    detail: "Recruitment · Development · Learning — you pick the arena.",
  },
  {
    number: "02",
    title: "Train with AI",
    description:
      "Practice out loud on mic or camera. Get real feedback on your words, paraverbal delivery, and body language.",
    detail: "Verbal · Paraverbal · Body language feedback.",
  },
  {
    number: "03",
    title: "Walk in ready",
    description:
      "Your AI coach tracked every gap. You know exactly where you improved. Now go perform.",
    detail: "Readiness score · Progress history · Zero surprises.",
  },
];

export function HowItWorksSection() {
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
        <div className="text-center mb-16">
          <h2 className="text-4xl sm:text-5xl font-black text-clean mb-4">
            The process
          </h2>
          <p className="text-edge text-lg">Simple steps. Real results.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          {/* Connecting line on desktop */}
          <div className="hidden md:block absolute top-10 left-1/4 right-1/4 h-px bg-gradient-to-r from-transparent via-signal/30 to-transparent" />

          {steps.map((step, i) => (
            <div key={i} className="relative text-center p-8">
              {/* Step number */}
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-obsidian border border-signal/30 mb-6">
                <span className="text-signal font-black text-lg">{step.number}</span>
              </div>

              <h3 className="text-xl font-bold text-clean mb-3">{step.title}</h3>
              <p className="text-edge text-sm leading-relaxed mb-4">
                {step.description}
              </p>
              <p className="text-edge/50 text-xs italic">{step.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
