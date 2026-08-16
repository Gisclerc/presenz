"use client";

const stats = [
  {
    number: "75%",
    label: "of grads feel unprepared for interviews",
  },
  {
    number: "12s",
    label: "is how long you have to impress an interviewer",
  },
  {
    number: "1 shot",
    label: "This is your chance to be ready.",
  },
];

export function StatsSection() {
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
          {stats.map((stat, i) => (
            <div
              key={i}
              className="text-center p-8 rounded-2xl bg-chamber/40 border border-edge/10 hover:border-signal/20 transition-all duration-300"
            >
              <div className="text-5xl sm:text-6xl font-black text-signal mb-4">
                {stat.number}
              </div>
              <p className="text-edge text-base leading-relaxed">{stat.label}</p>
            </div>
          ))}
        </div>

        <div className="text-center mt-12">
          <p className="text-edge/70 text-sm max-w-lg mx-auto">
            PRESENZ was built because preparation shouldn&apos;t be a privilege.
          </p>
        </div>
      </div>
    </section>
  );
}
