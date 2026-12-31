// ─────────────────────────────────────────────────────────────────────────────
// InterviewSessionActive.tsx — Echo / JDV Labs Sim Team
// Sprint 2 · 2026-08-01
//
// Wires useInterviewSession state machine → InterviewSessionRoom layout (Sable).
// Fills all Echo placeholder zones Sable left in InterviewSessionRoom.tsx.
//
// Echo owns: state transitions, API calls, mic interaction, feedback display
// Grove owns: animations (WaveformVisualizer is Grove's, consumed here)
// Sable owns: layout, tokens, structural shell (InterviewSessionRoom)
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  RotateCcw,
  Star,
  AlertCircle,
  CheckCircle,
  ChevronRight,
  Trophy,
  Loader2,
  Volume2,
  VolumeX,
} from "lucide-react";

import {
  useInterviewSession,
  InterviewConfig,
  AnswerScores,
  SessionState,
  QuestionRecord,
} from "./useInterviewSession";
import WaveformVisualizer from "./WaveformVisualizer";
import { useMicInput } from "./useMicInput";
import { useVisualPresence } from "@/hooks/useVisualPresence";
import { CameraMonitoringBadge } from "./CameraOptInControl";
import { reassignSessionRecordings } from "@/lib/local-recordings";
import type {
  VisualKeyframePayload,
  VisualTelemetrySummary,
} from "@/lib/nonverbal-brain";
import { BGE_VOICE_ASSIGNMENTS } from "@/services/resonance/characters";
import {
  speakWithResonanceVoice,
  stopResonancePlayback,
} from "@/lib/resonance-client";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface InterviewVisualPayload {
  telemetry: VisualTelemetrySummary | null;
  keyframes: VisualKeyframePayload[];
  hasVisualData: boolean;
}

export interface InterviewSessionActiveProps {
  config: InterviewConfig;
  cameraOptIn?: boolean;
  onExit: () => void;
  onComplete: (
    summary?: SessionSummary & {
      records?: QuestionRecord[];
      sessionId?: string | null;
      playbackSessionId?: string | null;
      visualPayload?: InterviewVisualPayload;
    }
  ) => void;
  onEndEarly?: (
    records: QuestionRecord[],
    sessionId?: string | null,
    extra?: {
      playbackSessionId?: string | null;
      visualPayload?: InterviewVisualPayload;
    }
  ) => void;
  intakeContext?: Record<string, unknown> | null; // Sprint R1: personalization context from intake form
}

export interface SessionSummary {
  totalQuestions: number;
  averageScore: number;
  duration: number; // seconds
}

// ─── Score Bar component ──────────────────────────────────────────────────────

function ScoreBar({
  label,
  value,
  max = 10,
}: {
  label: string;
  value: number;
  max?: number;
}) {
  const pct = Math.round((value / max) * 100);
  const color =
    pct >= 80 ? "bg-cleared" : pct >= 60 ? "bg-signal" : "bg-alert";

  return (
    <div className="flex items-center gap-3">
      <span className="text-edge/60 text-xs w-24 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-edge/10 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-clean text-xs font-mono w-8 text-right">
        {value}/10
      </span>
    </div>
  );
}

// ─── Scores Panel ─────────────────────────────────────────────────────────────

function ScoresPanel({ scores }: { scores: AnswerScores }) {
  return (
    <div className="rounded-2xl border border-edge/10 bg-chamber/50 p-4 space-y-3">
      <div className="flex items-center gap-2 mb-1">
        <Star size={13} className="text-signal" />
        <span className="text-signal text-xs font-black uppercase tracking-widest">
          Score Breakdown
        </span>
      </div>
      <ScoreBar label="STAR Method" value={scores.star} />
      <ScoreBar label="Clarity" value={scores.clarity} />
      <ScoreBar label="Specificity" value={scores.specificity} />
      <ScoreBar label="Relevance" value={scores.relevance} />
    </div>
  );
}

// ─── Mic Button (Echo's recording zone) ──────────────────────────────────────

interface MicButtonProps {
  isRecording: boolean;
  isDisabled: boolean;
  onToggle: () => void;
}

function MicButton({ isRecording, isDisabled, onToggle }: MicButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={isDisabled}
      aria-label={isRecording ? "Stop recording" : "Start recording"}
      className={[
        "w-14 h-14 shrink-0 rounded-full flex items-center justify-center transition-all duration-200 touch-manipulation select-none",
        isDisabled
          ? "bg-chamber/30 border border-edge/10 text-edge/20 cursor-not-allowed"
          : isRecording
          ? "bg-flag/20 border-2 border-flag text-flag hover:bg-flag/30 active:scale-95 shadow-lg"
          : "bg-signal/10 border-2 border-signal/40 text-signal hover:bg-signal/20 hover:border-signal active:scale-95",
      ].join(" ")}
    >
      {isRecording ? <MicOff size={22} /> : <Mic size={22} />}
    </button>
  );
}

// ─── Elapsed Timer ─────────────────────────────────────────────────────────────

function useElapsedTimer(running: boolean) {
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running]);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  return { display: `${mm}:${ss}`, seconds: elapsed };
}

// ─── State → waveform state mapping ──────────────────────────────────────────

function toWaveformState(
  sessionState: SessionState
): "idle" | "recording" | "processing" | "playback" {
  switch (sessionState) {
    case "recording":
      return "recording";
    case "processing":
    case "loading":
      return "processing";
    case "feedback":
      return "playback";
    default:
      return "idle";
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function InterviewSessionActive({
  config,
  cameraOptIn = false,
  onExit,
  onComplete,
  onEndEarly,
  intakeContext,
}: InterviewSessionActiveProps) {
  const session = useInterviewSession();
  const totalQ = config.totalQuestions ?? 5;

  // Opt-in Zero-PiP visual presence & compressed local clip recorder
  const visual = useVisualPresence({
    cameraOptIn,
    module: "recruitment",
    recordAudioWhenCameraOff: true,
  });
  const localPlaybackIdRef = useRef<string>(`recruitment-local-${Date.now()}`);

  // When backend UUID sessionId arrives, rebind any earlier draft clips to it
  useEffect(() => {
    if (session.sessionId && session.sessionId !== localPlaybackIdRef.current) {
      const prevId = localPlaybackIdRef.current;
      localPlaybackIdRef.current = session.sessionId;
      void reassignSessionRecordings(prevId, session.sessionId);
    }
  }, [session.sessionId]);

  // Track session timer — runs from first question until complete
  const timerActive =
    session.state !== "idle" &&
    session.state !== "loading" &&
    session.state !== "error" &&
    session.state !== "complete";
  const { display: elapsedDisplay, seconds: elapsedSeconds } =
    useElapsedTimer(timerActive);

  // ── Voice input (Web Speech API → auto-fills answer textarea) ────────────
  const mic = useMicInput({
    onTranscriptChange: (text) => {
      if (text) session.setUserAnswer(text);
    },
    onError: (err) => setMicError(err),
  });

  // Local mic state (compat shim — driven by mic hook now)
  const micEnabled = mic.isRecording;
  const [micError, setMicError] = useState<string | null>(null);

  // ── Resonance™ Wave 2 — TTS state for AI Interviewer (grove voice) ────────
  const [isMuted, setIsMuted] = useState(false);

  // Audio queue ref — cancel previous question before playing new one
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopCurrentAudio = () => {
    stopResonancePlayback(currentAudioRef);
  };

  // Resonance™ health preflight — called on session start
  const checkResonance = async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/resonance/characters');
      return res.ok;
    } catch { return false; }
  };

  // speakWithResonance — BGE Spec: Recruitment Mock Interviewer (Standard) uses 'grove'
  const speakWithResonance = async (text: string) => {
    if (isMuted) return;
    await speakWithResonanceVoice({
      text,
      voiceId: BGE_VOICE_ASSIGNMENTS.recruitment.mockInterviewerStandard,
      speed: 1.0,
      audioRef: currentAudioRef,
    });
  };

  // Keep stopCurrentAudio as stable ref for STT/TTS coordination
  const stopCurrentAudioRef = useRef(stopCurrentAudio);
  useEffect(() => { stopCurrentAudioRef.current = stopCurrentAudio; });

  // Speak new questions when they appear (question state only)
  useEffect(() => {
    if (
      session.state === 'question' &&
      session.currentQuestion &&
      !isMuted
    ) {
      // speakWithResonance handles cancelling previous audio automatically
      speakWithResonance(session.currentQuestion);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.currentQuestion, session.state]);

  // Resonance preflight + cancel audio on unmount
  useEffect(() => {
    checkResonance().catch(() => {/* silent — fallback handles it */});
    return () => { stopCurrentAudio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start session on mount — pass intakeContext for personalized questions (Sprint R1)
  useEffect(() => {
    session.startSession(config, intakeContext);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When session reaches complete, persist to DB and notify parent
  useEffect(() => {
    if (session.sessionComplete) {
      const scoredRecords = session.questionRecords.filter((r) => r.scores !== null);
      const avgScore =
        scoredRecords.length > 0
          ? scoredRecords.reduce(
              (sum, r) =>
                sum +
                (r.scores!.star +
                  r.scores!.clarity +
                  r.scores!.specificity +
                  r.scores!.relevance) /
                  4,
              0
            ) / scoredRecords.length
          : 0;

      const finishSession = async () => {
        if (visual.isMonitoring) {
          const qNum = Math.max(1, session.currentQuestionNumber);
          await visual.stopMonitoring({
            sessionId: session.sessionId || localPlaybackIdRef.current,
            clipIndex: qNum - 1,
            clipLabel: `Question ${qNum}`,
          });
        }
        const resolvedPlaybackId = session.sessionId || localPlaybackIdRef.current;
        const visualPayload = visual.getAccumulatedPayload();
        session.saveSessionProgress(elapsedSeconds, "completed").finally(() => {
          onComplete({
            totalQuestions: session.totalQuestions,
            averageScore: avgScore,
            duration: elapsedSeconds,
            records: session.questionRecords,
            sessionId: session.sessionId,
            playbackSessionId: resolvedPlaybackId,
            visualPayload,
          });
        });
      };
      void finishSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.sessionComplete]);

  // ── Mic toggle — preserves existing answer across pause/resume ──────────
  const toggleMic = useCallback(() => {
    setMicError(null);
    const qNum = Math.max(1, session.currentQuestionNumber);
    if (mic.isRecording) {
      mic.stopListening();
      if (visual.isMonitoring) {
        void visual.stopMonitoring({
          sessionId: session.sessionId || localPlaybackIdRef.current,
          clipIndex: qNum - 1,
          clipLabel: `Question ${qNum}`,
        });
      }
    } else {
      // STT/TTS coordination: stop any playing Resonance™ audio before mic starts
      stopCurrentAudioRef.current();
      // Keep any existing typed/spoken text and append new voice input to it
      mic.syncTranscript(session.userAnswer);
      mic.startListening();
      void visual.startMonitoring({
        clipIndex: qNum - 1,
        clipLabel: `Question ${qNum}`,
      });
    }
  }, [mic, session.userAnswer, session.currentQuestionNumber, session.sessionId, visual]);

  // Clear mic accumulator when moving to a new question
  useEffect(() => {
    mic.syncTranscript("");
    setMicError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.currentQuestionNumber]);

  // Stop mic & visual monitoring when answer is submitted or session moves to feedback
  useEffect(() => {
    if (session.state === "processing" || session.state === "feedback") {
      if (mic.isRecording) {
        mic.stopListening();
      }
      if (visual.isMonitoring) {
        const qNum = Math.max(1, session.currentQuestionNumber);
        void visual.stopMonitoring({
          sessionId: session.sessionId || localPlaybackIdRef.current,
          clipIndex: qNum - 1,
          clipLabel: `Question ${qNum}`,
        });
      }
    }
  }, [session.state, session.currentQuestionNumber, session.sessionId, mic, visual]);

  // ── Derived state ─────────────────────────────────────────────────────────

  const canSubmit =
    !mic.isTranscribing &&
    (session.state === "question" || session.state === "recording") &&
    session.userAnswer.trim().length > 0;

  const isProcessing = session.state === "processing";
  const isLoading = session.state === "loading";
  const isFeedback = session.state === "feedback";
  const isError = session.state === "error";
  const isLastQuestion =
    session.currentQuestionNumber >= session.totalQuestions;

  const wordCount = session.userAnswer.trim()
    ? session.userAnswer.trim().split(/\s+/).length
    : 0;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-obsidian flex flex-col font-sans">
      {/* ================================================================
          TOP BAR — session metadata + exit
          ================================================================ */}
      <header className="flex items-center justify-between px-5 py-4 border-b border-edge/10 bg-chamber/60 backdrop-blur-sm sticky top-0 z-30">
        <div className="flex items-center gap-5 flex-wrap">
          <span className="text-signal font-black text-sm uppercase tracking-widest mr-2 hidden sm:block">
            Recruitment
          </span>

          {/* Session metadata badges */}
          <TopBarBadge label="Type" value={capitalize(config.interviewType)} />
          <TopBarBadge label="Industry" value={truncate(config.industry, 24)} />
          <TopBarBadge label="Level" value={truncate(config.level.split("(")[0].trim(), 20)} />

          {/* Live elapsed timer — Echo's live clock (Sable placeholder filled) */}
          <div className="flex flex-col items-start">
            <span className="text-edge/50 text-[10px] uppercase tracking-widest font-semibold leading-none mb-0.5">
              Elapsed
            </span>
            <div className="flex items-center gap-1 text-clean text-xs font-bold font-mono">
              <span
                className={[
                  "w-1.5 h-1.5 rounded-full mr-0.5 transition-colors",
                  session.state === "recording"
                    ? "bg-flag animate-pulse"
                    : session.state === "processing"
                    ? "bg-alert animate-pulse"
                    : timerActive
                    ? "bg-cleared"
                    : "bg-edge/30",
                ].join(" ")}
              />
              <span className="tabular-nums">{elapsedDisplay}</span>
            </div>
          </div>

          {/* State indicator pill */}
          <StatePill state={session.state} />
        </div>

        {/* TTS mute/unmute */}
        <button
          onClick={() => {
            const next = !isMuted;
            setIsMuted(next);
            if (next) {
              // Muting: stop Resonance™ audio and any browser fallback
              stopCurrentAudioRef.current();
            }
          }}
          aria-label={isMuted ? 'Unmute AI voice' : 'Mute AI voice'}
          title={isMuted ? 'Unmute AI voice' : 'Mute AI voice'}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-edge/20 text-edge hover:text-clean hover:border-edge/50 transition-colors text-xs font-semibold"
        >
          {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>

        {/* Exit */}
        <button
          onClick={onExit}
          aria-label="Exit session"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-edge/20 text-edge hover:text-clean hover:border-edge/50 transition-colors text-xs font-semibold"
        >
          ✕ Exit
        </button>
      </header>

      {/* ================================================================
          MAIN AREA — two-column layout
          ================================================================ */}
      <div
        role="region"
        aria-label="Interview workspace"
        className="flex-1 flex flex-col lg:flex-row overflow-x-hidden"
      >
        {/* ----------------------------------------------------------------
            LEFT COLUMN (40%) — Question display
            ---------------------------------------------------------------- */}
        <section
          className="w-full lg:w-[40%] flex flex-col border-b lg:border-b-0 lg:border-r border-edge/10 p-5 lg:p-8 bg-chamber/30"
          aria-label="Question panel"
        >
          {/* Question counter */}
          <div className="flex items-center justify-between mb-5">
            <span className="text-signal text-xs font-black uppercase tracking-widest">
              {isLoading && session.currentQuestionNumber === 0
                ? "Loading…"
                : `Question ${session.currentQuestionNumber} of ${session.totalQuestions}`}
            </span>
            {isFeedback && (
              <span className="flex items-center gap-1 text-cleared text-xs font-semibold">
                <CheckCircle size={12} /> Answered
              </span>
            )}
          </div>

          {/* Question text — GROVE: transition animation between questions */}
          <div className="flex-1">
            {isLoading ? (
              <div className="p-5 rounded-2xl bg-obsidian border border-edge/10 shadow-lg flex items-center gap-3">
                <Loader2 size={18} className="text-signal animate-spin" />
                <span className="text-edge/50 text-sm">
                  {session.currentQuestionNumber === 0
                    ? "Preparing your interview…"
                    : "Loading next question…"}
                </span>
              </div>
            ) : isError ? (
              <div className="p-5 rounded-2xl bg-flag/5 border border-flag/20 shadow-lg">
                <div className="flex items-start gap-3">
                  <AlertCircle size={18} className="text-flag mt-0.5 shrink-0" />
                  <div>
                    <p className="text-clean text-sm font-bold mb-1">
                      Something went wrong
                    </p>
                    <p className="text-edge/60 text-xs leading-relaxed">
                      {session.error}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => session.startSession(config, intakeContext)}
                  className="mt-4 flex items-center gap-1.5 text-signal text-xs font-semibold hover:text-signal/80 transition-colors"
                >
                  <RotateCcw size={12} /> Try again
                </button>
              </div>
            ) : (
              <div className="p-5 rounded-2xl bg-obsidian border border-edge/10 shadow-lg">
                <p className="text-clean text-xl font-bold leading-relaxed">
                  {session.currentQuestion || "Preparing your question…"}
                </p>
              </div>
            )}

            {/* Feedback panel — shown in feedback state */}
            {isFeedback && session.feedback && (
              <div className="mt-4 rounded-2xl border border-cleared/20 bg-cleared/5 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Star size={13} className="text-cleared" />
                  <span className="text-cleared text-xs font-black uppercase tracking-widest">
                    AI Feedback
                  </span>
                </div>
                <p className="text-edge/80 text-sm leading-relaxed whitespace-pre-wrap">
                  {session.feedback}
                </p>
              </div>
            )}

            {/* Score breakdown in feedback state */}
            {isFeedback && session.scores && (
              <div className="mt-4">
                <ScoresPanel scores={session.scores} />
              </div>
            )}
          </div>

          {/* Interviewer context chip */}
          <div className="mt-6 flex items-center gap-2 text-edge/50 text-xs">
            <span className="w-6 h-6 rounded-full bg-signal/20 flex items-center justify-center text-signal text-[10px] font-black">
              AI
            </span>
            <span>
              Tailored for{" "}
              <strong className="text-edge/80">{config.jobTitle}</strong>
            </span>
          </div>
        </section>

        {/* ----------------------------------------------------------------
            RIGHT COLUMN (60%) — Response area (Echo zones filled)
            ---------------------------------------------------------------- */}
        <section
          className="w-full lg:w-[60%] flex flex-col p-5 lg:p-8 gap-4"
          aria-label="Response area"
        >
          {/* Input mode toggle label */}
          <div className="flex items-center gap-3">
            <span className="text-edge/50 text-xs font-semibold uppercase tracking-widest">
              Your Response
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <div
                className={[
                  "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition-colors",
                  !micEnabled
                    ? "border-signal/30 bg-signal/5 text-signal/80"
                    : "border-edge/20 text-edge/60",
                ].join(" ")}
              >
                ✏ Text
              </div>
              <div
                className={[
                  "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition-colors",
                  micEnabled
                    ? "border-flag/50 bg-flag/10 text-flag"
                    : "border-edge/20 text-edge/60",
                ].join(" ")}
              >
                🎙 Voice
              </div>
            </div>
          </div>

          {/* ================================================================
              ECHO ZONE 1: Mic recording state machine
              Echo placeholder in InterviewSessionRoom.tsx filled below.
              ================================================================ */}
          <div
            className={[
              "flex items-center justify-center gap-3 sm:gap-4 px-4 h-24 rounded-2xl border transition-all duration-300",
              micEnabled
                ? "border-flag/40 bg-flag/5"
                : session.state === "processing"
                ? "border-alert/30 bg-alert/5"
                : "border-signal/20 bg-signal/5",
            ].join(" ")}
          >
            {/* Mic button */}
            <MicButton
              isRecording={micEnabled}
              isDisabled={
                mic.isTranscribing ||
                (session.state !== "question" && session.state !== "recording")
              }
              onToggle={toggleMic}
            />

            {/* GROVE: WaveformVisualizer — recording pulse animation */}
            <div className="flex-1 min-w-[80px] max-w-[200px]">
              <WaveformVisualizer
                state={
                  mic.isTranscribing
                    ? "processing"
                    : micEnabled
                    ? "recording"
                    : toWaveformState(session.state)
                }
                height={40}
                barCount={16}
              />
            </div>

            {/* State label */}
            <span
              aria-live="polite"
              className="text-edge/60 text-xs shrink-0 text-right max-w-[120px] leading-snug"
            >
              {mic.isTranscribing
                ? "Transcribing…"
                : micEnabled
                ? mic.mode === "recorder"
                  ? "Recording… tap stop"
                  : mic.interimTranscript
                  ? "🎤 Listening…"
                  : "Recording…"
                : session.state === "processing"
                ? "AI thinking…"
                : session.state === "feedback"
                ? "Review above"
                : mic.isSupported
                ? "Tap mic to speak"
                : "Type below"}
            </span>
          </div>

          {/* Zero-PiP visual monitoring badge (shown ONLY when camera opted IN) */}
          {cameraOptIn && visual.isMonitoring && (
            <div className="flex justify-start">
              <CameraMonitoringBadge
                active={visual.isMonitoring}
                engineStatus={visual.engineStatus}
                compact
              />
            </div>
          )}

          {/* Non-blocking camera notice */}
          {visual.cameraError && (
            <div className="flex items-start justify-between gap-2 px-4 py-2.5 rounded-xl bg-alert/10 border border-alert/25">
              <span className="text-alert text-xs leading-relaxed">
                {visual.cameraError}
              </span>
              <button
                type="button"
                onClick={visual.clearCameraError}
                className="text-alert/70 hover:text-alert text-xs font-bold px-1.5"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Mic error */}
          {micError && (
            <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-flag/10 border border-flag/20">
              <AlertCircle size={14} className="text-flag mt-0.5 shrink-0" />
              <span className="text-flag/80 text-xs leading-relaxed">{micError}</span>
            </div>
          )}

          {/* ================================================================
              ECHO ZONE 2: Voice transcript / text response area
              Echo placeholder in InterviewSessionRoom.tsx filled below.
              ================================================================ */}
          <div className="flex-1 relative">
            {isFeedback ? (
              /* Feedback state: show the submitted answer, read-only */
              <div className="w-full h-full min-h-[200px] lg:min-h-[280px] bg-chamber/30 border border-edge/10 rounded-2xl p-5 overflow-y-auto">
                <p className="text-edge/50 text-[10px] uppercase tracking-widest font-semibold mb-3">
                  Your Answer
                </p>
                <p className="text-clean/70 text-sm leading-relaxed whitespace-pre-wrap">
                  {session.userAnswer}
                </p>
              </div>
            ) : isProcessing ? (
              /* Processing: animated waiting state */
              <div className="w-full min-h-[200px] lg:min-h-[280px] bg-chamber/30 border border-alert/20 rounded-2xl p-5 flex flex-col items-center justify-center gap-4">
                <WaveformVisualizer state="processing" height={48} barCount={20} />
                <p className="text-alert/70 text-sm">
                  Evaluating your response…
                </p>
              </div>
            ) : (
              /* Active: editable textarea */
              <>
                <textarea
                  value={
                    mic.interimTranscript
                      ? `${session.userAnswer ? `${session.userAnswer.trimEnd()} ` : ""}${mic.interimTranscript}`
                      : session.userAnswer
                  }
                  onChange={(e) => {
                    session.setUserAnswer(e.target.value);
                    mic.syncTranscript(e.target.value);
                  }}
                  placeholder={
                    session.state === "loading"
                      ? "Preparing your question…"
                      : mic.isTranscribing
                      ? "Transcribing your recorded answer…"
                      : micEnabled && mic.mode === "recorder"
                      ? "Recording your voice… tap the red stop button above when finished to transcribe."
                      : mic.isSupported
                      ? "Tap the mic above to speak your answer, or type here…"
                      : "Type your response here…"
                  }
                  disabled={
                    session.state === "loading" ||
                    session.state === "processing" ||
                    session.state === "idle" ||
                    mic.isTranscribing
                  }
                  className={[
                    "w-full h-full min-h-[200px] lg:min-h-[280px]",
                    "bg-chamber/50 border border-edge/10",
                    "text-clean placeholder-edge/30",
                    "rounded-2xl p-5",
                    "text-sm leading-relaxed",
                    "resize-none",
                    "focus:outline-none focus:border-signal/40",
                    "transition-colors",
                    "disabled:opacity-40 disabled:cursor-not-allowed",
                  ].join(" ")}
                  aria-label="Response text area"
                />
                {/* Word count */}
                <div
                  className={[
                    "absolute bottom-4 right-4 text-xs font-mono tabular-nums transition-colors",
                    wordCount > 400
                      ? "text-alert"
                      : wordCount > 50
                      ? "text-signal/60"
                      : "text-edge/30",
                  ].join(" ")}
                >
                  {wordCount} words
                </div>
              </>
            )}
          </div>

          {/* Word count guidance */}
          <p className="text-edge/40 text-xs">
            Aim for{" "}
            <span className="text-signal/60 font-semibold">100–250 words</span>{" "}
            per answer. Specific, structured responses score higher.
          </p>
        </section>
      </div>

      {/* ================================================================
          BOTTOM BAR — progress + navigation
          ================================================================ */}
      <footer className="flex items-center justify-between px-4 sm:px-5 py-4 border-t border-edge/10 bg-chamber/60 backdrop-blur-sm sticky bottom-0 z-30 gap-3 sm:gap-4 flex-wrap">
        {/* Progress dots */}
        <ProgressDots
          total={session.totalQuestions || totalQ}
          current={Math.max(0, session.currentQuestionNumber - 1)}
          answeredUpTo={isFeedback ? session.currentQuestionNumber : session.currentQuestionNumber - 1}
        />

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 ml-auto">
          {/* End session */}
          <button
            onClick={() => {
              const handleEnd = async () => {
                if (visual.isMonitoring) {
                  const qNum = Math.max(1, session.currentQuestionNumber);
                  await visual.stopMonitoring({
                    sessionId: session.sessionId || localPlaybackIdRef.current,
                    clipIndex: qNum - 1,
                    clipLabel: `Question ${qNum}`,
                  });
                }
                if (session.questionRecords.length > 0 && onEndEarly) {
                  const resolvedPlaybackId =
                    session.sessionId || localPlaybackIdRef.current;
                  const visualPayload = visual.getAccumulatedPayload();
                  session.saveSessionProgress(elapsedSeconds, "completed").finally(() => {
                    onEndEarly(session.questionRecords, session.sessionId, {
                      playbackSessionId: resolvedPlaybackId,
                      visualPayload,
                    });
                  });
                } else {
                  visual.cleanup();
                  onExit();
                }
              };
              void handleEnd();
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-flag/30 text-flag/80 hover:bg-flag/10 hover:border-flag/60 text-xs font-semibold transition-all"
          >
            ⏹ End Session
          </button>

          {/* Re-record / Retry same question (feedback state only) */}
          {isFeedback && (
            <button
              type="button"
              onClick={() => {
                stopCurrentAudio();
                mic.syncTranscript("");
                setMicError(null);
                session.retryQuestion();
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-edge/30 text-clean hover:border-signal/60 hover:bg-signal/10 text-xs font-semibold transition-all"
            >
              <RotateCcw size={13} />
              Re-record / Try Again
            </button>
          )}

          {/* Primary action — changes by state */}
          <PrimaryActionButton
            sessionState={session.state}
            canSubmit={canSubmit}
            isLastQuestion={isLastQuestion}
            onSubmit={() => session.submitAnswer(session.userAnswer)}
            onNext={session.nextQuestion}
          />
        </div>
      </footer>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function TopBarBadge({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-start">
      <span className="text-edge/50 text-[10px] uppercase tracking-widest font-semibold leading-none mb-0.5">
        {label}
      </span>
      <span className="text-clean text-xs font-bold">{value}</span>
    </div>
  );
}

function StatePill({ state }: { state: SessionState }) {
  const configs: Partial<Record<SessionState, { label: string; color: string }>> = {
    loading: { label: "Loading", color: "text-signal/60 border-signal/20" },
    recording: { label: "● REC", color: "text-flag border-flag/40 bg-flag/10" },
    processing: { label: "AI Thinking", color: "text-alert/80 border-alert/30" },
    feedback: { label: "Review", color: "text-cleared/80 border-cleared/30" },
    error: { label: "Error", color: "text-flag border-flag/40" },
    complete: { label: "Complete", color: "text-cleared border-cleared/40" },
  };

  const cfg = configs[state];
  if (!cfg) return null;

  return (
    <div
      className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-widest ${cfg.color}`}
    >
      {state === "loading" && <Loader2 size={9} className="animate-spin" />}
      {cfg.label}
    </div>
  );
}

function ProgressDots({
  total,
  current,
  answeredUpTo,
}: {
  total: number;
  current: number;
  answeredUpTo: number;
}) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={[
            "block rounded-full transition-all duration-300",
            i < answeredUpTo
              ? "w-2 h-2 bg-cleared"   // answered
              : i === current
              ? "w-3 h-3 bg-signal"    // active
              : "w-2 h-2 bg-edge/20",  // upcoming
          ].join(" ")}
          aria-label={
            i < answeredUpTo
              ? `Question ${i + 1} answered`
              : i === current
              ? `Current question ${i + 1}`
              : `Question ${i + 1} upcoming`
          }
        />
      ))}
    </div>
  );
}

interface PrimaryActionButtonProps {
  sessionState: SessionState;
  canSubmit: boolean;
  isLastQuestion: boolean;
  onSubmit: () => void;
  onNext: () => void;
}

function PrimaryActionButton({
  sessionState,
  canSubmit,
  isLastQuestion,
  onSubmit,
  onNext,
}: PrimaryActionButtonProps) {
  if (sessionState === "loading" || sessionState === "processing") {
    return (
      <button
        disabled
        className="flex items-center gap-1.5 px-5 py-2 rounded-full font-bold text-xs bg-chamber/50 text-edge/30 cursor-not-allowed border border-edge/10"
      >
        <Loader2 size={13} className="animate-spin" />
        {sessionState === "loading" ? "Loading…" : "Evaluating…"}
      </button>
    );
  }

  if (sessionState === "feedback") {
    return (
      <button
        onClick={onNext}
        className="flex items-center gap-1.5 px-5 py-2 rounded-full font-bold text-xs bg-signal hover:bg-depth text-white transition-all"
      >
        {isLastQuestion ? (
          <>
            Finish Session <Trophy size={13} />
          </>
        ) : (
          <>
            Next Question <ChevronRight size={13} />
          </>
        )}
      </button>
    );
  }

  if (sessionState === "question" || sessionState === "recording") {
    return (
      <button
        onClick={onSubmit}
        disabled={!canSubmit}
        className={[
          "flex items-center gap-1.5 px-5 py-2 rounded-full font-bold text-xs transition-all",
          canSubmit
            ? "bg-signal hover:bg-depth text-white"
            : "bg-chamber/50 text-edge/30 cursor-not-allowed border border-edge/10",
        ].join(" ")}
      >
        Submit Answer <Send size={13} />
      </button>
    );
  }

  return null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function truncate(s: string, max: number) {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}
