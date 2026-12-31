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
import InterviewSessionActive, {
  type InterviewVisualPayload,
} from "@/components/sessions/InterviewSessionActive";
import CameraOptInControl from "@/components/sessions/CameraOptInControl";
import type { QuestionRecord as HookQuestionRecord } from "@/components/sessions/useInterviewSession";
import { PRESENZ_INDUSTRIES } from "@/lib/intake-context";
import { getIntakeLocalKey } from "@/hooks/useModuleIntake";

// ─────────────────────────────────────────────────────────────────────────────
// Setup page data
// ─────────────────────────────────────────────────────────────────────────────

const academicInstitutions = [
  "High School (Private / Prep / Magnet)",
  "College / Undergraduate",
  "Graduate School (Master's / PhD)",
  "Law School (JD / LLM)",
  "Medical School (MD / DO)",
  "Business School (MBA)",
  "Health Professions (Dental / Nursing / PA / Pharmacy)",
  "Continuing Education / Certificate",
  "Scholarship / Fellowship",
  "Other",
];

const academicGradeLevels = [
  "Middle School (Grades 6–8)",
  "High School (Grades 9–12)",
  "Incoming College Freshman",
  "College Undergrad / Transfer",
  "Graduate (Master's / PhD)",
  "Professional (Law / Med / MBA)",
  "Continuing Ed / Adult Learner",
];

const academicSessionTypes = [
  {
    id: "behavioral" as const,
    name: "Personal & Fit",
    description: "Motivation, 'Why this school?', resilience, leadership, and community impact.",
    duration: "20-30 min",
    icon: "🎓",
  },
  {
    id: "technical" as const,
    name: "Academic & Subject",
    description: "Curiosity in your chosen field, how you learn tough subjects, and big-picture ideas.",
    duration: "25-35 min",
    icon: "📚",
  },
  {
    id: "situational" as const,
    name: "Ethical & MMI",
    description: "Ethical dilemmas, MMI scenarios, teamwork, and judgment under pressure.",
    duration: "20-25 min",
    icon: "⚖️",
  },
];

const industries = [...PRESENZ_INDUSTRIES];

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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // ─── Setup state ───────────────────────────────────────────────────────────
  const [interviewMode, setInterviewMode] = useState<"career" | "academic">("career");
  const [selectedIndustry, setSelectedIndustry] = useState("");
  const [customIndustry, setCustomIndustry] = useState("");
  const [selectedRole, setSelectedRole] = useState("");
  const [selectedType, setSelectedType] = useState<"behavioral" | "technical" | "situational" | "">("behavioral");
  const [jobTitle, setJobTitle] = useState("");
  const [cameraOptIn, setCameraOptIn] = useState(false);

  const isAcademic = interviewMode === "academic";
  const activeDropdownOptions = isAcademic ? academicInstitutions : industries;
  const activeLevelOptions = isAcademic ? academicGradeLevels : roles;
  const activeSessionTypes = isAcademic ? academicSessionTypes : sessionTypes;

  const switchMode = (nextMode: "career" | "academic") => {
    if (nextMode === interviewMode) return;
    setInterviewMode(nextMode);
    setSelectedIndustry("");
    setCustomIndustry("");
    setSelectedRole("");
    setJobTitle("");
    setPrefilledFromIntake(false);
  };

  // ─── Page state ─────────────────────────────────────────────────────────────
  const [pageState, setPageState] = useState<PageState>("setup");
  const [errorMessage] = useState("");

  // ─── Session state ──────────────────────────────────────────────────────────
  // Sprint R1 R04: Dead state removed (was only used by dead InterviewSessionRoomWrapper):
  // sessionId, questions, conversationHistory, questionRecords, currentQuestionIndex,
  // isSubmitting, currentFeedback, currentScores — all owned by useInterviewSession now.

  const [intakeContext, setIntakeContext] = useState<Record<string, unknown> | null>(null);
  const [prefilledFromIntake, setPrefilledFromIntake] = useState(false);

  const applyIntakePrefill = useCallback((data: Record<string, unknown> | null) => {
    if (!data) return;
    setIntakeContext(data);

    const savedRole = typeof data.recruitment_target_role === "string" ? data.recruitment_target_role.trim() : "";
    const savedIndustry = typeof data.recruitment_industry === "string" ? data.recruitment_industry.trim() : "";
    const savedExp = typeof data.recruitment_experience === "string" ? data.recruitment_experience.trim() : "";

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
        setInterviewMode("academic");
        setJobTitle("");
        setSelectedIndustry("");
        setSelectedRole("");
        setSelectedType("behavioral");
        return;
      }
    }

    // Wait until auth session has loaded before reading user-scoped cache
    if (!isLoaded) return;

    const scopedKey = getIntakeLocalKey("recruitment", userId);
    try {
      const raw = localStorage.getItem(scopedKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        applyIntakePrefill(parsed);
      }
    } catch {}

    // Always hydrate authoritative cross-module prefill from DB when authenticated
    // so profiles entered in Learning carry into Mock Interview immediately.
    if (userId) {
      let cancelled = false;
      fetch("/api/user/module-preferences?module=recruitment")
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (cancelled || !json) return;
          const prefs = (json.prefill ?? json.preferences) as Record<string, unknown> | null;
          if (prefs) {
            applyIntakePrefill(prefs);
            try {
              localStorage.setItem(
                scopedKey,
                JSON.stringify({
                  ...prefs,
                  __completed: !!json.preferences?.intake_completed_at,
                  __skipped: !!json.preferences?.intake_skipped,
                })
              );
            } catch {}
          } else {
            try {
              localStorage.removeItem(scopedKey);
            } catch {}
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [isLoaded, userId, applyIntakePrefill]);

  const TOTAL_QUESTIONS = 5;
  const rawSelectedCategory = selectedIndustry === "Other" ? customIndustry.trim() : selectedIndustry;
  const effectiveIndustry = isAcademic && rawSelectedCategory
    ? `Academic Entrance — ${rawSelectedCategory}`
    : rawSelectedCategory;

  const effectiveJobTitle = isAcademic
    ? jobTitle.trim() || `${rawSelectedCategory || "Academic"} Admissions Applicant`
    : jobTitle.trim();

  const canStart = Boolean(
    selectedIndustry &&
      selectedRole &&
      (isAcademic || jobTitle.trim()) &&
      (selectedIndustry !== "Other" || customIndustry.trim())
  );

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
    (summary?: {
      totalQuestions?: number;
      averageScore?: number;
      duration?: number;
      records?: HookQuestionRecord[];
      sessionId?: string | null;
      playbackSessionId?: string | null;
      visualPayload?: InterviewVisualPayload;
    }) => {
      const records = summary?.records ?? [];
      const resultsData = {
        jobTitle: effectiveJobTitle,
        industry: effectiveIndustry,
        level: selectedRole,
        sessionType: selectedType || "behavioral",
        intakeContext: intakeContext ?? undefined,
        records,
        sessionId: summary?.sessionId ?? null,
        playbackSessionId: summary?.playbackSessionId ?? summary?.sessionId ?? null,
        visualPayload: summary?.visualPayload?.hasVisualData ? summary.visualPayload : undefined,
      };
      try {
        sessionStorage.setItem("presenz_interview_results", JSON.stringify(resultsData));
      } catch {
        // Fallback without raw keyframes if sessionStorage quota is tight
        const leanData = {
          ...resultsData,
          visualPayload: resultsData.visualPayload
            ? { ...resultsData.visualPayload, keyframes: [] }
            : undefined,
        };
        sessionStorage.setItem("presenz_interview_results", JSON.stringify(leanData));
      }
      router.push("/dashboard/recruitment/interview/results");
    },
    [effectiveJobTitle, effectiveIndustry, selectedRole, selectedType, intakeContext, router]
  );

  if (mounted && isLoaded && !userId) {
    return <GuestGate featureName="Mock Interview" />;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Session Room
  // ─────────────────────────────────────────────────────────────────────────

  if (pageState === "session") {
    return (
      <InterviewSessionActive
        config={{
          jobTitle: effectiveJobTitle,
          industry: effectiveIndustry,
          level: selectedRole,
          interviewType: (selectedType || "behavioral") as "behavioral" | "technical" | "situational",
          totalQuestions: TOTAL_QUESTIONS,
        }}
        cameraOptIn={cameraOptIn}
        intakeContext={intakeContext}  // Sprint R1: wire intake context for personalized questions
        onExit={handleExit}
        onComplete={handleSessionComplete}
        onEndEarly={(records, sessionId, extra) => {
          if (records.length === 0) {
            handleExit();
            return;
          }
          const resultsData = {
            jobTitle: effectiveJobTitle,
            industry: effectiveIndustry,
            level: selectedRole,
            sessionType: selectedType || "behavioral",
            intakeContext: intakeContext ?? undefined,
            records,
            sessionId: sessionId ?? null,
            playbackSessionId: extra?.playbackSessionId ?? sessionId ?? null,
            visualPayload: extra?.visualPayload?.hasVisualData ? extra.visualPayload : undefined,
          };
          try {
            sessionStorage.setItem("presenz_interview_results", JSON.stringify(resultsData));
          } catch {
            const leanData = {
              ...resultsData,
              visualPayload: resultsData.visualPayload
                ? { ...resultsData.visualPayload, keyframes: [] }
                : undefined,
            };
            sessionStorage.setItem("presenz_interview_results", JSON.stringify(leanData));
          }
          router.push("/dashboard/recruitment/interview/results");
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
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 overflow-x-hidden">
      {/* Back */}
      <Link
        href="/dashboard/recruitment"
        className="inline-flex items-center gap-2 text-edge text-sm hover:text-clean transition-colors mb-8"
      >
        <ArrowLeft size={14} /> Back to Recruitment
      </Link>

      <div className="mb-8">
        <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">
          {isAcademic ? "Student Path · Admissions Prep" : "Recruitment"}
        </span>
        <h1 className="text-3xl font-black text-clean mb-2">
          {isAcademic ? "Academic Entrance Interview" : "Mock Interview"}
        </h1>
        <p className="text-edge text-sm mb-5">
          {isAcademic
            ? "Practice for High School, College, Law School, Medical School, Graduate, or Continuing Education admissions interviews with instant AI coaching."
            : "AI-generated questions. Real-time feedback. Score on STAR structure, clarity, and specificity. Practice until you're ready."}
        </p>

        {/* Career vs Academic mode toggle */}
        <div className="flex flex-wrap sm:inline-flex gap-1 p-1 rounded-xl bg-chamber/60 border border-edge/15">
          <button
            type="button"
            onClick={() => switchMode("career")}
            className={`flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              !isAcademic
                ? "bg-signal text-white shadow"
                : "text-edge hover:text-clean"
            }`}
          >
            Career / Job Interview
          </button>
          <button
            type="button"
            onClick={() => switchMode("academic")}
            className={`flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              isAcademic
                ? "bg-signal text-white shadow"
                : "text-edge hover:text-clean"
            }`}
          >
            🎓 Academic Entrance
          </button>
        </div>
      </div>

      {/* Session setup */}
      <div className="space-y-5">
        {prefilledFromIntake && !isAcademic && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-signal/10 border border-signal/20 text-xs text-clean/85">
            <span>
              {intakeContext?.synced_from === "learning"
                ? "Synced from your Learning profile — edit anytime below or start right away."
                : "Pre-filled from your Recruitment profile — edit anytime below or start right away."}
            </span>
          </div>
        )}
        {/* Primary fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="min-w-0">
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              {isAcademic ? "Institution Type" : "Industry"}
            </label>
            <div className="relative">
              <select
                value={selectedIndustry}
                onChange={(e) => setSelectedIndustry(e.target.value)}
                className="w-full min-h-[44px] bg-chamber/60 border border-edge/20 text-clean rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors appearance-none cursor-pointer"
              >
                <option value="" disabled className="text-edge/40">
                  {isAcademic ? "Select institution type" : "Select industry"}
                </option>
                {activeDropdownOptions.map((opt) => (
                  <option key={opt} value={opt} className="bg-chamber">
                    {opt}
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
                placeholder={isAcademic ? "Enter your institution type" : "Enter your industry"}
                value={customIndustry}
                onChange={(e) => setCustomIndustry(e.target.value)}
                className="mt-2 w-full min-h-[44px] bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-signal/60 transition-colors"
              />
            )}
          </div>

          <div className="min-w-0">
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              {isAcademic ? "Target School / Program (Optional)" : "Target Role / Job Title"}
            </label>
            <input
              type="text"
              placeholder={
                isAcademic
                  ? "e.g. Biology at Michigan, JD at Georgetown, MD Program"
                  : "e.g. Product Manager at Google"
              }
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full min-h-[44px] bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
            />
          </div>
        </div>

        {/* Experience level / Grade level */}
        <div className="min-w-0">
          <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
            {isAcademic ? "Grade / Academic Level" : "Experience Level"}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {activeLevelOptions.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`min-w-0 min-h-[44px] flex items-center px-3 py-2.5 rounded-xl border text-xs font-medium transition-all duration-200 text-left ${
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
        <div className="min-w-0">
          <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
            {isAcademic ? "Question Focus" : "Interview Type"}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {activeSessionTypes.map((type) => (
              <button
                key={type.id}
                type="button"
                onClick={() => setSelectedType(type.id)}
                className={`min-w-0 p-4 rounded-xl border text-left transition-all duration-200 ${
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
              <div className="flex flex-wrap gap-3 text-xs text-edge/70">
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

        {/* Optional Camera Body-Language Analysis (OFF by default) */}
        <CameraOptInControl
          enabled={cameraOptIn}
          onChange={setCameraOptIn}
          forceCloseModal={pageState !== "setup"}
        />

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
