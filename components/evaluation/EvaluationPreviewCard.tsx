"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ShieldCheck,
  Target,
} from "lucide-react";

export type EvaluationModule = "recruitment" | "development" | "learning";

export interface EvaluationPreviewCardProps {
  module: EvaluationModule;
  className?: string;
}

interface ModulePreviewConfig {
  title: string;
  badgeLabel: string;
  pills: readonly string[];
  body: string;
  topBarClass: string;
  badgeClass: string;
  dotClass: string;
  pillClass: string;
  linkClass: string;
}

const MODULE_CONFIG: Record<EvaluationModule, ModulePreviewConfig> = {
  recruitment: {
    title: "Before You Start: Recruitment",
    badgeLabel: "Evaluation Preview · Recruitment",
    pills: ["Structure", "Clarity", "Specificity", "Relevance"],
    body: "You are scored on Structure, Clarity, Specificity, and Relevance—grounded in SHRM and NACE standards plus STAR, Problem-Solving, and Decision frameworks. Recruiters and admissions teams look for concrete evidence over vague summaries, so every note shows what earns a callback. Prompts and feedback adapt to your role, industry, career level or 4-tier academic stage, practice focus, and challenge.",
    topBarClass: "bg-signal",
    badgeClass: "bg-signal/15 border-signal/35 text-signal",
    dotClass: "bg-signal",
    pillClass: "bg-signal/15 border-signal/30 text-clean",
    linkClass: "text-signal hover:text-clean",
  },
  development: {
    title: "Before You Start: Development",
    badgeLabel: "Evaluation Preview · Development",
    pills: ["110–175 WPM", "Two-Tier Fillers", "Clarity", "Structure", "Presence"],
    body: "We measure Pacing (110–175 WPM; ideal 130–160 WPM) and two-tier Filler Rate (strict um/uh/like tics; contextual markers at 3+ uses) mathematically—helping listeners stay engaged and remember your point. Clarity, Structure, and Presence draw on TED, Toastmasters, David JP Phillips, and Vanessa Van Edwards craft. Optional on-device camera coaching tracks Spotlight lens anchoring and Power Zone posture and gestures against your opening 5-second baseline.",
    topBarClass: "bg-gradient-to-r from-edge via-clean to-edge/70",
    badgeClass: "bg-clean/10 border-edge/35 text-clean",
    dotClass: "bg-clean",
    pillClass: "bg-clean/10 border-edge/30 text-clean",
    linkClass: "text-clean hover:text-signal",
  },
  learning: {
    title: "Before You Start: Learning",
    badgeLabel: "Evaluation Preview · Learning",
    pills: ["Composure", "Communication", "Decision Quality", "S–D Debrief"],
    body: "Each turn scores Composure, Communication, and Decision Quality, ending with an S/A/B/C/D debrief you can act on immediately. Inspired by Chris Voss tactical composure—plus Joe Navarro and Paul Ekman FACS clusters with optional on-device camera coaching, never single-cue lie detection—this trains calm, clear judgment under pressure. Opponent difficulty adapts to your role, industry, pressure preference, and training goals.",
    topBarClass: "bg-cleared",
    badgeClass: "bg-cleared/15 border-cleared/35 text-cleared",
    dotClass: "bg-cleared",
    pillClass: "bg-cleared/15 border-cleared/30 text-clean",
    linkClass: "text-cleared hover:text-clean",
  },
};

const METHODOLOGY_PILLARS = [
  {
    icon: Activity,
    title: "Real Speech Math, Zero Guesswork",
    description:
      "We measure your pace (110–175 WPM, targeting 130–160 WPM) and run a fair two-tier filler check—catching strict verbal tics (um, uh, like) while only flagging contextual words at 3+ uses so natural speech is never penalized.",
  },
  {
    icon: BookOpen,
    title: "Proven Playbooks, Not Arbitrary AI Opinions",
    description:
      "Your feedback draws from real-world standards: SHRM & NACE hiring criteria (Recruitment), TED, Toastmasters, David JP Phillips & Vanessa Van Edwards delivery craft (Development), and Chris Voss composure with Joe Navarro & Paul Ekman FACS cluster coaching (Learning).",
  },
  {
    icon: Target,
    title: "Built Around Your Goals",
    description:
      "Each module adjusts prompts, opponent pushback, or coaching focus using your saved role, industry, career or 4-tier academic stage, audience, weaknesses, pressure preference, and goals—showing measurable progress over time.",
  },
] as const;

export function EvaluationPreviewCard({
  module,
  className = "",
}: EvaluationPreviewCardProps) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const config = MODULE_CONFIG[module];

  return (
    <section
      aria-label={config.title}
      className={`relative overflow-hidden rounded-2xl bg-chamber/80 border border-edge/15 shadow-lg shadow-obsidian/30 ${className}`}
    >
      {/* Subtle module-accent top bar */}
      <div className={`h-1 w-full ${config.topBarClass}`} aria-hidden="true" />

      <div className="p-5 sm:p-6">
        {/* Badge + Title */}
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${config.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${config.dotClass}`} aria-hidden="true" />
            {config.badgeLabel}
          </span>
        </div>

        <h2 className="text-clean font-bold text-base sm:text-lg leading-snug">
          {config.title}
        </h2>

        {/* Scannable Metric Pills */}
        <div className="flex flex-wrap gap-1.5 sm:gap-2 mt-3" aria-label="Scored dimensions">
          {config.pills.map((pill) => (
            <span
              key={pill}
              className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-semibold tracking-wide ${config.pillClass}`}
            >
              {pill}
            </span>
          ))}
        </div>

        {/* Exact Option B2 / B3 / B4 Body Copy */}
        <p className="text-edge/90 text-xs sm:text-sm leading-relaxed mt-3.5">
          {config.body}
        </p>

        {/* Accessible Collapsible Disclosure (collapsed by default) */}
        <div className="mt-4 pt-3 border-t border-edge/10">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded((prev) => !prev)}
            className="w-full min-h-[44px] flex items-center justify-between gap-3 py-1.5 text-left text-xs sm:text-sm font-semibold text-clean/90 hover:text-clean transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 rounded-lg"
          >
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={15} className="text-cleared shrink-0" aria-hidden="true" />
              <span>How Presenz benchmarks &amp; protects fairness</span>
            </span>
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`text-edge shrink-0 transition-transform duration-200 ${
                expanded ? "rotate-180 text-clean" : ""
              }`}
            />
          </button>

          {expanded && (
            <div id={panelId} className="mt-3 space-y-3.5">
              {/* Option B1 Pillars */}
              <div className="space-y-2.5">
                {METHODOLOGY_PILLARS.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className="rounded-xl bg-obsidian/55 border border-edge/10 p-3.5 flex items-start gap-3"
                    >
                      <div className="w-7 h-7 rounded-lg bg-signal/15 border border-signal/30 flex items-center justify-center shrink-0 mt-0.5">
                        <Icon size={14} className="text-signal" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-clean text-xs sm:text-sm font-bold leading-snug mb-1">
                          {pillar.title}
                        </h3>
                        <p className="text-edge/80 text-xs leading-relaxed">
                          {pillar.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Option B1 Your Baseline, Your Privacy Trust Box */}
              <div className="rounded-xl bg-obsidian/75 border border-cleared/25 p-3.5 sm:p-4 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-cleared/15 border border-cleared/30 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck size={16} className="text-cleared" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs leading-relaxed text-edge/90">
                    <strong className="text-clean font-bold">
                      Your Baseline, Your Privacy:{" "}
                    </strong>
                    Optional camera coaching runs directly on your device via MediaPipe and
                    compares multi-signal patterns only against your own opening 5
                    seconds—never pseudoscientific single-cue lie detection—honoring
                    neurodiversity and diverse cultural communication styles.
                  </p>
                </div>
              </div>

              {/* Link to Full Methodology Overview */}
              <div className="flex justify-end pt-0.5">
                <Link
                  href="/how-it-works#evaluation-methodology"
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-2 text-xs font-bold transition-colors ${config.linkClass}`}
                >
                  <span>Full methodology overview</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default EvaluationPreviewCard;
