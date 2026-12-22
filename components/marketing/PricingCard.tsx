"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";

interface PricingTier {
  name: string;
  tagline: string;
  badge: string;
  price: string;
  period: string;
  postBetaNote?: string;
  cta: string;
  ctaHref: string;
  featured?: boolean;
  features: Array<{ label: string; included: boolean }>;
}

const tiers: PricingTier[] = [
  {
    name: "Beta Access",
    tagline: "Full platform access",
    badge: "Active Now · Free Beta",
    price: "$0",
    period: "/ during beta",
    postBetaNote: "All modules unlocked · Zero billing",
    cta: "Start Free Beta",
    ctaHref: "/sign-up",
    featured: true,
    features: [
      { label: "Unlimited Recruitment sessions", included: true },
      { label: "Unlimited Development sessions", included: true },
      { label: "Full Learning simulations", included: true },
      { label: "AI Resume & Cover Letter tools", included: true },
      { label: "Salary Research & Negotiation", included: true },
      { label: "Progress tracking & debriefs", included: true },
      { label: "No credit card required", included: true },
    ],
  },
  {
    name: "Ready",
    tagline: "Post-beta preview tier",
    badge: "Planned · Post-Beta",
    price: "$0",
    period: "/ during beta",
    postBetaNote: "Planned: $9.99/mo after beta",
    cta: "Join Free Beta",
    ctaHref: "/sign-up",
    features: [
      { label: "Unlimited Recruitment sessions", included: true },
      { label: "Unlimited Development sessions", included: true },
      { label: "Advanced AI feedback", included: true },
      { label: "Progress tracking & debriefs", included: true },
      { label: "AI Resume & Cover Letter tools", included: true },
      { label: "Learning simulations (Pro post-beta)", included: false },
      { label: "Priority AI coaching", included: false },
    ],
  },
  {
    name: "Pro",
    tagline: "Post-beta full suite",
    badge: "Planned · Post-Beta",
    price: "$0",
    period: "/ during beta",
    postBetaNote: "Planned: $19.99/mo after beta",
    cta: "Join Free Beta",
    ctaHref: "/sign-up",
    features: [
      { label: "Everything in Ready", included: true },
      { label: "Full Learning simulations", included: true },
      { label: "Unlimited high-stakes scenarios", included: true },
      { label: "Priority AI coaching", included: true },
      { label: "Advanced analytics", included: true },
      { label: "Early feature access", included: true },
      { label: "1:1 strategy session / mo", included: true },
    ],
  },
];

export function PricingCard() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-6 max-w-6xl mx-auto pt-3">
      {tiers.map((tier) => (
        <div
          key={tier.name}
          className={`relative rounded-2xl p-7 sm:p-8 flex flex-col transition-all duration-300 ${
            tier.featured
              ? "bg-chamber border-2 border-signal shadow-2xl shadow-signal/15 md:scale-[1.02]"
              : "bg-chamber/40 border border-edge/10 hover:border-edge/25"
          }`}
        >
          {tier.featured ? (
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap bg-signal text-white text-xs font-bold px-4 py-1.5 rounded-full tracking-wide uppercase shadow-md shadow-signal/25">
                <span className="w-1.5 h-1.5 rounded-full bg-cleared" />
                {tier.badge}
              </span>
            </div>
          ) : (
            <div className="mb-4">
              <span className="inline-block whitespace-nowrap bg-edge/10 border border-edge/15 text-edge/80 text-[11px] font-semibold px-3 py-1 rounded-full tracking-wider uppercase">
                {tier.badge}
              </span>
            </div>
          )}

          <div className={tier.featured ? "mb-6 pt-2" : "mb-6"}>
            <h3 className="text-xl font-black text-clean mb-1">{tier.name}</h3>
            <p className="text-edge text-sm">{tier.tagline}</p>
          </div>

          <div className="mb-6">
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-black text-clean">{tier.price}</span>
              <span className="text-edge text-sm">{tier.period}</span>
            </div>
            {tier.postBetaNote && (
              <div className="mt-2">
                <span
                  className={`inline-block text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    tier.featured
                      ? "bg-cleared/15 text-cleared"
                      : "bg-edge/10 text-edge/80"
                  }`}
                >
                  {tier.postBetaNote}
                </span>
              </div>
            )}
          </div>

          <ul className="flex flex-col gap-3 mb-8 flex-grow">
            {tier.features.map((feat) => (
              <li key={feat.label} className="flex items-start gap-3">
                {feat.included ? (
                  <Check size={15} className="text-cleared mt-0.5 flex-shrink-0" />
                ) : (
                  <X size={15} className="text-edge/30 mt-0.5 flex-shrink-0" />
                )}
                <span
                  className={`text-sm ${
                    feat.included ? "text-edge" : "text-edge/40"
                  }`}
                >
                  {feat.label}
                </span>
              </li>
            ))}
          </ul>

          <Link
            href={tier.ctaHref}
            className={`w-full text-center font-semibold py-3.5 rounded-full transition-all duration-200 text-sm ${
              tier.featured
                ? "bg-signal hover:bg-depth text-white hover:shadow-lg hover:shadow-signal/20"
                : "border border-edge/30 hover:border-signal/50 text-clean hover:bg-chamber/50"
            }`}
          >
            {tier.cta}
          </Link>
        </div>
      ))}
    </div>
  );
}
