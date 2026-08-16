"use client";

import { useEffect, useState } from "react";
import {
  X,
  Clock,
  Mic,
  Square,
  RotateCcw,
  Send,
  FileText,
  AlertTriangle,
} from "lucide-react";
import WaveformVisualizer, { WaveformState } from "./WaveformVisualizer";
import { useSpeechSession } from "./useSpeechSession";
import type { SpeechConfig, SpeechAnalysisResult } from "./useSpeechSession";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DrillType =
  | "impromptu"
  | "persuasion"
  | "storytelling"
  | "pitch"
  | "presentation";

export interface SpeechSessionRoomProps {
  /** Type of speech drill */
  drillType: DrillType;
  /** Topic or scenario label (short, displayed in top bar) */
  topic: string;
  /** Full scenario context displayed in the Drill Context panel */
  scenario: string;
  /** Optional speech config passed to submitForAnalysis */
  speechConfig?: SpeechConfig;
  /** Called when the user clicks the exit (×) button */
  onExit: () => void;
  /** Called when analysis completes successfully */
  onAnalysisComplete?: (results: SpeechAnalysisResult) => void;
  /** Whether analysis is currently being processed */
  isProcessing?: boolean;
  /** Target duration in seconds for over-target alert */
  targetDurationSeconds?: number;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Pill badge in the top bar */
function TopBarBadge({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-full px-3 py-1">
      <span className="text-edge/60 text-xs uppercase tracking-widest font-medium">
        {label}
      </span>
      <span className="text-edge text-xs font-semibold">{value}</span>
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
      <span className="font-mono text-sm tracking-wider">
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
  onExit,
  onAnalysisComplete,
  isProcessing = false,
  targetDurationSeconds,
}: SpeechSessionRoomProps) {
  const session = useSpeechSession();

  // BUG-005: Exit confirmation state
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Derive display state from hook
  const recordingState =
    session.state === "recording" ? "recording" :
    session.state === "paused" ? "stopped" : "idle";

  const waveformState: WaveformState =
    session.state === "recording" ? "recording" :
    session.state === "analyzing" ? "processing" : "idle";

  const transcript = session.transcript;
  const wordCount = session.wordCount;
  const wpm = session.estimatedWPM;
  const elapsedSeconds = session.durationSeconds;
  const isSubmitting = session.state === "analyzing";

  // Call setupComplete on mount to transition from idle → ready
  useEffect(() => {
    session.setupComplete();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // BUG-001: Watch session.results reactively — fire onAnalysisComplete when results arrive
  useEffect(() => {
    if (session.results && session.state === 'results') {
      onAnalysisComplete?.(session.results);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.results, session.state]);

  // BUG-004: Over-target detection
  const isOverTarget =
    targetDurationSeconds !== undefined &&
    elapsedSeconds > targetDurationSeconds &&
    elapsedSeconds > 0 &&
    session.state === 'recording';

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  function handleStartRecording() {
    session.startRecording();
  }

  function handleStopRecording() {
    session.stopRecording();
  }

  function handleReset() {
    session.reset();
    // After reset, hook returns to "idle" — call setupComplete to get back to "ready"
    setTimeout(() => session.setupComplete(), 0);
  }

  async function handleSubmit() {
    if (!transcript.trim()) return;
    const config: SpeechConfig = speechConfig ?? {
      mode: drillType,
      topic,
    };
    // BUG-001: Removed synchronous session.results check here.
    // Results are watched reactively via useEffect above.
    await session.submitForAnalysis(config);
  }

  // BUG-005: Guarded exit handler
  function handleExit() {
    if (session.state === 'recording') {
      setShowExitConfirm(true);
    } else {
      onExit();
    }
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="min-h-screen w-full bg-obsidian flex flex-col overflow-hidden">

      {/* BUG-005: Exit confirmation dialog */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#141416] border border-white/10 rounded-2xl p-6 max-w-sm mx-4 text-center">
            <p className="text-clean font-semibold mb-2">Stop recording?</p>
            <p className="text-edge/60 text-sm mb-6">Your current session will be lost.</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="px-5 py-2 rounded-lg border border-white/15 text-edge/70 hover:text-edge text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => { setShowExitConfirm(false); onExit(); }}
                className="px-5 py-2 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-sm"
              >
                Yes, Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TOP BAR ─────────────────────────────────────────────────────── */}
      <header className="flex-shrink-0 flex items-center justify-between px-6 py-4 border-b border-white/8">
        {/* Left: drill type + topic */}
        <div className="flex items-center gap-3">
          <TopBarBadge label="Drill" value={drillTypeLabel(drillType)} />
          <TopBarBadge label="Topic" value={topic} />
        </div>

        {/* Center: elapsed timer */}
        <div className="absolute left-1/2 -translate-x-1/2">
          <ElapsedTimer seconds={elapsedSeconds} />
        </div>

        {/* Right: exit */}
        <button
          onClick={handleExit}
          className="p-2 rounded-lg text-edge/50 hover:text-edge hover:bg-white/5 transition-colors"
          aria-label="Exit session"
        >
          <X size={20} />
        </button>
      </header>

      {/* BUG-004: Over-target amber banner */}
      {isOverTarget && (
        <div className="flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-500/15 border-b border-amber-500/30">
          <AlertTriangle size={14} className="text-amber-400 flex-shrink-0" />
          <span className="text-amber-400 text-xs font-semibold">
            Past your target duration — wrap up when ready
          </span>
        </div>
      )}

      {/* ── MAIN CONTENT ────────────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col items-center justify-start overflow-y-auto py-8 px-6 gap-6">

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
          <div className="w-full rounded-xl border border-white/8 bg-chamber flex flex-col items-center justify-center py-8 px-6 gap-4">
            {/* Recording state label */}
            <span className="text-xs uppercase tracking-widest font-medium text-edge/40">
              {recordingState === "idle"
                ? "Ready to record"
                : recordingState === "recording"
                ? "Recording…"
                : "Recording stopped"}
            </span>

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

        {/* ── TRANSCRIPT AREA ─────────────────────────────────────────── */}
        <section className="w-full max-w-2xl">
          <div className="rounded-xl border border-white/8 bg-chamber overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8">
              <Mic size={13} className="text-edge/50" />
              <span className="text-edge/50 text-xs uppercase tracking-widest font-medium">
                Live Transcript
              </span>
            </div>
            <div className="h-40 overflow-y-auto p-4">
              {transcript ? (
                <p className="text-edge/80 text-sm leading-relaxed">
                  {transcript}
                  {recordingState === "recording" && (
                    <span className="inline-block w-0.5 h-4 bg-edge/60 ml-1 animate-pulse align-middle" />
                  )}
                </p>
              ) : (
                <p className="text-edge/25 text-sm italic">
                  Your speech will appear here as you speak…
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* ── BOTTOM BAR ──────────────────────────────────────────────────── */}
      <footer className="flex-shrink-0 flex items-center justify-center gap-4 px-6 py-5 border-t border-white/8">

        {/* Reset */}
        <button
          onClick={handleReset}
          disabled={recordingState === "idle" || isSubmitting}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 text-edge/60 hover:text-edge hover:border-edge/30 hover:bg-white/5 transition-colors disabled:opacity-30 disabled:cursor-not-allowed text-sm font-medium"
        >
          <RotateCcw size={15} />
          Reset
        </button>

        {/* Start / Stop recording — primary CTA */}
        {recordingState !== "recording" ? (
          <button
            onClick={handleStartRecording}
            disabled={isSubmitting}
            className="flex items-center gap-3 px-8 py-3 rounded-xl bg-edge text-obsidian font-semibold text-base hover:bg-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-lg"
          >
            <Mic size={18} />
            {recordingState === "idle" ? "Start Recording" : "Resume"}
          </button>
        ) : (
          <button
            onClick={handleStopRecording}
            className="flex items-center gap-3 px-8 py-3 rounded-xl bg-flag text-white font-semibold text-base hover:bg-flag/80 transition-colors shadow-lg"
          >
            <Square size={16} className="fill-white" />
            Stop
          </button>
        )}

        {/* Submit for Analysis */}
        <button
          onClick={handleSubmit}
          disabled={
            recordingState !== "stopped" ||
            !transcript.trim() ||
            isSubmitting ||
            isProcessing
          }
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-signal text-white font-semibold text-sm hover:bg-signal/80 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <Send size={15} />
          {isSubmitting || isProcessing ? "Analysing…" : "Submit for Analysis"}
        </button>
      </footer>
    </div>
  );
}
