import type { Metadata } from "next";
import Link from "next/link";
import {
  Camera,
  Database,
  KeyRound,
  Lock,
  Mail,
  Mic,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "Security & Privacy Architecture",
  description:
    "How Presenz protects your account, audio recordings, camera preview, and personal data with encrypted transport, encrypted PostgreSQL storage, and full user control.",
  openGraph: {
    title: "Presenz Security & Privacy Architecture",
    description:
      "Transparent overview of Presenz's encryption, private audio handling, local-first camera preview, Better-Auth sessions, and self-service data deletion.",
    url: "https://presenz.tech/security",
  },
};

const SECURITY_PILLARS = [
  {
    icon: Lock,
    title: "Encryption in Transit (HTTPS / TLS)",
    body: "All traffic between your browser and Presenz is protected with modern TLS encryption so credentials, transcripts, and session requests are never exposed in plaintext.",
  },
  {
    icon: Database,
    title: "Encrypted PostgreSQL Storage",
    body: "Account profiles, training history, and scores are stored in managed Neon PostgreSQL databases with encryption at rest and strict scoped access controls.",
  },
  {
    icon: Mic,
    title: "Private Audio Recordings",
    body: "Audio captured during Recruitment, Development, and Learning sessions is private, encrypted, and used exclusively to generate your feedback. We never sell your recordings or use them to train third-party AI models without your consent.",
  },
  {
    icon: Camera,
    title: "Optional Local-First Camera Preview",
    body: "Camera posture and eye-contact feedback is 100% optional and processed locally in your browser. Presenz does not upload or retain video recordings of your webcam.",
  },
  {
    icon: KeyRound,
    title: "Better-Auth Encrypted Sessions & Hashing",
    body: "Authentication runs on Better-Auth with salted password hashing, signed HttpOnly session cookies, and time-limited (1-hour) single-use password reset tokens.",
  },
  {
    icon: Trash2,
    title: "Self-Service Reset & Account Deletion",
    body: "You stay in control of your data. From Dashboard Settings you can reset your profile and session records in one click, update your password, or permanently delete your account at any time.",
  },
];

export default function SecurityPage() {
  return (
    <main className="min-h-screen bg-obsidian overflow-x-hidden relative">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.42)_0%,transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.22)_0%,transparent_55%)]" />

      <Nav />

      {/* Hero */}
      <section className="relative pt-36 sm:pt-40 pb-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 bg-chamber/80 border border-signal/25 rounded-full px-4 py-1.5 mb-6 backdrop-blur-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span className="text-xs font-semibold text-edge tracking-widest uppercase">
              Trust &amp; Data Protection
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-clean mb-5 leading-[1.08] tracking-tight">
            Security &amp;{" "}
            <span className="text-signal">Privacy First</span>
          </h1>

          <p className="text-edge text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            Practice only works when you feel safe trying, stumbling, and
            improving. Here is an honest overview of the technical safeguards we
            implement today to protect your account and training sessions.
          </p>
        </div>
      </section>

      {/* Core Safeguards Grid */}
      <section className="relative pb-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-6">
            {SECURITY_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl bg-chamber/65 border border-edge/10 p-7 hover:border-signal/30 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-signal" aria-hidden="true" />
                  </div>
                  <h2 className="text-clean font-bold text-lg mb-2.5">
                    {pillar.title}
                  </h2>
                  <p className="text-edge text-sm leading-relaxed">
                    {pillar.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Data Governance & Retention Summary */}
      <section className="relative py-16 border-t border-edge/10 bg-chamber/25">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-black text-clean mb-6">
            How your session data is handled
          </h2>
          <div className="space-y-4 text-sm text-edge leading-relaxed">
            <div className="rounded-2xl bg-obsidian/85 border border-edge/10 p-6">
              <h3 className="text-clean font-bold text-base mb-2">
                Minimum data needed for coaching
              </h3>
              <p>
                When you complete a spoken exercise, Presenz processes your
                audio to generate your transcript, paraverbal metrics, and
                coaching breakdown. We retain audio files for a maximum of 90
                days unless you reset your profile or delete your account
                earlier.
              </p>
            </div>
            <div className="rounded-2xl bg-obsidian/85 border border-edge/10 p-6">
              <h3 className="text-clean font-bold text-base mb-2">
                Zero data brokerage
              </h3>
              <p>
                Presenz does not sell student or individual data to advertisers,
                recruiters, or data brokers. Sub-processors (encrypted database
                infrastructure, transactional email via Resend, and AI analysis
                endpoints) are used strictly to run the service you requested.
              </p>
            </div>
            <div className="rounded-2xl bg-obsidian/85 border border-edge/10 p-6">
              <h3 className="text-clean font-bold text-base mb-2">
                Full transparency for campuses &amp; institutions
              </h3>
              <p>
                Planning a university or school pilot and need a data-flow
                walkthrough for your IT or procurement team? Reach out directly
                and we will share clear technical documentation for your review.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security Contact */}
      <section className="relative py-20 border-t border-edge/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-chamber/80 border border-edge/15 p-8 sm:p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-signal/15 border border-signal/30 flex items-center justify-center mx-auto mb-5">
              <Mail className="w-6 h-6 text-signal" aria-hidden="true" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-clean mb-3">
              Report a security concern or ask a privacy question
            </h2>
            <p className="text-edge text-sm sm:text-base max-w-xl mx-auto mb-8 leading-relaxed">
              If you believe you have discovered a vulnerability or have a
              security question about your account or institutional pilot,
              contact us directly at{" "}
              <a
                href="mailto:support@presenz.tech"
                className="text-signal font-semibold hover:underline"
              >
                support@presenz.tech
              </a>{" "}
              or via our pre-tagged security form.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Link
                href="/contact?subject=Security+Inquiry"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 py-3.5 rounded-full bg-signal hover:bg-depth text-white text-sm font-semibold transition-all duration-200 hover:shadow-lg hover:shadow-signal/25"
              >
                Submit a Security Inquiry
              </Link>
              <Link
                href="/privacy"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 py-3.5 rounded-full border border-edge/25 hover:border-signal/60 text-clean text-sm font-semibold transition-colors"
              >
                Read Privacy Policy
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
