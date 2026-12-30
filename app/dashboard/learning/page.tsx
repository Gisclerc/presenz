"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowRight, Lock, ChevronRight } from "lucide-react";
import IntakeGate from "@/components/intake/IntakeGate";
import { EvaluationPreviewCard } from "@/components/evaluation/EvaluationPreviewCard";

const scenarios = [
  {
    id: "negotiation",
    title: "Offer Negotiation",
    subtitle: "Land the number you deserve",
    description:
      "You've received a job offer $15K below your target. The hiring manager is waiting. Negotiate with confidence, not desperation.",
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
    title: "Difficult Manager Conversation",
    subtitle: "Navigate a high-stakes 1:1",
    description:
      "Your manager has been undermining your work in team meetings. You need to address it directly without burning the relationship.",
    difficulty: "Advanced",
    duration: "20-25 min",
    industry: "Workplace",
    color: "#F59E0B",
    buttonBg: "#F59E0B",
    buttonText: "#0A0E17",
    available: true,
  },
  {
    id: "college-interview",
    title: "College Admissions Interview",
    subtitle: "Make your application come alive",
    description:
      "You're interviewing with an alumni interviewer from your dream school. One shot to stand out from 40,000 applicants.",
    difficulty: "Beginner",
    duration: "15-20 min",
    industry: "Academic",
    color: "#22C55E",
    buttonBg: "#15803D",
    buttonText: "#FFFFFF",
    available: true,
  },
  {
    id: "hostile-pitch",
    title: "Hostile Investor Q&A",
    subtitle: "Perform under maximum pressure",
    description:
      "You've just finished your startup pitch. Three skeptical investors are firing hard questions. Your company's funding depends on this.",
    difficulty: "Expert",
    duration: "20-30 min",
    industry: "Startup",
    color: "#EF4444",
    buttonBg: "#DC2626",
    buttonText: "#FFFFFF",
    available: true,
  },
  {
    id: "crisis-comm",
    title: "Team Crisis Communication",
    subtitle: "Lead when everything is on fire",
    description:
      "Your team just shipped a critical bug that took down production for a major client. You're the one who has to address the team.",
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
};

const difficultyColor: Record<string, string> = {
  Beginner: "#22C55E",
  Intermediate: "#1A6EFF",
  Advanced: "#F59E0B",
  Expert: "#EF4444",
};

export default function C3STPage() {
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);
  const [planTier, setPlanTier] = useState<string>("free");
  const [scenarioGoals, setScenarioGoals] = useState<string[]>([]);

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

  // Load intake scenario goals from localStorage with cross-device API fallback
  useEffect(() => {
    let cancelled = false;
    const loadGoals = async () => {
      try {
        const raw = localStorage.getItem("presenz_intake_c3st");
        if (raw) {
          const parsed = JSON.parse(raw) as { c3st_scenario_goals?: unknown };
          if (Array.isArray(parsed?.c3st_scenario_goals) && parsed.c3st_scenario_goals.length > 0) {
            if (!cancelled) {
              setScenarioGoals(
                parsed.c3st_scenario_goals.filter((g): g is string => typeof g === "string")
              );
            }
            return;
          }
        }
      } catch {
        // Fall back to API
      }

      try {
        const res = await fetch("/api/user/module-preferences?module=c3st");
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const goals = data?.preferences?.c3st_scenario_goals;
        if (!cancelled && Array.isArray(goals)) {
          setScenarioGoals(goals.filter((g: unknown): g is string => typeof g === "string"));
        }
      } catch {
        // Non-fatal
      }
    };
    loadGoals();

    const handleIntakeSaved = (event: Event) => {
      const customEvent = event as CustomEvent<{
        module?: string;
        data?: { c3st_scenario_goals?: unknown };
      }>;
      if (customEvent.detail?.module !== "c3st") return;
      const goals = customEvent.detail?.data?.c3st_scenario_goals;
      if (Array.isArray(goals)) {
        setScenarioGoals(goals.filter((g): g is string => typeof g === "string"));
      }
    };

    window.addEventListener("presenz:intake-saved", handleIntakeSaved);
    return () => {
      cancelled = true;
      window.removeEventListener("presenz:intake-saved", handleIntakeSaved);
    };
  }, []);

  const isPaidBetaLocked =
    process.env.NEXT_PUBLIC_ENABLE_PAID_GATES === "true" &&
    planTier === "student";

  const recommendedScenarioIds = new Set(
    scenarioGoals
      .map((goal) => GOAL_TO_SCENARIO_ID[goal])
      .filter((id): id is string => Boolean(id))
  );

  const orderedScenarios = [...scenarios].sort((a, b) => {
    const aRec = recommendedScenarioIds.has(a.id) ? 0 : 1;
    const bRec = recommendedScenarioIds.has(b.id) ? 0 : 1;
    return aRec - bRec;
  });

  const selected = orderedScenarios.find((s) => s.id === selectedScenario);

  return (
    <>
      <IntakeGate module="c3st" />
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-10">
        <div>
          <span className="text-cleared text-xs font-black uppercase tracking-widest block mb-2">
            Learning · Performance Simulation
          </span>
          <h1 className="text-3xl font-black text-clean mb-3">
            The room you fear. Practice it here.
          </h1>
          <p className="text-edge text-sm max-w-lg">
            Learning puts you in high-stakes scenarios — in a safe environment. Build
            composure, sharpen decisions, and perform when it matters.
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
        /* Pro gate for student tier (disabled by default during Free Beta) */
        <div className="mb-8 p-6 rounded-2xl bg-chamber/60 border border-alert/20 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-alert/10 flex items-center justify-center flex-shrink-0">
            <Lock size={18} className="text-alert" />
          </div>
          <div>
            <h3 className="text-clean font-bold text-base mb-1">
              Learning requires a Pro plan
            </h3>
            <p className="text-edge text-sm mb-3">
              Pressure simulation is our most advanced feature. It requires Pro
              access to run live AI conversations and scenario analysis.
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
      <EvaluationPreviewCard module="learning" className="mb-8" />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Scenario list */}
        <div className="lg:col-span-2 space-y-3">
          <h2 className="text-edge text-xs font-black uppercase tracking-wider mb-4">
            Select a Scenario
          </h2>
          {orderedScenarios.map((scenario) => {
            const isRecommended = recommendedScenarioIds.has(scenario.id);
            return (
            <button
              key={scenario.id}
              onClick={() => setSelectedScenario(scenario.id)}
              className={`w-full p-4 rounded-xl border text-left transition-all duration-200 flex items-center gap-3 ${
                selectedScenario === scenario.id
                  ? "bg-chamber/80 border-edge/30"
                  : "bg-chamber/40 border-edge/10 hover:border-edge/20"
              }`}
            >
              <div
                className="w-1 h-8 rounded-full flex-shrink-0"
                style={{ backgroundColor: scenario.color }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-clean font-bold text-sm truncate">
                    {scenario.title}
                  </span>
                  {isRecommended && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cleared/15 text-cleared border border-cleared/30 flex-shrink-0">
                      Recommended
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="text-xs font-semibold"
                    style={{
                      color: difficultyColor[scenario.difficulty],
                    }}
                  >
                    {scenario.difficulty}
                  </span>
                  <span className="text-edge/40 text-xs">·</span>
                  <span className="text-edge/60 text-xs">{scenario.duration}</span>
                </div>
              </div>
              <ChevronRight
                size={14}
                className={`flex-shrink-0 transition-colors ${
                  selectedScenario === scenario.id
                    ? "text-clean"
                    : "text-edge/30"
                }`}
              />
            </button>
            );
          })}
        </div>

        {/* Scenario detail */}
        <div className="lg:col-span-3">
          {selected ? (
            <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10 h-full flex flex-col">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className="text-xs font-black uppercase tracking-wider"
                      style={{ color: selected.color }}
                    >
                      {selected.industry}
                    </span>
                    <span
                      className="text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        color: difficultyColor[selected.difficulty],
                        backgroundColor: `${difficultyColor[selected.difficulty]}15`,
                      }}
                    >
                      {selected.difficulty}
                    </span>
                    {recommendedScenarioIds.has(selected.id) && (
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
                <div className="text-right">
                  <div className="text-edge/60 text-xs">{selected.duration}</div>
                </div>
              </div>

              <p className="text-edge text-sm leading-relaxed mb-6 flex-1">
                {selected.description}
              </p>

              {/* What you'll be evaluated on */}
              <div className="p-4 rounded-xl bg-obsidian/60 border border-edge/10 mb-5">
                <h4 className="text-clean text-xs font-bold uppercase tracking-wider mb-3">
                  Evaluation Criteria
                </h4>
                <div className="space-y-2">
                  {[
                    { label: "Decision Quality", desc: "Were your choices sound?" },
                    { label: "Composure Score", desc: "Did pressure affect your communication?" },
                    { label: "Clarity Under Fire", desc: "Were you clear when it counted?" },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-3">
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
              ) : (
                <Link
                  href={`/dashboard/learning/session/${selected.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 font-bold py-4 rounded-full transition-all hover:opacity-90"
                  style={{ backgroundColor: selected.buttonBg, color: selected.buttonText }}
                >
                  Start Simulation <ArrowRight size={16} />
                </Link>
              )}
            </div>
          ) : (
            <div className="p-12 rounded-2xl bg-chamber/40 border border-edge/10 flex flex-col items-center justify-center text-center h-full min-h-64">
              <p className="text-clean font-bold text-base mb-2">
                Select a scenario
              </p>
              <p className="text-edge text-sm">
                Choose from 5 high-stakes scenarios on the left to see the
                briefing and start your simulation.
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
            <div key={item.metric} className="text-center p-3 rounded-xl bg-chamber/40 border border-edge/10">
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
