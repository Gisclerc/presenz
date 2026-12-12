// ─────────────────────────────────────────────────────────────────────────────
// InterviewResultsLayout.tsx
// Sable — Sprint 2 Spatial Build | 2026-08-01
// Pure layout: structural zones only. No interaction logic, no animations.
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Star,
  MessageSquare,
  RotateCcw,
  LayoutDashboard,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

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
  overallScore: number;       // 0–100
  aggregateScores: {
    starStructure: number;
    clarity: number;
    specificity: number;
    relevance: number;
  };
  questions: QuestionResult[];
  completedAt?: string;
}

interface InterviewResultsLayoutProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sessionData: any; // InterviewSessionResult — typed loosely until API is stable
}

// ─────────────────────────────────────────────────────────────────────────────
// Score colour utility
// ─────────────────────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score > 7) return "text-cleared";     // green  ≥ cleared
  if (score >= 4) return "text-alert";       // amber  ≥ alert
  return "text-flag";                        // red    < 4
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
        <span className={`text-3xl font-black tabular-nums ${scoreColor(score)}`}>
          {score}
        </span>
        <span className="text-edge/40 text-sm mb-1">/10</span>
      </div>
      {/* GROVE: score reveal animation */}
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
// Sub-component: Question Card (collapsed shell — Echo wires expand/collapse)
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
          <span className="text-signal text-xs font-bold">{index + 1}</span>
        </div>

        {/* Question text */}
        <div className="flex-1 min-w-0">
          <p className="text-clean text-sm font-semibold leading-snug line-clamp-2">
            {question.questionText}
          </p>
          <div className="flex items-center gap-3 mt-2">
            <span className={`text-xs font-semibold ${scoreColor(Math.round(avgScore))}`}>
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
                  <span className={`text-xl font-black tabular-nums ${scoreColor(score)}`}>
                    {score}
                  </span>
                  <span className="text-edge/40 text-[10px]">/10</span>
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

          {/* Overall score — large, prominent */}
          <div className="mt-2 flex flex-col items-center gap-1">
            {/* GROVE: score reveal animation */}
            <div className="flex items-end gap-2">
              <span
                className={`text-8xl font-black tabular-nums leading-none ${overallColor(
                  data.overallScore
                )}`}
              >
                {data.overallScore}
              </span>
              <span className="text-edge/40 text-3xl font-bold mb-3">/100</span>
            </div>
            <span className="text-edge/50 text-sm">Overall Score</span>
          </div>

          {/* GROVE: confetti/celebration on high score */}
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
        {/* SECTION 3 — Question Breakdown                                    */}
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
        {/* SECTION 4 — CTA Row                                               */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <footer className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          {/* Primary: Practice Again */}
          <Link
            href="/dashboard/landit/interview"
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
