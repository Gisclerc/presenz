import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "About — Perform When It Counts",
  description:
    "Presenz is the human performance readiness platform built by JDV Labs. We believe the gap between potential and performance is trainable.",
  openGraph: {
    title: "About Presenz — Built for the Generation That Has Everything to Prove",
    description:
      "Presenz is the human performance readiness platform built by JDV Labs. Three tools. One mission: help people perform when it counts.",
    url: "https://presenz.tech/about",
  },
};

const values = [
  {
    label: "Execution over theory.",
    body:
      "We don't teach you about interviews. We put you in one. Passive learning doesn't build confidence — pressure-tested practice does.",
  },
  {
    label: "Anyone can be ready.",
    body:
      "Confidence isn't a gift. It's a skill. The first-gen student, the veteran transitioning to civilian life, the HS senior facing their first college interview — they all deserve the same shot as someone who had a coach.",
  },
  {
    label: "The room is the test.",
    body:
      "Every feature we build has one question: does this make the user better in the room? If it doesn't serve that moment, we cut it.",
  },
  {
    label: "Feedback that's honest, not polite.",
    body:
      "We give real-time AI feedback that treats users like adults. Not 'great job' — but 'your filler word count was 18, eye contact dropped at 40 seconds, here's what to fix.'",
  },
];

const team = [
  {
    name: "Gisclerc Morisset",
    title: "CEO & Co-Founder",
    bio:
      "Serial builder and founder of JDV Labs. Gis built Presenz because he's watched too many talented people bomb their most important moments — not because they weren't capable, but because they weren't ready. Presenz is the fix.",
  },
];

const timeline = [
  {
    date: "July 2026",
    event: "Recruitment, Development, and Learning unified under the Presenz platform.",
  },
  {
    date: "Q3 2026",
    event: "EFV cohort debut. First institutional pilots launched.",
  },
  {
    date: "Now",
    event: "Building the generation that walks in ready.",
  },
];

export default function AboutPage() {
  return (
    <main>
      <Nav />

      {/* Hero */}
      <section className="relative pt-40 pb-24 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_80%,rgba(13,59,153,0.25)_0%,transparent_60%)]" />

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 bg-chamber/80 border border-signal/20 rounded-full px-4 py-1.5 mb-8 backdrop-blur-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-signal animate-pulse" />
            <span className="text-xs font-medium text-edge tracking-wide uppercase">
              A JDV Labs Product
            </span>
          </div>

          <h1 className="text-5xl sm:text-6xl md:text-7xl font-black text-clean mb-6 leading-[1.05]">
            Built for the
            <br />
            <span className="text-signal">room that counts.</span>
          </h1>

          <p className="text-edge text-xl max-w-2xl mx-auto leading-relaxed">
            Presenz exists because talent alone doesn&apos;t win rooms. Preparation
            does. We&apos;re building the infrastructure that gives every ambitious
            person the same shot as someone who had all the coaching in the world.
          </p>
        </div>
      </section>

      {/* Mission */}
      <section className="py-24 border-t border-edge/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <div>
              <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-4">
                The Mission
              </p>
              <h2 className="text-4xl sm:text-5xl font-black text-clean mb-6 leading-tight">
                The gap between potential and performance is trainable.
              </h2>
              <p className="text-edge leading-relaxed mb-4">
                We&apos;ve built three best-in-class tools — Recruitment for interview
                readiness, Development for paraverbal and body language mastery, and
                Learning for composure under pressure — and unified them into one
                platform: Presenz.
              </p>
              <p className="text-edge leading-relaxed">
                One subscription. Three weapons. Every high-stakes moment
                covered.
              </p>
            </div>

            <div className="space-y-4">
              {[
                {
                  app: "Recruitment",
                  tag: "GET THE JOB",
                  desc: "AI mock interviews, paraverbal & body language feedback, resume strategy.",
                  color: "text-signal",
                  href: "/products/recruitment",
                },
                {
                  app: "Development",
                  tag: "OWN THE ROOM",
                  desc: "Speech coaching across paraverbal delivery, body language, and presence.",
                  color: "text-clean",
                  href: "/products/development",
                },
                {
                  app: "Learning",
                  tag: "PERFORM UNDER PRESSURE",
                  desc: "High-stakes scenarios testing decisions, vocal tone, and body language.",
                  color: "text-cleared",
                  href: "/products/learning",
                },
              ].map((item) => (
                <Link
                  key={item.app}
                  href={item.href}
                  className="block bg-chamber border border-edge/10 rounded-2xl p-6 hover:border-signal/30 transition-all duration-200 group"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p
                        className={`text-xs font-semibold uppercase tracking-widest mb-1 ${item.color}`}
                      >
                        {item.tag}
                      </p>
                      <p className="text-clean font-bold text-lg">{item.app}</p>
                      <p className="text-edge text-sm mt-1">{item.desc}</p>
                    </div>
                    <ArrowRight
                      size={16}
                      className="text-edge/40 group-hover:text-signal group-hover:translate-x-1 transition-all mt-1 flex-shrink-0"
                    />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Why We Exist */}
      <section className="py-24 bg-chamber/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-4">
              Why We Exist
            </p>
            <h2 className="text-4xl sm:text-5xl font-black text-clean">
              First impressions are trained, not born.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-6">
            {values.map((v) => (
              <div
                key={v.label}
                className="bg-obsidian border border-edge/10 rounded-2xl p-8"
              >
                <p className="text-clean font-bold text-lg mb-3">{v.label}</p>
                <p className="text-edge leading-relaxed text-sm">{v.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Who We Serve */}
      <section className="py-24 border-t border-edge/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-4">
              Who We Serve
            </p>
            <h2 className="text-4xl sm:text-5xl font-black text-clean">
              Everyone who has a moment
              <br />
              they can&apos;t afford to blow.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
            {[
              {
                icon: "🎓",
                title: "College Grads",
                body: "First-job interviews, grad school, and the critical first 90 days.",
              },
              {
                icon: "📚",
                title: "HS Seniors",
                body: "College admissions interviews, scholarship presentations, and leadership moments.",
              },
              {
                icon: "🪖",
                title: "Veterans",
                body: "Transitioning to civilian careers. Translating service into opportunity.",
              },
              {
                icon: "📈",
                title: "Professionals",
                body: "Board presentations, promotions, client pitches, and keynotes.",
              },
            ].map((seg) => (
              <div
                key={seg.title}
                className="bg-chamber border border-edge/10 rounded-2xl p-6 text-center"
              >
                <div className="text-3xl mb-4">{seg.icon}</div>
                <p className="text-clean font-bold mb-2">{seg.title}</p>
                <p className="text-edge text-sm leading-relaxed">{seg.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="py-24 bg-chamber/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-4">
              The Team
            </p>
            <h2 className="text-4xl sm:text-5xl font-black text-clean">
              Built by builders.
            </h2>
          </div>

          <div className="max-w-2xl mx-auto">
            {team.map((member) => (
              <div
                key={member.name}
                className="bg-obsidian border border-edge/10 rounded-2xl p-8"
              >
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full bg-signal/10 border border-signal/20 flex items-center justify-center">
                    <span className="text-signal font-black text-lg">G</span>
                  </div>
                  <div>
                    <p className="text-clean font-bold text-lg">{member.name}</p>
                    <p className="text-signal text-sm font-medium">{member.title}</p>
                  </div>
                </div>
                <p className="text-edge leading-relaxed">{member.bio}</p>
              </div>
            ))}

            <p className="text-edge/60 text-sm text-center mt-6">
              Built with JDV Labs — the studio behind Recruitment, Development, Learning, and
              more. We build, you own.
            </p>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="py-24 border-t border-edge/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-4">
              The Story So Far
            </p>
            <h2 className="text-4xl font-black text-clean">
              Moving fast with intention.
            </h2>
          </div>

          <div className="relative">
            <div className="absolute left-0 top-0 bottom-0 w-px bg-gradient-to-b from-signal via-signal/30 to-transparent ml-[7px]" />
            <div className="space-y-8 pl-8">
              {timeline.map((item) => (
                <div key={item.date} className="relative">
                  <div className="absolute -left-8 top-1 w-3.5 h-3.5 rounded-full bg-signal border-2 border-obsidian" />
                  <p className="text-signal text-xs font-semibold uppercase tracking-widest mb-1">
                    {item.date}
                  </p>
                  <p className="text-clean leading-relaxed">{item.event}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-chamber/30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-4xl sm:text-5xl font-black text-clean mb-4">
            Ready to perform
            <br />
            <span className="text-signal">when it counts?</span>
          </h2>
          <p className="text-edge text-lg mb-10 max-w-xl mx-auto">
            Join the platform built for your most important moments.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/sign-up"
              className="group inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold text-base px-8 py-4 rounded-full transition-all duration-200 hover:shadow-xl hover:shadow-signal/25 w-full sm:w-auto justify-center"
            >
              Start for Free
              <ArrowRight
                size={18}
                className="group-hover:translate-x-1 transition-transform"
              />
            </Link>
            <Link
              href="/platform"
              className="inline-flex items-center gap-2 border border-edge/30 hover:border-signal/50 text-clean font-medium text-base px-8 py-4 rounded-full transition-all duration-200 hover:bg-chamber/50 w-full sm:w-auto justify-center"
            >
              Explore the Platform
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
