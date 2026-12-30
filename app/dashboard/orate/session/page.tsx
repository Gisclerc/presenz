"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import Link from "next/link";
import {
  ArrowLeft,
  Play,
  ChevronDown,
  Loader2,
} from "lucide-react";
import SpeechResultsLayout from "@/components/sessions/SpeechResultsLayout";
import SpeechSessionRoom, {
  DrillType,
  type SpeechVisualSubmissionPayload,
} from "@/components/sessions/SpeechSessionRoom";
import CameraOptInControl from "@/components/sessions/CameraOptInControl";
import { EvaluationPreviewCard } from "@/components/evaluation/EvaluationPreviewCard";
import type { NonverbalAnalysisResult } from "@/lib/nonverbal-brain";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type Phase = "setup" | "session" | "results";

// Map the page's drill type IDs to SpeechSessionRoom DrillType values
function mapDrillTypeToSessionRoom(drillId: string): DrillType {
  const map: Record<string, DrillType> = {
    "Speech to Boss": "presentation",
    "Investor Pitch": "pitch",
    "Team Presentation": "presentation",
    "Conference Talk": "presentation",
    "Interview Answer": "impromptu",
    "Wedding Toast": "storytelling",
    "Custom": "impromptu",
  };
  return map[drillId] ?? "impromptu";
}

type PacingVerdict = "too_slow" | "ideal" | "too_fast";

interface AnalysisResult {
  sessionId: string | null;
  wordCount: number;
  wpm: number;
  pacingVerdict: PacingVerdict;
  fillerCount: number;
  fillerBreakdown: Record<string, number>;
  clarityScore: number;
  structureScore: number;
  presenceScore: number;
  overallScore: number;
  recommendations: string[];
  whatWentWell: string;
  structureAnalysis: string;
  pacingNote: string;
  fillerNote?: string;
  transcript?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Data
// ─────────────────────────────────────────────────────────────────────────────

const drillTypes = [
  {
    id: "Speech to Boss",
    label: "Speech to Boss",
    emoji: "👔",
    description: "Propose a new idea or project to your manager",
    topicPlaceholder: "e.g. Proposing a 4-day workweek pilot",
  },
  {
    id: "Investor Pitch",
    label: "Investor Pitch",
    emoji: "💰",
    description: "Pitch your startup or idea to investors",
    topicPlaceholder: "e.g. My B2B SaaS for restaurant inventory",
  },
  {
    id: "Team Presentation",
    label: "Team Presentation",
    emoji: "📊",
    description: "Present a project or update to your team",
    topicPlaceholder: "e.g. Q3 marketing campaign results",
  },
  {
    id: "Conference Talk",
    label: "Conference Talk",
    emoji: "🎤",
    description: "Present at an event or conference",
    topicPlaceholder: "e.g. How AI is changing product design",
  },
  {
    id: "Interview Answer",
    label: "Interview Answer",
    emoji: "🎯",
    description: "Answer a behavioral question out loud",
    topicPlaceholder: "e.g. Tell me about a time you led a difficult project",
  },
  {
    id: "Wedding Toast",
    label: "Wedding Toast",
    emoji: "🥂",
    description: "Deliver a toast at a wedding or special event",
    topicPlaceholder: "e.g. Toast for my best friend Sarah's wedding",
  },
  {
    id: "Custom",
    label: "Custom",
    emoji: "✏️",
    description: "Define your own speaking context",
    topicPlaceholder: "e.g. Explaining my project to stakeholders",
  },
];

const audienceOptions = [
  "Manager / Boss",
  "Investors / VCs",
  "My Team",
  "Conference Audience",
  "Hiring Manager",
  "Wedding Guests",
  "General Audience",
  "Board of Directors",
  "Clients / Customers",
];

const targetDurations = [
  { value: 60, label: "1 minute" },
  { value: 120, label: "2 minutes" },
  { value: 180, label: "3 minutes" },
  { value: 300, label: "5 minutes" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

function GuestGate({ featureName }: { featureName: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <div className="max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-signal/10 flex items-center justify-center mx-auto mb-6">
          <span className="text-3xl">⚡</span>
        </div>
        <h2 className="text-2xl font-black text-clean mb-3">Sign in to use {featureName}</h2>
        <p className="text-edge text-sm mb-6">
          Create a free account to access all Presenz features and track your progress.
        </p>
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-6 py-3 rounded-full transition-all"
        >
          Sign In / Sign Up
        </Link>
        <div className="mt-4">
          <Link href="/dashboard" className="text-edge/60 text-sm hover:text-edge transition-colors">
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function OratePracticeSession() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const { data: _baSession, isPending: _baPending } = useSession();
  const userId = _baSession?.user?.id;
  const isLoaded = !_baPending;

  // ─── Auth initialization timeout fallback ────────────────────────────────
  // If Better-Auth's isPending is still true after 3s (network failure), treat
  // the user as a guest (show sign-in prompt) rather than hanging indefinitely.
  const [authTimedOut, setAuthTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!isLoaded) setAuthTimedOut(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, [isLoaded]);

  // Derived auth state — safe to use everywhere in this component
  const effectivelyLoaded = isLoaded || authTimedOut;
  const effectivelySignedIn = isLoaded && !!userId;

  // ─── Intake context ─────────────────────────────────────────────────────────
  const [intakeContext, setIntakeContext] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let hasLocal = false;
    try {
      const raw = localStorage.getItem("presenz_intake_orate");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
          setIntakeContext(parsed);
          hasLocal = true;
        }
      }
    } catch {}

    if (!hasLocal && effectivelySignedIn) {
      let cancelled = false;
      fetch("/api/user/module-preferences?module=orate")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled || !data?.preferences) return;
          const prefs = data.preferences as Record<string, unknown>;
          setIntakeContext(prefs);
          try {
            localStorage.setItem("presenz_intake_orate", JSON.stringify(prefs));
          } catch {}
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [effectivelySignedIn]);

  // ─── Phase & Setup state ─────────────────────────────────────────────────
  const [phase, setPhase] = useState<Phase>("setup");
  const [selectedDrill, setSelectedDrill] = useState(drillTypes[0]);
  const [topic, setTopic] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [targetDuration, setTargetDuration] = useState(120);
  const [cameraOptIn, setCameraOptIn] = useState(false);

  // ─── Analysis state ──────────────────────────────────────────────────────
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [nonverbalAnalysis, setNonverbalAnalysis] =
    useState<NonverbalAnalysisResult | null>(null);
  const [nonverbalLoading, setNonverbalLoading] = useState(false);
  const [playbackSessionId, setPlaybackSessionId] = useState<string | null>(null);

  const startNewPractice = () => {
    setAnalysisResult(null);
    setNonverbalAnalysis(null);
    setNonverbalLoading(false);
    setPlaybackSessionId(null);
    setPhase("session");
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────

  // Show loading spinner until hydrated & auth initializes (max 3s before timeout)
  if (!mounted || !effectivelyLoaded) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="text-edge animate-spin" />
      </div>
    );
  }

  // Guard: unauthenticated users (also caught by middleware, but belt-and-suspenders)
  if (!effectivelySignedIn) {
    return <GuestGate featureName="Development Drill" />;
  }

  return (
    <div
      className={`${
        phase === "session" ? "max-w-4xl" : "max-w-2xl"
      } mx-auto px-4 sm:px-6 py-10 sm:py-12`}
    >
      <button
        type="button"
        onClick={() => router.push("/dashboard/orate")}
        className="inline-flex items-center gap-2 min-h-[44px] py-2 text-edge text-sm hover:text-clean transition-colors mb-6"
      >
        <ArrowLeft size={14} /> Back to Development
      </button>

      {/* Header */}
      <div className="mb-8">
        <span className="text-edge text-xs font-black uppercase tracking-widest block mb-2">
          Development · Practice Session
        </span>
        <h1 className="text-3xl font-black text-clean mb-2">Development Drill</h1>
        <p className="text-edge text-sm">
          Speak out loud into your microphone. Presenz catches your filler words, analyzes your pacing, and coaches your vocal delivery in real time.
        </p>
      </div>

      {/* ── STEP 1: SETUP ─────────────────────────────────────────────────── */}
      {phase === "setup" && (
        <div className="space-y-6">
          {/* Pre-Session Evaluation Transparency Preview (setup phase only) */}
          <EvaluationPreviewCard module="development" />

          {/* Drill type */}
          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-3">
              Drill Type
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {drillTypes.map((drill) => (
                <button
                  type="button"
                  key={drill.id}
                  onClick={() => setSelectedDrill(drill)}
                  className={`p-3 rounded-xl border text-left transition-all duration-200 flex items-start gap-3 ${
                    selectedDrill.id === drill.id
                      ? "bg-edge/10 border-edge/40"
                      : "bg-chamber/40 border-edge/10 hover:border-edge/20"
                  }`}
                >
                  <span className="text-xl flex-shrink-0">{drill.emoji}</span>
                  <div>
                    <div
                      className={`text-sm font-bold mb-0.5 ${
                        selectedDrill.id === drill.id ? "text-clean" : "text-edge"
                      }`}
                    >
                      {drill.label}
                    </div>
                    <div className="text-edge/60 text-xs">{drill.description}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Topic */}
          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              Your Topic / Subject
            </label>
            <input
              type="text"
              placeholder={selectedDrill.topicPlaceholder}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-edge/50 transition-colors"
            />
          </div>

          {/* Target Audience */}
          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              Target Audience
            </label>
            <div className="relative">
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full bg-chamber/60 border border-edge/20 text-clean rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-edge/50 transition-colors appearance-none cursor-pointer"
              >
                <option value="" className="text-edge/40">Select audience</option>
                {audienceOptions.map((a) => (
                  <option key={a} value={a} className="bg-chamber">
                    {a}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-edge pointer-events-none"
              />
            </div>
          </div>

          {/* Target Duration */}
          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
              Target Duration
            </label>
            <div className="grid grid-cols-2 sm:flex gap-2">
              {targetDurations.map((d) => (
                <button
                  type="button"
                  key={d.value}
                  onClick={() => setTargetDuration(d.value)}
                  className={`flex-1 py-2.5 px-2 min-h-[44px] rounded-xl border text-xs font-semibold transition-all ${
                    targetDuration === d.value
                      ? "bg-edge/10 border-edge/40 text-clean"
                      : "bg-chamber/40 border-edge/10 text-edge hover:border-edge/20"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Camera Body-Language Analysis (OFF by default) */}
          <CameraOptInControl
            enabled={cameraOptIn}
            onChange={setCameraOptIn}
            forceCloseModal={phase !== "setup"}
          />

          {/* CTA */}
          <button
            type="button"
            onClick={() => setPhase("session")}
            className="w-full bg-edge/90 hover:bg-edge text-obsidian font-bold py-4 rounded-full transition-all flex items-center justify-center gap-2"
          >
            <Play size={16} /> Begin Drill
          </button>
        </div>
      )}

      {/* ── STEP 2: SPEECH SESSION ROOM ───────────────────────────────────── */}
      {phase === "session" && (
        <SpeechSessionRoom
          drillType={mapDrillTypeToSessionRoom(selectedDrill.id)}
          topic={topic || selectedDrill.topicPlaceholder}
          scenario={`${selectedDrill.description}. Audience: ${targetAudience || "General Audience"}.`}
          targetDurationSeconds={targetDuration}
          speechConfig={{
            mode: selectedDrill.id,
            topic: topic || selectedDrill.topicPlaceholder,
            targetAudience: targetAudience || "General Audience",
            targetDurationSeconds: targetDuration,
            intakeContext: intakeContext ?? undefined,
          }}
          cameraOptIn={cameraOptIn}
          onExit={() => setPhase("setup")}
          onAnalysisComplete={(results, visualPayload?: SpeechVisualSubmissionPayload) => {
            setAnalysisResult({
              sessionId: results.sessionId,
              wordCount: results.wordCount,
              wpm: results.wpm,
              pacingVerdict: results.pacingVerdict,
              fillerCount: results.fillerCount,
              fillerBreakdown: results.fillerBreakdown,
              clarityScore: results.clarityScore,
              structureScore: results.structureScore,
              presenceScore: results.presenceScore,
              overallScore: results.overallScore,
              recommendations: results.recommendations,
              whatWentWell: results.whatWentWell,
              structureAnalysis: results.structureAnalysis ?? "",
              pacingNote: results.pacingNote ?? "",
              fillerNote: results.fillerNote,
              transcript: results.transcript,
            });
            setPlaybackSessionId(
              visualPayload?.playbackSessionId ?? results.sessionId ?? null
            );
            setNonverbalAnalysis(null);
            setPhase("results");

            if (visualPayload?.hasVisualData) {
              setNonverbalLoading(true);
              fetch("/api/visual/analyze", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  module: "orate",
                  sessionId: results.sessionId,
                  topicOrRole: `${selectedDrill.label}: ${topic || selectedDrill.topicPlaceholder}`,
                  transcript: results.transcript,
                  durationSeconds: results.durationSeconds,
                  wpm: results.wpm,
                  fillerCount: results.fillerCount,
                  telemetry: visualPayload.telemetry,
                  keyframes: visualPayload.keyframes,
                }),
              })
                .then((res) => (res.ok ? res.json() : null))
                .then((json) => {
                  if (json?.analysis) {
                    setNonverbalAnalysis(json.analysis as NonverbalAnalysisResult);
                  }
                })
                .catch(() => {})
                .finally(() => setNonverbalLoading(false));
            }
          }}
        />
      )}

      {/* ── STEP 3: RESULTS ───────────────────────────────────────────────── */}
      {phase === "results" && analysisResult && (
        <SpeechResultsLayout
          results={{
            sessionId: analysisResult.sessionId,
            overallScore: analysisResult.overallScore,
            clarityScore: analysisResult.clarityScore,
            structureScore: analysisResult.structureScore,
            presenceScore: analysisResult.presenceScore,
            wpm: analysisResult.wpm,
            pacingVerdict: analysisResult.pacingVerdict,
            fillerCount: analysisResult.fillerCount,
            fillerBreakdown: analysisResult.fillerBreakdown,
            recommendations: analysisResult.recommendations,
            whatWentWell: analysisResult.whatWentWell,
            structureAnalysis: analysisResult.structureAnalysis,
            pacingNote: analysisResult.pacingNote,
            fillerNote: analysisResult.fillerNote,
            transcript: analysisResult.transcript,
          }}
          nonverbalAnalysis={nonverbalAnalysis}
          nonverbalLoading={nonverbalLoading}
          playbackSessionId={playbackSessionId}
          onPracticeAgain={startNewPractice}
          onBackToDashboard={() => router.push("/dashboard")}
        />
      )}
    </div>
  );
}
