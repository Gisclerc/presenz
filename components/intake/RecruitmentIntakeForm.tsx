"use client";

// ─────────────────────────────────────────────────────────────────────────────
// components/intake/RecruitmentIntakeForm.tsx — Recruitment Module Intake
// Sprint: DEC-007 Unified Cross-Module Profile Sync
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";
import type { RecruitmentFormData } from "@/hooks/useModuleIntake";
import { PRESENZ_INDUSTRIES } from "@/lib/intake-context";

// ─── Data ─────────────────────────────────────────────────────────────────────

const EXPERIENCE_OPTIONS = [
  { value: "student",  emoji: "🎓", label: "Student / Intern",      sub: "0 years" },
  { value: "early",    emoji: "🌱", label: "Early Career",           sub: "1–2 years" },
  { value: "building", emoji: "📈", label: "Building Momentum",      sub: "3–5 years" },
  { value: "seasoned", emoji: "💼", label: "Seasoned Professional",  sub: "6–10 years" },
  { value: "senior",   emoji: "🎯", label: "Senior / Lead",          sub: "10+ years" },
];

const PRACTICE_OPTIONS = [
  { value: "resume",         label: "Resume Review" },
  { value: "mock_interview", label: "Mock Interview" },
  { value: "salary",         label: "Salary Negotiation" },
  { value: "cover_letter",   label: "Cover Letter" },
];

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  prefillData?: Record<string, unknown> | null;
  onSubmit: (data: RecruitmentFormData) => Promise<void>;
  onSkip: () => void;
}

export default function RecruitmentIntakeForm({ prefillData, onSubmit, onSkip }: Props) {
  const prefilledIndustry =
    typeof prefillData?.recruitment_industry === "string"
      ? prefillData.recruitment_industry.trim()
      : "";
  const isCustomPrefill =
    prefilledIndustry.length > 0 && !PRESENZ_INDUSTRIES.includes(prefilledIndustry);
  const syncedFrom =
    prefillData?.synced_from === "learning" || prefillData?.synced_from === "recruitment"
      ? (prefillData.synced_from as string)
      : null;
  const isEditing = Boolean(prefillData?.intake_completed_at || prefillData?.__completed);

  const [industry, setIndustry] = useState<string>(
    isCustomPrefill ? "Other" : prefilledIndustry
  );
  const [customIndustry, setCustomIndustry] = useState<string>(
    isCustomPrefill ? prefilledIndustry : ""
  );
  const [targetRole, setTargetRole] = useState<string>(
    (prefillData?.recruitment_target_role as string) ?? ""
  );
  const [experience, setExperience] = useState<string>(
    (prefillData?.recruitment_experience as string) ?? ""
  );
  const [practiceAreas, setPracticeAreas] = useState<string[]>(
    (prefillData?.recruitment_practice_areas as string[]) ?? []
  );
  const [challenge, setChallenge] = useState<string>(
    (prefillData?.recruitment_challenge as string) ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const effectiveIndustry = industry === "Other" ? customIndustry.trim() : industry;

  function togglePractice(val: string) {
    setPracticeAreas((prev) =>
      prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]
    );
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!effectiveIndustry) e.industry = "Give us an industry — even if it's a guess.";
    if (!targetRole.trim()) e.targetRole = "Give us a target role — even if it's a guess.";
    if (!experience) e.experience = "We need this to match your practice to your level.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    setSubmitting(true);
    try {
      await onSubmit({
        recruitment_industry: effectiveIndustry,
        recruitment_target_role: targetRole.trim(),
        recruitment_experience: experience,
        recruitment_practice_areas: practiceAreas,
        recruitment_challenge: challenge.trim(),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-signal text-xs font-black uppercase tracking-widest mb-1">
          Step 1 of 1 — Your Job Search Context
        </p>
        <h2 className="text-clean font-black text-2xl mb-1 leading-tight">
          Let&apos;s set you up for the job you actually want.
        </h2>
        <p className="text-edge text-sm">
          A few quick answers and your AI coach knows exactly where to push.
        </p>
      </div>

      {/* Cross-module sync banner */}
      {syncedFrom && (
        <div className="px-4 py-3 rounded-xl bg-signal/10 border border-signal/30 flex items-center gap-2.5 text-xs text-clean">
          <Sparkles size={14} className="text-signal flex-shrink-0" />
          <span>
            Synced from your {syncedFrom === "learning" ? "Learning" : "Presenz"} profile — review or add your interview focus.
          </span>
        </div>
      )}

      {/* Industry */}
      <div>
        <label
          htmlFor="recruitment-industry"
          className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2"
        >
          What industry are you in — or targeting?
        </label>
        <div className="relative">
          <select
            id="recruitment-industry"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="w-full bg-obsidian/60 border border-edge/20 text-clean rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors appearance-none cursor-pointer"
          >
            <option value="" disabled className="text-edge/40 bg-chamber">
              e.g. Technology, Security &amp; Public Safety, Healthcare, Finance…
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
            className="mt-2 w-full bg-obsidian/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
          />
        )}
        {errors.industry && (
          <p className="text-flag text-xs mt-1">{errors.industry}</p>
        )}
      </div>

      {/* Target role */}
      <div>
        <label
          htmlFor="recruitment-target-role"
          className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2"
        >
          What role are you going for?
        </label>
        <input
          id="recruitment-target-role"
          type="text"
          placeholder="e.g. Senior Product Manager, Software Engineer, Security Officer"
          value={targetRole}
          onChange={(e) => setTargetRole(e.target.value)}
          className="w-full bg-obsidian/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
        />
        <p className="text-edge/50 text-xs mt-1">
          Be specific — the more precise, the better your practice questions.
        </p>
        {errors.targetRole && (
          <p className="text-flag text-xs mt-1">{errors.targetRole}</p>
        )}
      </div>

      {/* Experience level */}
      <div>
        <label className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2">
          Where are you in your career?
        </label>
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          role="radiogroup"
          aria-label="Experience level"
        >
          {EXPERIENCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={experience === opt.value}
              onClick={() => setExperience(opt.value)}
              className={`px-3 py-3 rounded-xl border text-left transition-all duration-150 flex items-center gap-3 ${
                experience === opt.value
                  ? "bg-signal/10 border-signal"
                  : "bg-obsidian/40 border-edge/10 hover:border-edge/30"
              }`}
            >
              <span className="text-xl">{opt.emoji}</span>
              <div>
                <div className={`text-xs font-bold ${experience === opt.value ? "text-clean" : "text-edge"}`}>
                  {opt.label}
                </div>
                <div className="text-edge/50 text-xs">{opt.sub}</div>
              </div>
            </button>
          ))}
        </div>
        {errors.experience && (
          <p className="text-flag text-xs mt-1">{errors.experience}</p>
        )}
      </div>

      {/* Practice areas */}
      <div>
        <label className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2">
          What are you working on today?
        </label>
        <div className="grid grid-cols-2 gap-2">
          {PRACTICE_OPTIONS.map((opt) => {
            const checked = practiceAreas.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={checked}
                onClick={() => togglePractice(opt.value)}
                className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-all duration-150 flex items-center gap-2 ${
                  checked
                    ? "bg-signal/10 border-signal text-clean"
                    : "bg-obsidian/40 border-edge/10 text-edge hover:border-edge/30"
                }`}
              >
                <span className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 text-xs ${
                  checked ? "bg-signal border-signal text-white" : "border-edge/30"
                }`}>
                  {checked && "✓"}
                </span>
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="text-edge/50 text-xs mt-1">
          Pick everything that applies — you can jump between tools.
        </p>
      </div>

      {/* Challenge */}
      <div>
        <label
          htmlFor="recruitment-challenge"
          className="block text-edge/80 text-xs font-semibold uppercase tracking-wider mb-2"
        >
          What&apos;s your biggest challenge right now?
        </label>
        <textarea
          id="recruitment-challenge"
          rows={3}
          maxLength={280}
          placeholder="e.g. I freeze up in technical rounds. I never know what to ask for in salary negotiations. My resume isn't getting callbacks."
          value={challenge}
          onChange={(e) => setChallenge(e.target.value)}
          className="w-full bg-obsidian/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors resize-none"
        />
        <div className="flex justify-between mt-1">
          <p className="text-edge/50 text-xs">
            This is the most important field. Be honest — your AI coach reads this first.
          </p>
          <p className="text-edge/40 text-xs">{challenge.length}/280</p>
        </div>
      </div>

      {/* CTAs */}
      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full bg-signal hover:bg-depth text-white font-bold py-3.5 rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {submitting
            ? "Saving…"
            : isEditing
            ? "Save Career Profile"
            : "Let's Get to Work"}{" "}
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
