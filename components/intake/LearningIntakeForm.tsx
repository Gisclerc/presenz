"use client";

// ─────────────────────────────────────────────────────────────────────────────
// components/intake/LearningIntakeForm.tsx — Learning Module Intake
// Sprint: Intake Forms — 2026-08-02
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";
import type { LearningFormData } from "@/hooks/useModuleIntake";
import { PRESENZ_INDUSTRIES } from "@/lib/intake-context";

// ─── Data ─────────────────────────────────────────────────────────────────────

const PRESSURE_LEVELS = [
  {
    value: "beginner",
    dot: "🟢",
    label: "Beginner",
    desc: "Learning the moves. Opponent is patient and forgiving.",
  },
  {
    value: "intermediate",
    dot: "🔵",
    label: "Intermediate",
    desc: "You know the basics. Opponent pushes back.",
  },
  {
    value: "advanced",
    dot: "🟡",
    label: "Advanced",
    desc: "High-stakes. Opponent is skeptical and direct.",
  },
  {
    value: "expert",
    dot: "🔴",
    label: "Expert",
    desc: "Maximum pressure. No warm-up. No mercy. Bring data.",
  },
];

const SCENARIO_GOALS = [
  { value: "salary_negotiation",  emoji: "💵", label: "Salary & offer negotiation" },
  { value: "conflict",            emoji: "⚔️",  label: "Conflict resolution (manager, peer, client)" },
  { value: "investor_pitch",      emoji: "📣",  label: "Investor pitch / fundraising" },
  { value: "crisis",              emoji: "🔥",  label: "Crisis communication" },
  { value: "job_interview",       emoji: "🎓",  label: "College / grad school interviews" },
  { value: "difficult_convo",     emoji: "🌍",  label: "Cross-cultural / international business" },
  { value: "leadership_pressure", emoji: "📊",  label: "Presenting to leadership under fire" },
];

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  prefillData?: Record<string, unknown> | null;
  onSubmit: (data: LearningFormData) => Promise<void>;
  onSkip: () => void;
}

export default function LearningIntakeForm({ prefillData, onSubmit, onSkip }: Props) {
  const prefilledIndustry =
    typeof prefillData?.learning_industry === "string"
      ? prefillData.learning_industry.trim()
      : "";
  const prefilledRole =
    typeof prefillData?.learning_role === "string"
      ? prefillData.learning_role.trim()
      : "";
  const prefilledPressure =
    typeof prefillData?.learning_pressure_level === "string"
      ? prefillData.learning_pressure_level.trim()
      : "";
  const syncedFrom =
    prefillData?.synced_from === "recruitment" ? "recruitment" : null;
  const isCustomPrefill =
    prefilledIndustry.length > 0 && !PRESENZ_INDUSTRIES.includes(prefilledIndustry);
  const isEditing = Boolean(
    prefilledIndustry || prefilledRole || prefilledPressure
  );

  const [industry, setIndustry] = useState<string>(
    isCustomPrefill ? "Other" : prefilledIndustry
  );
  const [customIndustry, setCustomIndustry] = useState<string>(
    isCustomPrefill ? prefilledIndustry : ""
  );
  const [role, setRole] = useState<string>(
    (prefillData?.learning_role as string) ?? ""
  );
  const [pressureLevel, setPressureLevel] = useState<string>(
    (prefillData?.learning_pressure_level as string) ?? ""
  );
  const [scenarioGoals, setScenarioGoals] = useState<string[]>(
    (prefillData?.learning_scenario_goals as string[]) ?? []
  );
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const effectiveIndustry = industry === "Other" ? customIndustry.trim() : industry;

  function toggleGoal(val: string) {
    setScenarioGoals((prev) => {
      if (prev.includes(val)) return prev.filter((v) => v !== val);
      if (prev.length >= 3) return prev; // max 3
      return [...prev, val];
    });
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!effectiveIndustry) e.industry = "We need this to tailor your scenario details.";
    if (!pressureLevel) e.pressure = "Pick a pressure level — even if it's a guess.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    setSubmitting(true);
    try {
      await onSubmit({
        learning_industry: effectiveIndustry,
        learning_role: role.trim(),
        learning_pressure_level: pressureLevel,
        learning_scenario_goals: scenarioGoals,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-cleared text-xs font-black uppercase tracking-widest mb-1">
          Step 1 of 1 — Your Training Profile
        </p>
        <h2 className="text-clean font-black text-2xl mb-1 leading-tight">
          Tell us what kind of pressure you&apos;re ready for.
        </h2>
        <p className="text-edge text-sm">
          Your scenario, your rules. We&apos;ll match the AI opponent to your level.
        </p>
      </div>

      {/* Synced from Recruitment banner */}
      {syncedFrom === "recruitment" && (
        <div className="px-4 py-3 rounded-xl bg-cleared/10 border border-cleared/30 flex items-center gap-2.5 text-xs text-clean">
          <Sparkles size={14} className="text-cleared flex-shrink-0" />
          <span>
            Synced from Recruitment — adjust pressure or goals anytime.
          </span>
        </div>
      )}

      {/* Industry */}
      <div>
        <label
          htmlFor="learning-industry"
          className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2"
        >
          What industry are you in?
        </label>
        <div className="relative">
          <select
            id="learning-industry"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="w-full bg-obsidian/60 border border-edge/20 text-clean rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-cleared/60 transition-colors appearance-none cursor-pointer"
          >
            <option value="" disabled className="text-edge/40 bg-chamber">
              e.g. Security &amp; Public Safety, Healthcare, Tech, Finance…
            </option>
            {PRESENZ_INDUSTRIES.map((ind) => (
              <option key={ind} value={ind} className="bg-chamber">
                {ind}
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-edge pointer-events-none"
          />
        </div>
        {industry === "Other" && (
          <input
            type="text"
            aria-label="Custom industry"
            placeholder="Type your industry"
            value={customIndustry}
            onChange={(e) => setCustomIndustry(e.target.value)}
            className="mt-2 w-full bg-obsidian/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-cleared/60 transition-colors"
          />
        )}
        <p className="text-edge/50 text-xs mt-1">
          We&apos;ll tailor scenario details and opponent knowledge to your world.
        </p>
        {errors.industry && (
          <p className="text-flag text-xs mt-1">{errors.industry}</p>
        )}
      </div>

      {/* Role */}
      <div>
        <label
          htmlFor="learning-role"
          className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2"
        >
          What&apos;s your role?
        </label>
        <input
          id="learning-role"
          type="text"
          placeholder="e.g. Security Officer, Team Lead, Sales Director, Nurse, MBA Student"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full bg-obsidian/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-cleared/60 transition-colors"
        />
      </div>

      {/* Pressure level */}
      <div>
        <label className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2">
          How much pressure do you want in the room today?
        </label>
        <div className="space-y-2" role="radiogroup" aria-label="Pressure level">
          {PRESSURE_LEVELS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={pressureLevel === opt.value}
              onClick={() => setPressureLevel(opt.value)}
              className={`w-full px-4 py-3.5 rounded-xl border text-left transition-all duration-150 flex items-center gap-3 ${
                pressureLevel === opt.value
                  ? "bg-cleared/10 border-cleared/40"
                  : "bg-obsidian/40 border-edge/10 hover:border-edge/30"
              }`}
            >
              <span className="text-xl flex-shrink-0">{opt.dot}</span>
              <div>
                <div className={`text-sm font-bold ${pressureLevel === opt.value ? "text-clean" : "text-edge"}`}>
                  {opt.label}
                </div>
                <div className="text-edge/60 text-xs">{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>
        {errors.pressure && (
          <p className="text-flag text-xs mt-1">{errors.pressure}</p>
        )}
      </div>

      {/* Scenario goals */}
      <div>
        <label className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2">
          What are you training for?
        </label>
        <div className="space-y-2" role="group" aria-label="Scenario goals">
          {SCENARIO_GOALS.map((opt) => {
            const checked = scenarioGoals.includes(opt.value);
            const disabled = !checked && scenarioGoals.length >= 3;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={checked}
                onClick={() => toggleGoal(opt.value)}
                disabled={disabled}
                className={`w-full px-4 py-3 rounded-xl border text-left transition-all duration-150 flex items-center gap-3 ${
                  checked
                    ? "bg-cleared/10 border-cleared/40"
                    : disabled
                    ? "bg-obsidian/20 border-edge/5 opacity-40 cursor-not-allowed"
                    : "bg-obsidian/40 border-edge/10 hover:border-edge/30"
                }`}
              >
                <span className="text-lg">{opt.emoji}</span>
                <span className={`text-sm font-medium flex-1 ${checked ? "text-clean" : "text-edge"}`}>
                  {opt.label}
                </span>
                {checked && (
                  <span className="w-5 h-5 rounded-full bg-cleared/30 flex items-center justify-center text-cleared text-xs">✓</span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-edge/50 text-xs mt-1">
          Pick up to 3. This shapes which scenarios get surfaced first.
        </p>
      </div>

      {/* CTAs */}
      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full bg-cleared/20 hover:bg-cleared/30 border border-cleared/40 text-clean font-bold py-3.5 rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {submitting
            ? "Saving…"
            : isEditing
            ? "Save Training Profile"
            : "Enter the Scenario"}{" "}
          <ArrowRight size={16} />
        </button>
        <button
          type="button"
          onClick={onSkip}
          className="w-full text-edge/50 hover:text-edge text-xs py-2 transition-colors"
        >
          {isEditing ? "Cancel" : "Skip for now"}
        </button>
      </div>
    </div>
  );
}
