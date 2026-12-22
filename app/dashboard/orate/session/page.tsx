"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import Link from "next/link";
import {
  ArrowLeft,
  Mic,
  MicOff,
  Square,
  Play,
  RotateCcw,
  ChevronDown,
  Loader2,
  AlertCircle,
  TrendingUp,
} from "lucide-react";
import WaveformVisualizer, { WaveformState } from "@/components/sessions/WaveformVisualizer";
import SpeechResultsLayout from "@/components/sessions/SpeechResultsLayout";
import SpeechSessionRoom, { DrillType } from "@/components/sessions/SpeechSessionRoom";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type Phase = "setup" | "practice" | "session" | "analyzing" | "results";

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
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}


// ─────────────────────────────────────────────────────────────────────────────
// Voice Input Hook (Web Speech API)
// ─────────────────────────────────────────────────────────────────────────────

interface VoiceInputState {
  isSupported: boolean;
  isRecording: boolean;
  transcript: string;
  interimTranscript: string;
  micError: string | null;
  clearMicError: () => void;
  startRecording: () => void;
  stopRecording: () => void;
  clearTranscript: () => void;
  setTranscript: (t: string) => void;
}

function useVoiceInput(): VoiceInputState {
  const [isSupported, setIsSupported] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscriptState] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const finalTranscriptRef = useRef("");
  // Ref to track intended recording state — avoids stale closure in onend handler
  const isRecordingRef = useRef(false);
  // 30s watchdog — auto-stops stuck recognition (Sprint 1 port from useMicInput F16)
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const SpeechRecognitionAPI =
      (typeof window !== "undefined" &&
        (window.SpeechRecognition || window.webkitSpeechRecognition)) ||
      null;
    if (!SpeechRecognitionAPI) { setIsSupported(false); return; }
    // Safari iOS: webkitSpeechRecognition exists but continuous=true silently fails
    // Detect: has webkit flag, no chrome flag, on iOS device (Sprint 1 port from useMicInput)
    const ua = navigator.userAgent;
    const isSafariIOS = /iPad|iPhone|iPod/.test(ua) &&
      !!(window as unknown as { webkit?: unknown }).webkit &&
      !(window as unknown as { chrome?: unknown }).chrome;
    setIsSupported(!isSafariIOS);
  }, []);

  const startRecording = useCallback(() => {
    const SpeechRecognitionAPI =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) return;

    const recognition = new SpeechRecognitionAPI();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    // Reset watchdog on every result — recognition is alive (Sprint 1 port F16)
    const resetWatchdog = () => {
      if (watchdogRef.current !== null) clearTimeout(watchdogRef.current);
      watchdogRef.current = setTimeout(() => {
        // 30s no speech — recognition is stuck
        isRecordingRef.current = false;
        recognitionRef.current?.stop();
        recognitionRef.current = null;
        watchdogRef.current = null;
        setIsRecording(false);
        setInterimTranscript("");
        setMicError("Microphone stopped responding — tap to restart");
      }, 30000);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      resetWatchdog(); // Reset watchdog on every result
      let interim = "";
      let finalChunk = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalChunk += result[0].transcript + " ";
        } else {
          interim += result[0].transcript;
        }
      }

      if (finalChunk) {
        finalTranscriptRef.current += finalChunk;
        setTranscriptState(finalTranscriptRef.current);
      }
      setInterimTranscript(interim);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error("[VoiceInput] Error:", event.error);
      setIsRecording(false);
      if (event.error === 'not-allowed') {
        setMicError('Microphone access was denied. Please allow microphone access and try again.');
      } else if (event.error === 'network') {
        setMicError('Speech recognition is not supported in this browser. Please use Chrome or Edge, or type your speech in the text box below.');
      } else if (event.error === 'service-not-allowed') {
        setMicError('Speech recognition is blocked. Please use Chrome or Edge, or type your speech below.');
      } else {
        setMicError('Microphone error. Please try again or type your speech below.');
      }
    };

    recognition.onend = () => {
      // If we're still supposed to be recording, auto-restart to bypass Chrome's ~60s limit
      if (isRecordingRef.current) {
        try {
          recognition.start();
          return; // Stay in recording state — do not reset UI
        } catch {
          // Failed to restart — fall through to stop state
        }
      }
      setIsRecording(false);
      setInterimTranscript("");
    };

    finalTranscriptRef.current = transcript;
    recognitionRef.current = recognition;
    isRecordingRef.current = true; // Mark intended recording state BEFORE start()
    // Start watchdog immediately on recording start (Sprint 1 port F16)
    resetWatchdog();
    recognition.start();
    setIsRecording(true);
  }, [transcript]);

  const stopRecording = useCallback(() => {
    // Clear watchdog on intentional stop (Sprint 1 port F16)
    if (watchdogRef.current !== null) { clearTimeout(watchdogRef.current); watchdogRef.current = null; }
    // Set ref to false BEFORE calling stop() — prevents onend from auto-restarting
    isRecordingRef.current = false;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsRecording(false);
    setInterimTranscript("");
  }, []);

  const clearTranscript = useCallback(() => {
    finalTranscriptRef.current = "";
    setTranscriptState("");
    setInterimTranscript("");
  }, []);

  const setTranscript = useCallback((t: string) => {
    finalTranscriptRef.current = t;
    setTranscriptState(t);
  }, []);

  return {
    isSupported,
    isRecording,
    transcript,
    interimTranscript,
    micError,
    clearMicError: () => setMicError(null),
    startRecording,
    stopRecording,
    clearTranscript,
    setTranscript,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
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

  // ─── Phase ────────────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<Phase>("setup");

  // ─── Setup state ─────────────────────────────────────────────────────────
  const [selectedDrill, setSelectedDrill] = useState(drillTypes[0]);
  const [topic, setTopic] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [targetDuration, setTargetDuration] = useState(120);

  // ─── Practice state ──────────────────────────────────────────────────────
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);

  // ─── Analysis state ──────────────────────────────────────────────────────
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // ─── Voice input ─────────────────────────────────────────────────────────
  const voice = useVoiceInput();

  // ─── Over-target alert ───────────────────────────────────────────────────
  // ─── Exit confirmation ──────────────────────────────────────────────────────
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const overTarget = elapsed > targetDuration && elapsed > 0;

  // ─── Waveform state ──────────────────────────────────────────────────────
  const waveformState: WaveformState = voice.isRecording
    ? "recording"
    : phase === "analyzing"
    ? "processing"
    : "idle";

  // ─── Timer ───────────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startTimer = () => {
    const base = elapsed; // preserve current elapsed on resume
    startTimeRef.current = Date.now() - (base * 1000);
    timerRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  // ─── Mic toggle ──────────────────────────────────────────────────────────
  const toggleRecording = () => {
    if (voice.isRecording) {
      voice.stopRecording();
      stopTimer();
    } else {
      startTimer(); // Always restart timer on resume — timer accumulates correctly
      voice.startRecording();
    }
  };

  // ─── Submit for analysis ──────────────────────────────────────────────────
  const handleAnalyze = useCallback(async () => {
    if (voice.isRecording) {
      voice.stopRecording();
      stopTimer();
      // Wait for final speech recognition event to fire
      await new Promise(resolve => setTimeout(resolve, 300));
    }

    const fullTranscript = (voice.transcript + " " + voice.interimTranscript).trim();

    if (fullTranscript.length < 20) {
      setAnalysisError("Please speak or type at least a few sentences before analyzing.");
      return;
    }

    setPhase("analyzing");
    setAnalysisError(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

    try {
      const res = await fetch("/api/orate/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          transcript: fullTranscript,
          drillType: selectedDrill.id,
          topic: topic || selectedDrill.topicPlaceholder,
          duration: elapsed > 0 ? elapsed : null,
          targetAudience: targetAudience || "General Audience",
          intakeContext: intakeContext ?? undefined,
        }),
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const data: AnalysisResult = await res.json();
      setAnalysisResult({ ...data, transcript: fullTranscript });
      setPhase("results");
    } catch (err) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === 'AbortError') {
        setAnalysisError("Analysis timed out. Please try again.");
      } else {
        setAnalysisError(err instanceof Error ? err.message : "Analysis failed. Please try again.");
      }
      setPhase("practice");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice, elapsed, selectedDrill, topic, targetAudience]);

  // ─── Reset ────────────────────────────────────────────────────────────────
  const resetSession = () => {
    stopTimer();
    if (voice.isRecording) voice.stopRecording();
    voice.clearTranscript();
    setElapsed(0);
    setAnalysisResult(null);
    setAnalysisError(null);
    setPhase("setup");
  };

  // "Practice Again" — route to SpeechSessionRoom (not legacy path) per WFO Sprint 2 D01
  const startNewPractice = () => {
    stopTimer();
    if (voice.isRecording) voice.stopRecording();
    voice.clearTranscript();
    setElapsed(0);
    setAnalysisResult(null);
    setAnalysisError(null);
    setPhase("session"); // Go directly to SpeechSessionRoom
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
      {/* Exit confirmation dialog */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#141416] border border-white/10 rounded-2xl p-6 max-w-sm mx-4 text-center">
            <p className="text-clean font-semibold mb-2">Stop recording?</p>
            <p className="text-edge/60 text-sm mb-6">Your current session will be lost.</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="px-5 py-2.5 min-h-[44px] rounded-lg border border-white/15 text-edge/70 hover:text-edge text-sm"
              >
                Cancel
              </button>
              <Link
                href="/dashboard/orate"
                className="inline-flex items-center px-5 py-2.5 min-h-[44px] rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-sm"
              >
                Yes, Exit
              </Link>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => {
          if (voice.isRecording) {
            setShowExitConfirm(true);
          } else {
            router.push("/dashboard/orate");
          }
        }}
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
          {/* Drill type */}
          <div>
            <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-3">
              Drill Type
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {drillTypes.map((drill) => (
                <button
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

          {/* CTA */}
          <button
            onClick={() => {
              voice.clearTranscript();
              setElapsed(0);
              setPhase("session");
            }}
            className="w-full bg-edge/90 hover:bg-edge text-obsidian font-bold py-4 rounded-full transition-all flex items-center justify-center gap-2"
          >
            <Play size={16} /> Begin Drill
          </button>
        </div>
      )}

      {/* ── SPEECH SESSION ROOM (SpeechSessionRoom component) ─────────────── */}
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
          onExit={() => setPhase("setup")}
          onAnalysisComplete={(results) => {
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
            setPhase("results");
          }}
        />
      )}

      {/* ── STEP 2: PRACTICE (legacy fallback) ────────────────────────────── */}
      {phase === "practice" && (
        <div className="space-y-6">
          {/* Session info */}
          <div className="p-4 rounded-xl bg-chamber/60 border border-edge/20">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-lg">{selectedDrill.emoji}</span>
                  <span className="text-clean font-bold text-sm">{selectedDrill.label}</span>
                </div>
                {topic && (
                  <p className="text-edge text-xs">
                    Topic: {topic}
                  </p>
                )}
              </div>
              <div className="text-right">
                <div className={`text-5xl font-black tabular-nums transition-colors duration-300 ${voice.isRecording ? overTarget ? 'text-amber-400 animate-pulse' : 'text-red-400 animate-pulse' : 'text-clean'}`}>{formatTime(elapsed)}</div>
              {overTarget && voice.isRecording && (
                <p className="text-amber-400/70 text-xs text-center mt-1">
                  ⏰ Past target — wrap up when ready
                </p>
              )}
                {voice.isRecording && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-400 text-xs font-bold uppercase tracking-wider animate-pulse">
                    ● REC
                  </span>
                )}
                <div className="text-edge/50 text-xs">
                  target: {formatTime(targetDuration)}
                </div>
              </div>
            </div>
          </div>

          {/* Waveform */}
          <div className="flex justify-center py-2">
            <WaveformVisualizer state={waveformState} height={48} barCount={24} />
          </div>

          {/* Voice input section */}
          {voice.isSupported ? (
            <div className="space-y-4">
              {/* Browser compatibility warning for Brave/Firefox */}
              {typeof window !== 'undefined' && navigator.userAgent.includes('Firefox') && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30">
                  <AlertCircle size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-amber-400 text-sm font-semibold">Voice input may not work in Firefox</p>
                    <p className="text-amber-300/70 text-xs mt-1">For best results, use Chrome or Edge. You can also type your speech in the text box below.</p>
                  </div>
                </div>
              )}

              {/* Mic error banner */}
              {voice.micError && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30 mb-4">
                  <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-red-400 text-sm font-semibold mb-1">Recording unavailable</p>
                    <p className="text-red-300/80 text-xs leading-relaxed">{voice.micError}</p>
                    <button onClick={voice.clearMicError} className="text-red-400/60 text-xs mt-2 hover:text-red-400 transition-colors">Dismiss</button>
                  </div>
                </div>
              )}
              {/* ── MIC BUTTON — REDESIGNED ─────────────────────────────────────────── */}
              <div className="flex flex-col items-center gap-4">

                {/* ── LIVE REC BADGE (visible only when recording) ── */}
                <div
                  className={`transition-all duration-300 ${
                    voice.isRecording
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 -translate-y-2 pointer-events-none"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/20 border border-red-500/50 text-red-400 text-xs font-black uppercase tracking-widest">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block" />
                    REC
                  </span>
                </div>

                {/* ── MIC BUTTON WRAPPER ── */}
                <div className="relative flex items-center justify-center">

                  {/* Outer ping ring — large, obvious */}
                  {voice.isRecording && (
                    <div className="absolute w-32 h-32 rounded-full bg-red-500/20 animate-ping" />
                  )}

                  {/* Middle ping ring — offset timing via slower opacity */}
                  {voice.isRecording && (
                    <div
                      className="absolute w-24 h-24 rounded-full bg-red-500/30 animate-ping"
                      style={{ animationDelay: "0.3s" }}
                    />
                  )}

                  {/* Amber pulse for paused state */}
                  {!voice.isRecording && voice.transcript && (
                    <div className="absolute w-24 h-24 rounded-full bg-amber-500/20 animate-pulse" />
                  )}

                  {/* ── THE BUTTON ── */}
                  <button
                    onClick={toggleRecording}
                    className={`
                      relative z-10 w-20 h-20 rounded-full
                      flex items-center justify-center
                      transition-all duration-300 ease-in-out
                      focus:outline-none focus-visible:ring-4 focus-visible:ring-offset-2
                      ${voice.isRecording
                        ? "bg-red-500 hover:bg-red-600 shadow-[0_0_30px_rgba(239,68,68,0.6)] scale-105 focus-visible:ring-red-400"
                        : voice.transcript
                        ? "bg-amber-500 hover:bg-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.4)] focus-visible:ring-amber-400"
                        : "bg-edge/80 hover:bg-edge hover:scale-105 shadow-lg focus-visible:ring-edge/60"
                      }
                    `}
                    aria-label={
                      voice.isRecording
                        ? "Stop recording"
                        : voice.transcript
                        ? "Resume recording"
                        : "Start recording"
                    }
                  >
                    {voice.isRecording ? (
                      /* Recording → Show square STOP icon */
                      <Square size={26} className="text-white" fill="white" />
                    ) : voice.transcript ? (
                      /* Paused → Show Mic icon (NOT Play — Play implies playback, not resume) */
                      <Mic size={26} className="text-white" />
                    ) : (
                      /* Idle → Show mic icon */
                      <Mic size={28} className="text-obsidian" />
                    )}
                  </button>
                </div>

                {/* ── STATE LABEL ── */}
                <div className="flex flex-col items-center gap-1">
                  <p
                    className={`text-sm font-bold text-center tracking-wide transition-all duration-300 ${
                      voice.isRecording
                        ? "text-red-400"
                        : voice.transcript
                        ? "text-amber-400"
                        : "text-edge"
                    }`}
                  >
                    {voice.isRecording ? (
                      <span className="flex items-center gap-1.5">
                        <span className="text-red-400 animate-pulse">●</span>
                        <span className="uppercase tracking-widest text-xs font-black">RECORDING</span>
                      </span>
                    ) : voice.transcript ? (
                      "Tap to keep recording"
                    ) : (
                      "Tap to start recording"
                    )}
                  </p>

                  {/* ── TOGGLE HINT (idle + paused only) ── */}
                  {!voice.isRecording && (
                    <p className="text-edge/40 text-xs text-center max-w-[200px] leading-snug">
                      {voice.transcript
                        ? "Tap to keep recording, or analyze when ready"
                        : "Toggle — tap once to record, tap again to stop"}
                    </p>
                  )}
                </div>

                {/* Secondary CSS bars removed — WaveformVisualizer above is the canonical waveform */}
              </div>
              {/* ── END MIC BUTTON REDESIGN ─────────────────────────────────────────── */}

              {/* Live transcript */}
              <div className="rounded-xl bg-chamber/40 border border-edge/10 p-4 min-h-[140px]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-edge/60 text-xs font-semibold uppercase tracking-wider">
                    Live Transcript
                  </span>
                  {voice.transcript && (
                    <button
                      onClick={voice.clearTranscript}
                      className="text-edge/40 text-xs hover:text-edge transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p className="text-clean text-sm leading-relaxed whitespace-pre-wrap">
                  {voice.transcript}
                  {voice.interimTranscript && (
                    <span className="text-edge/50 italic">{voice.interimTranscript}</span>
                  )}
                  {!voice.transcript && !voice.interimTranscript && (
                    <span className="text-edge/30 italic">Your speech will appear here as you speak…</span>
                  )}
                </p>
              </div>

              {/* Fallback text edit */}
              <details className="group">
                <summary className="text-edge/50 text-xs cursor-pointer hover:text-edge transition-colors flex items-center gap-1">
                  <span>Edit transcript manually</span>
                </summary>
                <textarea
                  className="mt-2 w-full bg-chamber/40 border border-edge/10 text-clean text-sm rounded-xl px-4 py-3 focus:outline-none focus:border-edge/30 transition-colors min-h-[100px] resize-none"
                  placeholder="Or type / paste your speech here…"
                  value={voice.transcript}
                  onChange={(e) => voice.setTranscript(e.target.value)}
                />
              </details>
            </div>
          ) : (
            /* Fallback: text-only mode */
            <div className="space-y-3">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-yellow-400/10 border border-yellow-400/20">
                <MicOff size={14} className="text-yellow-400 flex-shrink-0" />
                <p className="text-yellow-400 text-xs">
                  Voice input not supported in this browser. Type your speech below.
                </p>
              </div>
              <textarea
                className="w-full bg-chamber/40 border border-edge/20 text-clean text-sm rounded-xl px-4 py-3 focus:outline-none focus:border-edge/50 transition-colors min-h-[200px] resize-none"
                placeholder="Type or paste your speech here — we'll analyze it for fillers, pacing, and clarity…"
                value={voice.transcript}
                onChange={(e) => voice.setTranscript(e.target.value)}
              />
            </div>
          )}

          {/* Error */}
          {analysisError && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-400/10 border border-red-400/20">
              <AlertCircle size={14} className="text-red-400 flex-shrink-0" />
              <p className="text-red-400 text-xs">{analysisError}</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="sticky bottom-0 z-20 flex gap-3 bg-[#0A0A0B]/90 backdrop-blur-sm p-4 rounded-2xl border border-edge/10">
            <button
              onClick={resetSession}
              className="px-5 py-3 border border-edge/30 text-edge rounded-full text-sm font-semibold hover:border-edge/50 transition-all flex items-center gap-2"
            >
              <RotateCcw size={13} /> Reset
            </button>
            <button
              onClick={handleAnalyze}
              disabled={!voice.transcript.trim() && !voice.interimTranscript.trim()}
              className="flex-1 bg-edge/90 hover:bg-edge disabled:bg-edge/20 disabled:text-edge/30 text-obsidian font-bold py-3 rounded-full text-sm transition-all flex items-center justify-center gap-2"
            >
              <TrendingUp size={14} /> Analyze My Speech
            </button>
          </div>
        </div>
      )}

      {/* ── ANALYZING ─────────────────────────────────────────────────────── */}
      {phase === "analyzing" && (
        <div className="text-center py-16 space-y-4">
          <div className="flex justify-center">
            <WaveformVisualizer state="processing" height={48} barCount={20} />
          </div>
          <Loader2 size={32} className="text-edge animate-spin mx-auto" />
          <h2 className="text-clean font-black text-xl">Analyzing your speech…</h2>
          <p className="text-edge text-sm">
            Your coaching will be ready in about 8–12 seconds.
          </p>
        </div>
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
            transcript: analysisResult.transcript || voice.transcript,
          }}
          onPracticeAgain={startNewPractice}
          onBackToDashboard={() => router.push("/dashboard")}
        />
      )}
    </div>
  );
}


