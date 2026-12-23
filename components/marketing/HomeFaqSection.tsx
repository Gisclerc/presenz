"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";

const HOME_FAQS = [
  {
    q: "Is Presenz really free right now?",
    a: "Yes. During our open Free Beta, all three pillars — Recruitment, Development, and Learning — are 100% free with unlimited practice sessions and no credit card required.",
  },
  {
    q: "How are Recruitment, Development, and Learning different?",
    a: "Recruitment simulates full AI mock interviews with tailored questions and resume alignment. Development focuses on vocal delivery, pacing, filler words, and paraverbal presence through targeted voice drills. Learning drops you into high-stakes scenarios like executive pushes, difficult negotiations, and panel Q&As so you stay composed under pressure.",
  },
  {
    q: "Are my audio recordings and camera preview private?",
    a: "Yes. Audio recordings are private, encrypted, and used exclusively to generate your personal feedback — never sold or used to train third-party AI models without your consent. Optional camera previews for posture and eye contact stay local in your browser.",
  },
  {
    q: "Do I need a webcam or special microphone to use Presenz?",
    a: "Any modern desktop or mobile browser with a standard built-in microphone works out of the box. Camera cues are completely optional, so you can train voice-only anytime.",
  },
  {
    q: "Can universities, schools, or teams pilot Presenz?",
    a: "Yes. We support university career centers, high schools, workforce programs, and corporate L&D teams with automatic .edu recognition and institutional pilot licenses starting at $15/seat/year.",
  },
  {
    q: "Can I reset my data or delete my account anytime?",
    a: "Absolutely. Inside Dashboard Settings you can reset your profile and training data with one click, change your password, or permanently delete your account and session history whenever you choose.",
  },
];

export function HomeFaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="relative py-24 border-t border-edge/10">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-3">
            Common Questions
          </p>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-clean mb-4">
            Everything you want to know
          </h2>
          <p className="text-edge text-base sm:text-lg max-w-xl mx-auto">
            Quick answers on Free Beta access, privacy, audio setup, and
            institutional pilots.
          </p>
        </div>

        <div className="space-y-3">
          {HOME_FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `home-faq-panel-${idx}`;
            const buttonId = `home-faq-trigger-${idx}`;
            return (
              <div
                key={item.q}
                className={`rounded-2xl border transition-colors ${
                  isOpen
                    ? "bg-chamber/80 border-signal/35"
                    : "bg-chamber/40 border-edge/10 hover:border-edge/20"
                }`}
              >
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-5 text-left"
                  >
                    <span className="text-clean font-semibold text-base">
                      {item.q}
                    </span>
                    <ChevronDown
                      size={18}
                      aria-hidden="true"
                      className={`text-edge/70 shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-signal" : ""
                      }`}
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="px-5 sm:px-6 pb-5 pt-0 text-edge text-sm leading-relaxed"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-10 text-center">
          <Link
            href="/faq"
            className="group inline-flex items-center gap-2 text-sm font-semibold text-signal hover:text-clean transition-colors"
          >
            View all FAQs
            <ArrowRight
              size={16}
              aria-hidden="true"
              className="group-hover:translate-x-1 transition-transform"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
