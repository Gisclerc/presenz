"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Mic,
  Clock,
  Target,
  ChevronDown,
  Loader2,
  AlertCircle,
} from "lucide-react";
// InterviewSessionRoom import removed — dead code (Sprint R1 R04)
// InterviewSessionRoomWrapper was dead: no render path routed to it.
// InterviewSessionActive is the active session component.
import InterviewSessionActive from "@/components/sessions/InterviewSessionActive";
import type { QuestionRecord as HookQuestionRecord } from "@/components/sessions/useInterviewSession";

// ─────────────────────────────────────────────────────────────────────────────
// Setup page data
// ─────────────────────────────────────────────────────────────────────────────

const industries = [
  "Technology / Software",
  "Finance / Banking",
  "Consulting",
  "Healthcare",
  "Marketing",
  "Sales",
  "Operations",
  "Product Management",
  "Design / UX",
  "Data / Analytics",
  "Academic / Admissions",
  "Other",
];

const roles = [
  "Entry Level (0-2 years)",
  "Mid Level (2-5 years)",
  "Senior (5+ years)",
  "Manager / Director",
  "Executive / VP",
  "Student / Internship",
];

const EXPERIENCE_TO_ROLE: Record<string, string> = {
  student: "Student / Internship",
  early: "Entry Level (0-2 years)",
  building: "Mid Level (2-5 years)",
  seasoned: "Senior (5+ years)",
  senior: "Manager / Director",
};

const sessionTypes = [
  {
    id: "behavioral" as const,
    name: "Behavioral",
    description: "STAR-method questions. Strengths, weaknesses, teamwork, conflict.",
    duration: "20-30 min",
    icon: "🎯",
  },
  {
    id: "technical" as const,
    name: "Technical",
    description: "Role-specific technical questions. Case studies and problem-solving.",
    duration: "30-45 min",
    icon: "💻",
  },
  {
    id: "situational" as const,
    name: "Situational",
    description: "Hypothetical scenarios that test judgment and decision-making.",
    duration: "20-25 min",
    icon: "⚡",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type PageState = "setup" | "loading" | "session" | "error";
// Sprint R1 R04: Dead types (ConversationMessage, SessionScores, QuestionRecord) removed.
// Dead API helpers (createSessionRecord, callInterviewAPI) removed.
// useInterviewSession hook owns all session/API logic now.
// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────────────────────────
function GuestGate({ featureName }: { featureName: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <div className="max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-signal/10 flex items-center justify-center mx-auto mb-6">
          <span className="text-3xl">⚡</span>
        </div>
        <h2 className="text-2xl font-black text-clean mb-3">Sign in to use {featureName}</h2>
        <p className="text-edge text-sm mb-6">Create a free account to access all Presenz features and track your progress.</p>
        <a href="/sign-in" className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-6 py-3 rounded-full transition-all">
          Sign In / Sign Up
        </a>
        <div className="mt-4">
          <a href="/dashboard" className="text-edge/60 text-sm hover:text-edge transition-colors">← Back to Dashboard</a>
        </div>
      </div>
    </div>
  );
}

export default function InterviewPrepPage() {
  const { data: _baSession, isPending: _baPending } = useSession();
  const userId = _baSession?.user?.id;
  const isLoaded = !_baPending;
  const router = useRouter();

  // ─── Setup state ───────────────────────────────────────────────────────────
  const [selectedIndustry, setSelectedIndustry] = useState("");
  const [customIndustry, setCustomIndustry] = useState("");
  const [selectedRole, setSelectedRole] = useState("");
  const [selectedType, setSelectedType] = useState<"behavioral" | "technical" | "situational" | "">("behavioral");
  const [jobTitle, setJobTitle] = useState("");

  // ─── Page state ─────────────────────────────────────────────────────────────
  const [pageState, setPageState] = useState<PageState>("setup");
  const [errorMessage, setErrorMessage] = useState("");

  // ─── Session state ──────────────────────────────────────────────────────────
  // Sprint R1 R04: Dead state removed (was only used by dead InterviewSessionRoomWrapper):
  // sessionId, questions, conversationHistory, questionRecords, currentQuestionIndex,
  // isSubmitting, currentFeedback, currentScores — all owned by useInterviewSession now.

  const [intakeContext, setIntakeContext] = useState<Record<string, unknown> | null>(null);
  const [prefilledFromIntake, setPrefilledFromIntake] = useState(false);

  const applyIntakePrefill = useCallback((data: Record<string, unknown> | null) => {
    if (!data) return;
    setIntakeContext(data);

    const savedRole = typeof data.landit_target_role === "string" ? data.landit_target_role.trim() : "";
    const savedIndustry = typeof data.landit_industry === "string" ? data.landit_industry.trim() : "";
    const savedExp = typeof data.landit_experience === "string" ? data.landit_experience.trim() : "";

    let didPrefill = false;

    if (savedRole) {
      setJobTitle((prev) => (prev ? prev : savedRole));
      didPrefill = true;
    }

    if (savedIndustry) {
      if (industries.includes(savedIndustry)) {
        setSelectedIndustry((prev) => (prev ? prev : savedIndustry));
      } else {
        setSelectedIndustry((prev) => (prev ? prev : "Other"));
        setCustomIndustry((prev) => (prev ? prev : savedIndustry));
      }
      didPrefill = true;
    }

    if (savedExp) {
      const mappedRole = EXPERIENCE_TO_ROLE[savedExp] || (roles.includes(savedExp) ? savedExp : "");
      if (mappedRole) {
        setSelectedRole((prev) => (prev ? prev : mappedRole));
        didPrefill = true;
      }
    }

    if (didPrefill) {
      setPrefilledFromIntake(true);
    }
  }, []);

  useEffect(() => {
    // Support ?preset=academic deep-link for Student Academic Entrance Interview prep
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("preset") === "academic") {
        setJobTitle((prev) => prev || "Academic Entrance / Admissions Applicant");
        setSelectedIndustry((prev) => prev || "Academic / Admissions");
        setSelectedRole((prev) => prev || "Student / Internship");
        setSelectedType("behavioral");
        return;
      }
    }

    let foundLocal = false;
    try {
      const raw = localStorage.getItem("presenz_intake_landit");
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        applyIntakePrefill(parsed);
        if (parsed.landit_target_role || parsed.landit_industry) {
          foundLocal = true;
        }
      }
    } catch {}

    // If localStorage is empty (e.g. first visit on mobile after completing intake on desktop),
    // fetch saved Recruitment preferences from DB and pre-fill automatically.
    if (!foundLocal && isLoaded && userId) {
      fetch("/api/user/module-preferences?module=landit")
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          const prefs = json?.preferences as Record<string, unknown> | null;
          if (prefs) {
            applyIntakePrefill(prefs);
            try {
              localStorage.setItem(
                "presenz_intake_landit",
                JSON.stringify({
                  ...prefs,
                  __completed: !!prefs.intake_completed_at,
                  __skipped: !!prefs.intake_skipped,
                })
              );
            } catch {}
          }
        })
        .catch(() => {});
    }
  }, [isLoaded, userId, applyIntakePrefill]);

  const TOTAL_QUESTIONS = 5;
  const effectiveIndustry = selectedIndustry === "Other" ? customIndustry.trim() : selectedIndustry;

  const canStart = selectedIndustry && selectedRole && jobTitle.trim() && (selectedIndustry !== "Other" || customIndustry.trim());

  // ─── Start Session ─────────────────────────────────────────────────────────
  // Use user's explicit selection — no silent auto-override
  const handleStartSession = useCallback(async () => {
    if (!canStart) return;
    const resolvedType = (selectedType || "behavioral") as "behavioral" | "technical" | "situational";
    setSelectedType(resolvedType);
    setPageState("session");
  }, [canStart, selectedType]);

  // ─── Handle exit (back to setup) ───────────────────────────────────────────
  // Sprint R1 R04: Simplified — InterviewSessionRoomWrapper state removed,
  // useInterviewSession hook owns all session state now.
  const handleExit = useCallback(() => {
    setPageState("setup");
  }, []);

  // ─── Handle session complete (called by InterviewSessionActive on finish) ──────
  const handleSessionComplete = useCallback(
    (summary?: { totalQuestions?: number; averageScore?: number; duration?: number; records?: HookQuestionRecord[]; sessionId?: string | null }) => {
      const records = summary?.records ?? [];
      const resultsData = {
        jobTitle: jobTitle.trim(),
        industry: effectiveIndustry,
        sessionType: selectedType || "behavioral",
        records,
        sessionId: summary?.sessionId ?? null,
      };
      sessionStorage.setItem("presenz_interview_results", JSON.stringify(resultsData));
      router.push("/dashboard/landit/interview/results");
    },
    [jobTitle, effectiveIndustry, selectedType, router]
  );

  if (isLoaded && !userId) {
    return <GuestGate featureName="Mock Interview" />;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Session Room
  // ─────────────────────────────────────────────────────────────────────────

  if (pageState === "session") {
    return (
      <InterviewSessionActive
        config={{
          jobTitle: jobTitle.trim(),
          industry: effectiveIndustry,
          level: selectedRole,
          interviewType: (selectedType || "behavioral") as "behavioral" | "technical" | "situational",
          totalQuestions: TOTAL_QUESTIONS,
        }}
        intakeContext={intakeContext}  // Sprint R1: wire intake context for personalized questions
        onExit={handleExit}
        onComplete={handleSessionComplete}
        onEndEarly={(records, sessionId) => {
          if (records.length === 0) {
            handleExit();
            return;
          }
          const resultsData = {
            jobTitle: jobTitle.trim(),
            industry: effectiveIndustry,
            sessionType: selectedType || "behavioral",
            records,
            sessionId: sessionId ?? null,
          };
          sessionStorage.setItem("presenz_interview_results", JSON.stringify(resultsData));
          router.push("/dashboard/landit/interview/results");
        }}
      />
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Loading
  // ─────────────────────────────────────────────────────────────────────────

  if (pageState === "loading") {
    return (
      <div className="min-h-screen bg-obsidian flex flex-col items-center justify-center gap-4">
        <Loader2 size={32} className="text-signal animate-spin" />
        <p className="text-clean font-bold">Preparing your interview session…</p>
        <p className="text-edge text-sm">AI is generating your first question</p>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Error
  // ─────────────────────────────────────────────────────────────────────────

  if (pageState === "error") {
    return (
      <div className="min-h-screen bg-obsidian flex flex-col items-center justify-center gap-4 px-4">
        <AlertCircle size={32} className="text-flag" />
        <p className="text-clean font-bold text-center">{errorMessage}</p>
        <button
          onClick={() => setPageState("setup")}
          className="px-6 py-3 bg-signal text-white rounded-full font-semibold hover:bg-depth transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Setup Page
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      {/* Back */}
      <Link
        href="/dashboard/landit"
        className="inline-flex items-center gap-2 text-edge text-sm hover:text-clean transition-colors mb-8"
      >
        <ArrowLeft size={14} /> Back to Recruitment
      </Link>

      <div className="mb-8">
        <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">
          Recruitment
        </span>
        <h1 className="text-3xl font-black text-clean mb-2">Mock Interview</h1>
        <p className="text-edge text-sm">
          AI-generated questions. Real-time feedback. Score on STAR structure,
          clarity, and specificity. Practice until you&apos;re ready.
        </p>
      </div>

      {/* Session setup */}
      <div className="space-y-5">
        {prefilledFromIntake && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-signal/10 border border-signal/20 text-xs text-clean/85">
            <span>Pre-filled from your Recruitment profile — edit anytime below or start right away.</span>
          </div>
        )}
        {/* Role info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              Target Role / Job Title
            </label>
            <input
              type="text"
              placeholder="e.g. Product Manager at Google"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
            />
          </div>

          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              Industry
            </label>
            <div className="relative">
              <select
                value={selectedIndustry}
                onChange={(e) => setSelectedIndustry(e.target.value)}
                className="w-full bg-chamber/60 border border-edge/20 text-clean rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors appearance-none cursor-pointer"
              >
                <option value="" disabled className="text-edge/40">
                  Select industry
                </option>
                {industries.map((ind) => (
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
            {selectedIndustry === "Other" && (
              <input
                type="text"
                placeholder="Enter your industry"
                value={customIndustry}
                onChange={(e) => setCustomIndustry(e.target.value)}
                className="mt-2 w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-signal/60 transition-colors"
              />
            )}
          </div>
        </div>

        {/* Experience level */}
        <div>
          <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
            Experience Level
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {roles.map((role) => (
              <button
                key={role}
                onClick={() => setSelectedRole(role)}
                className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-all duration-200 text-left ${
                  selectedRole === role
                    ? "bg-signal/10 border-signal text-clean"
                    : "bg-chamber/40 border-edge/10 text-edge hover:border-edge/30"
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        {/* Session type */}
        <div>
          <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
            Interview Type
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {sessionTypes.map((type) => (
              <button
                key={type.id}
                onClick={() => setSelectedType(type.id)}
                className={`p-4 rounded-xl border text-left transition-all duration-200 ${
                  selectedType === type.id
                    ? "bg-signal/10 border-signal"
                    : "bg-chamber/40 border-edge/10 hover:border-edge/30"
                }`}
              >
                <span className="text-2xl block mb-2">{type.icon}</span>
                <span
                  className={`font-bold text-sm block mb-1 ${
                    selectedType === type.id ? "text-clean" : "text-clean/80"
                  }`}
                >
                  {type.name}
                </span>
                <p className="text-edge/70 text-xs leading-relaxed mb-2">
                  {type.description}
                </p>
                <div className="flex items-center gap-1 text-edge/50 text-xs">
                  <Clock size={10} />
                  {type.duration}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Session info */}
        {canStart && (
          <div className="p-4 rounded-xl bg-signal/5 border border-signal/10">
            <div className="flex items-center gap-3">
              <div className="flex gap-3 text-xs text-edge/70">
                <span className="flex items-center gap-1">
                  <Mic size={12} className="text-signal" /> AI will ask {TOTAL_QUESTIONS} questions
                </span>
                <span className="flex items-center gap-1">
                  <Target size={12} className="text-signal" /> Scored on STAR,
                  clarity, specificity
                </span>
              </div>
            </div>
          </div>
        )}

        {/* CTA */}
        <div className="pt-2">
          {canStart ? (
            <button
              onClick={handleStartSession}
              className="w-full bg-signal hover:bg-depth text-white font-bold py-4 rounded-full transition-all flex items-center justify-center gap-2"
            >
              Start Interview Session <ArrowRight size={16} />
            </button>
          ) : (
            <button
              disabled
              className="w-full bg-chamber/40 text-edge/30 font-bold py-4 rounded-full cursor-not-allowed"
            >
              Fill in all fields to begin
            </button>
          )}
        </div>
      </div>

      {/* Tips */}
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { tip: "Answer with specific examples — not generalities.", icon: "💡" },
          { tip: "2-3 minutes per answer is ideal. Longer isn't better.", icon: "⏱️" },
          { tip: "After feedback, you can re-record the same question.", icon: "🔄" },
        ].map((item, i) => (
          <div
            key={i}
            className="p-3 rounded-xl bg-chamber/30 border border-edge/10"
          >
            <span className="text-lg block mb-1">{item.icon}</span>
            <p className="text-edge/70 text-xs leading-relaxed">{item.tip}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
