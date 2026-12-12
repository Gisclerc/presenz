"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import InterviewResultsLayout from "@/components/sessions/InterviewResultsLayout";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  LayoutDashboard,
  Star,
  MessageSquare,
  Target,
  Zap,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface ScoreBreakdown {
  star: number;
  clarity: number;
  specificity: number;
  relevance: number;
}

interface QuestionRecord {
  questionText: string;
  userAnswer: string;
  feedback: string | null;
  scores: ScoreBreakdown | null;
}

interface ResultsData {
  jobTitle: string;
  industry: string;
  sessionType: string;
  records: QuestionRecord[];
  sessionId?: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Score helpers
// ─────────────────────────────────────────────────────────────────────────────

function computeOverallScore(records: QuestionRecord[]): number {
  const scoredRecords = records.filter((r) => r.scores !== null);
  if (!scoredRecords.length) return 0;
  const total = scoredRecords.reduce((acc, r) => {
    const s = r.scores!;
    return acc + (s.star + s.clarity + s.specificity + s.relevance) / 4;
  }, 0);
  return Math.round((total / scoredRecords.length) * 10);
}

function scoreColor(score: number): string {
  if (score >= 80) return "text-cleared";
  if (score >= 60) return "text-signal";
  if (score >= 40) return "text-amber-400";
  return "text-flag";
}

function scoreBg(score: number): string {
  if (score >= 80) return "bg-cleared/10 border-cleared/20";
  if (score >= 60) return "bg-signal/10 border-signal/20";
  if (score >= 40) return "bg-amber-400/10 border-amber-400/20";
  return "bg-flag/10 border-flag/20";
}

function scoreLabel(score: number): string {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Strong";
  if (score >= 55) return "Good";
  if (score >= 40) return "Fair";
  return "Needs Practice";
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

function ScoreBar({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  const pct = Math.round((value / 10) * 100);
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5 text-edge/80 text-xs font-semibold">
          {icon}
          {label}
        </div>
        <span className="text-clean text-xs font-bold font-mono">{value}/10</span>
      </div>
      <div className="h-2 bg-edge/10 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{
            width: `${pct}%`,
            backgroundColor:
              pct >= 70 ? "#22C55E" : pct >= 50 ? "#1A6EFF" : pct >= 35 ? "#F59E0B" : "#EF4444",
          }}
        />
      </div>
    </div>
  );
}

function QuestionAccordion({
  record,
  index,
}: {
  record: QuestionRecord;
  index: number;
}) {
  const [open, setOpen] = useState(false);
  const avgScore = record.scores
    ? Math.round(
        ((record.scores.star +
          record.scores.clarity +
          record.scores.specificity +
          record.scores.relevance) /
          4) *
          10
      )
    : null;

  return (
    <div className="rounded-2xl border border-edge/10 bg-chamber/30 overflow-hidden">
      <button
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-chamber/50 transition-colors"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="text-signal text-xs font-black uppercase tracking-widest shrink-0">
            Q{index + 1}
          </span>
          <span className="text-clean text-sm font-semibold truncate">
            {record.questionText}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0 ml-4">
          {avgScore !== null && (
            <span
              className={`text-sm font-black font-mono ${scoreColor(avgScore)}`}
            >
              {avgScore}
            </span>
          )}
          {open ? (
            <ChevronUp size={14} className="text-edge" />
          ) : (
            <ChevronDown size={14} className="text-edge" />
          )}
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4 border-t border-edge/10 pt-4">
          {/* User answer */}
          <div>
            <p className="text-edge/60 text-xs font-semibold uppercase tracking-wider mb-2">
              Your Answer
            </p>
            <p className="text-clean/80 text-sm leading-relaxed bg-obsidian/40 rounded-xl p-4">
              {record.userAnswer || <span className="text-edge/40 italic">No answer recorded</span>}
            </p>
          </div>

          {/* Feedback */}
          {record.feedback && (
            <div>
              <p className="text-edge/60 text-xs font-semibold uppercase tracking-wider mb-2">
                AI Feedback
              </p>
              <p className="text-clean/80 text-sm leading-relaxed bg-signal/5 border border-signal/10 rounded-xl p-4">
                {record.feedback}
              </p>
            </div>
          )}

          {/* Scores */}
          {record.scores && (
            <div>
              <p className="text-edge/60 text-xs font-semibold uppercase tracking-wider mb-3">
                Score Breakdown
              </p>
              <div className="space-y-3">
                <ScoreBar
                  label="STAR Structure"
                  value={record.scores.star}
                  icon={<Star size={11} />}
                />
                <ScoreBar
                  label="Clarity"
                  value={record.scores.clarity}
                  icon={<MessageSquare size={11} />}
                />
                <ScoreBar
                  label="Specificity"
                  value={record.scores.specificity}
                  icon={<Target size={11} />}
                />
                <ScoreBar
                  label="Relevance"
                  value={record.scores.relevance}
                  icon={<Zap size={11} />}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────────────────────

export default function InterviewResultsPage() {
  const router = useRouter();
  const [results, setResults] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const raw = sessionStorage.getItem("presenz_interview_results");
    if (raw) {
      try {
        setResults(JSON.parse(raw));
      } catch {
        // ignore parse errors
      }
    }
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center">
        <p className="text-edge">Loading results…</p>
      </div>
    );
  }

  if (!results || !results.records || results.records.length === 0) {
    return (
      <div className="min-h-screen bg-obsidian flex flex-col items-center justify-center gap-6 px-4">
        <p className="text-clean font-bold text-xl">No results found</p>
        <p className="text-edge text-sm text-center">
          Complete an interview session to see your results here.
        </p>
        <Link
          href="/dashboard/landit/interview"
          className="px-6 py-3 bg-signal text-white rounded-full font-semibold hover:bg-depth transition-colors"
        >
          Start an Interview
        </Link>
      </div>
    );
  }

  // Map results data shape to InterviewResultsLayout's expected shape
  const scoredRecords = results.records.filter((r) => r.scores !== null);
  const overallScore =
    scoredRecords.length > 0
      ? Math.round(
          scoredRecords.reduce(
            (sum, r) =>
              sum +
              ((r.scores!.star +
                r.scores!.clarity +
                r.scores!.specificity +
                r.scores!.relevance) /
                4) *
                10,
            0
          ) / scoredRecords.length
        )
      : 0;

  const aggregateScores =
    scoredRecords.length > 0
      ? {
          starStructure:
            Math.round(
              (scoredRecords.reduce((s, r) => s + (r.scores?.star ?? 0), 0) /
                scoredRecords.length) *
                10
            ) / 10,
          clarity:
            Math.round(
              (scoredRecords.reduce((s, r) => s + (r.scores?.clarity ?? 0), 0) /
                scoredRecords.length) *
                10
            ) / 10,
          specificity:
            Math.round(
              (scoredRecords.reduce((s, r) => s + (r.scores?.specificity ?? 0), 0) /
                scoredRecords.length) *
                10
            ) / 10,
          relevance:
            Math.round(
              (scoredRecords.reduce((s, r) => s + (r.scores?.relevance ?? 0), 0) /
                scoredRecords.length) *
                10
            ) / 10,
        }
      : { starStructure: 0, clarity: 0, specificity: 0, relevance: 0 };

  const sessionTypeLabel =
    results.sessionType === "behavioral"
      ? "Behavioral"
      : results.sessionType === "technical"
      ? "Technical"
      : "Situational";

  const layoutData = {
    sessionId: results.sessionId ?? "local",
    sessionType: sessionTypeLabel,
    overallScore,
    aggregateScores,
    questions: results.records.map((r, i) => ({
      id: `q-${i}`,
      questionText: r.questionText,
      userAnswer: r.userAnswer,
      aiFeedback: r.feedback ?? "",
      scores: {
        starStructure: r.scores?.star ?? 0,
        clarity: r.scores?.clarity ?? 0,
        specificity: r.scores?.specificity ?? 0,
        relevance: r.scores?.relevance ?? 0,
      },
    })),
  };

  return <InterviewResultsLayout sessionData={layoutData} />;
}
