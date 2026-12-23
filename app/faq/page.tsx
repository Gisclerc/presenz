import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HelpCircle, MessageSquare } from "lucide-react";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { FaqCategoryList, type FaqCategory } from "./FaqCategoryList";

export const metadata: Metadata = {
  title: "FAQ — Frequently Asked Questions",
  description:
    "Answers to common questions about Presenz Free Beta, Recruitment mock interviews, Development voice drills, Learning scenarios, audio/video privacy, and university plans.",
  openGraph: {
    title: "Presenz FAQ — Frequently Asked Questions",
    description:
      "Everything you need to know about Presenz Free Beta, AI coaching, privacy, accounts, and institutional pilots.",
    url: "https://presenz.tech/faq",
  },
};

const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: "pricing",
    eyebrow: "01 · Access & Plans",
    title: "Free Beta & Pricing",
    items: [
      {
        q: "Is Presenz really free during Beta?",
        a: "Yes. Every pillar — Recruitment, Development, and Learning — is 100% free with unlimited sessions during our open Free Beta. No credit card is required and there are no paywalls or session caps.",
      },
      {
        q: "Will I be charged automatically when Beta ends?",
        a: "No. We do not collect payment details during Free Beta, so you will never be billed automatically. Before paid tiers launch, we will notify you in advance so you can decide whether to upgrade.",
      },
      {
        q: "What will pricing look like after Free Beta?",
        a: "Post-beta plans include a free starter experience, our Ready tier ($9.99/month, with 33% savings on annual billing) built for students and job seekers, a Pro tier for intensive training, and institutional plans starting at $15/seat/year.",
      },
      {
        q: "Is there a student discount?",
        a: "Every student gets full platform access for $0 during Free Beta. Accounts with verified .edu email domains are automatically recognized so students qualify for academic benefits and institutional access.",
      },
    ],
  },
  {
    id: "recruitment",
    eyebrow: "02 · Interview Readiness",
    title: "Recruitment",
    items: [
      {
        q: "What happens inside a Recruitment mock interview?",
        a: "You choose your target role, company context, or interview style and complete a spoken interview with an AI interviewer. Presenz transcribes your answers, evaluates structure and clarity, and gives concrete coaching on how to tighten every response.",
      },
      {
        q: "Can I tailor Recruitment interviews to my resume or job description?",
        a: "Yes. You can bring your target role, background, and resume context into Recruitment so the interview questions reflect real behavioral, technical, and role-specific expectations.",
      },
      {
        q: "Does Recruitment work for college admissions and internships too?",
        a: "Yes. High school seniors preparing for college interviews, undergrads interviewing for summer internships, transitioning veterans, and experienced professionals all use Recruitment to sharpen their stories.",
      },
    ],
  },
  {
    id: "development",
    eyebrow: "03 · Voice & Delivery",
    title: "Development (Voice Drills)",
    items: [
      {
        q: "What does Development measure during voice drills?",
        a: "Development analyzes how you sound — not just what you say. It tracks pacing (words per minute), filler words, vocal confidence, clarity, pauses, and presence cues so you can fix delivery habits before a real room.",
      },
      {
        q: "How long does a typical Development drill take?",
        a: "Most drills take 3 to 10 minutes. You can run quick warm-ups before a presentation or stack multiple drills back-to-back to track measurable improvement across sessions.",
      },
    ],
  },
  {
    id: "learning",
    eyebrow: "04 · Pressure Simulations",
    title: "Learning (Scenarios)",
    items: [
      {
        q: "What are Learning scenarios built for?",
        a: "Learning puts you inside realistic high-stakes conversations — tough negotiations, skeptical executive panels, crisis communications, and difficult stakeholder pushback — where staying composed matters as much as knowing the facts.",
      },
      {
        q: "How is Learning scored?",
        a: "Each Learning simulation evaluates your decision-making, clarity under pressure, vocal steadiness, and communication effectiveness, then summarizes specific moments to strengthen on your next run.",
      },
    ],
  },
  {
    id: "privacy",
    eyebrow: "05 · Trust & Safeguards",
    title: "Audio/Video Privacy & Security",
    items: [
      {
        q: "Are my audio recordings private?",
        a: "Yes. Your recordings are private, encrypted in transit and at rest, and used only to generate your coaching feedback. We never sell your personal data or use your recordings to train third-party AI models without your consent.",
      },
      {
        q: "Is my webcam video recorded or uploaded?",
        a: "No. Camera access is completely optional and used locally in your browser to give real-time posture and eye-contact cues. Presenz does not upload or store video files of your face.",
      },
      {
        q: "How long are recordings retained and how can I delete my data?",
        a: "Audio files are retained for a maximum of 90 days unless you delete them earlier. You can reset your profile and session history or permanently delete your entire account at any time inside Dashboard Settings.",
      },
    ],
  },
  {
    id: "accounts",
    eyebrow: "06 · Setup & Support",
    title: "Accounts & Technical Setup",
    items: [
      {
        q: "What browsers and devices does Presenz support?",
        a: "Presenz runs in modern desktop and mobile browsers including Chrome, Edge, Safari, and Firefox. For the best voice capture, use a quiet room and allow microphone access when prompted.",
      },
      {
        q: "What if I forget my password?",
        a: "Click 'Forgot password?' on the Sign In page (or visit /forgot-password), enter your account email, and we will send a secure 1-hour reset link from support@presenz.tech.",
      },
      {
        q: "How do I reach support if something isn't working?",
        a: "Send a message anytime through our Contact page (/contact) or email support@presenz.tech. Our team responds directly.",
      },
    ],
  },
  {
    id: "institutions",
    eyebrow: "07 · Campuses & Organizations",
    title: "Universities & Institutions",
    items: [
      {
        q: "How do institutional licenses and pilots work?",
        a: "Universities, high schools, workforce programs, and corporate L&D teams can launch a pilot cohort with volume pricing starting at $15/seat/year, automatic .edu domain recognition, and guided onboarding.",
      },
      {
        q: "How do we request a campus demo or pilot?",
        a: "Visit our Institutions page (/institutions) and complete the pilot request form with your organization name and estimated seat count. We will follow up directly from support@presenz.tech.",
      },
    ],
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_CATEGORIES.flatMap((category) =>
    category.items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    }))
  ),
};

export default function FaqPage() {
  return (
    <main className="min-h-screen bg-obsidian overflow-x-hidden relative">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.42)_0%,transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.22)_0%,transparent_55%)]" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <Nav />

      {/* Hero */}
      <section className="relative pt-36 sm:pt-40 pb-14">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 bg-chamber/80 border border-signal/25 rounded-full px-4 py-1.5 mb-6 backdrop-blur-sm">
            <HelpCircle className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span className="text-xs font-semibold text-edge tracking-widest uppercase">
              Presenz Help Center
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-clean mb-5 leading-[1.08] tracking-tight">
            Frequently Asked{" "}
            <span className="text-signal">Questions</span>
          </h1>

          <p className="text-edge text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            Clear answers about Free Beta access, Recruitment, Development,
            Learning, audio/video privacy, technical setup, and institutional
            pilots.
          </p>
        </div>
      </section>

      {/* Categories & Accordions */}
      <section className="relative pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <FaqCategoryList categories={FAQ_CATEGORIES} />
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="relative py-20 border-t border-edge/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-chamber/75 border border-edge/15 p-8 sm:p-10 text-center">
            <h2 className="text-2xl sm:text-3xl font-black text-clean mb-3">
              Still have a question?
            </h2>
            <p className="text-edge text-sm sm:text-base max-w-xl mx-auto mb-8">
              Reach out directly to our team or jump into Free Beta and test
              Presenz firsthand.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Link
                href="/sign-up"
                className="group inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 py-3.5 rounded-full bg-signal hover:bg-depth text-white text-sm font-semibold transition-all duration-200 hover:shadow-lg hover:shadow-signal/25"
              >
                Start Free Beta
                <ArrowRight
                  size={16}
                  aria-hidden="true"
                  className="group-hover:translate-x-1 transition-transform"
                />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 py-3.5 rounded-full border border-edge/25 hover:border-signal/60 text-clean text-sm font-semibold transition-colors"
              >
                <MessageSquare size={16} aria-hidden="true" />
                Contact Support
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
