"use client";

// ─────────────────────────────────────────────────────────────────────────────
// components/intake/DevelopmentIntakeForm.tsx — Development Module Intake
// Sprint: DEC-007 Unified Cross-Module Profile Sync
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { DevelopmentFormData } from "@/hooks/useModuleIntake";
import { EXPERIENCE_LABELS, normalizePressureLevel } from "@/lib/intake-context";

// ─── Data ─────────────────────────────────────────────────────────────────────

const SPEAKING_CONTEXTS = [
  { value: "presentation",   emoji: "🏢", label: "Presentation / Deck walkthrough" },
  { value: "media_interview",emoji: "📺", label: "Media Interview (TV, podcast, press)" },
  { value: "conference",     emoji: "🎤", label: "Conference Talk or Keynote" },
  { value: "pitch",          emoji: "💸", label: "Pitch (investors, clients, leadership)" },
  { value: "everyday",       emoji: "💬", label: "Everyday Communication (meetings, 1:1s)" },
];

const AUDIENCE_TYPES = [
  { value: "executives",    emoji: "👔", label: "Executives / Leadership" },
  { value: "peers",         emoji: "🤝", label: "Peers / Colleagues" },
  { value: "general_public",emoji: "👥", label: "General Public / Broad audiences" },
  { value: "academic",      emoji: "🎓", label: "Academic / Technical experts" },
  { value: "clients",       emoji: "💼", label: "Clients / Customers" },
];

const WEAKNESS_OPTIONS = [
  { value: "fillers",   emoji: "🗣", label: "Filler words (um, uh, like, you know)" },
  { value: "pacing",    emoji: "⏱", label: "Pacing — too fast or too slow" },
  { value: "nerves",    emoji: "😰", label: "Nerves / anxiety" },
  { value: "clarity",   emoji: "💎", label: "Clarity — people don't always follow my logic" },
  { value: "structure", emoji: "📐", label: "Structure — I ramble or lose the thread" },
  { value: "presence",  emoji: "🔇", label: "Weak presence / low energy" },
];

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  prefillData?: Record<string, unknown> | null;
  onSubmit: (data: DevelopmentFormData) => Promise<void>;
  onSkip: () => void;
}

export default function DevelopmentIntakeForm({ prefillData, onSubmit, onSkip }: Props) {
  const sharedRole =
    typeof prefillData?.shared_role === "string" ? prefillData.shared_role.trim() : "";
  const sharedIndustry =
    typeof prefillData?.shared_industry === "string" ? prefillData.shared_industry.trim() : "";
  const sharedExperience =
    typeof prefillData?.shared_experience === "string" ? prefillData.shared_experience.trim() : "";
  const sharedPressure = normalizePressureLevel(
    typeof prefillData?.shared_pressure_level === "string"
      ? prefillData.shared_pressure_level
      : null
  );
  const syncedFrom =
    prefillData?.synced_from === "recruitment" || prefillData?.synced_from === "learning"
      ? (prefillData.synced_from as "recruitment" | "learning")
      : null;

  const sharedLevelLabel =
    (sharedExperience && EXPERIENCE_LABELS[sharedExperience]) ||
    (sharedPressure
      ? sharedPressure.charAt(0).toUpperCase() + sharedPressure.slice(1)
      : "");

  const isEditing = Boolean(prefillData?.intake_completed_at || prefillData?.__completed);

  const [speakingContext, setSpeakingContext] = useState<string>(
    (prefillData?.development_context as string) ?? ""
  );
  const [audience, setAudience] = useState<string>(
    (prefillData?.development_audience as string) ?? ""
  );
  const [weaknesses, setWeaknesses] = useState<string[]>(
    (prefillData?.development_weaknesses as string[]) ?? []
  );
  const [sessionGoal, setSessionGoal] = useState<string>(
    (prefillData?.development_session_goal as string) ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function toggleWeakness(val: string) {
    setWeaknesses((prev) => {
      if (prev.includes(val)) return prev.filter((v) => v !== val);
      if (prev.length >= 2) return prev; // max 2
      return [...prev, val];
    });
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!speakingContext) e.context = "We need this to tailor your session context.";
    if (!audience) e.audience = "Tell us who you're speaking to — it shapes all the feedback.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    setSubmitting(true);
    try {
      await onSubmit({
        development_context: speakingContext,
        development_audience: audience,
        development_weaknesses: weaknesses,
        development_session_goal: sessionGoal.trim(),
      });
    } finally {
      setSubmitting(false);
    }
  }

  const syncedSummaryParts = [sharedRole, sharedIndustry, sharedLevelLabel].filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-edge text-xs font-black uppercase tracking-widest mb-1">
          Step 1 of 1 — Your Speaking Context
        </p>
        <h2 className="text-clean font-black text-2xl mb-1 leading-tight">
          Tell us about the room you&apos;re trying to own.
        </h2>
        <p className="text-edge text-sm">
          Your AI coach adapts to your context. This takes under a minute.
        </p>
      </div>

      {/* Synced cross-module career pill */}
      {syncedSummaryParts.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-edge/10 border border-edge/25 flex items-start gap-2.5 text-xs text-clean">
          <Sparkles size={14} className="text-clean flex-shrink-0 mt-0.5" />
          <div className="min-w-0 leading-relaxed">
            <span className="text-edge/75">
              Synced from your{" "}
              {syncedFrom === "recruitment"
                ? "Recruitment"
                : syncedFrom === "learning"
                ? "Learning"
                : "Presenz"}{" "}
              profile:{" "}
            </span>
            <span className="font-bold text-clean">
              {syncedSummaryParts.join(" · ")}
            </span>
          </div>
        </div>
      )}

      {/* Speaking context */}
      <div>
        <label className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2">
          What kind of speaking are you working on?
        </label>
        <div className="space-y-2" role="radiogroup" aria-label="Speaking context">
          {SPEAKING_CONTEXTS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={speakingContext === opt.value}
              onClick={() => setSpeakingContext(opt.value)}
              className={`w-full px-4 py-3 rounded-xl border text-left transition-all duration-150 flex items-center gap-3 ${
                speakingContext === opt.value
                  ? "bg-edge/10 border-edge/60"
                  : "bg-obsidian/40 border-edge/10 hover:border-edge/30"
              }`}
            >
              <span className="text-xl">{opt.emoji}</span>
              <span className={`text-sm font-medium ${speakingContext === opt.value ? "text-clean" : "text-edge"}`}>
                {opt.label}
              </span>
            </button>
          ))}
        </div>
        {errors.context && (
          <p className="text-flag text-xs mt-1">{errors.context}</p>
        )}
      </div>

      {/* Audience */}
      <div>
        <label className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2">
          Who are you typically speaking to?
        </label>
        <div className="space-y-2" role="radiogroup" aria-label="Audience type">
          {AUDIENCE_TYPES.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={audience === opt.value}
              onClick={() => setAudience(opt.value)}
              className={`w-full px-4 py-3 rounded-xl border text-left transition-all duration-150 flex items-center gap-3 ${
                audience === opt.value
                  ? "bg-edge/10 border-edge/60"
                  : "bg-obsidian/40 border-edge/10 hover:border-edge/30"
              }`}
            >
              <span className="text-xl">{opt.emoji}</span>
              <span className={`text-sm font-medium ${audience === opt.value ? "text-clean" : "text-edge"}`}>
                {opt.label}
              </span>
            </button>
          ))}
        </div>
        {errors.audience && (
          <p className="text-flag text-xs mt-1">{errors.audience}</p>
        )}
      </div>

      {/* Weaknesses */}
      <div>
        <label className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2">
          Where do you lose the room? Be honest — we&apos;ve heard it all.
        </label>
        <div className="space-y-2" role="group" aria-label="Biggest weaknesses">
          {WEAKNESS_OPTIONS.map((opt) => {
            const checked = weaknesses.includes(opt.value);
            const disabled = !checked && weaknesses.length >= 2;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={checked}
                onClick={() => toggleWeakness(opt.value)}
                disabled={disabled}
                className={`w-full px-4 py-3 rounded-xl border text-left transition-all duration-150 flex items-center gap-3 ${
                  checked
                    ? "bg-edge/10 border-edge/60"
                    : disabled
                    ? "bg-obsidian/20 border-edge/5 opacity-40 cursor-not-allowed"
                    : "bg-obsidian/40 border-edge/10 hover:border-edge/30"
                }`}
              >
                <span className="text-xl">{opt.emoji}</span>
                <span className={`text-sm font-medium flex-1 ${checked ? "text-clean" : "text-edge"}`}>
                  {opt.label}
                </span>
                {checked && (
                  <span className="w-5 h-5 rounded-full bg-edge/30 flex items-center justify-center text-clean text-xs">✓</span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-edge/50 text-xs mt-1">Pick up to 2.</p>
      </div>

      {/* Session goal */}
      <div>
        <label
          htmlFor="development-session-goal"
          className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2"
        >
          What does success look like after this session?
        </label>
        <textarea
          id="development-session-goal"
          rows={3}
          maxLength={240}
          placeholder="e.g. I want to get through a 5-minute pitch without filler words. I have a board presentation in 2 weeks."
          value={sessionGoal}
          onChange={(e) => setSessionGoal(e.target.value)}
          className="w-full bg-obsidian/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-edge/60 transition-colors resize-none"
        />
        <div className="flex justify-end mt-1">
          <p className="text-edge/40 text-xs">{sessionGoal.length}/240</p>
        </div>
      </div>

      {/* CTAs */}
      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full bg-edge/20 hover:bg-edge/30 border border-edge/30 text-clean font-bold py-3.5 rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {submitting
            ? "Saving…"
            : isEditing
            ? "Save Speaking Profile"
            : "Start My Session"}{" "}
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
