"use client";

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  Suspense,
  type ReactNode,
} from "react";
import { useSession } from "@/lib/auth-client";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Send,
  RefreshCw,
  CheckCircle,
  Trophy,
  TrendingUp,
  Target,
  Zap,
  Mic,
  Volume2,
  VolumeX,
  AlertCircle,
  LogOut,
  Sparkles,
  User,
} from "lucide-react";
import {
  normalizePressureLevel,
  type PressureLevel,
} from "@/lib/intake-context";
import { getIntakeLocalKey } from "@/hooks/useModuleIntake";
import { useMicInput } from "@/components/sessions/useMicInput";
import { useVisualPresence } from "@/hooks/useVisualPresence";
import CameraOptInControl, {
  CameraMonitoringBadge,
} from "@/components/sessions/CameraOptInControl";
import SessionVisualReview from "@/components/sessions/SessionVisualReview";
import { reassignSessionRecordings } from "@/lib/local-recordings";
import type { NonverbalAnalysisResult } from "@/lib/nonverbal-brain";
import {
  BGE_VOICE_ASSIGNMENTS,
  type ResonanceVoiceId,
} from "@/services/resonance/characters";
import {
  speakWithResonanceVoice,
  stopResonancePlayback,
} from "@/lib/resonance-client";

// =====================================================================
// STATIC SCENARIO DATA (briefings + accessible color tokens + defaults)
// =====================================================================
interface ScenarioConfig {
  title: string;
  subtitle: string;
  briefing: string;
  color: string;
  buttonBg: string;
  buttonText: string;
  characterName: string;
  characterRole: string;
  characterGender: "female" | "male";
  openingLine: string;
  maxTurns: number;
  difficulty: PressureLevel;
}

interface AdaptiveScenarioPreview {
  title: string;
  subtitle: string;
  situationBriefing: string;
  characterName: string;
  characterRole: string;
  characterGender: "female" | "male";
  openingLine: string;
  maxTurns: number;
  difficulty: PressureLevel;
  isAdaptive?: boolean;
}

const DIFFICULTY_META: Record<
  PressureLevel,
  { label: string; color: string }
> = {
  beginner: { label: "Beginner", color: "#22C55E" },
  intermediate: { label: "Intermediate", color: "#1A6EFF" },
  advanced: { label: "Advanced", color: "#F59E0B" },
  expert: { label: "Expert", color: "#EF4444" },
};

const scenarioData: Record<string, ScenarioConfig> = {
  custom: {
    title: "Custom Role Scenario",
    subtitle: "Built directly for your role and pressure level",
    color: "#22C55E",
    buttonBg: "#22C55E",
    buttonText: "#0A0A0A",
    characterName: "Jordan Morales",
    characterRole: "Workplace Counterpart",
    characterGender: "male",
    openingLine:
      "Thanks for stepping aside for a minute. We have an issue that came up today and I want to hear how you plan to handle it.",
    maxTurns: 5,
    difficulty: "beginner",
    briefing:
      "Preparing a live simulation tailored directly to your role, industry, and calibrated pressure level.",
  },
  negotiation: {
    title: "Offer & Pay Negotiation",
    subtitle: "Advocate for fair terms with confidence",
    color: "#1A6EFF",
    buttonBg: "#1A6EFF",
    buttonText: "#FFFFFF",
    characterName: "Sarah Chen",
    characterRole: "Senior Recruiter, Apex Technologies",
    characterGender: "female",
    openingLine:
      "Hi, thanks for picking up. I wanted to follow up on the offer we sent over — have you had a chance to review it?",
    maxTurns: 6,
    difficulty: "intermediate",
    briefing:
      "You received an offer for the Software Engineer role at Apex Technologies. The base salary is $95,000 — $15,000 below your target of $110,000. The recruiter, Sarah Chen, is available now for a call. You have data supporting your range. This is your shot.",
  },
  "manager-conflict": {
    title: "Conflict Resolution",
    subtitle: "Address workplace friction without burning trust",
    color: "#F59E0B",
    buttonBg: "#F59E0B",
    buttonText: "#0A0A0A",
    characterName: "David Ortiz",
    characterRole: "Engineering Manager",
    characterGender: "male",
    openingLine: "Hey, you wanted to meet. What's on your mind?",
    maxTurns: 6,
    difficulty: "advanced",
    briefing:
      "Your manager, David Ortiz, has been publicly dismissing your contributions in team standups for 3 weeks. It's affecting your reputation and morale. You've requested a 1:1. The goal: address the pattern directly, understand what's behind it, and establish a path forward — without burning the relationship.",
  },
  "college-interview": {
    title: "Admissions & Panel Interview",
    subtitle: "Bring your real story to life under scrutiny",
    color: "#22C55E",
    buttonBg: "#15803D",
    buttonText: "#FFFFFF",
    characterName: "Dr. Patricia Walsh",
    characterRole: "Alumni Interviewer, Class of 2003",
    characterGender: "female",
    openingLine:
      "Welcome — it's great to meet you. I graduated in 2003, so I've been doing these interviews for about fifteen years now. Tell me a bit about yourself — not the resume version, but who you actually are.",
    maxTurns: 6,
    difficulty: "beginner",
    briefing:
      "You're in a 30-minute alumni interview for admission to your first-choice university. Your interviewer, Dr. Patricia Walsh (Class of 2003), will ask about your academic interests, extracurriculars, and why this school. Your application was strong — this interview seals it.",
  },
  "hostile-pitch": {
    title: "High-Stakes Stakeholder Pitch",
    subtitle: "Defend your proposal under tough questioning",
    color: "#EF4444",
    buttonBg: "#DC2626",
    buttonText: "#FFFFFF",
    characterName: "Investor Panel",
    characterRole: "Apex Ventures — Marcus Webb, Priya Sharma, and Jin Lee",
    characterGender: "male",
    openingLine:
      "Alright. We've seen your deck. Before we get into numbers — help me understand why this market needs another SaaS tool right now. What's the actual pain you're solving that nobody else has?",
    maxTurns: 7,
    difficulty: "expert",
    briefing:
      "You just finished your 5-minute pitch for your SaaS startup to a panel at Apex Ventures. You're asking for $2M seed. The three investors in the room are known for hard, fast questioning. They didn't look impressed during your pitch. Now it's Q&A time.",
  },
  "crisis-comm": {
    title: "Crisis & Incident Communication",
    subtitle: "Lead calmly when pressure spikes",
    color: "#38BDF8",
    buttonBg: "#0369A1",
    buttonText: "#FFFFFF",
    characterName: "Alex Rivera",
    characterRole: "Senior Engineer — Your Team",
    characterGender: "male",
    openingLine:
      "Hey, I'm glad you called this. The team is... not great right now. I'm getting messages from people who don't know what to say to the client. What are we doing?",
    maxTurns: 6,
    difficulty: "advanced",
    briefing:
      "Your team's last deploy introduced a critical bug that took down your company's largest client for 90 minutes. Revenue impact: $80K. It's 4:45 PM on a Friday. The team is shaken, leadership is asking for answers, and the client is demanding a post-mortem. You need to address your team first.",
  },
};

function renderInlineDialogue(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

// =====================================================================
// TYPES
// =====================================================================
interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

interface TurnScore {
  composure: number;
  communication: number;
  decisionQuality: number;
  feedback: string;
}

interface Debrief {
  overallScore: number;
  grade: string;
  headline: string;
  strengths: string[];
  improvements: string[];
  keyMoment: string;
  outcome: string;
}

type Phase = "briefing" | "simulation" | "complete";

// =====================================================================
// SCORE BADGE
// =====================================================================
function ScoreBadge({ label, score, color }: { label: string; score: number; color: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className="text-xs font-black"
        style={{ color }}
      >
        {score}/10
      </div>
      <div className="text-edge/50 text-xs">{label}</div>
    </div>
  );
}

// =====================================================================
// GRADE COLOR
// =====================================================================
function gradeColor(grade: string): string {
  switch (grade) {
    case "S": return "#A855F7";
    case "A": return "#22C55E";
    case "B": return "#1A6EFF";
    case "C": return "#F59E0B";
    default: return "#EF4444";
  }
}

// =====================================================================
// MAIN PAGE
// =====================================================================
// ───────────────────────────────────────────────────────────────────
// GuestGate
// ───────────────────────────────────────────────────────────────────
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

function LearningSessionContent() {
  const { data: _baSession, isPending: _baPending } = useSession();
  const userId = _baSession?.user?.id;
  const isLoaded = !_baPending;
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const scenarioId = params.scenarioId as string;
  const focusParam = (searchParams.get("focus") ?? "").trim();
  const scenario = scenarioData[scenarioId];

  const [intakeContext, setIntakeContext] = useState<Record<string, unknown> | null>(null);
  const [intakeHydrated, setIntakeHydrated] = useState(false);

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;

    const hydrateIntake = async () => {
      const scopedKey = getIntakeLocalKey("learning", userId);
      let localParsed: Record<string, unknown> | null = null;
      try {
        const raw = localStorage.getItem(scopedKey);
        if (raw) {
          localParsed = JSON.parse(raw) as Record<string, unknown>;
        }
      } catch {
        // Ignore storage read errors
      }

      if (userId) {
        try {
          const res = await fetch("/api/user/module-preferences?module=learning");
          if (res.ok && !cancelled) {
            const data = await res.json();
            const resolvedPrefs =
              (data?.prefill && typeof data.prefill === "object"
                ? data.prefill
                : data?.preferences && typeof data.preferences === "object"
                ? data.preferences
                : null) as Record<string, unknown> | null;
            if (resolvedPrefs) {
              setIntakeContext(resolvedPrefs);
              try {
                localStorage.setItem(scopedKey, JSON.stringify(resolvedPrefs));
              } catch {
                // Ignore storage quota errors
              }
            } else {
              // Authoritative empty DB for this user — never bleed stale local cache
              setIntakeContext(null);
              try {
                localStorage.removeItem(scopedKey);
              } catch {
                // Ignore storage errors
              }
            }
            setIntakeHydrated(true);
            return;
          }
        } catch {
          // Fall back to user-scoped localStorage below
        }
      }

      if (!cancelled) {
        setIntakeContext(localParsed);
        setIntakeHydrated(true);
      }
    };

    hydrateIntake();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, userId]);

  const savedRole =
    typeof intakeContext?.learning_role === "string"
      ? intakeContext.learning_role.trim()
      : "";
  const savedIndustry =
    typeof intakeContext?.learning_industry === "string"
      ? intakeContext.learning_industry.trim()
      : "";
  const savedPressure = normalizePressureLevel(
    typeof intakeContext?.learning_pressure_level === "string"
      ? intakeContext.learning_pressure_level
      : null
  );
  const shouldTailor =
    scenarioId === "custom" ||
    Boolean(focusParam) ||
    Boolean(savedRole || savedIndustry || savedPressure);

  const [phase, setPhase] = useState<Phase>("briefing");
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewScenario, setPreviewScenario] =
    useState<AdaptiveScenarioPreview | null>(null);
  const [previewToken, setPreviewToken] = useState<string | null>(null);
  const [previewRequested, setPreviewRequested] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState(scenario?.title ?? "");
  const [activeSubtitle, setActiveSubtitle] = useState(scenario?.subtitle ?? "");
  const [activeBriefing, setActiveBriefing] = useState(scenario?.briefing ?? "");
  const [activeDifficulty, setActiveDifficulty] = useState<PressureLevel>(
    scenario?.difficulty ?? "intermediate"
  );
  const [characterName, setCharacterName] = useState("");
  const [characterRole, setCharacterRole] = useState("");
  const [characterGender, setCharacterGender] = useState<"female" | "male">(
    scenario?.characterGender ?? "male"
  );
  const [maxTurns, setMaxTurns] = useState(scenario?.maxTurns ?? 6);
  const [turnNumber, setTurnNumber] = useState(0);

  const [conversation, setConversation] = useState<ConversationTurn[]>([]);
  const [turnScores, setTurnScores] = useState<TurnScore[]>([]);
  const [userInput, setUserInput] = useState("");
  const [debrief, setDebrief] = useState<Debrief | null>(null);
  const [finalCharacterReply, setFinalCharacterReply] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // Opt-in visual body-language analysis (OFF by default)
  const [cameraOptIn, setCameraOptIn] = useState(false);
  const [nonverbalAnalysis, setNonverbalAnalysis] =
    useState<NonverbalAnalysisResult | null>(null);
  const [nonverbalLoading, setNonverbalLoading] = useState(false);
  const [playbackRefreshKey, setPlaybackRefreshKey] = useState(0);
  const localPlaybackIdRef = useRef<string>(`learning-local-${Date.now()}`);

  const visual = useVisualPresence({
    cameraOptIn,
    module: "learning",
    recordAudioWhenCameraOff: true,
  });

  useEffect(() => {
    if (sessionId && sessionId !== localPlaybackIdRef.current) {
      const prevId = localPlaybackIdRef.current;
      localPlaybackIdRef.current = sessionId;
      void reassignSessionRecordings(prevId, sessionId);
    }
  }, [sessionId]);

  // Inline resume banner + non-blocking exit confirmation
  const [pendingResume, setPendingResume] = useState<{
    id: string;
    title?: string | null;
    turnCount: number;
    createdAt?: string;
  } | null>(null);
  const [resuming, setResuming] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [exiting, setExiting] = useState(false);

  // ── TTS state ────────────────────────────────────────────────────────────
  const [isMuted, setIsMuted] = useState(false);
  const [resonanceAvailable, setResonanceAvailable] = useState<boolean | null>(null);
  const [aiSpeaking, setAiSpeaking] = useState(false);

  // ── Resonance™ — BGE official Learning character voice casting ───────────
  const SCENARIO_VOICE_MAP: Record<string, ResonanceVoiceId> = {
    'negotiation':       BGE_VOICE_ASSIGNMENTS.learning.negotiation,         // ravi
    'manager-conflict':  BGE_VOICE_ASSIGNMENTS.learning['manager-conflict'], // jerry
    'college-interview': BGE_VOICE_ASSIGNMENTS.learning['college-interview'],// grove
    'hostile-pitch':     BGE_VOICE_ASSIGNMENTS.learning['hostile-pitch'],    // declan
    'crisis-comm':       BGE_VOICE_ASSIGNMENTS.learning['crisis-comm'],      // echo
    'custom':            'grove',
  };

  const resolveVoiceId = (
    slug: string,
    gender?: "female" | "male" | null,
    difficulty?: PressureLevel
  ): ResonanceVoiceId => {
    if (gender === "female") {
      return difficulty === "beginner" || slug === "college-interview"
        ? "vera"
        : "charlotte";
    }
    if (slug === "custom") {
      return difficulty === "advanced" || difficulty === "expert"
        ? "declan"
        : "grove";
    }
    return SCENARIO_VOICE_MAP[slug] ?? "grove";
  };

  // ── Audio queue ref — track current Audio object to cancel before new play ──
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const stopCurrentAudio = () => {
    stopResonancePlayback(currentAudioRef);
    setAiSpeaking(false);
  };

  // ── Resonance health preflight ────────────────────────────────────────────
  const checkResonance = async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/resonance/characters');
      if (!res.ok) {
        setResonanceAvailable(false);
        return false;
      }
      const data = await res.json();
      const isAvailable = data?.ttsConfigured === true;
      setResonanceAvailable(isAvailable);
      return isAvailable;
    } catch {
      setResonanceAvailable(false);
      return false;
    }
  };

  // ── speakWithResonance — HTTP call to VoiceEngine via Presenz proxy ──────
  const speakWithResonance = async (text: string, voiceId: ResonanceVoiceId) => {
    if (isMuted) return;
    await speakWithResonanceVoice({
      text,
      voiceId,
      speed: 1.0,
      audioRef: currentAudioRef,
      onStart: () => setAiSpeaking(true),
      onEnd: () => setAiSpeaking(false),
    });
  };

  // Keep stopCurrentAudio accessible as a stable ref for mic coordination
  const stopCurrentAudioRef = useRef(stopCurrentAudio);
  useEffect(() => { stopCurrentAudioRef.current = stopCurrentAudio; });

  // Clean up audio on unmount
  useEffect(() => {
    return () => { stopCurrentAudio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Voice input ──────────────────────────────────────────────────────────
  const mic = useMicInput({
    onTranscriptChange: (text) => setUserInput(text),
    onError: (msg) => setError(msg),
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation, loading]);

  const loadAdaptivePreview = useCallback(async () => {
    if (!scenario || !userId) return;
    setPreviewLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/learning/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          scenarioId,
          intakeContext: intakeContext ?? undefined,
          customFocus: focusParam || undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed to tailor scenario");
      const data = await res.json();
      if (data?.scenario) {
        const preview = data.scenario as AdaptiveScenarioPreview;
        setPreviewScenario(preview);
        setPreviewToken(
          typeof data.previewToken === "string" ? data.previewToken : null
        );
        setActiveTitle(preview.title || scenario.title);
        setActiveSubtitle(preview.subtitle || scenario.subtitle);
        setActiveBriefing(preview.situationBriefing || scenario.briefing);
        setCharacterName(preview.characterName || scenario.characterName);
        setCharacterRole(preview.characterRole || scenario.characterRole);
        setCharacterGender(
          preview.characterGender === "female" ? "female" : "male"
        );
        setMaxTurns(preview.maxTurns || scenario.maxTurns);
        setActiveDifficulty(
          normalizePressureLevel(preview.difficulty) ?? scenario.difficulty
        );
      }
    } catch {
      setError(
        "Could not tailor a fresh scenario right now. You can retry or enter directly."
      );
    } finally {
      setPreviewLoading(false);
    }
  }, [scenario, userId, scenarioId, intakeContext, focusParam]);

  // Fetch tailored preview automatically in briefing phase when user has intake context or custom scenario
  useEffect(() => {
    if (
      phase !== "briefing" ||
      !isLoaded ||
      !userId ||
      !intakeHydrated ||
      !scenario ||
      !shouldTailor ||
      previewRequested
    ) {
      return;
    }
    setPreviewRequested(true);
    void loadAdaptivePreview();
  }, [
    phase,
    isLoaded,
    userId,
    intakeHydrated,
    scenario,
    shouldTailor,
    previewRequested,
    loadAdaptivePreview,
  ]);

  // Check if there's an active session to offer an inline resume banner on briefing
  useEffect(() => {
    if (phase !== "briefing" || !isLoaded || !userId || !scenario) return;

    let cancelled = false;
    const checkResumeSession = async () => {
      try {
        const res = await fetch("/api/learning/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "check" }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && data.hasActiveSession && data.session?.topicOrScenario === scenarioId) {
          setPendingResume({
            id: data.session.id,
            title: typeof data.session.title === "string" ? data.session.title : null,
            turnCount: typeof data.session.turnCount === "number" ? data.session.turnCount : 0,
            createdAt: data.session.createdAt,
          });
        } else if (!cancelled) {
          setPendingResume(null);
        }
      } catch (err) {
        console.warn("Resume check failed:", err);
      }
    };
    checkResumeSession();
    return () => {
      cancelled = true;
    };
  }, [phase, isLoaded, userId, scenarioId, scenario]);

  const handleResumeSession = async () => {
    if (!pendingResume || !scenario) return;
    setResuming(true);
    setError(null);
    checkResonance().catch(() => {});
    try {
      const sessionRes = await fetch(`/api/sessions/${pendingResume.id}`);
      if (!sessionRes.ok) throw new Error("Failed to restore session");
      const sessionData = await sessionRes.json();
      const history: ConversationTurn[] = Array.isArray(sessionData.conversationHistory)
        ? sessionData.conversationHistory
        : [];
      const meta =
        sessionData.metadata && typeof sessionData.metadata === "object"
          ? (sessionData.metadata as Record<string, unknown>)
          : {};
      const restoredTitle =
        typeof meta.title === "string" && meta.title.trim()
          ? meta.title.trim()
          : scenario.title;
      const restoredSubtitle =
        typeof meta.subtitle === "string" && meta.subtitle.trim()
          ? meta.subtitle.trim()
          : scenario.subtitle;
      const restoredBriefing =
        typeof meta.situationBriefing === "string" && meta.situationBriefing.trim()
          ? meta.situationBriefing.trim()
          : scenario.briefing;
      const restoredName =
        typeof meta.characterName === "string" && meta.characterName
          ? meta.characterName
          : scenario.characterName;
      const restoredRole =
        typeof meta.characterRole === "string" && meta.characterRole
          ? meta.characterRole
          : scenario.characterRole;
      const restoredGender: "female" | "male" =
        meta.characterGender === "female"
          ? "female"
          : meta.characterGender === "male"
          ? "male"
          : scenario.characterGender;
      const restoredDifficulty: PressureLevel =
        normalizePressureLevel(
          typeof meta.difficulty === "string" ? meta.difficulty : null
        ) ?? scenario.difficulty;
      const restoredMaxTurns =
        typeof meta.maxTurns === "number" && meta.maxTurns > 0
          ? meta.maxTurns
          : scenario.maxTurns;
      const restoredScores: TurnScore[] = Array.isArray(meta.turnScores)
        ? (meta.turnScores as TurnScore[])
        : [];
      const fallbackOpeningLine =
        typeof meta.openingLine === "string" && meta.openingLine
          ? meta.openingLine
          : scenario.openingLine;
      const restoredHistory: ConversationTurn[] =
        history.length > 0
          ? history
          : [{ role: "assistant", content: fallbackOpeningLine }];

      setSessionId(pendingResume.id);
      setActiveTitle(restoredTitle);
      setActiveSubtitle(restoredSubtitle);
      setActiveBriefing(restoredBriefing);
      setActiveDifficulty(restoredDifficulty);
      setConversation(restoredHistory);
      setCharacterName(restoredName);
      setCharacterRole(restoredRole);
      setCharacterGender(restoredGender);
      setMaxTurns(restoredMaxTurns);
      setTurnScores(restoredScores);
      setTurnNumber(Math.floor(restoredHistory.length / 2));
      setPendingResume(null);
      setPhase("simulation");
    } catch {
      setError("Could not resume your previous session. You can start fresh below.");
    } finally {
      setResuming(false);
    }
  };

  const handleStartFresh = async () => {
    if (!pendingResume) return;
    const staleId = pendingResume.id;
    setPendingResume(null);
    try {
      await fetch("/api/learning/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "abandon", sessionId: staleId }),
      });
    } catch (err) {
      console.warn("Abandon stale session failed:", err);
    }
  };

  if (isLoaded && !userId) {
    return <GuestGate featureName="Learning" />;
  }

  if (!scenario) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <p className="text-clean">Scenario not found.</p>
        <Link href="/dashboard/learning" className="text-signal text-sm mt-4 inline-block">
          ← Back to Scenarios
        </Link>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // START SIMULATION
  // ------------------------------------------------------------------
  const startSimulation = async () => {
    setLoading(true);
    setError(null);
    setFinalCharacterReply("");
    setShowExitConfirm(false);
    if (pendingResume) {
      const staleId = pendingResume.id;
      setPendingResume(null);
      fetch("/api/learning/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "abandon", sessionId: staleId }),
      }).catch(() => {});
    }
    // Resonance™ health preflight — non-blocking (fallback handles failure gracefully)
    checkResonance().catch(() => {/* silent — fallback will handle it */});
    // S3-2: Resume AudioContext on user gesture (iOS Safari requirement)
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioContext = new AudioCtx();
        audioContextRef.current = audioContext;
        if (audioContext.state === "suspended") {
          await audioContext.resume();
        }
      }
    } catch {
      // AudioContext not available or already initialized
    }
    try {
      const res = await fetch("/api/learning/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          scenarioId,
          conversationHistory: [],
          intakeContext: intakeContext ?? undefined,
          customFocus: focusParam || undefined,
          previewToken: previewToken ?? undefined,
        }),
      });

      if (!res.ok) throw new Error("Failed to start session");

      const data = await res.json();
      const resolvedGender: "female" | "male" =
        data.characterGender === "female"
          ? "female"
          : data.characterGender === "male"
          ? "male"
          : characterGender;
      const resolvedDifficulty: PressureLevel =
        normalizePressureLevel(data.difficulty) ?? activeDifficulty;

      setSessionId(data.sessionId ?? null);
      if (typeof data.title === "string" && data.title.trim()) {
        setActiveTitle(data.title);
      }
      if (typeof data.subtitle === "string" && data.subtitle.trim()) {
        setActiveSubtitle(data.subtitle);
      }
      if (typeof data.situationBriefing === "string" && data.situationBriefing.trim()) {
        setActiveBriefing(data.situationBriefing);
      }
      setCharacterName(data.characterName);
      setCharacterRole(data.characterRole);
      setCharacterGender(resolvedGender);
      setActiveDifficulty(resolvedDifficulty);
      setMaxTurns(data.maxTurns ?? 6);

      setConversation([{ role: "assistant", content: data.openingLine }]);
      // Speak the opening line with Resonance™ routed by characterGender
      const voiceId = resolveVoiceId(scenarioId, resolvedGender, resolvedDifficulty);
      speakWithResonance(data.openingLine, voiceId);
      setPhase("simulation");
    } catch {
      setError("Failed to start simulation. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // SUBMIT USER RESPONSE
  // ------------------------------------------------------------------
  const handleSubmit = async () => {
    if (!userInput.trim() || loading) return;

    // Stop mic & visual monitoring if active before submitting
    if (mic.isRecording) mic.stopListening();
    if (visual.isMonitoring) {
      await visual.stopMonitoring({
        sessionId: sessionId || localPlaybackIdRef.current,
        clipIndex: turnNumber,
        clipLabel: `Turn ${turnNumber + 1}`,
      });
    }

    const newMessage = userInput.trim();
    setUserInput("");
    mic.clearTranscript();
    setLoading(true);
    setError(null);

    const updatedConversation: ConversationTurn[] = [
      ...conversation,
      { role: "user", content: newMessage },
    ];
    setConversation(updatedConversation);

    try {
      const res = await fetch("/api/learning/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "respond",
          scenarioId,
          userMessage: newMessage,
          conversationHistory: conversation,
          sessionId,
          intakeContext: intakeContext ?? undefined,
        }),
      });

      if (!res.ok) throw new Error("Failed to get response");

      const data = await res.json();

      const updatedConversationWithAI: ConversationTurn[] = [
        ...updatedConversation,
        { role: "assistant", content: data.characterResponse },
      ];

      setConversation(updatedConversationWithAI);

      // Speak AI character response aloud with Resonance™ routed by characterGender
      const voiceId = resolveVoiceId(scenarioId, characterGender, activeDifficulty);
      speakWithResonance(data.characterResponse, voiceId);

      const nextTurnScores = [...turnScores, data.turnScore];
      setTurnScores(nextTurnScores);
      setTurnNumber(data.turnNumber);

      if (data.isComplete) {
        setFinalCharacterReply(data.characterResponse || "");
        setDebrief(data.debrief);
        setShowExitConfirm(false);
        setPhase("complete");
        setPlaybackRefreshKey((k) => k + 1);

        const visualPayload = visual.getAccumulatedPayload();
        if (visualPayload.hasVisualData) {
          const userTranscript = updatedConversationWithAI
            .filter((t) => t.role === "user")
            .map((t, idx) => `Turn ${idx + 1}: ${t.content}`)
            .join("\n");

          setNonverbalLoading(true);
          fetch("/api/visual/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              module: "learning",
              sessionId,
              topicOrRole: `${activeTitle || scenario.title} (${characterName || scenario.characterName})`,
              transcript: userTranscript,
              durationSeconds: visualPayload.telemetry?.durationSeconds,
              telemetry: visualPayload.telemetry,
              keyframes: visualPayload.keyframes,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
              if (json?.analysis) {
                setNonverbalAnalysis(json.analysis as NonverbalAnalysisResult);
              }
            })
            .catch(() => {})
            .finally(() => setNonverbalLoading(false));
        }
      } else if (sessionId) {
        // Autosave: fire-and-forget update to DB for active sessions (including turnScores)
        fetch("/api/learning/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "autosave",
            sessionId,
            conversationHistory: updatedConversationWithAI,
            turnCount: Math.floor(updatedConversationWithAI.length / 2),
            topicOrScenario: scenarioId,
            turnScores: nextTurnScores,
          }),
        }).catch((err) => console.warn("Autosave failed:", err));
      }
    } catch {
      setError("Something went wrong. Try again.");
      // Remove the user message we optimistically added
      setConversation(conversation);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const resetSimulation = () => {
    if (mic.isRecording) mic.stopListening();
    mic.clearTranscript();
    visual.cleanup();
    visual.resetAccumulated();
    localPlaybackIdRef.current = `learning-local-${Date.now()}`;
    setNonverbalAnalysis(null);
    setNonverbalLoading(false);
    // Stop Resonance™ audio and any browser fallback
    stopCurrentAudio();
    // Only mark session as abandoned if it is NOT already completed
    if (sessionId && phase !== "complete") {
      fetch("/api/learning/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "abandon",
          sessionId,
        }),
      }).catch((err) => console.warn("Abandon failed:", err));
    }
    setPhase("briefing");
    setConversation([]);
    setTurnScores([]);
    setDebrief(null);
    setFinalCharacterReply("");
    setSessionId(null);
    setUserInput("");
    setError(null);
    setTurnNumber(0);
    setShowExitConfirm(false);
    setPendingResume(null);
  };

  const handleExitAndSave = async () => {
    setExiting(true);
    if (mic.isRecording) mic.stopListening();
    visual.cleanup();
    stopCurrentAudio();
    if (sessionId && phase === "simulation") {
      try {
        await fetch("/api/learning/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "autosave",
            sessionId,
            conversationHistory: conversation,
            turnCount: Math.floor(conversation.length / 2),
            topicOrScenario: scenarioId,
            turnScores,
          }),
        });
      } catch (err) {
        console.warn("Exit autosave failed:", err);
      }
    }
    router.push("/dashboard/learning");
  };

  const handleExitAndDiscard = async () => {
    setExiting(true);
    if (mic.isRecording) mic.stopListening();
    visual.cleanup();
    stopCurrentAudio();
    if (sessionId && phase !== "complete") {
      try {
        await fetch("/api/learning/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "abandon",
            sessionId,
          }),
        });
      } catch (err) {
        console.warn("Exit abandon failed:", err);
      }
    }
    router.push("/dashboard/learning");
  };

  // Average scores across all turns
  const avgScore = (key: keyof TurnScore) => {
    if (turnScores.length === 0) return 0;
    const nums = turnScores.map((s) => s[key] as number);
    return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
  };

  // ====================================================================
  // PHASE: BRIEFING
  // ====================================================================
  if (phase === "briefing") {
    const isTailoring = !intakeHydrated || (shouldTailor && previewLoading);
    const tailoringMissing = shouldTailor && !previewScenario;
    const displayTitle = previewScenario?.title || scenario.title;
    const displaySubtitle = previewScenario?.subtitle || scenario.subtitle;
    const displayBriefing = tailoringMissing
      ? `Your tailored briefing for ${savedRole || "your role"}${
          savedIndustry ? ` (${savedIndustry})` : ""
        } couldn't load — click Regenerate Scenario or Enter Simulation to generate it fresh.`
      : previewScenario?.situationBriefing || activeBriefing || scenario.briefing;
    const displayOpponentName = tailoringMissing
      ? ""
      : previewScenario?.characterName || characterName || scenario.characterName;
    const displayOpponentRole = tailoringMissing
      ? ""
      : previewScenario?.characterRole || characterRole || scenario.characterRole;
    const displayDifficulty: PressureLevel =
      previewScenario?.difficulty ?? savedPressure ?? activeDifficulty ?? scenario.difficulty;
    const diffBadge = DIFFICULTY_META[displayDifficulty];
    const tailoredRoleSummary =
      savedRole && savedIndustry
        ? `${savedRole} · ${savedIndustry}`
        : savedRole || savedIndustry;

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <Link
          href="/dashboard/learning"
          className="inline-flex items-center gap-2 text-edge text-sm hover:text-clean transition-colors mb-8"
        >
          <ArrowLeft size={14} /> Back to Learning
        </Link>

        <div className="mb-6">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className="text-xs font-black uppercase tracking-widest"
              style={{ color: scenario.color }}
            >
              Learning · Briefing
            </span>
            <span
              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
              style={{
                color: diffBadge.color,
                backgroundColor: `${diffBadge.color}18`,
                border: `1px solid ${diffBadge.color}40`,
              }}
            >
              Calibrated: {diffBadge.label}
            </span>
            {tailoredRoleSummary && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-cleared/10 text-cleared border border-cleared/30">
                {tailoredRoleSummary}
              </span>
            )}
          </div>
          {isTailoring ? (
            <div className="space-y-2.5 mt-2">
              <div className="h-8 w-3/4 rounded-lg bg-chamber/80 animate-pulse" />
              <div className="h-4 w-1/2 rounded-lg bg-chamber/60 animate-pulse" />
            </div>
          ) : (
            <>
              <h1 className="text-3xl font-black text-clean mb-1.5">
                {displayTitle}
              </h1>
              {displaySubtitle && (
                <p className="text-edge text-sm">{displaySubtitle}</p>
              )}
            </>
          )}
        </div>

        {/* Briefing card — shows crisp Presenz skeleton while tailoring */}
        {isTailoring ? (
          <div className="p-6 rounded-2xl border border-cleared/25 bg-chamber/60 mb-6">
            <div className="flex items-center gap-2.5 mb-4">
              <span className="w-4 h-4 border-2 border-cleared border-t-transparent rounded-full animate-spin flex-shrink-0" />
              <span className="text-cleared text-xs font-bold uppercase tracking-wider">
                Tailoring scenario for {savedRole || "your role"}
                {savedPressure
                  ? ` (${DIFFICULTY_META[savedPressure].label})`
                  : ""}
                ...
              </span>
            </div>
            <div className="space-y-2.5">
              <div className="h-3.5 w-full rounded bg-obsidian/70 animate-pulse" />
              <div className="h-3.5 w-11/12 rounded bg-obsidian/70 animate-pulse" />
              <div className="h-3.5 w-4/5 rounded bg-obsidian/70 animate-pulse" />
            </div>
          </div>
        ) : (
          <div
            className="p-6 rounded-2xl border mb-6"
            style={{
              backgroundColor: `${scenario.color}08`,
              borderColor: `${scenario.color}25`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-clean font-bold text-sm uppercase tracking-wider">
                Situation Briefing
              </h2>
              {shouldTailor && (
                <button
                  type="button"
                  onClick={() => void loadAdaptivePreview()}
                  disabled={previewLoading || loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-obsidian/70 hover:bg-obsidian border border-edge/20 hover:border-cleared/50 text-edge hover:text-clean text-xs font-semibold transition-all disabled:opacity-50"
                >
                  <RefreshCw
                    size={12}
                    className={previewLoading ? "animate-spin" : ""}
                  />
                  Regenerate Scenario
                </button>
              )}
            </div>

            <p className="text-clean text-sm leading-relaxed mb-4">
              {displayBriefing}
            </p>

            {/* Opponent preview chip — hidden when tailored preview failed to prevent static bleed */}
            {displayOpponentName && (
              <div className="pt-3 border-t border-edge/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-6 h-6 rounded-full bg-obsidian/80 border border-edge/20 flex items-center justify-center flex-shrink-0">
                    <User size={12} className="text-cleared" />
                  </span>
                  <span className="text-edge">
                    Speaking with{" "}
                    <span className="text-clean font-bold">
                      {displayOpponentName}
                    </span>{" "}
                    · {displayOpponentRole}
                  </span>
                </div>
                {previewScenario?.isAdaptive && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-cleared">
                    <Sparkles size={11} /> Role-Adapted
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* What you&apos;ll be evaluated on */}
        <div className="p-5 rounded-xl bg-chamber/60 border border-edge/10 mb-6">
          <h3 className="text-clean font-bold text-sm mb-3">
            Before you enter the simulation:
          </h3>
          <div className="space-y-2">
            {[
              "Read the briefing carefully — you have all the context you need",
              "There are multiple key decision points — your responses shape the outcome",
              "Composure is scored alongside content — stay grounded under pressure",
              "After the scenario, you'll receive a full performance debrief",
            ].map((tip, i) => (
              <div key={i} className="flex items-start gap-2 text-edge text-xs">
                <span
                  className="w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold mt-0.5"
                  style={{
                    backgroundColor: `${scenario.color}20`,
                    color: scenario.color,
                  }}
                >
                  {i + 1}
                </span>
                {tip}
              </div>
            ))}
          </div>
        </div>

        {/* Evaluation criteria */}
        <div className="p-4 rounded-xl bg-obsidian/60 border border-edge/10 mb-6">
          <h4 className="text-clean text-xs font-bold uppercase tracking-wider mb-3">
            Evaluation Criteria
          </h4>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Composure", icon: "🧊", desc: "Stay calm under pressure" },
              { label: "Communication", icon: "💎", desc: "Clear and specific" },
              { label: "Decision Quality", icon: "🎯", desc: "Sound choices" },
            ].map((item) => (
              <div key={item.label} className="text-center p-2">
                <span className="text-lg block mb-1">{item.icon}</span>
                <span className="text-clean text-xs font-bold block">{item.label}</span>
                <span className="text-edge/60 text-xs">{item.desc}</span>
              </div>
            ))}
          </div>
        </div>

        {error && (
          <p className="text-alert text-sm mb-4">{error}</p>
        )}

        {/* Inline resume banner (replaces blocking native confirm) */}
        {pendingResume && (
          <div className="p-5 rounded-2xl bg-chamber/80 border border-edge/20 mb-6">
            <p className="text-clean text-sm font-bold mb-1">
              Unfinished session found
            </p>
            <p className="text-edge text-xs leading-relaxed mb-4">
              You have an unfinished {pendingResume.title || displayTitle} session ({pendingResume.turnCount}{" "}
              {pendingResume.turnCount === 1 ? "turn" : "turns"} completed).
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleResumeSession}
                disabled={resuming || loading}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90"
                style={{ backgroundColor: scenario.buttonBg, color: scenario.buttonText }}
              >
                {resuming ? "Resuming..." : "Resume Session"}
              </button>
              <button
                type="button"
                onClick={handleStartFresh}
                disabled={resuming || loading}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full border border-edge/25 hover:border-edge/50 text-edge hover:text-clean font-semibold text-sm transition-all disabled:opacity-60"
              >
                Start Fresh
              </button>
            </div>
          </div>
        )}

        {/* Optional Camera Body-Language Analysis (OFF by default) */}
        <div className="mb-6">
          <CameraOptInControl
            enabled={cameraOptIn}
            onChange={setCameraOptIn}
            forceCloseModal={phase !== "briefing"}
            accentHex={scenario.color}
          />
        </div>

        <button
          onClick={startSimulation}
          disabled={loading || resuming || isTailoring}
          className="w-full min-h-[48px] py-4 rounded-full font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90"
          style={{ backgroundColor: scenario.buttonBg, color: scenario.buttonText }}
        >
          {loading ? (
            <>
              <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              Starting Simulation...
            </>
          ) : isTailoring ? (
            <>
              <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              Tailoring Scenario...
            </>
          ) : (
            <>
              <Zap size={16} /> Enter Simulation
            </>
          )}
        </button>
      </div>
    );
  }

  // ====================================================================
  // PHASE: COMPLETE — Final Debrief
  // ====================================================================
  if (phase === "complete" && debrief) {
    const gc = gradeColor(debrief.grade);

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="mb-6">
          <span
            className="text-xs font-black uppercase tracking-widest block mb-2"
            style={{ color: scenario.color }}
          >
            Learning · Debrief
          </span>
          <h1 className="text-3xl font-black text-clean mb-2">Simulation Complete</h1>
        </div>

        {/* Grade card */}
        <div
          className="p-6 rounded-2xl border mb-5 text-center"
          style={{ borderColor: `${gc}30`, backgroundColor: `${gc}08` }}
        >
          <div
            className="text-6xl font-black mb-2"
            style={{ color: gc }}
          >
            {debrief.grade}
          </div>
          <div className="text-clean font-bold text-lg mb-1">
            {debrief.overallScore}/100
          </div>
          <p className="text-edge text-sm italic">{debrief.headline}</p>
        </div>

        {/* Average scores */}
        <div className="p-4 rounded-xl bg-chamber/60 border border-edge/10 mb-5">
          <h3 className="text-clean text-xs font-bold uppercase tracking-wider mb-4">
            Performance Scores
          </h3>
          <div className="grid grid-cols-3 gap-4">
            <ScoreBadge label="Composure" score={avgScore("composure")} color="#1A6EFF" />
            <ScoreBadge label="Communication" score={avgScore("communication")} color="#22C55E" />
            <ScoreBadge label="Decision Quality" score={avgScore("decisionQuality")} color="#F59E0B" />
          </div>
        </div>

        {/* Visual Presence & Local Simulation Replay */}
        <div className="mb-5">
          <SessionVisualReview
            sessionId={sessionId || localPlaybackIdRef.current}
            nonverbalAnalysis={nonverbalAnalysis}
            analysisLoading={nonverbalLoading}
            refreshKey={playbackRefreshKey}
            playbackTitle="Simulation Replay"
          />
        </div>

        {/* Closing character response */}
        {finalCharacterReply && (
          <div className="p-4 rounded-xl bg-chamber/60 border border-edge/15 mb-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-clean text-xs font-bold uppercase tracking-wider">
                Closing Response
              </h3>
              <span className="text-edge/60 text-xs">
                {characterName || scenario.characterName}
              </span>
            </div>
            <p className="text-clean text-sm leading-relaxed">
              {renderInlineDialogue(finalCharacterReply)}
            </p>
          </div>
        )}

        {/* Outcome */}
        <div className="p-4 rounded-xl bg-obsidian/60 border border-edge/10 mb-5">
          <div className="flex items-center gap-2 mb-2">
            <Trophy size={14} className="text-signal" />
            <h3 className="text-clean text-xs font-bold uppercase tracking-wider">Outcome</h3>
          </div>
          <p className="text-edge text-sm leading-relaxed">{debrief.outcome}</p>
        </div>

        {/* Key moment */}
        <div className="p-4 rounded-xl bg-chamber/40 border border-edge/10 mb-5">
          <div className="flex items-center gap-2 mb-2">
            <Target size={14} className="text-alert" />
            <h3 className="text-clean text-xs font-bold uppercase tracking-wider">Key Moment</h3>
          </div>
          <p className="text-edge text-sm leading-relaxed">{debrief.keyMoment}</p>
        </div>

        {/* Strengths + improvements */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-xl bg-cleared/5 border border-cleared/15">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle size={14} className="text-cleared" />
              <h3 className="text-clean text-xs font-bold uppercase tracking-wider">Strengths</h3>
            </div>
            <ul className="space-y-1.5">
              {debrief.strengths.map((s, i) => (
                <li key={i} className="text-edge text-xs leading-relaxed flex items-start gap-2">
                  <span className="text-cleared mt-0.5">·</span>{s}
                </li>
              ))}
            </ul>
          </div>
          <div className="p-4 rounded-xl bg-alert/5 border border-alert/15">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp size={14} className="text-alert" />
              <h3 className="text-clean text-xs font-bold uppercase tracking-wider">Improve</h3>
            </div>
            <ul className="space-y-1.5">
              {debrief.improvements.map((s, i) => (
                <li key={i} className="text-edge text-xs leading-relaxed flex items-start gap-2">
                  <span className="text-alert mt-0.5">·</span>{s}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Turn-by-turn scores */}
        {turnScores.length > 0 && (
          <div className="p-4 rounded-xl bg-chamber/40 border border-edge/10 mb-6">
            <h3 className="text-clean text-xs font-bold uppercase tracking-wider mb-3">
              Turn-by-Turn Feedback
            </h3>
            <div className="space-y-3">
              {turnScores.map((score, i) => (
                <div key={i} className="flex items-start gap-3">
                  <span className="text-edge/40 text-xs font-bold w-6 flex-shrink-0 mt-0.5">T{i + 1}</span>
                  <div className="flex-1">
                    <p className="text-edge text-xs leading-relaxed mb-1">{score.feedback}</p>
                    <div className="flex gap-3 text-xs">
                      <span className="text-signal">🧊 {score.composure}/10</span>
                      <span className="text-cleared">💎 {score.communication}/10</span>
                      <span className="text-alert">🎯 {score.decisionQuality}/10</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Full conversation transcript */}
        {conversation.length > 0 && (
          <details className="p-4 rounded-xl bg-chamber/40 border border-edge/10 mb-6 group">
            <summary className="cursor-pointer list-none flex items-center justify-between text-clean text-xs font-bold uppercase tracking-wider min-h-[36px]">
              <span>Full Conversation Transcript ({conversation.length} messages)</span>
              <span className="text-edge/60 text-xs font-normal group-open:hidden">Expand</span>
              <span className="text-edge/60 text-xs font-normal hidden group-open:inline">Collapse</span>
            </summary>
            <div className="mt-4 space-y-3 border-t border-edge/10 pt-4">
              {conversation.map((turn, idx) => (
                <div key={idx} className="text-xs leading-relaxed">
                  <span
                    className="font-bold uppercase tracking-wider mr-2"
                    style={{ color: turn.role === "user" ? scenario.color : "#94A3B8" }}
                  >
                    {turn.role === "user" ? "You" : (characterName || scenario.characterName)}:
                  </span>
                  <span className="text-edge">{renderInlineDialogue(turn.content)}</span>
                </div>
              ))}
            </div>
          </details>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={resetSimulation}
            className="flex-1 min-h-[44px] flex items-center justify-center gap-2 border border-edge/30 text-clean font-semibold py-3 px-4 rounded-full text-sm hover:border-edge/50 transition-all"
          >
            <RefreshCw size={14} /> Try Again
          </button>
          <Link
            href="/dashboard/learning"
            className="flex-1 min-h-[44px] flex items-center justify-center gap-2 font-bold py-3 px-4 rounded-full text-sm transition-all hover:opacity-90"
            style={{ backgroundColor: scenario.buttonBg, color: scenario.buttonText }}
          >
            All Scenarios
          </Link>
          <Link
            href="/dashboard"
            className="flex-1 min-h-[44px] flex items-center justify-center gap-2 border border-edge/20 text-edge hover:text-clean font-semibold py-3 px-4 rounded-full text-sm hover:border-edge/40 transition-all"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // ====================================================================
  // PHASE: SIMULATION — Active conversation UI
  // ====================================================================
  const lastTurnScore = turnScores[turnScores.length - 1];

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div className="min-w-0">
          <span
            className="text-xs font-black uppercase tracking-widest block mb-0.5"
            style={{ color: scenario.color }}
          >
            Live Simulation
          </span>
          <h1 className="text-xl font-black text-clean">{activeTitle || scenario.title}</h1>
          {characterName && (
            <p className="text-edge text-xs mt-0.5">
              <span className="font-semibold text-clean">{characterName}</span>{" "}
              · {characterRole}
            </p>
          )}
        </div>
        {/* Exit + Mute toggle + Turn counter */}
        <div className="flex items-center gap-2.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setShowExitConfirm((prev) => !prev)}
            className="min-h-[44px] px-3 rounded-full flex items-center justify-center gap-1.5 border border-edge/20 hover:border-edge/50 text-edge hover:text-clean text-xs font-semibold transition-all"
            aria-label="Exit simulation"
            title="Exit simulation"
          >
            <LogOut size={14} />
            <span>Exit</span>
          </button>
          {/* TTS mute/unmute button */}
          <button
            type="button"
            onClick={() => {
              const next = !isMuted;
              setIsMuted(next);
              if (next) {
                // Muting: stop Resonance™ audio and any browser fallback
                stopCurrentAudioRef.current();
              }
            }}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center border border-edge/20 hover:border-edge/50 text-edge hover:text-clean transition-all"
            aria-label={isMuted ? "Unmute AI voice" : "Mute AI voice"}
            title={isMuted ? "Unmute AI voice" : "Mute AI voice"}
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <div className="text-right">
            <div className="text-edge/60 text-xs mb-1">Turn</div>
            <div className="text-clean font-black text-lg">
              {turnNumber}/{maxTurns}
            </div>
            {/* Progress bar */}
            <div className="w-16 h-1 bg-edge/10 rounded-full mt-1">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, (turnNumber / maxTurns) * 100)}%`,
                  backgroundColor: scenario.color,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Inline non-blocking exit confirmation */}
      {showExitConfirm && (
        <div className="p-4 rounded-xl bg-chamber/90 border border-edge/25 mb-4">
          <p className="text-clean text-xs font-bold mb-1">Leave this simulation?</p>
          <p className="text-edge text-xs mb-3">
            Save your progress to resume later, or end and discard this attempt.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => setShowExitConfirm(false)}
              disabled={exiting}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-full border border-edge/25 hover:border-edge/50 text-clean text-xs font-semibold transition-all"
            >
              Stay in Simulation
            </button>
            <button
              type="button"
              onClick={handleExitAndSave}
              disabled={exiting}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-full font-bold text-xs transition-all hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: scenario.buttonBg, color: scenario.buttonText }}
            >
              Leave &amp; Save Progress
            </button>
            <button
              type="button"
              onClick={handleExitAndDiscard}
              disabled={exiting}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-full border border-red-500/40 text-red-400 hover:bg-red-500/10 text-xs font-semibold transition-all disabled:opacity-50"
            >
              End &amp; Discard
            </button>
          </div>
        </div>
      )}

      {/* S3-1: Resonance unavailable banner */}
      {resonanceAvailable === false && (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 mb-4">
          <AlertCircle size={16} className="text-amber-300 flex-shrink-0" />
          <p className="text-amber-300 text-xs">Voice engine unavailable — using browser audio fallback</p>
        </div>
      )}

      {/* Live score ticker (after first turn) */}
      {lastTurnScore && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-chamber/40 border border-edge/10 mb-4">
          <div className="flex justify-around sm:justify-start gap-4 flex-shrink-0 sm:order-2">
            <ScoreBadge label="Composure" score={lastTurnScore.composure} color="#1A6EFF" />
            <ScoreBadge label="Comm" score={lastTurnScore.communication} color="#22C55E" />
            <ScoreBadge label="Decision" score={lastTurnScore.decisionQuality} color="#F59E0B" />
          </div>
          <div className="flex-1 sm:order-1 min-w-0">
            <p className="text-edge text-xs leading-relaxed">{lastTurnScore.feedback}</p>
          </div>
        </div>
      )}

      {/* Conversation thread */}
      <div className="space-y-4 mb-4 min-h-64 max-h-[50vh] overflow-y-auto pr-1">
        {conversation.map((turn, i) => (
          <div
            key={i}
            className={`flex ${turn.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                turn.role === "user"
                  ? "rounded-tr-sm"
                  : "bg-chamber/80 border border-edge/10 text-clean rounded-tl-sm"
              }`}
              style={
                turn.role === "user"
                  ? { backgroundColor: scenario.buttonBg, color: scenario.buttonText }
                  : undefined
              }
            >
              {turn.role === "assistant" && characterName && (
                <span className="text-xs font-bold block mb-1 opacity-60">
                  {characterName}
                </span>
              )}
              {renderInlineDialogue(turn.content)}
            </div>
          </div>
        ))}

        {(loading || aiSpeaking) && (
          <div className="flex justify-start">
            <div className="bg-chamber/80 border border-edge/10 rounded-2xl rounded-tl-sm px-4 py-3">
              {aiSpeaking && !loading ? (
                <div className="flex items-center gap-2">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 bg-signal/60 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="w-2 h-2 bg-signal/60 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                    <span className="w-2 h-2 bg-signal/60 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                  <span className="text-signal text-xs font-semibold italic">AI speaking…</span>
                </div>
              ) : (
                <div className="flex gap-1">
                  <span className="w-2 h-2 bg-edge/40 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 bg-edge/40 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 bg-edge/40 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Zero-PiP visual monitoring status badge (camera opted IN) */}
      {cameraOptIn && visual.isMonitoring && (
        <div className="mb-2.5 flex justify-start">
          <CameraMonitoringBadge
            active={visual.isMonitoring}
            engineStatus={visual.engineStatus}
            compact
          />
        </div>
      )}

      {/* Non-blocking camera notice */}
      {visual.cameraError && (
        <div className="mb-2.5 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-alert/10 border border-alert/25">
          <span className="text-alert text-xs">{visual.cameraError}</span>
          <button
            type="button"
            onClick={visual.clearCameraError}
            className="text-alert/70 hover:text-alert text-xs font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <p className="text-alert text-xs mb-3">{error}</p>
      )}

      {/* Input */}
      <div
        className="flex gap-2 p-3 rounded-2xl border border-edge/20 bg-chamber/60 items-end"
        style={{ borderColor: `${scenario.color}30` }}
      >
        {/* Mic button */}
        {mic.isSupported && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              if (mic.isRecording) {
                mic.stopListening();
                if (visual.isMonitoring) {
                  void visual.stopMonitoring({
                    sessionId: sessionId || localPlaybackIdRef.current,
                    clipIndex: turnNumber,
                    clipLabel: `Turn ${turnNumber + 1}`,
                  });
                }
              } else {
                // STT/TTS coordination: stop any playing Resonance™ audio before mic starts
                stopCurrentAudioRef.current();
                mic.syncTranscript(userInput);
                mic.startListening();
                void visual.startMonitoring({
                  clipIndex: turnNumber,
                  clipLabel: `Turn ${turnNumber + 1}`,
                });
              }
            }}
            disabled={loading || mic.isTranscribing}
            className={`self-end w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all flex-shrink-0 touch-manipulation disabled:opacity-30 ${
              mic.isRecording
                ? "bg-red-500 animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.5)]"
                : "bg-chamber/80 border border-edge/20 hover:border-edge/40"
            }`}
            aria-label={mic.isRecording ? "Stop recording" : "Start voice input"}
            title={mic.isRecording ? "Stop recording" : "Speak your response"}
          >
            <Mic size={16} className={mic.isRecording ? "text-white" : "text-edge"} />
          </button>
        )}

        <textarea
          ref={inputRef}
          value={
            mic.interimTranscript
              ? `${userInput ? `${userInput.trimEnd()} ` : ""}${mic.interimTranscript}`
              : userInput
          }
          onChange={(e) => {
            setUserInput(e.target.value);
            mic.syncTranscript(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            mic.isTranscribing
              ? "Transcribing your recorded response…"
              : mic.isRecording
              ? mic.mode === "recorder"
                ? "Recording… tap the red mic button when finished to transcribe"
                : "🎤 Listening… speak your response"
              : mic.isSupported
              ? "Your response… (tap 🎤 to speak, Enter to send)"
              : "Your response… (Enter to send, Shift+Enter for new line)"
          }
          rows={2}
          disabled={loading || mic.isTranscribing}
          className="flex-1 bg-transparent text-clean text-sm placeholder:text-edge/40 resize-none outline-none disabled:opacity-50"
        />

        <button
          type="button"
          onClick={handleSubmit}
          disabled={loading || mic.isTranscribing || !userInput.trim()}
          className="self-end w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all disabled:opacity-30 flex-shrink-0"
          style={{ backgroundColor: scenario.buttonBg, color: scenario.buttonText }}
          aria-label="Send response"
          title="Send response"
        >
          <Send size={16} />
        </button>
      </div>

      {/* Recording indicator with live interim transcript */}
      {mic.isRecording && (
        <div className="flex items-center gap-2 mt-1 px-1">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
          <span className="text-red-400 text-xs">
            Recording…
            {mic.interimTranscript && (
              <span className="text-edge/50 italic ml-1">{mic.interimTranscript}</span>
            )}
          </span>
        </div>
      )}

      <p className="text-edge/40 text-xs text-center mt-2">
        {mic.isSupported
          ? "Tap 🎤 to speak · Enter to send · Shift+Enter for new line"
          : "Press Enter to send · Shift+Enter for new line"}
      </p>
    </div>
  );
}

export default function LearningSessionPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
          <div className="h-6 w-32 rounded bg-chamber/70 animate-pulse mb-6" />
          <div className="h-10 w-2/3 rounded bg-chamber/80 animate-pulse mb-4" />
          <div className="h-40 w-full rounded-2xl bg-chamber/60 animate-pulse" />
        </div>
      }
    >
      <LearningSessionContent />
    </Suspense>
  );
}
