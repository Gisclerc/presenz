"use client";

// ─────────────────────────────────────────────────────────────────────────────
// InterviewResultsLayout.tsx
// Presenz Recruitment Module — Post-Interview Results & Consolidated Debrief
// Brand Spec: BGE Master Coach (The Sage + The Ruler) | 60-30-10 Obsidian /
//             Chamber / Signal Blue with Cleared (strengths) & Alert (gaps)
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BGE_VOICE_ASSIGNMENTS } from "@/services/resonance/characters";
import {
  speakWithResonanceVoice,
  stopResonancePlayback,
} from "@/lib/resonance-client";
import {
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Star,
  MessageSquare,
  RotateCcw,
  LayoutDashboard,
  TrendingUp,
  Target,
  Sparkles,
  Volume2,
  VolumeX,
  RefreshCw,
} from "lucide-react";
import type { NonverbalAnalysisResult } from "@/lib/nonverbal-brain";
import SessionVisualReview from "./SessionVisualReview";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ConsolidatedSummaryStrength {
  title: string;
  detail: string;
  dimension: string;
}

export interface ConsolidatedSummaryImprovement {
  title: string;
  detail: string;
  dimension: string;
  priority: "high" | "medium";
}

export interface ConsolidatedInterviewSummary {
  headline: string;
  readinessVerdict: string;
  executiveSummary: string;
  strengths: ConsolidatedSummaryStrength[];
  improvements: ConsolidatedSummaryImprovement[];
  nextSessionFocus: string;
}

interface QuestionResult {
  id: string;
  questionText: string;
  userAnswer: string;
  aiFeedback: string;
  scores: {
    starStructure: number;   // 0–10
    clarity: number;         // 0–10
    specificity: number;     // 0–10
    relevance: number;       // 0–10
  };
}

interface InterviewSessionResult {
  sessionId: string;
  sessionType: string;
  jobTitle?: string;
  industry?: string;
  overallScore: number;       // 0–100
  aggregateScores: {
    starStructure: number;
    clarity: number;
    specificity: number;
    relevance: number;
  };
  consolidatedSummary?: ConsolidatedInterviewSummary | null;
  questions: QuestionResult[];
  completedAt?: string;
}

interface InterviewResultsLayoutProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sessionData: any; // InterviewSessionResult
  summaryLoading?: boolean;
  summaryError?: string | null;
  onRetrySummary?: () => void;
  nonverbalAnalysis?: NonverbalAnalysisResult | null;
  nonverbalLoading?: boolean;
  playbackSessionId?: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Score & Readiness colour utilities
// ─────────────────────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score > 7) return "text-cleared";     // green  > 7
  if (score >= 4) return "text-alert";      // amber  4–7
  return "text-flag";                       // red    < 4
}

function scoreBg(score: number): string {
  if (score > 7) return "bg-cleared/10 border-cleared/20";
  if (score >= 4) return "bg-alert/10 border-alert/20";
  return "bg-flag/10 border-flag/20";
}

function overallColor(score: number): string {
  if (score >= 75) return "text-cleared";
  if (score >= 50) return "text-alert";
  return "text-flag";
}

function verdictBadgeClasses(verdict: string): string {
  const normalized = verdict.toLowerCase();
  if (normalized.includes("interview ready") || normalized.includes("ready to win")) {
    return "bg-cleared/15 text-cleared border-cleared/30";
  }
  if (normalized.includes("close")) {
    return "bg-signal/15 text-signal border-signal/35";
  }
  if (normalized.includes("building")) {
    return "bg-alert/15 text-alert border-alert/30";
  }
  return "bg-flag/15 text-flag border-flag/30";
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: Consolidated Post-Interview Summary (BGE Master Coach Spec)
// ─────────────────────────────────────────────────────────────────────────────

export function ConsolidatedSummarySection({
  summary,
  loading = false,
  error = null,
  questionCount = 5,
  onRetry,
}: {
  summary: ConsolidatedInterviewSummary | null | undefined;
  loading?: boolean;
  error?: string | null;
  questionCount?: number;
  onRetry?: () => void;
}) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = () => {
    stopResonancePlayback(currentAudioRef);
    setIsSpeaking(false);
  };

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

  const handleHearDebrief = async () => {
    if (!summary) return;
    if (isSpeaking) {
      stopAudio();
      return;
    }

    const spokenParts = [
      summary.headline,
      summary.executiveSummary,
      summary.strengths.length > 0
        ? `What you did well: ${summary.strengths
            .map((s) => `${s.title}. ${s.detail}`)
            .join(" ")}`
        : "",
      summary.improvements.length > 0
        ? `Areas to improve: ${summary.improvements
            .map((imp) => `${imp.title}. ${imp.detail}`)
            .join(" ")}`
        : "",
      summary.nextSessionFocus
        ? `Next session focus: ${summary.nextSessionFocus}`
        : "",
    ].filter(Boolean);

    const text = spokenParts.join(" ");
    if (!text.trim()) return;

    // BGE Resonance™ Spec: Recruitment Feedback Delivery uses 'narrator' (neutral, objective analysis)
    await speakWithResonanceVoice({
      text,
      voiceId: BGE_VOICE_ASSIGNMENTS.recruitment.feedbackDelivery,
      speed: 1.0,
      audioRef: currentAudioRef,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  // Loading state — matches final card geometry to avoid layout shift
  if (loading && !summary) {
    return (
      <section aria-label="Post-Interview Summary">
        <h2 className="text-edge/50 text-xs font-semibold uppercase tracking-widest mb-4">
          Post-Interview Summary
        </h2>
        <div className="rounded-2xl border border-signal/25 bg-chamber/50 overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-signal via-depth to-signal/30" />
          <div className="p-6 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-signal/15 border border-signal/30 flex items-center justify-center">
                <Sparkles size={15} className="text-signal animate-pulse" />
              </div>
              <div>
                <p className="text-signal text-xs font-black uppercase tracking-widest">
                  Synthesizing Performance Intelligence
                </p>
                <p className="text-edge/60 text-xs mt-0.5">
                  Analyzing patterns across your {questionCount}{" "}
                  {questionCount === 1 ? "response" : "responses"}…
                </p>
              </div>
            </div>

            <div className="space-y-2 animate-pulse">
              <div className="h-5 w-3/4 rounded bg-edge/10" />
              <div className="h-4 w-full rounded bg-edge/10" />
              <div className="h-4 w-5/6 rounded bg-edge/10" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
              <div className="rounded-xl border border-cleared/15 bg-cleared/5 p-5 space-y-3">
                <div className="h-3.5 w-32 rounded bg-cleared/20" />
                <div className="h-12 rounded-lg bg-obsidian/40" />
                <div className="h-12 rounded-lg bg-obsidian/40" />
              </div>
              <div className="rounded-xl border border-alert/15 bg-alert/5 p-5 space-y-3">
                <div className="h-3.5 w-36 rounded bg-alert/20" />
                <div className="h-12 rounded-lg bg-obsidian/40" />
                <div className="h-12 rounded-lg bg-obsidian/40" />
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Error fallback with retry
  if (!summary && error) {
    return (
      <section aria-label="Post-Interview Summary">
        <h2 className="text-edge/50 text-xs font-semibold uppercase tracking-widest mb-4">
          Post-Interview Summary
        </h2>
        <div className="rounded-2xl border border-edge/15 bg-chamber/40 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-clean text-sm font-bold">
              Consolidated debrief unavailable right now
            </p>
            <p className="text-edge/60 text-xs mt-1">{error}</p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-signal/40 bg-signal/10 text-signal hover:bg-signal/20 text-xs font-bold transition-colors shrink-0"
            >
              <RefreshCw size={13} />
              Generate Summary
            </button>
          )}
        </div>
      </section>
    );
  }

  if (!summary) return null;

  return (
    <section aria-label="Post-Interview Summary">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-edge/50 text-xs font-semibold uppercase tracking-widest">
          Post-Interview Summary
        </h2>
        <button
          type="button"
          onClick={handleHearDebrief}
          aria-label={isSpeaking ? "Stop debrief audio" : "Hear consolidated debrief"}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-edge/15 bg-chamber/50 text-edge/70 hover:text-clean hover:border-signal/40 transition-colors text-xs font-semibold"
        >
          {isSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
          {isSpeaking ? "Stop Audio" : "Hear Debrief"}
        </button>
      </div>

      <div className="rounded-2xl border border-signal/25 bg-chamber/50 overflow-hidden shadow-xl">
        {/* Top Signal Accent Bar (BGE 10% Focal Contrast) */}
        <div className="h-1 w-full bg-gradient-to-r from-signal via-depth to-signal/30" />

        <div className="p-5 sm:p-6 space-y-6">
          {/* ── Executive Verdict Header ────────────────────────────────── */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-signal text-[11px] font-black uppercase tracking-widest">
                Actionable Debrief · Performance Intelligence
              </span>
              <span
                className={`inline-flex items-center px-3 py-0.5 rounded-full border font-mono text-[11px] font-bold uppercase tracking-wider ${verdictBadgeClasses(
                  summary.readinessVerdict
                )}`}
              >
                {summary.readinessVerdict}
              </span>
            </div>

            <h3 className="text-clean text-xl sm:text-2xl font-black leading-snug tracking-tight">
              {summary.headline}
            </h3>

            <p className="text-edge/85 text-sm leading-relaxed">
              {summary.executiveSummary}
            </p>
          </div>

          {/* ── Two-Column Consolidated Breakdown: Strengths vs Improvements */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* LEFT: What You Did Well */}
            <div className="rounded-xl border border-cleared/20 bg-cleared/5 p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-cleared/15">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-cleared shrink-0" />
                  <h4 className="text-cleared text-xs font-black uppercase tracking-widest">
                    What You Did Well
                  </h4>
                </div>
                <span className="font-mono text-[11px] font-bold text-cleared/80 tabular-nums">
                  {summary.strengths.length}
                </span>
              </div>

              <ul className="space-y-3.5">
                {summary.strengths.map((item, idx) => (
                  <li
                    key={`${item.title}-${idx}`}
                    className="rounded-xl bg-obsidian/60 border border-cleared/15 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-clean text-sm font-bold leading-snug">
                        {item.title}
                      </span>
                      {item.dimension && (
                        <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-cleared/10 text-cleared border border-cleared/20">
                          {item.dimension}
                        </span>
                      )}
                    </div>
                    <p className="text-edge/80 text-xs sm:text-sm leading-relaxed">
                      {item.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            {/* RIGHT: Areas for Improvement */}
            <div className="rounded-xl border border-alert/20 bg-alert/5 p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-alert/15">
                <div className="flex items-center gap-2">
                  <TrendingUp size={16} className="text-alert shrink-0" />
                  <h4 className="text-alert text-xs font-black uppercase tracking-widest">
                    Areas for Improvement
                  </h4>
                </div>
                <span className="font-mono text-[11px] font-bold text-alert/80 tabular-nums">
                  {summary.improvements.length}
                </span>
              </div>

              <ul className="space-y-3.5">
                {summary.improvements.map((item, idx) => (
                  <li
                    key={`${item.title}-${idx}`}
                    className="rounded-xl bg-obsidian/60 border border-alert/15 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <span className="text-clean text-sm font-bold leading-snug">
                        {item.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.priority === "high" && (
                          <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-flag/15 text-flag border border-flag/30 font-bold">
                            High Priority
                          </span>
                        )}
                        {item.dimension && (
                          <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-alert/10 text-alert border border-alert/20">
                            {item.dimension}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-edge/80 text-xs sm:text-sm leading-relaxed">
                      {item.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* ── Next-Session Focus Callout ──────────────────────────────── */}
          {summary.nextSessionFocus && (
            <div className="rounded-xl border border-signal/25 bg-obsidian/70 p-4 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-signal/15 border border-signal/25 flex items-center justify-center shrink-0 mt-0.5">
                <Target size={15} className="text-signal" />
              </div>
              <div className="space-y-1">
                <span className="block text-signal text-[11px] font-black uppercase tracking-widest">
                  Next-Session Focus
                </span>
                <p className="text-clean/90 text-sm leading-relaxed">
                  {summary.nextSessionFocus}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: Metric Card
// ─────────────────────────────────────────────────────────────────────────────

interface MetricCardProps {
  label: string;
  score: number;
}

function MetricCard({ label, score }: MetricCardProps) {
  return (
    <div
      className={`flex-1 min-w-[140px] rounded-2xl border p-5 flex flex-col gap-2 ${scoreBg(score)}`}
    >
      <span className="text-edge/70 text-xs font-semibold uppercase tracking-wider">
        {label}
      </span>
      <div className="flex items-end gap-1">
        <span className={`text-3xl font-black font-mono tabular-nums ${scoreColor(score)}`}>
          {score}
        </span>
        <span className="text-edge/40 text-sm font-mono mb-1">/10</span>
      </div>
      {/* Score bar */}
      <div className="h-1 w-full rounded-full bg-edge/10 overflow-hidden">
        <div
          className={`h-full rounded-full transition-none ${
            score > 7 ? "bg-cleared" : score >= 4 ? "bg-alert" : "bg-flag"
          }`}
          style={{ width: `${score * 10}%` }}
        />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-component: Question Card
// ─────────────────────────────────────────────────────────────────────────────

interface QuestionCardProps {
  question: QuestionResult;
  index: number;
  isExpanded: boolean;
  onToggle: () => void;
}

function QuestionCard({ question, index, isExpanded, onToggle }: QuestionCardProps) {
  const [showFullAnswer, setShowFullAnswer] = useState(false);
  const avgScore =
    (question.scores.starStructure +
      question.scores.clarity +
      question.scores.specificity +
      question.scores.relevance) /
    4;

  return (
    <div className="rounded-2xl border border-edge/10 bg-chamber/30 overflow-hidden">
      {/* ── Card header (always visible) ─────────────────────────────────── */}
      <div
        className="flex items-start gap-4 p-5 cursor-pointer hover:bg-edge/5 transition-colors"
        onClick={onToggle}
        role="button"
        aria-expanded={isExpanded}
      >
        {/* Question index badge */}
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-signal/10 flex items-center justify-center">
          <span className="text-signal text-xs font-bold font-mono">{index + 1}</span>
        </div>

        {/* Question text */}
        <div className="flex-1 min-w-0">
          <p className="text-clean text-sm font-semibold leading-snug line-clamp-2">
            {question.questionText}
          </p>
          <div className="flex items-center gap-3 mt-2">
            <span className={`text-xs font-semibold font-mono ${scoreColor(Math.round(avgScore))}`}>
              Avg {avgScore.toFixed(1)}/10
            </span>
            <span className="text-edge/30 text-xs">·</span>
            <span className="text-edge/50 text-xs">
              {question.userAnswer.length > 0 ? "Answer recorded" : "No answer"}
            </span>
          </div>
        </div>

        {/* Expand toggle */}
        <div className="flex-shrink-0 text-edge/40">
          {isExpanded ? (
            <ChevronUp size={18} />
          ) : (
            <ChevronDown size={18} />
          )}
        </div>
      </div>

      {/* ── Expanded content ──────────────────────────────────────────────── */}
      {isExpanded && (
        <div className="border-t border-edge/10 px-5 pb-5 pt-4 space-y-5">
          {/* User answer */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <MessageSquare size={14} className="text-signal" />
              <span className="text-signal text-xs font-semibold uppercase tracking-wider">
                Your Answer
              </span>
            </div>
            <div className="rounded-xl bg-obsidian/60 border border-edge/10 p-4">
              <p className={`text-edge/80 text-sm leading-relaxed whitespace-pre-wrap ${showFullAnswer ? "" : "line-clamp-4"}`}>
                {question.userAnswer || "No answer recorded for this question."}
              </p>
              {question.userAnswer.length > 300 && (
                <button
                  type="button"
                  onClick={() => setShowFullAnswer((prev) => !prev)}
                  className="mt-2 text-signal text-xs font-semibold hover:text-depth transition-colors"
                >
                  {showFullAnswer ? "Show less" : "Show full answer"}
                </button>
              )}
            </div>
          </div>

          {/* AI feedback */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Star size={14} className="text-alert" />
              <span className="text-alert text-xs font-semibold uppercase tracking-wider">
                AI Feedback
              </span>
            </div>
            <div className="rounded-xl bg-obsidian/60 border border-edge/10 p-4">
              <p className="text-edge/80 text-sm leading-relaxed">
                {question.aiFeedback || "Feedback is being generated..."}
              </p>
            </div>
          </div>

          {/* Per-question score row */}
          <div>
            <span className="text-edge/50 text-xs font-semibold uppercase tracking-wider block mb-3">
              Score Breakdown
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ["STAR Structure", question.scores.starStructure],
                  ["Clarity", question.scores.clarity],
                  ["Specificity", question.scores.specificity],
                  ["Relevance", question.scores.relevance],
                ] as [string, number][]
              ).map(([label, score]) => (
                <div
                  key={label}
                  className={`rounded-xl border p-3 text-center ${scoreBg(score)}`}
                >
                  <span className="text-edge/60 text-[10px] font-semibold uppercase block mb-1">
                    {label}
                  </span>
                  <span className={`text-xl font-black font-mono tabular-nums ${scoreColor(score)}`}>
                    {score}
                  </span>
                  <span className="text-edge/40 text-[10px] font-mono">/10</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Layout Component
// ─────────────────────────────────────────────────────────────────────────────

export default function InterviewResultsLayout({
  sessionData,
  summaryLoading = false,
  summaryError = null,
  onRetrySummary,
  nonverbalAnalysis = null,
  nonverbalLoading = false,
  playbackSessionId = null,
}: InterviewResultsLayoutProps) {
  // Expand/collapse state for question cards
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());

  const toggleCard = (id: string) => {
    setExpandedCards((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Resolve data with safe fallbacks
  const data: InterviewSessionResult = sessionData ?? {
    sessionId: "preview",
    sessionType: "Behavioral",
    overallScore: 0,
    aggregateScores: { starStructure: 0, clarity: 0, specificity: 0, relevance: 0 },
    consolidatedSummary: null,
    questions: [],
  };

  return (
    <div className="min-h-screen bg-obsidian text-clean">
      {/* ── Top ambient glow ──────────────────────────────────────────────── */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-glow-radial opacity-30" />

      <div className="relative max-w-3xl mx-auto px-4 py-12 space-y-10">

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* SECTION 1 — Header                                                */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <header className="flex flex-col items-center text-center gap-4">
          {/* Checkmark badge */}
          <div className="w-16 h-16 rounded-full bg-cleared/10 border border-cleared/20 flex items-center justify-center">
            <CheckCircle size={32} className="text-cleared" />
          </div>

          {/* Session type label */}
          <div className="text-signal text-xs font-semibold uppercase tracking-widest">
            {data.sessionType} Interview · Complete
          </div>

          {/* Session Complete heading */}
          <h1 className="text-4xl font-black text-clean">Session Complete</h1>

          {data.jobTitle && (
            <p className="text-edge/60 text-sm -mt-2">
              {data.jobTitle}
              {data.industry ? ` · ${data.industry}` : ""}
            </p>
          )}

          {/* Overall score — large, prominent */}
          <div className="mt-2 flex flex-col items-center gap-1">
            <div className="flex items-end gap-2">
              <span
                className={`text-8xl font-black font-mono tabular-nums leading-none ${overallColor(
                  data.overallScore
                )}`}
              >
                {data.overallScore}
              </span>
              <span className="text-edge/40 text-3xl font-bold font-mono mb-3">/100</span>
            </div>
            <span className="text-edge/50 text-sm">Overall Calibrated Score</span>
          </div>
        </header>

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* SECTION 2 — Score Breakdown (4 metric cards)                      */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <section aria-label="Score Breakdown">
          <h2 className="text-edge/50 text-xs font-semibold uppercase tracking-widest mb-4">
            Score Breakdown
          </h2>
          <div className="flex flex-wrap gap-3">
            <MetricCard
              label="STAR Structure"
              score={data.aggregateScores?.starStructure ?? 0}
            />
            <MetricCard
              label="Clarity"
              score={data.aggregateScores?.clarity ?? 0}
            />
            <MetricCard
              label="Specificity"
              score={data.aggregateScores?.specificity ?? 0}
            />
            <MetricCard
              label="Relevance"
              score={data.aggregateScores?.relevance ?? 0}
            />
          </div>
        </section>

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* SECTION 3 — Consolidated Post-Interview Summary (BGE Debrief)     */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <ConsolidatedSummarySection
          summary={data.consolidatedSummary}
          loading={summaryLoading}
          error={summaryError}
          questionCount={data.questions?.length ?? 5}
          onRetry={onRetrySummary}
        />

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* SECTION 3.5 — Visual Presence & Local Interview Replay            */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <SessionVisualReview
          sessionId={playbackSessionId ?? data.sessionId}
          nonverbalAnalysis={nonverbalAnalysis}
          analysisLoading={nonverbalLoading}
          playbackTitle="Interview Recording Replay"
        />

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* SECTION 4 — Question Breakdown                                    */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <section aria-label="Question Breakdown">
          <h2 className="text-edge/50 text-xs font-semibold uppercase tracking-widest mb-4">
            Question Breakdown
          </h2>

          {data.questions?.length > 0 ? (
            <div className="space-y-3">
              {data.questions.map((q: QuestionResult, i: number) => (
                <QuestionCard
                  key={q.id}
                  question={q}
                  index={i}
                  isExpanded={expandedCards.has(q.id)}
                  onToggle={() => toggleCard(q.id)}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-edge/10 bg-chamber/20 p-8 text-center">
              <p className="text-edge/40 text-sm">No question data available.</p>
            </div>
          )}
        </section>

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* SECTION 5 — CTA Row                                               */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <footer className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          {/* Primary: Practice Again */}
          <Link
            href="/dashboard/recruitment/interview"
            className="
              flex items-center gap-2 px-8 py-4 rounded-full
              bg-signal hover:bg-depth text-white font-semibold
              transition-colors duration-200 w-full sm:w-auto justify-center
            "
          >
            <RotateCcw size={16} />
            Practice Again
          </Link>

          {/* Ghost: Back to Dashboard */}
          <Link
            href="/dashboard"
            className="
              flex items-center gap-2 px-8 py-4 rounded-full
              border border-edge/20 text-edge hover:border-edge/50 hover:text-clean
              font-semibold transition-colors duration-200 w-full sm:w-auto justify-center
            "
          >
            <LayoutDashboard size={16} />
            Back to Dashboard
          </Link>
        </footer>

      </div>
    </div>
  );
}
