"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import InterviewResultsLayout, {
  type ConsolidatedInterviewSummary,
} from "@/components/sessions/InterviewResultsLayout";
import type {
  NonverbalAnalysisResult,
  VisualKeyframePayload,
  VisualTelemetrySummary,
} from "@/lib/nonverbal-brain";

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
  level?: string;
  sessionType: string;
  intakeContext?: Record<string, unknown>;
  records: QuestionRecord[];
  sessionId?: string | null;
  playbackSessionId?: string | null;
  consolidatedSummary?: ConsolidatedInterviewSummary | null;
  nonverbalAnalysis?: NonverbalAnalysisResult | null;
  visualPayload?: {
    telemetry: VisualTelemetrySummary | null;
    keyframes: VisualKeyframePayload[];
    hasVisualData: boolean;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────────────────────

export default function InterviewResultsPage() {
  const [results, setResults] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [consolidatedSummary, setConsolidatedSummary] =
    useState<ConsolidatedInterviewSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [nonverbalAnalysis, setNonverbalAnalysis] =
    useState<NonverbalAnalysisResult | null>(null);
  const [nonverbalLoading, setNonverbalLoading] = useState(false);
  const fetchedForSessionRef = useRef<string | null>(null);
  const fetchedVisualForRef = useRef<string | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem("presenz_interview_results");
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as ResultsData;
        setResults(parsed);
        if (parsed.consolidatedSummary) {
          setConsolidatedSummary(parsed.consolidatedSummary);
        }
        if (parsed.nonverbalAnalysis) {
          setNonverbalAnalysis(parsed.nonverbalAnalysis);
        }
      } catch {
        // ignore parse errors
      }
    }
    setLoading(false);
  }, []);

  const fetchConsolidatedSummary = useCallback(async (data: ResultsData) => {
    if (!data.records || data.records.length === 0) return;

    setSummaryLoading(true);
    setSummaryError(null);

    try {
      const response = await fetch("/api/recruitment/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "summary",
          session_id: data.sessionId ?? undefined,
          records: data.records,
          jobTitle: data.jobTitle,
          industry: data.industry,
          level: data.level,
          interviewType: data.sessionType,
          intakeContext: data.intakeContext,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Summary generation failed" }));
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }

      const json = (await response.json()) as {
        summary?: ConsolidatedInterviewSummary;
      };

      if (!json.summary) {
        throw new Error("No summary returned from server");
      }

      setConsolidatedSummary(json.summary);

      // Cache summary in sessionStorage so refreshes don't re-generate
      try {
        const updated: ResultsData = {
          ...data,
          consolidatedSummary: json.summary,
        };
        sessionStorage.setItem("presenz_interview_results", JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }

      // Persist summary into presenz_sessions (non-fatal)
      if (data.sessionId) {
        fetch("/api/recruitment/interview/session", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: data.sessionId,
            consolidatedSummary: json.summary,
          }),
        }).catch(() => {});
      }
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : "Could not generate consolidated summary."
      );
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!results || !results.records || results.records.length === 0) return;
    if (results.consolidatedSummary) return;

    const sessionKey = `${results.sessionId ?? "local"}:${results.records.length}`;
    if (fetchedForSessionRef.current === sessionKey) return;
    fetchedForSessionRef.current = sessionKey;

    fetchConsolidatedSummary(results);
  }, [results, fetchConsolidatedSummary]);

  // Run hybrid visual & nonverbal analysis if camera was opted in
  useEffect(() => {
    if (!results?.visualPayload?.hasVisualData) return;
    if (results.nonverbalAnalysis || nonverbalAnalysis) return;

    const visualKey = `${results.sessionId ?? results.playbackSessionId ?? "local"}:visual`;
    if (fetchedVisualForRef.current === visualKey) return;
    fetchedVisualForRef.current = visualKey;

    const combinedTranscript = results.records
      .map((r, i) => `Q${i + 1}: ${r.questionText}\nA: ${r.userAnswer}`)
      .join("\n\n");

    setNonverbalLoading(true);
    fetch("/api/visual/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        module: "recruitment",
        sessionId: results.sessionId,
        topicOrRole: `${results.jobTitle} (${results.industry})`,
        transcript: combinedTranscript,
        durationSeconds: results.visualPayload.telemetry?.durationSeconds,
        telemetry: results.visualPayload.telemetry,
        keyframes: results.visualPayload.keyframes,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json?.analysis) return;
        const analysis = json.analysis as NonverbalAnalysisResult;
        setNonverbalAnalysis(analysis);

        // Cache compact analysis in sessionStorage and drop raw keyframes
        try {
          const raw = sessionStorage.getItem("presenz_interview_results");
          const current = raw ? (JSON.parse(raw) as ResultsData) : results;
          const updated: ResultsData = {
            ...current,
            nonverbalAnalysis: analysis,
            visualPayload: undefined,
          };
          sessionStorage.setItem("presenz_interview_results", JSON.stringify(updated));
        } catch {}

        // Also sync via session PATCH for belt-and-suspenders DB persistence
        if (results.sessionId) {
          fetch("/api/recruitment/interview/session", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: results.sessionId,
              nonverbalAnalysis: analysis,
            }),
          }).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => setNonverbalLoading(false));
  }, [results, nonverbalAnalysis]);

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
          href="/dashboard/recruitment/interview"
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
    jobTitle: results.jobTitle,
    industry: results.industry,
    overallScore,
    aggregateScores,
    consolidatedSummary,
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

  return (
    <InterviewResultsLayout
      sessionData={layoutData}
      summaryLoading={summaryLoading}
      summaryError={summaryError}
      onRetrySummary={() => fetchConsolidatedSummary(results)}
      nonverbalAnalysis={nonverbalAnalysis}
      nonverbalLoading={nonverbalLoading}
      playbackSessionId={results.playbackSessionId ?? results.sessionId ?? null}
    />
  );
}
