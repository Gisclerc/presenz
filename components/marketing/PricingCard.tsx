"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";

interface PricingTier {
  name: string;
  tagline: string;
  price: string;
  annual?: string;
  annualNote?: string;
  cta: string;
  ctaHref: string;
  featured?: boolean;
  features: Array<{ label: string; included: boolean }>;
}

const tiers: PricingTier[] = [
  {
    name: "Free",
    tagline: "Get started",
    price: "$0",
    cta: "Start Free",
    ctaHref: "/sign-up",
    features: [
      { label: "3 Recruitment sessions / month", included: true },
      { label: "3 Development sessions / month", included: true },
      { label: "Basic AI feedback", included: true },
      { label: "Progress tracking", included: false },
      { label: "Resume analysis", included: false },
      { label: "Learning access", included: false },
      { label: "Unlimited sessions", included: false },
    ],
  },
  {
    name: "Ready",
    tagline: "Get serious",
    price: "$9.99",
    annual: "$79.99/yr",
    annualNote: "Save 33%",
    cta: "Get Ready",
    ctaHref: "/sign-up?plan=ready",
    featured: true,
    features: [
      { label: "Unlimited Recruitment sessions", included: true },
      { label: "Unlimited Development sessions", included: true },
      { label: "Advanced AI feedback", included: true },
      { label: "Progress tracking", included: true },
      { label: "Resume analysis", included: true },
      { label: "Learning access", included: false },
      { label: "Priority AI coaching", included: false },
    ],
  },
  {
    name: "Pro",
    tagline: "Get everything",
    price: "$19.99",
    annual: "$159.99/yr",
    annualNote: "Save 33%",
    cta: "Go Pro",
    ctaHref: "/sign-up?plan=pro",
    features: [
      { label: "Everything in Ready", included: true },
      { label: "Full Learning access", included: true },
      { label: "Unlimited scenarios", included: true },
      { label: "Priority AI coaching", included: true },
      { label: "Advanced analytics", included: true },
      { label: "Early feature access", included: true },
      { label: "1:1 strategy session / mo", included: true },
    ],
  },
];

export function PricingCard() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl mx-auto">
      {tiers.map((tier) => (
        <div
          key={tier.name}
          className={`relative rounded-2xl p-8 flex flex-col transition-all duration-300 ${
            tier.featured
              ? "bg-chamber border-2 border-signal shadow-2xl shadow-signal/10 scale-[1.02]"
              : "bg-chamber/40 border border-edge/10 hover:border-edge/30"
          }`}
        >
          {tier.featured && (
            <div className="absolute -top-4 left-1/2 -translate-x-1/2">
              <span className="bg-signal text-white text-xs font-bold px-4 py-1.5 rounded-full tracking-wide uppercase">
                Most Popular
              </span>
            </div>
          )}

          <div className="mb-6">
            <h3 className="text-xl font-black text-clean mb-1">{tier.name}</h3>
            <p className="text-edge text-sm">{tier.tagline}</p>
          </div>

          <div className="mb-6">
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-black text-clean">{tier.price}</span>
              {tier.price !== "$0" && (
                <span className="text-edge text-sm">/mo</span>
              )}
            </div>
            {tier.annual && (
              <div className="mt-1 flex items-center gap-2">
                <span className="text-edge text-xs">{tier.annual}</span>
                <span className="bg-cleared/15 text-cleared text-xs px-2 py-0.5 rounded-full font-medium">
                  {tier.annualNote}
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
