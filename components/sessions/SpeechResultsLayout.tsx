"use client";

import { useState, useEffect, useRef } from "react";
import { escapeHtml } from "@/lib/utils";
import Link from "next/link";
import {
  CheckCircle,
  BarChart2,
  AlignLeft,
  Zap,
  Activity,
  MessageSquare,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  LayoutDashboard,
  Volume2,
  VolumeX,
  FileText,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SpeechAnalysisResult {
  sessionId?: string | null;
  overallScore: number;
  clarityScore: number;
  structureScore: number;
  presenceScore: number;
  wpm: number;                          // was: averageWpm
  fillerCount: number;                  // was: fillerWordTotal
  fillerBreakdown: Record<string, number>;
  // fillerSeverity computed locally (not returned by API)
  recommendations: string[];            // was: Array<{title, advice, icon}>
  whatWentWell: string;                 // was: strengths: string[]
  structureAnalysis?: string;
  pacingNote?: string;
  fillerNote?: string;
  pacingVerdict?: "too_slow" | "ideal" | "too_fast";
  transcript?: string;
}

export interface SpeechResultsLayoutProps {
  results: any; // typed as any when SpeechAnalysisResult is not fully available
  onPracticeAgain?: () => void;
  onBackToDashboard?: () => void;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Score ring — shows large numeric score with silver accent, animates from 0 on mount */
function ScoreRing({ score }: { score: number }) {
  const clamp = Math.min(100, Math.max(0, score));
  const circumference = 2 * Math.PI * 54; // r=54
  const targetOffset = circumference - (clamp / 100) * circumference;

  // Mount animation: start at full circumference (empty ring), animate to score offset
  const [offset, setOffset] = useState(circumference);
  useEffect(() => {
    // Small delay so the browser paints the initial state first
    const id = setTimeout(() => setOffset(targetOffset), 80);
    return () => clearTimeout(id);
  }, [targetOffset]);

  // Score-conditional color per SIP brand spec
  const ringColor = clamp >= 80 ? '#22C55E' : clamp >= 60 ? '#F59E0B' : '#EF4444';

  return (
    <div className="relative flex items-center justify-center w-32 h-32">
      <svg
        className="absolute inset-0 w-full h-full -rotate-90"
        viewBox="0 0 128 128"
      >
        <circle
          cx="64" cy="64" r="54"
          fill="none"
          stroke="rgba(200,200,200,0.12)"
          strokeWidth="10"
        />
        <circle
          cx="64" cy="64" r="54"
          fill="none"
          stroke={ringColor}
          strokeWidth="10"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-1000"
        />
      </svg>
      <div className="flex flex-col items-center">
        <span className="text-4xl font-bold text-edge leading-none">{clamp}</span>
        <span className="text-edge/40 text-xs uppercase tracking-widest mt-0.5">Score</span>
      </div>
    </div>
  );
}

/** Metric card — Row 1 */
function MetricCard({
  label,
  value,
  unit,
  icon: Icon,
  color,
  definition,
}: {
  label: string;
  value: number | string;
  unit?: string;
  icon: React.ElementType;
  color: string;
  definition?: string;
}) {
  return (
    <div className="flex-1 min-w-0 rounded-xl border border-white/8 bg-white/4 p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-edge/50 uppercase tracking-widest font-medium">
          {label}
        </span>
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: `${color}18` }}
        >
          <Icon size={15} style={{ color }} />
        </div>
      </div>
      <div className="flex items-end gap-1">
        <span className="text-3xl font-bold text-edge">{value}</span>
        {unit && (
          <span className="text-edge/40 text-sm mb-1">{unit}</span>
        )}
      </div>
      {definition && (
        <p className="text-xs text-edge/40 leading-snug">{definition}</p>
      )}
    </div>
  );
}

/** Severity badge */
function SeverityBadge({ severity }: { severity: "low" | "moderate" | "high" }) {
  const map = {
    low: { label: "Low", cls: "bg-cleared/15 text-cleared border-cleared/30" },
    moderate: { label: "Moderate", cls: "bg-alert/15 text-alert border-alert/30" },
    high: { label: "High", cls: "bg-flag/15 text-flag border-flag/30" },
  };
  const { label, cls } = map[severity];
  return (
    <span className={`border rounded-full px-3 py-0.5 text-xs font-semibold uppercase tracking-wider ${cls}`}>
      {label}
    </span>
  );
}

/** Filler word row item */
function FillerWordRow({ word, count }: { word: string; count: number }) {
  const maxBar = 100;
  const width = Math.min(100, (count / 10) * 100);
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-sm text-edge/80 w-10 text-right">&ldquo;{word}&rdquo;</span>
      <div className="flex-1 h-1.5 rounded-full bg-white/8 overflow-hidden">
        <div
          className="h-full rounded-full bg-edge/50 transition-all duration-700"
          style={{ width: `${width}%` }}
        />
      </div>
      <span className="text-sm text-edge/60 w-6 text-right tabular-nums">{count}</span>
    </div>
  );
}

/** Coaching card */
function CoachingCard({
  title,
  advice,
  icon,
}: {
  title: string;
  advice: string;
  icon?: string;
}) {
  return (
    <div className="flex-1 min-w-0 rounded-xl border border-white/8 bg-white/4 p-5 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        {icon && (
          <span className="text-xl leading-none mt-0.5" aria-hidden>
            {icon}
          </span>
        )}
        <h4 className="text-edge font-semibold text-sm leading-snug">{title}</h4>
      </div>
      <p className="text-edge/60 text-sm leading-relaxed">{advice}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function SpeechResultsLayout({
  results,
  onPracticeAgain,
  onBackToDashboard,
}: SpeechResultsLayoutProps) {
  // Safely extract with fallbacks for partial/mock data
  const score: number = results?.overallScore ?? 0;
  const clarityScore: number = results?.clarityScore ?? 0;
  const structureScore: number = results?.structureScore ?? 0;
  const presenceScore: number = results?.presenceScore ?? 0;
  const averageWpm: number = results?.wpm ?? 0;                  // field renamed
  const fillerTotal: number = results?.fillerCount ?? 0;         // field renamed
  const fillerBreakdown: Record<string, number> = results?.fillerBreakdown ?? {};
  // Compute fillerSeverity locally (API does not return this field)
  const fillerSeverity: "low" | "moderate" | "high" =
    fillerTotal === 0 ? "low" : fillerTotal < 5 ? "moderate" : "high";
  const recommendations: string[] = results?.recommendations ?? [];
  const whatWentWell: string = results?.whatWentWell ?? "";      // single string, not array
  const pacingNote: string | undefined = results?.pacingNote;
  const structureAnalysis: string | undefined = results?.structureAnalysis;
  const fillerNote: string | undefined = results?.fillerNote;

  // Filler expand/collapse state
  const [fillerExpanded, setFillerExpanded] = useState(false);

  // Wave 2: Resonance™ TTS state for AI coaching feedback
  const [isSpeaking, setIsSpeaking] = useState(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  // ttsSpokenRef kept in case auto-speak is re-enabled later
  const ttsSpokenRef = useRef(false);

  // Stop any playing audio (Resonance™ or browser fallback)
  const stopCurrentAudio = () => {
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  // Speak feedback via Resonance™ — user-triggered only (no autoplay)
  const hearFeedback = async () => {
    if (isSpeaking) {
      stopCurrentAudio();
      return;
    }
    // Build feedback text from what went well + top recommendation
    const parts: string[] = [];
    if (whatWentWell) parts.push(`Here's what went well: ${whatWentWell}`);
    if (recommendations.length > 0) parts.push(`My top coaching tip: ${recommendations[0]}`);
    const feedbackText = parts.join('. ');
    if (!feedbackText.trim()) return;

    setIsSpeaking(true);
    try {
      const res = await fetch('/api/resonance/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: feedbackText, voice_id: 'coach', speed: 1.0 }),
      });
      if (!res.ok) throw new Error(`TTS failed: ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        if (currentAudioRef.current === audio) currentAudioRef.current = null;
        setIsSpeaking(false);
      };
      currentAudioRef.current = audio;
      await audio.play();
    } catch {
      // Fallback to browser speech synthesis
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const parts: string[] = [];
        if (whatWentWell) parts.push(`Here's what went well: ${whatWentWell}`);
        if (recommendations.length > 0) parts.push(`My top coaching tip: ${recommendations[0]}`);
        const utterance = new SpeechSynthesisUtterance(parts.join('. '));
        utterance.onend = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } else {
        setIsSpeaking(false);
      }
    }
  };

  // Cancel audio on unmount
  useEffect(() => {
    return () => { stopCurrentAudio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen w-full bg-obsidian overflow-y-auto">
      <div className="max-w-3xl mx-auto px-6 py-12 flex flex-col gap-10">

        {/* ── HEADER ────────────────────────────────────────────────────── */}
        <div className="flex flex-col items-center gap-6 text-center">
          <div className="flex items-center gap-2 text-edge/50">
            <CheckCircle size={16} className="text-cleared" />
            <span className="text-sm uppercase tracking-widest font-medium">
              Analysis Complete
            </span>
          </div>

          {/* Score ring */}
          <ScoreRing score={score} />

          {/* FIX-L2: Benchmark label */}
          <p className={`text-sm font-semibold -mt-2 ${
            score >= 80 ? 'text-green-400' :
            score >= 60 ? 'text-amber-400' :
            'text-red-400'
          }`}>
            {score >= 80 ? 'Excellent' : score >= 60 ? 'Good — room to grow' : 'Needs practice'}
          </p>

          <p className="text-edge/50 text-sm max-w-xs">
            Overall performance score based on clarity, structure, presence, and pacing.
          </p>

          {/* Wave 2: Hear Feedback button — Resonance™ coach voice, user-triggered */}
          <button
            onClick={hearFeedback}
            aria-label={isSpeaking ? 'Stop AI feedback' : 'Hear AI coaching feedback'}
            title={isSpeaking ? 'Stop playback' : 'Hear feedback read aloud by Coach'}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/10 text-edge/70 hover:text-clean hover:border-edge/40 transition-colors text-xs font-semibold"
          >
            {isSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
            {isSpeaking ? 'Stop Feedback' : 'Hear Feedback'}
          </button>
        </div>

        {/* ── ROW 1: KEY METRICS ────────────────────────────────────────── */}
        <section className="flex flex-col gap-3">
          <h3 className="text-edge/40 text-xs uppercase tracking-widest font-medium">
            Key Metrics
          </h3>
          <div className="flex gap-3 flex-wrap">
            <MetricCard
              label="Clarity"
              value={clarityScore}
              unit="/100"
              icon={AlignLeft}
              color="#C8C8C8"
              definition="Clear, well-structured sentences"
            />
            <MetricCard
              label="Structure"
              value={structureScore}
              unit="/100"
              icon={BarChart2}
              color="#C8C8C8"
              definition="Logical flow, opening & closing"
            />
            <MetricCard
              label="Presence"
              value={presenceScore}
              unit="/100"
              icon={Zap}
              color="#C8C8C8"
              definition="Voice energy and confidence"
            />
            <MetricCard
              label="Pace"
              value={averageWpm > 0 ? averageWpm : "N/A"}
              unit={averageWpm > 0 ? "WPM" : undefined}
              icon={Activity}
              color="#1A6EFF"
              definition="Ideal range: 110–175 WPM"
            />
          </div>
        </section>

        {/* ── ROW 2: FILLER WORDS ───────────────────────────────────────── */}
        <section className="flex flex-col gap-3">
          <h3 className="text-edge/40 text-xs uppercase tracking-widest font-medium">
            Filler Words
          </h3>
          <div className="rounded-xl border border-white/8 bg-white/4 p-6 flex flex-col gap-5">
            {/* Summary row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MessageSquare size={16} className="text-edge/50" />
                <span className="text-edge font-semibold text-lg tabular-nums">
                  {fillerTotal}
                </span>
                <span className="text-edge/50 text-sm">total filler words</span>
              </div>
              <SeverityBadge severity={fillerSeverity} />
            </div>

            {/* Breakdown */}
            {Object.keys(fillerBreakdown).length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {Object.entries(fillerBreakdown)
                  .sort(([, a], [, b]) => b - a)
                  .slice(0, fillerExpanded ? undefined : 3)
                  .map(([word, count]) => (
                    <FillerWordRow key={word} word={word} count={count} />
                  ))}
                {Object.keys(fillerBreakdown).length > 3 && (
                  <button
                    onClick={() => setFillerExpanded(!fillerExpanded)}
                    className="flex items-center gap-1.5 text-edge/50 text-xs hover:text-edge transition-colors mt-1"
                  >
                    {fillerExpanded ? (
                      <><ChevronUp size={13} /> Show less</>
                    ) : (
                      <><ChevronDown size={13} /> Show all {Object.keys(fillerBreakdown).length} fillers</>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-edge/30 text-sm italic">
                No filler word breakdown available.
              </p>
            )}
          </div>
        </section>

        {/* ── ROW 3: COACHING RECOMMENDATIONS ──────────────────────────── */}
        {recommendations.length > 0 && (
          <section className="flex flex-col gap-3">
            <h3 className="text-edge/40 text-xs uppercase tracking-widest font-medium">
              Coaching Recommendations
            </h3>
            <div className="flex gap-3 flex-wrap">
              {recommendations.slice(0, 3).map((rec, i) => (
                <CoachingCard
                  key={i}
                  title={`Recommendation ${i + 1}`}
                  advice={rec}
                />
              ))}
            </div>
          </section>
        )}

        {/* ── ROW 4: WHAT YOU DID WELL ──────────────────────────────────── */}
        {whatWentWell && (
          <section className="flex flex-col gap-3">
            <h3 className="text-edge/40 text-xs uppercase tracking-widest font-medium">
              What You Did Well
            </h3>
            <div className="rounded-xl border border-green-500/20 bg-green-950/20 p-6 flex flex-col gap-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg" aria-hidden>✅</span>
                <span className="text-green-400 text-sm font-semibold">
                  What Went Well
                </span>
              </div>
              <p className="text-sm text-edge/90 leading-relaxed">{escapeHtml(whatWentWell)}</p>
            </div>
          </section>
        )}

        {/* ── ROW 5: DETAILED COACHING NOTES ──────────────────────────────── */}
        {(pacingNote || structureAnalysis || fillerNote) && (
          <section className="flex flex-col gap-3">
            <h3 className="text-edge/40 text-xs uppercase tracking-widest font-medium">
              Coaching Notes
            </h3>
            <div className="flex flex-col gap-3">
              {pacingNote && (
                <div className="rounded-xl border border-white/8 bg-white/4 p-4 flex items-start gap-3">
                  <Activity size={15} className="text-edge/50 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-edge/60 text-xs font-semibold uppercase tracking-wider mb-1">
                      Pacing
                    </p>
                    <p className="text-edge/80 text-sm leading-relaxed">{pacingNote}</p>
                  </div>
                </div>
              )}
              {structureAnalysis && (
                <div className="rounded-xl border border-white/8 bg-white/4 p-4 flex items-start gap-3">
                  <BarChart2 size={15} className="text-edge/50 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-edge/60 text-xs font-semibold uppercase tracking-wider mb-1">
                      Structure
                    </p>
                    <p className="text-edge/80 text-sm leading-relaxed">{escapeHtml(structureAnalysis)}</p>
                  </div>
                </div>
              )}
              {fillerNote && (
                <div className="rounded-xl border border-white/8 bg-white/4 p-4 flex items-start gap-3">
                  <MessageSquare size={15} className="text-edge/50 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-edge/60 text-xs font-semibold uppercase tracking-wider mb-1">
                      Filler Words
                    </p>
                    <p className="text-edge/80 text-sm leading-relaxed">{fillerNote}</p>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ── BOTTOM ACTIONS ────────────────────────────────────────────── */}
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            onClick={onBackToDashboard}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-white/15 text-edge/60 hover:text-edge hover:border-edge/30 hover:bg-white/5 transition-colors text-sm font-medium"
          >
            <LayoutDashboard size={15} />
            Back to Dashboard
          </button>

          <button
            onClick={onPracticeAgain}
            className="flex items-center gap-2 px-7 py-3 rounded-xl bg-edge text-obsidian font-semibold text-sm hover:bg-white transition-colors shadow-lg"
          >
            <RotateCcw size={15} />
            Practice Again
          </button>
        </div>

        {/* BUG-002: Transcript display */}
        {results?.transcript && (
          <section className="flex flex-col gap-3">
            <h3 className="text-edge/40 text-xs uppercase tracking-widest font-medium">
              Your Transcript
            </h3>
            <div className="rounded-xl border border-white/8 bg-white/4 overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8">
                <FileText size={13} className="text-edge/50" />
                <span className="text-edge/50 text-xs uppercase tracking-widest font-medium">
                  What You Said
                </span>
              </div>
              <div className="p-4 max-h-48 overflow-y-auto">
                <p className="text-edge/80 text-sm leading-relaxed whitespace-pre-wrap">
                  {results.transcript}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* History link — promoted to button per SIP */}
        <div className="flex items-center justify-center pt-1">
          <Link
            href="/dashboard/orate/history"
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-blue-500/30 text-blue-400 hover:border-blue-400/50 hover:bg-blue-900/20 transition-colors text-sm font-medium"
          >
            View History →
          </Link>
        </div>
      </div>
    </div>
  );
}
