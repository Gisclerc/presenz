"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Lock,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
} from "lucide-react";
import IntakeModal from "@/components/intake/IntakeModal";
import {
  useModuleIntake,
  type LearningFormData,
  type IntakeFormData,
} from "@/hooks/useModuleIntake";
import { EvaluationPreviewCard } from "@/components/evaluation/EvaluationPreviewCard";
import {
  normalizePressureLevel,
  type PressureLevel,
} from "@/lib/intake-context";

interface ScenarioItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  tailoredDescription: (role: string, industry: string) => string;
  difficulty: "Beginner" | "Intermediate" | "Advanced" | "Expert";
  duration: string;
  industry: string;
  color: string;
  buttonBg: string;
  buttonText: string;
  available: boolean;
  isCustom?: boolean;
}

const CUSTOM_SCENARIO: ScenarioItem = {
  id: "custom",
  title: "Custom Role Scenario",
  subtitle: "Built directly for your exact role & pressure level",
  description:
    "Generate a live simulation tailored specifically to your role, industry, and calibrated pressure level — or type a real situation you want to rehearse.",
  tailoredDescription: (role, industry) =>
    `Generate a bespoke live simulation grounded directly in your day-to-day reality as ${
      role ? `a ${role}` : "a professional"
    }${industry ? ` in ${industry}` : ""}. Add an optional 1-line situation below or let Presenz design the highest-impact challenge for your level.`,
  difficulty: "Beginner",
  duration: "15-20 min",
  industry: "Role-Matched",
  color: "#22C55E",
  buttonBg: "#22C55E",
  buttonText: "#0A0A0A",
  available: true,
  isCustom: true,
};

const ARCHETYPE_SCENARIOS: ScenarioItem[] = [
  {
    id: "negotiation",
    title: "Offer & Pay Negotiation",
    subtitle: "Advocate for fair terms with confidence",
    description:
      "You've received a compensation or offer package below your target. Negotiate clearly with composure, preparation, and conviction.",
    tailoredDescription: (role, industry) =>
      `Negotiate pay, offer terms, or schedule expectations for ${
        role ? `your ${role} role` : "your role"
      }${industry ? ` in ${industry}` : ""} with a realistic hiring manager or supervisor calibrated to your pressure level.`,
    difficulty: "Intermediate",
    duration: "15-20 min",
    industry: "Career",
    color: "#1A6EFF",
    buttonBg: "#1A6EFF",
    buttonText: "#FFFFFF",
    available: true,
  },
  {
    id: "manager-conflict",
    title: "Conflict Resolution",
    subtitle: "Address workplace friction without burning trust",
    description:
      "Tension or disrespect has been building with a supervisor, peer, or stakeholder. Address it directly, stay grounded, and establish a workable path forward.",
    tailoredDescription: (role, industry) =>
      `Navigate a realistic workplace conflict as ${
        role ? `a ${role}` : "a professional"
      }${industry ? ` in ${industry}` : ""} — addressing friction directly with a supervisor, coworker, or difficult counterpart while staying composed.`,
    difficulty: "Advanced",
    duration: "20-25 min",
    industry: "Workplace",
    color: "#F59E0B",
    buttonBg: "#F59E0B",
    buttonText: "#0A0A0A",
    available: true,
  },
  {
    id: "college-interview",
    title: "Admissions & Panel Interview",
    subtitle: "Bring your real story to life under scrutiny",
    description:
      "Step into a high-stakes admissions, certification, or advancement interview where the evaluator probes beyond rehearsed talking points.",
    tailoredDescription: (role, industry) =>
      `Practice a live advancement, certification, or panel interview tailored to ${
        role ? `your ${role} background` : "your background"
      }${industry ? ` in ${industry}` : ""}, proving judgment and authenticity beyond canned answers.`,
    difficulty: "Beginner",
    duration: "15-20 min",
    industry: "Advancement",
    color: "#22C55E",
    buttonBg: "#15803D",
    buttonText: "#FFFFFF",
    available: true,
  },
  {
    id: "hostile-pitch",
    title: "High-Stakes Stakeholder Pitch",
    subtitle: "Defend your proposal under tough questioning",
    description:
      "Present your recommendation, budget request, or venture case to skeptical decision-makers asking fast, direct questions.",
    tailoredDescription: (role, industry) =>
      `Defend a real operational proposal, resource request, or initiative as ${
        role ? `a ${role}` : "a leader"
      }${industry ? ` in ${industry}` : ""} in front of a skeptical stakeholder calibrated to your pressure level.`,
    difficulty: "Expert",
    duration: "20-30 min",
    industry: "Persuasion",
    color: "#EF4444",
    buttonBg: "#DC2626",
    buttonText: "#FFFFFF",
    available: true,
  },
  {
    id: "crisis-comm",
    title: "Crisis & Incident Communication",
    subtitle: "Lead calmly when pressure spikes",
    description:
      "An unexpected disruption has shaken people around you and everyone wants immediate answers. Communicate verified facts, ownership, and next steps.",
    tailoredDescription: (role, industry) =>
      `Lead calm, clear communication through an urgent real-world incident as ${
        role ? `a ${role}` : "a responder"
      }${industry ? ` in ${industry}` : ""} — keeping stakeholders steady without spin or panic.`,
    difficulty: "Advanced",
    duration: "20-25 min",
    industry: "Leadership",
    color: "#38BDF8",
    buttonBg: "#0369A1",
    buttonText: "#FFFFFF",
    available: true,
  },
];

const GOAL_TO_SCENARIO_ID: Record<string, string> = {
  salary_negotiation: "negotiation",
  conflict: "manager-conflict",
  job_interview: "college-interview",
  investor_pitch: "hostile-pitch",
  crisis: "crisis-comm",
  difficult_convo: "manager-conflict",
  leadership_pressure: "crisis-comm",
};

const PRESSURE_OPTIONS: Array<{
  value: PressureLevel;
  label: string;
  color: string;
}> = [
  { value: "beginner", label: "Beginner", color: "#22C55E" },
  { value: "intermediate", label: "Intermediate", color: "#1A6EFF" },
  { value: "advanced", label: "Advanced", color: "#F59E0B" },
  { value: "expert", label: "Expert", color: "#EF4444" },
];

const difficultyColor: Record<string, string> = {
  Beginner: "#22C55E",
  Intermediate: "#1A6EFF",
  Advanced: "#F59E0B",
  Expert: "#EF4444",
};

function pressureLabelFromLevel(level: PressureLevel): "Beginner" | "Intermediate" | "Advanced" | "Expert" {
  switch (level) {
    case "beginner":
      return "Beginner";
    case "intermediate":
      return "Intermediate";
    case "advanced":
      return "Advanced";
    case "expert":
      return "Expert";
  }
}

export default function LearningPage() {
  const [mounted, setMounted] = useState(false);
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);
  const [customFocus, setCustomFocus] = useState("");
  const [planTier, setPlanTier] = useState<string>("free");
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [updatingPressure, setUpdatingPressure] = useState(false);

  const {
    showIntakeModal,
    intakeData,
    syncedFrom,
    isLoading: intakeLoading,
    saveIntake,
    skipIntake,
  } = useModuleIntake("learning");

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load user plan from profile
  useEffect(() => {
    const loadPlanTier = async () => {
      try {
        const res = await fetch("/api/user/profile");
        if (!res.ok) throw new Error("Failed to load profile");
        const data = await res.json();
        setPlanTier(data.plan_tier || "free");
      } catch (err) {
        console.error("Error loading plan tier:", err);
        setPlanTier("free");
      }
    };
    loadPlanTier();
  }, []);

  const savedRole =
    typeof intakeData?.learning_role === "string"
      ? intakeData.learning_role.trim()
      : "";
  const savedIndustry =
    typeof intakeData?.learning_industry === "string"
      ? intakeData.learning_industry.trim()
      : "";
  const savedPressure = normalizePressureLevel(
    typeof intakeData?.learning_pressure_level === "string"
      ? intakeData.learning_pressure_level
      : null
  );
  const scenarioGoals: string[] = Array.isArray(intakeData?.learning_scenario_goals)
    ? intakeData.learning_scenario_goals.filter(
        (g): g is string => typeof g === "string"
      )
    : [];

  const hasSavedRoleOrIndustry = Boolean(savedRole || savedIndustry);
  const activePressureLabel = savedPressure
    ? pressureLabelFromLevel(savedPressure)
    : null;
  const tailoredLabel =
    savedRole && savedIndustry
      ? `${savedRole} (${savedIndustry})`
      : savedRole || savedIndustry;

  const isPaidBetaLocked =
    process.env.NEXT_PUBLIC_ENABLE_PAID_GATES === "true" &&
    planTier === "student";

  const recommendedScenarioIds = new Set(
    scenarioGoals
      .map((goal) => GOAL_TO_SCENARIO_ID[goal])
      .filter((id): id is string => Boolean(id))
  );

  const sortedArchetypes = [...ARCHETYPE_SCENARIOS].sort((a, b) => {
    const aRec = recommendedScenarioIds.has(a.id) ? 0 : 1;
    const bRec = recommendedScenarioIds.has(b.id) ? 0 : 1;
    return aRec - bRec;
  });

  // Pin Custom Role Scenario at the top when the user has a saved role or industry
  const orderedScenarios: ScenarioItem[] = hasSavedRoleOrIndustry
    ? [CUSTOM_SCENARIO, ...sortedArchetypes]
    : [...sortedArchetypes, CUSTOM_SCENARIO];

  // Auto-select Custom Role Scenario on initial load when user has a training profile
  useEffect(() => {
    if (!intakeLoading && selectedScenario === null && hasSavedRoleOrIndustry) {
      setSelectedScenario("custom");
    }
  }, [intakeLoading, selectedScenario, hasSavedRoleOrIndustry]);

  const selected = orderedScenarios.find((s) => s.id === selectedScenario);

  const handleProfileSubmit = async (data: IntakeFormData) => {
    await saveIntake(data);
    setEditProfileOpen(false);
  };

  const handleProfileClose = () => {
    if (editProfileOpen) {
      setEditProfileOpen(false);
    } else {
      skipIntake();
    }
  };

  const handlePressureSwitch = async (level: PressureLevel) => {
    if (updatingPressure || level === savedPressure) return;
    setUpdatingPressure(true);
    try {
      const payload: LearningFormData = {
        learning_industry: savedIndustry,
        learning_role: savedRole,
        learning_pressure_level: level,
        learning_scenario_goals: scenarioGoals,
      };
      await saveIntake(payload);
    } finally {
      setUpdatingPressure(false);
    }
  };

  const buildSessionHref = (scenario: ScenarioItem) => {
    if (scenario.id === "custom" && customFocus.trim()) {
      return `/dashboard/learning/session/custom?focus=${encodeURIComponent(
        customFocus.trim()
      )}`;
    }
    return `/dashboard/learning/session/${scenario.id}`;
  };

  const modalVisible =
    mounted && !intakeLoading && (showIntakeModal || editProfileOpen);

  return (
    <>
      {modalVisible && (
        <IntakeModal
          module="learning"
          prefillData={intakeData}
          onComplete={handleProfileSubmit}
          onSkip={handleProfileClose}
        />
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
          <div>
            <span className="text-cleared text-xs font-black uppercase tracking-widest block mb-2">
              Learning · Performance Simulation
            </span>
            <h1 className="text-3xl font-black text-clean mb-3">
              The room you fear. Practice it here.
            </h1>
            <p className="text-edge text-sm max-w-lg">
              Learning adapts high-stakes conversations to your exact role,
              industry, and pressure level — so every practice round feels real.
            </p>
          </div>
          <Link
            href="/dashboard/sessions?module=learning"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full border border-edge/20 hover:border-cleared/40 text-edge hover:text-clean text-xs font-semibold transition-all self-start sm:self-auto flex-shrink-0"
          >
            Past Sessions <ArrowRight size={13} />
          </Link>
        </div>

        {isPaidBetaLocked && (
          <div className="mb-8 p-6 rounded-2xl bg-chamber/60 border border-alert/20 flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-alert/10 flex items-center justify-center flex-shrink-0">
              <Lock size={18} className="text-alert" />
            </div>
            <div>
              <h3 className="text-clean font-bold text-base mb-1">
                Learning requires a Pro plan
              </h3>
              <p className="text-edge text-sm mb-3">
                Pressure simulation is our most advanced feature. It requires
                Pro access to run live AI conversations and scenario analysis.
              </p>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold px-4 py-2 rounded-full text-sm transition-all"
              >
                View Plans <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        )}

        {/* Pre-Session Evaluation Transparency Preview */}
        <EvaluationPreviewCard module="learning" className="mb-6" />

        {/* Active Training Profile Bar */}
        <div className="mb-8 p-4 sm:p-5 rounded-2xl bg-chamber/70 border border-edge/15 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cleared/15 border border-cleared/30 flex items-center justify-center flex-shrink-0">
              <UserCheck size={18} className="text-cleared" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                <span className="text-[11px] font-black uppercase tracking-widest text-cleared">
                  Active Training Profile
                </span>
                {syncedFrom === "recruitment" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cleared/15 text-cleared border border-cleared/30">
                    <Sparkles size={10} />
                    Synced from Recruitment
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="text-clean font-bold truncate">
                  {savedRole || "Role not set"}
                </span>
                <span className="text-edge/40">·</span>
                <span className="text-edge truncate">
                  {savedIndustry || "Industry not set"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Inline Pressure Level Switcher */}
            <div
              className="flex flex-wrap items-center gap-1.5 bg-obsidian/70 p-1 rounded-xl border border-edge/10"
              role="radiogroup"
              aria-label="Active pressure level"
            >
              {PRESSURE_OPTIONS.map((opt) => {
                const isActive = savedPressure === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    disabled={updatingPressure}
                    onClick={() => handlePressureSwitch(opt.value)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all disabled:opacity-60 ${
                      isActive
                        ? "text-clean shadow-sm"
                        : "text-edge/70 hover:text-clean"
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: `${opt.color}22`,
                            border: `1px solid ${opt.color}66`,
                            color: opt.color,
                          }
                        : { border: "1px solid transparent" }
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setEditProfileOpen(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-obsidian/70 hover:bg-obsidian border border-edge/20 hover:border-cleared/50 text-clean text-xs font-bold transition-all flex-shrink-0"
            >
              <SlidersHorizontal size={14} className="text-cleared" />
              Edit Training Profile
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Scenario list */}
          <div className="lg:col-span-2 space-y-3">
            <h2 className="text-edge text-xs font-black uppercase tracking-wider mb-4">
              Select a Scenario
            </h2>
            {orderedScenarios.map((scenario) => {
              const isRecommended = recommendedScenarioIds.has(scenario.id);
              const badgeDifficulty = activePressureLabel ?? scenario.difficulty;
              const badgeColor = difficultyColor[badgeDifficulty] ?? "#22C55E";
              const isSelected = selectedScenario === scenario.id;

              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => setSelectedScenario(scenario.id)}
                  className={`w-full p-4 rounded-xl border text-left transition-all duration-200 flex items-center gap-3 ${
                    isSelected
                      ? scenario.isCustom
                        ? "bg-cleared/10 border-cleared/50"
                        : "bg-chamber/80 border-edge/30"
                      : scenario.isCustom
                      ? "bg-cleared/5 border-cleared/25 hover:border-cleared/45"
                      : "bg-chamber/40 border-edge/10 hover:border-edge/20"
                  }`}
                >
                  <div
                    className="w-1 h-9 rounded-full flex-shrink-0"
                    style={{ backgroundColor: scenario.color }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      {scenario.isCustom && (
                        <Sparkles
                          size={13}
                          className="text-cleared flex-shrink-0"
                        />
                      )}
                      <span className="text-clean font-bold text-sm truncate">
                        {scenario.title}
                      </span>
                      {scenario.isCustom && hasSavedRoleOrIndustry && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cleared/20 text-cleared border border-cleared/40 flex-shrink-0">
                          For Your Role
                        </span>
                      )}
                      {!scenario.isCustom && isRecommended && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cleared/15 text-cleared border border-cleared/30 flex-shrink-0">
                          Recommended
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: badgeColor }}
                      >
                        {activePressureLabel
                          ? `Calibrated: ${activePressureLabel}`
                          : scenario.difficulty}
                      </span>
                      <span className="text-edge/40 text-xs">·</span>
                      <span className="text-edge/60 text-xs">
                        {scenario.duration}
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={14}
                    className={`flex-shrink-0 transition-colors ${
                      isSelected ? "text-clean" : "text-edge/30"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Scenario detail */}
          <div className="lg:col-span-3">
            {selected ? (
              (() => {
                const detailDifficulty =
                  activePressureLabel ?? selected.difficulty;
                const detailDiffColor =
                  difficultyColor[detailDifficulty] ?? "#22C55E";
                const resolvedDescription = hasSavedRoleOrIndustry
                  ? selected.tailoredDescription(savedRole, savedIndustry)
                  : selected.description;

                return (
                  <div
                    className={`p-6 rounded-2xl border h-full flex flex-col ${
                      selected.isCustom
                        ? "bg-chamber/70 border-cleared/30"
                        : "bg-chamber/60 border-edge/10"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-1.5">
                          <span
                            className="text-xs font-black uppercase tracking-wider"
                            style={{ color: selected.color }}
                          >
                            {selected.isCustom
                              ? "Custom · Role-Matched"
                              : selected.industry}
                          </span>
                          <span
                            className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                            style={{
                              color: detailDiffColor,
                              backgroundColor: `${detailDiffColor}18`,
                              border: `1px solid ${detailDiffColor}40`,
                            }}
                          >
                            {activePressureLabel
                              ? `Calibrated: ${activePressureLabel}`
                              : selected.difficulty}
                          </span>
                          {!selected.isCustom &&
                            recommendedScenarioIds.has(selected.id) && (
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cleared/15 text-cleared border border-cleared/30">
                                Recommended
                              </span>
                            )}
                        </div>
                        <h2 className="text-clean font-black text-2xl">
                          {selected.title}
                        </h2>
                        <p
                          className="text-sm mt-1"
                          style={{ color: selected.color }}
                        >
                          {selected.subtitle}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-edge/60 text-xs">
                          {selected.duration}
                        </div>
                      </div>
                    </div>

                    {/* Tailored Role/Industry Pill */}
                    {hasSavedRoleOrIndustry && (
                      <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-cleared/10 border border-cleared/25 flex items-center gap-2">
                        <Sparkles
                          size={14}
                          className="text-cleared flex-shrink-0"
                        />
                        <span className="text-xs text-clean font-semibold">
                          Tailored for{" "}
                          <span className="text-cleared font-bold">
                            {tailoredLabel}
                          </span>
                        </span>
                      </div>
                    )}

                    <p className="text-edge text-sm leading-relaxed mb-5">
                      {resolvedDescription}
                    </p>

                    {/* Optional 1-line situation focus input for Custom Role Scenario */}
                    {selected.isCustom && (
                      <div className="mb-5">
                        <label
                          htmlFor="custom-scenario-focus"
                          className="block text-edge/80 text-xs font-bold uppercase tracking-wider mb-2"
                        >
                          Optional Situation Focus (1 line)
                        </label>
                        <input
                          id="custom-scenario-focus"
                          type="text"
                          maxLength={240}
                          value={customFocus}
                          onChange={(e) => setCustomFocus(e.target.value)}
                          placeholder="e.g. De-escalating an uncooperative visitor at the front desk"
                          className="w-full bg-obsidian/80 border border-edge/20 focus:border-cleared/60 text-clean placeholder:text-edge/40 rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                        />
                        <p className="text-edge/60 text-xs mt-1.5">
                          Leave blank to auto-generate a realistic scenario
                          matched to your saved role, industry, and pressure
                          level.
                        </p>
                      </div>
                    )}

                    {/* What you'll be evaluated on */}
                    <div className="p-4 rounded-xl bg-obsidian/60 border border-edge/10 mb-5 mt-auto">
                      <h4 className="text-clean text-xs font-bold uppercase tracking-wider mb-3">
                        Evaluation Criteria
                      </h4>
                      <div className="space-y-2">
                        {[
                          {
                            label: "Decision Quality",
                            desc: "Were your choices sound for your role?",
                          },
                          {
                            label: "Composure Score",
                            desc: "Did pressure affect your communication?",
                          },
                          {
                            label: "Clarity Under Fire",
                            desc: "Were you clear when it counted?",
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="flex items-center gap-3"
                          >
                            <div
                              className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                              style={{ backgroundColor: selected.color }}
                            />
                            <div>
                              <span className="text-clean text-xs font-semibold">
                                {item.label}
                              </span>
                              <span className="text-edge/60 text-xs ml-2">
                                — {item.desc}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {isPaidBetaLocked ? (
                      <Link
                        href="/pricing"
                        className="w-full inline-flex items-center justify-center gap-2 border border-alert/30 text-alert font-semibold py-3 rounded-full text-sm hover:bg-alert/5 transition-all"
                      >
                        <Lock size={14} /> Upgrade to Start
                      </Link>
                    ) : updatingPressure ? (
                      <button
                        type="button"
                        disabled
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 font-bold py-4 rounded-full opacity-60 cursor-wait"
                        style={{
                          backgroundColor: selected.buttonBg,
                          color: selected.buttonText,
                        }}
                      >
                        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        Saving pressure…
                      </button>
                    ) : (
                      <Link
                        href={buildSessionHref(selected)}
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 font-bold py-4 rounded-full transition-all hover:opacity-90"
                        style={{
                          backgroundColor: selected.buttonBg,
                          color: selected.buttonText,
                        }}
                      >
                        {selected.isCustom
                          ? "Generate & Start Simulation"
                          : "Start Simulation"}{" "}
                        <ArrowRight size={16} />
                      </Link>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="p-12 rounded-2xl bg-chamber/40 border border-edge/10 flex flex-col items-center justify-center text-center h-full min-h-64">
                <p className="text-clean font-bold text-base mb-2">
                  Select a scenario
                </p>
                <p className="text-edge text-sm max-w-sm">
                  Choose a Custom Role Scenario or one of 5 adaptive archetypes
                  on the left to preview your tailored briefing.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* What Learning tracks */}
        <div className="mt-8 p-6 rounded-2xl bg-cleared/5 border border-cleared/10">
          <h3 className="text-clean font-bold text-sm mb-3">
            What Learning measures
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { metric: "Decision Quality", icon: "🎯" },
              { metric: "Composure Score", icon: "🧊" },
              { metric: "Clarity Under Fire", icon: "💎" },
              { metric: "Scenario Branch Path", icon: "🗺️" },
            ].map((item) => (
              <div
                key={item.metric}
                className="text-center p-3 rounded-xl bg-chamber/40 border border-edge/10"
              >
                <span className="text-xl block mb-1">{item.icon}</span>
                <span className="text-edge text-xs">{item.metric}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
