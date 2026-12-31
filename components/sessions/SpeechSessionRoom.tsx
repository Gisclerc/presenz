"use client";

import { useEffect, useRef, useState } from "react";
import {
  X,
  Clock,
  Mic,
  Square,
  RotateCcw,
  Send,
  FileText,
  AlertTriangle,
  AlertCircle,
  Loader2,
} from "lucide-react";
import WaveformVisualizer, { WaveformState } from "./WaveformVisualizer";
import { useSpeechSession } from "./useSpeechSession";
import type { SpeechConfig, SpeechAnalysisResult } from "./useSpeechSession";
import { useVisualPresence } from "@/hooks/useVisualPresence";
import { CameraMonitoringBadge } from "./CameraOptInControl";
import {
  deleteSessionRecordings,
  reassignSessionRecordings,
} from "@/lib/local-recordings";
import type {
  VisualKeyframePayload,
  VisualTelemetrySummary,
} from "@/lib/nonverbal-brain";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DrillType =
  | "impromptu"
  | "persuasion"
  | "storytelling"
  | "pitch"
  | "presentation";

export interface SpeechVisualSubmissionPayload {
  telemetry: VisualTelemetrySummary | null;
  keyframes: VisualKeyframePayload[];
  hasVisualData: boolean;
  playbackSessionId: string;
}

export interface SpeechSessionRoomProps {
  /** Type of speech drill */
  drillType: DrillType;
  /** Topic or scenario label (short, displayed in top bar) */
  topic: string;
  /** Full scenario context displayed in the Drill Context panel */
  scenario: string;
  /** Optional speech config passed to submitForAnalysis */
  speechConfig?: SpeechConfig;
  /** Opt-in visual body-language analysis (OFF by default) */
  cameraOptIn?: boolean;
  /** Called when the user clicks the exit (×) button */
  onExit: () => void;
  /** Called when analysis completes successfully */
  onAnalysisComplete?: (
    results: SpeechAnalysisResult,
    visualPayload?: SpeechVisualSubmissionPayload
  ) => void;
  /** Whether analysis is currently being processed */
  isProcessing?: boolean;
  /** Target duration in seconds for over-target alert */
  targetDurationSeconds?: number;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Pill badge in the top bar */
function TopBarBadge({
  label,
  value,
  valueClassName = "",
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-full px-3 py-1 min-w-0">
      <span className="text-edge/60 text-xs uppercase tracking-widest font-medium flex-shrink-0">
        {label}
      </span>
      <span className={`text-edge text-xs font-semibold ${valueClassName}`} title={value}>
        {value}
      </span>
    </div>
  );
}

/** Elapsed timer display */
function ElapsedTimer({ seconds }: { seconds: number }) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return (
    <div className="flex items-center gap-1.5 text-edge/70">
      <Clock size={14} className="text-edge/50" />
      <span className="font-mono text-sm tracking-wider tabular-nums">
        {mm}:{ss}
      </span>
    </div>
  );
}

/** Drill type → human-readable label */
function drillTypeLabel(type: DrillType): string {
  const map: Record<DrillType, string> = {
    impromptu: "Impromptu",
    persuasion: "Persuasion",
    storytelling: "Storytelling",
    pitch: "Elevator Pitch",
    presentation: "Presentation",
  };
  return map[type] ?? type;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function SpeechSessionRoom({
  drillType,
  topic,
  scenario,
  speechConfig,
  cameraOptIn = false,
  onExit,
  onAnalysisComplete,
  isProcessing = false,
  targetDurationSeconds,
}: SpeechSessionRoomProps) {
  const session = useSpeechSession();
  const visual = useVisualPresence({
    cameraOptIn,
    module: "development",
    recordAudioWhenCameraOff: true,
  });

  // Stable draft key for IndexedDB clips before backend returns UUID sessionId
  const draftSessionIdRef = useRef<string>(`development-local-${Date.now()}`);
  const clipCounterRef = useRef<number>(0);
  const completedEmittedRef = useRef<boolean>(false);

  // Exit confirmation state
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Derive display state from hook
  const recordingState =
    session.isRecording
      ? "recording"
      : session.state === "paused"
      ? "stopped"
      : "idle";

  const waveformState: WaveformState =
    session.isRecording
      ? "recording"
      : session.state === "analyzing" || session.isTranscribing
      ? "processing"
      : "idle";

  const transcript = session.transcript;
  const wordCount = session.wordCount;
  const wpm = session.estimatedWPM;
  const elapsedSeconds = session.durationSeconds;
  const isSubmitting = session.state === "analyzing";
  const displayDrillLabel = speechConfig?.mode || drillTypeLabel(drillType);

  // Call setupComplete on mount to transition from idle → ready
  useEffect(() => {
    session.setupComplete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watch session.results reactively — bind local recordings & fire onAnalysisComplete
  useEffect(() => {
    if (session.results && session.state === "results" && !completedEmittedRef.current) {
      completedEmittedRef.current = true;
      const finalResults = session.results;
      const draftId = draftSessionIdRef.current;
      const resolvedPlaybackId = finalResults.sessionId || draftId;
      const accumulated = visual.getAccumulatedPayload();

      const finalize = async () => {
        if (finalResults.sessionId && finalResults.sessionId !== draftId) {
          await reassignSessionRecordings(draftId, finalResults.sessionId);
        }
        onAnalysisComplete?.(finalResults, {
          ...accumulated,
          playbackSessionId: resolvedPlaybackId,
        });
      };
      void finalize();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.results, session.state]);

  // Over-target detection
  const isOverTarget =
    targetDurationSeconds !== undefined &&
    elapsedSeconds > targetDurationSeconds &&
    elapsedSeconds > 0 &&
    session.isRecording;

  const canReset =
    (recordingState !== "idle" ||
      transcript.trim().length > 0 ||
      elapsedSeconds > 0 ||
      Boolean(session.error)) &&
    !isSubmitting &&
    !session.isTranscribing;

  const canSubmit =
    transcript.trim().length > 0 &&
    elapsedSeconds > 0 &&
    !isSubmitting &&
    !isProcessing &&
    !session.isTranscribing;

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  function handleStartRecording() {
    completedEmittedRef.current = false;
    session.startRecording();
    const clipIdx = clipCounterRef.current;
    const clipLabel =
      clipIdx === 0 ? "Speech Take 1" : `Speech Take ${clipIdx + 1}`;
    void visual.startMonitoring({ clipIndex: clipIdx, clipLabel });
  }

  function handleStopRecording() {
    session.stopRecording();
    const clipIdx = clipCounterRef.current;
    clipCounterRef.current += 1;
    const clipLabel =
      clipIdx === 0 ? "Speech Take 1" : `Speech Take ${clipIdx + 1}`;
    void visual.stopMonitoring({
      sessionId: draftSessionIdRef.current,
      clipIndex: clipIdx,
      clipLabel,
    });
  }

  function handleReset() {
    visual.cleanup();
    visual.resetAccumulated();
    void deleteSessionRecordings(draftSessionIdRef.current);
    draftSessionIdRef.current = `development-local-${Date.now()}`;
    clipCounterRef.current = 0;
    completedEmittedRef.current = false;
    session.reset();
    // After reset, hook returns to "idle" — call setupComplete to get back to "ready"
    setTimeout(() => session.setupComplete(), 0);
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    if (visual.isMonitoring) {
      const clipIdx = clipCounterRef.current;
      clipCounterRef.current += 1;
      await visual.stopMonitoring({
        sessionId: draftSessionIdRef.current,
        clipIndex: clipIdx,
        clipLabel: clipIdx === 0 ? "Speech Take 1" : `Speech Take ${clipIdx + 1}`,
      });
    }
    const config: SpeechConfig = speechConfig ?? {
      mode: drillType,
      topic,
    };
    await session.submitForAnalysis(config);
  }

  // Guarded exit handler
  function handleExit() {
    if (session.isRecording) {
      setShowExitConfirm(true);
    } else {
      visual.cleanup();
      onExit();
    }
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="w-full rounded-2xl border border-edge/15 bg-obsidian flex flex-col overflow-hidden">
      {/* Exit confirmation dialog */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#141416] border border-white/10 rounded-2xl p-6 max-w-sm mx-4 text-center">
            <p className="text-clean font-semibold mb-2">Stop recording?</p>
            <p className="text-edge/60 text-sm mb-6">Your current session will be lost.</p>
            <div className="flex gap-3 justify-center">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="px-5 py-2.5 min-h-[44px] rounded-lg border border-white/15 text-edge/70 hover:text-edge text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  visual.cleanup();
                  onExit();
                }}
                className="px-5 py-2.5 min-h-[44px] rounded-lg bg-flag/20 border border-flag/30 text-flag text-sm"
              >
                Yes, Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TOP BAR ─────────────────────────────────────────────────────── */}
      <header className="flex-shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-white/8">
        {/* Left: drill type + truncated topic */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <TopBarBadge label="Drill" value={displayDrillLabel} />
          <TopBarBadge
            label="Topic"
            value={topic}
            valueClassName="max-w-[140px] sm:max-w-[240px] truncate"
          />
        </div>

        {/* Right: elapsed timer + exit */}
        <div className="flex items-center gap-2 sm:gap-3 ml-auto">
          <ElapsedTimer seconds={elapsedSeconds} />
          <button
            type="button"
            onClick={handleExit}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-edge/50 hover:text-edge hover:bg-white/5 transition-colors"
            aria-label="Exit session"
          >
            <X size={20} />
          </button>
        </div>
      </header>

      {/* Over-target amber banner */}
      {isOverTarget && (
        <div className="flex items-center justify-center gap-2 px-4 py-2.5 bg-alert/15 border-b border-alert/30">
          <AlertTriangle size={14} className="text-alert flex-shrink-0" />
          <span className="text-alert text-xs font-semibold">
            Past your target duration — wrap up when ready
          </span>
        </div>
      )}

      {/* Visible dismissible error banner (zero silent mic/API failures) */}
      {session.error && (
        <div
          role="alert"
          className="mx-4 sm:mx-6 mt-4 flex items-start justify-between gap-3 rounded-xl bg-flag/10 border border-flag/25 px-4 py-3 text-flag"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm leading-relaxed">{session.error}</p>
          </div>
          <button
            type="button"
            onClick={session.clearError}
            aria-label="Dismiss error"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-md text-flag/70 hover:text-flag hover:bg-flag/10 transition-colors flex-shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Non-blocking camera notice if permission denied (audio continues) */}
      {visual.cameraError && (
        <div
          role="status"
          className="mx-4 sm:mx-6 mt-4 flex items-start justify-between gap-3 rounded-xl bg-alert/10 border border-alert/25 px-4 py-3 text-alert"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed">{visual.cameraError}</p>
          </div>
          <button
            type="button"
            onClick={visual.clearCameraError}
            aria-label="Dismiss camera notice"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-md text-alert/70 hover:text-alert transition-colors flex-shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── WORKSPACE CONTENT (no nested <main>) ────────────────────────── */}
      <div
        role="region"
        aria-label="Speech practice workspace"
        className="flex-1 flex flex-col items-center justify-start py-6 px-4 sm:px-6 gap-5"
      >
        {/* ── DRILL CONTEXT PANEL ─────────────────────────────────────── */}
        <section className="w-full max-w-2xl">
          <div className="rounded-xl border border-edge/20 bg-white/4 p-5">
            <div className="flex items-center gap-2 mb-3">
              <FileText size={14} className="text-edge/60" />
              <span className="text-edge/60 text-xs uppercase tracking-widest font-medium">
                Scenario
              </span>
            </div>
            <p className="text-edge leading-relaxed text-sm">{scenario}</p>
          </div>
        </section>

        {/* ── WAVEFORM DISPLAY ZONE ───────────────────────────────────── */}
        <section className="w-full max-w-2xl flex flex-col items-center">
          <div className="w-full rounded-xl border border-white/8 bg-chamber flex flex-col items-center justify-center py-7 px-5 gap-4">
            {/* Recording / transcribing state label */}
            <span className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-medium text-edge/50">
              {session.isTranscribing ? (
                <>
                  <Loader2 size={13} className="animate-spin text-signal" />
                  <span className="text-signal">Transcribing audio…</span>
                </>
              ) : recordingState === "idle" ? (
                "Ready to record"
              ) : recordingState === "recording" ? (
                "Recording…"
              ) : (
                "Recording stopped"
              )}
            </span>

            {/* Zero-PiP visual monitoring badge (when camera opted IN) */}
            <CameraMonitoringBadge
              active={cameraOptIn && visual.isMonitoring}
              engineStatus={visual.engineStatus}
            />

            {/* WaveformVisualizer slot */}
            <WaveformVisualizer
              state={waveformState}
              color="#C8C8C8"
              height={48}
              barCount={24}
            />

            {/* Live word count + WPM */}
            <div className="flex items-center gap-6 mt-1">
              <div className="flex flex-col items-center">
                <span className="text-2xl font-semibold text-edge tabular-nums">
                  {wordCount}
                </span>
                <span className="text-edge/40 text-xs uppercase tracking-widest">
                  Words
                </span>
              </div>
              <div className="w-px h-8 bg-white/10" />
              <div className="flex flex-col items-center">
                <span className="text-2xl font-semibold text-edge tabular-nums">
                  {wpm}
                </span>
                <span className="text-edge/40 text-xs uppercase tracking-widest">
                  WPM
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── LIVE VOICE TRANSCRIPT (READ-ONLY) ───────────────────────── */}
        <section className="w-full max-w-2xl">
          <div className="rounded-xl border border-white/8 bg-chamber overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/8">
              <div className="flex items-center gap-2">
                <Mic size={13} className="text-edge/50" />
                <span className="text-edge/50 text-xs uppercase tracking-widest font-medium">
                  Live Transcript
                </span>
              </div>
              {session.isTranscribing ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-signal font-medium">
                  <Loader2 size={12} className="animate-spin" />
                  Transcribing audio…
                </span>
              ) : recordingState === "recording" ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-flag font-medium">
                  <span className="w-2 h-2 rounded-full bg-flag animate-pulse" />
                  Listening…
                </span>
              ) : (
                <span className="text-edge/40 text-xs">
                  Voice input required
                </span>
              )}
            </div>

            <div
              aria-live="polite"
              aria-label="Live voice transcript"
              className="min-h-[136px] max-h-[240px] overflow-y-auto p-4"
            >
              {transcript || session.interimTranscript ? (
                <p className="text-clean text-sm leading-relaxed whitespace-pre-wrap">
                  {transcript}
                  {transcript && session.interimTranscript ? " " : ""}
                  {session.interimTranscript && (
                    <span className="text-edge/60 italic">
                      {session.interimTranscript}
                    </span>
                  )}
                  {recordingState === "recording" && (
                    <span className="inline-block w-0.5 h-4 bg-edge/60 ml-1 animate-pulse align-middle" />
                  )}
                </p>
              ) : recordingState === "recording" ? (
                <p className="text-edge/50 text-sm italic leading-relaxed">
                  Listening to your voice… speak naturally and tap Stop when finished.
                </p>
              ) : (
                <p className="text-edge/35 text-sm italic leading-relaxed">
                  Tap Start Recording and speak clearly into your microphone — your vocal delivery and live transcript will appear here.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ── BOTTOM BAR (responsive, zero horizontal overflow at 375px) ──── */}
      <footer className="flex-shrink-0 flex flex-wrap sm:flex-nowrap items-center justify-center gap-2.5 sm:gap-4 px-4 sm:px-6 py-4 border-t border-white/8">
        {/* Start / Stop recording — primary CTA (first row full-width on mobile, center on sm+) */}
        {recordingState !== "recording" ? (
          <button
            type="button"
            onClick={handleStartRecording}
            disabled={isSubmitting || session.isTranscribing}
            className="order-1 w-full sm:w-auto sm:order-2 flex items-center justify-center gap-3 px-6 sm:px-8 py-3 min-h-[44px] rounded-xl bg-edge text-obsidian font-semibold text-sm sm:text-base hover:bg-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-lg"
          >
            <Mic size={18} />
            {session.isTranscribing
              ? "Transcribing…"
              : recordingState === "idle"
              ? "Start Recording"
              : "Resume"}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="order-1 w-full sm:w-auto sm:order-2 flex items-center justify-center gap-3 px-6 sm:px-8 py-3 min-h-[44px] rounded-xl bg-flag text-white font-semibold text-sm sm:text-base hover:bg-flag/80 transition-colors shadow-lg"
          >
            <Square size={16} className="fill-white" />
            Stop
          </button>
        )}

        {/* Reset */}
        <button
          type="button"
          onClick={handleReset}
          disabled={!canReset}
          className="order-2 flex-1 sm:flex-none sm:order-1 flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 min-h-[44px] rounded-lg border border-white/15 text-edge/60 hover:text-edge hover:border-edge/30 hover:bg-white/5 transition-colors disabled:opacity-30 disabled:cursor-not-allowed text-xs sm:text-sm font-medium"
        >
          <RotateCcw size={15} />
          Reset
        </button>

        {/* Submit for Analysis */}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="order-3 flex-1 sm:flex-none sm:order-3 flex items-center justify-center gap-2 px-3 sm:px-5 py-2.5 min-h-[44px] rounded-lg bg-signal text-white font-semibold text-xs sm:text-sm hover:bg-signal/80 transition-colors disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <Send size={15} />
          {isSubmitting || isProcessing ? "Analyzing…" : "Submit for Analysis"}
        </button>
      </footer>
    </div>
  );
}
