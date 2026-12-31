import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { pool } from "@/lib/db";
import {
  ConsolidatedSummarySection,
  type ConsolidatedInterviewSummary,
} from "@/components/sessions/InterviewResultsLayout";
import SessionVisualReview from "@/components/sessions/SessionVisualReview";
import type { NonverbalAnalysisResult } from "@/lib/nonverbal-brain";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Session Review — Presenz",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

interface SessionDetail {
  id: string;
  module: string;
  topicOrScenario: string | null;
  status: string;
  turnCount: number;
  finalScore: number | null;
  durationSeconds: number | null;
  conversationHistory: ConversationTurn[];
  consolidatedSummary: ConsolidatedInterviewSummary | null;
  createdAt: string;
  completedAt: string | null;
  metadata: Record<string, unknown>;
}

function parseJsonSafe<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function getModuleLabel(module: string): string {
  const labels: Record<string, string> = {
    recruitment: "Recruitment",
    development: "Development",
    learning: "Learning",
  };
  return labels[module] || module;
}

function getCharacterName(metadata: Record<string, unknown> | null): string {
  if (metadata && typeof metadata.characterName === "string" && metadata.characterName.trim()) {
    return metadata.characterName;
  }
  return "AI Interviewer";
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(
  durationSeconds: number | null,
  createdAt: string,
  completedAt: string | null
): string {
  let totalSeconds = durationSeconds;
  if (totalSeconds === null && completedAt) {
    const diffMs =
      new Date(completedAt).getTime() - new Date(createdAt).getTime();
    if (Number.isFinite(diffMs) && diffMs >= 0) {
      totalSeconds = Math.round(diffMs / 1000);
    }
  }
  if (totalSeconds === null || !Number.isFinite(totalSeconds)) {
    return "—";
  }
  if (totalSeconds < 60) {
    return `${Math.max(1, Math.round(totalSeconds))}s`;
  }
  return `${Math.round(totalSeconds / 60)}m`;
}

export default async function SessionReviewPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id;

  if (!userId) {
    redirect("/sign-in");
  }

  if (!UUID_REGEX.test(sessionId)) {
    redirect("/dashboard");
  }

  let sessionData: SessionDetail | null = null;
  let loadError: string | null = null;

  try {
    const result = await pool.query(
      `SELECT
        id,
        module,
        topic_or_scenario,
        status,
        turn_count,
        overall_score,
        duration_seconds,
        conversation_history,
        feedback,
        created_at,
        completed_at,
        metadata
       FROM presenz_sessions
       WHERE id = $1 AND clerk_user_id = $2
       LIMIT 1`,
      [sessionId, userId]
    );

    if (result.rows.length > 0) {
      const row = result.rows[0];
      sessionData = {
        id: row.id,
        module: row.module,
        topicOrScenario: row.topic_or_scenario,
        status: row.status,
        turnCount: Number(row.turn_count ?? 0),
        finalScore:
          row.overall_score !== null && row.overall_score !== undefined
            ? parseFloat(row.overall_score)
            : null,
        durationSeconds:
          row.duration_seconds !== null && row.duration_seconds !== undefined
            ? Number(row.duration_seconds)
            : null,
        conversationHistory: parseJsonSafe<ConversationTurn[]>(
          row.conversation_history,
          []
        ),
        consolidatedSummary: parseJsonSafe<ConsolidatedInterviewSummary | null>(
          row.feedback,
          null
        ),
        createdAt:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
        completedAt: row.completed_at
          ? row.completed_at instanceof Date
            ? row.completed_at.toISOString()
            : String(row.completed_at)
          : null,
        metadata: parseJsonSafe<Record<string, unknown>>(row.metadata, {}),
      };
    }
  } catch (err) {
    console.error("Session review DB query error:", err);
    loadError = "Unable to load this session right now.";
  }

  if (!loadError && !sessionData) {
    redirect("/dashboard");
  }

  if (loadError || !sessionData) {
    return (
      <div className="min-h-screen bg-obsidian p-4 sm:p-6 lg:p-8">
        <div className="max-w-4xl mx-auto">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-edge hover:text-clean transition-colors mb-6 text-sm"
          >
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>
          <div className="p-8 rounded-2xl bg-chamber/60 border border-edge/10 text-center">
            <p className="text-edge">{loadError || "Session not found"}</p>
          </div>
        </div>
      </div>
    );
  }

  const characterName = getCharacterName(sessionData.metadata);
  const moduleLabel = getModuleLabel(sessionData.module);
  const rawNonverbal = sessionData.metadata?.nonverbalAnalysis;
  const nonverbalAnalysis: NonverbalAnalysisResult | null =
    rawNonverbal &&
    typeof rawNonverbal === "object" &&
    typeof (rawNonverbal as { overallScore?: unknown }).overallScore === "number" &&
    (rawNonverbal as { subscores?: unknown }).subscores
      ? (rawNonverbal as NonverbalAnalysisResult)
      : null;
  const turnLabel = sessionData.turnCount === 1 ? "turn" : "turns";
  const statusBadgeColor =
    sessionData.status === "completed"
      ? "bg-cleared/20 text-cleared"
      : sessionData.status === "abandoned"
        ? "bg-edge/20 text-edge"
        : "bg-signal/20 text-signal";

  return (
    <div className="min-h-screen bg-obsidian px-4 sm:px-6 lg:px-8 py-8 sm:py-10 overflow-x-hidden">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-4 mb-6 text-sm">
            <Link
              href="/dashboard/sessions"
              className="inline-flex items-center gap-2 text-edge hover:text-clean transition-colors"
            >
              <ArrowLeft size={16} />
              All Sessions
            </Link>
            <span className="text-edge/30">·</span>
            <Link
              href="/dashboard"
              className="text-edge/70 hover:text-clean transition-colors"
            >
              Dashboard
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="min-w-0">
              <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">
                {moduleLabel} · Session Review
              </span>
              <h1 className="text-2xl sm:text-4xl font-black text-clean mb-2 break-words">
                {sessionData.topicOrScenario || "Session Review"}
              </h1>
              <p className="text-edge text-sm">
                {characterName} • {moduleLabel} • {formatDate(sessionData.createdAt)}
              </p>
            </div>
            <div
              className={`self-start shrink-0 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest ${statusBadgeColor}`}
            >
              {sessionData.status}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="p-4 rounded-xl bg-chamber/60 border border-edge/10">
            <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
              Turns Completed
            </p>
            <p className="text-clean text-2xl font-black">
              {sessionData.turnCount}{" "}
              <span className="text-edge/60 text-sm font-semibold">
                {turnLabel}
              </span>
            </p>
          </div>
          <div className="p-4 rounded-xl bg-chamber/60 border border-edge/10">
            <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
              Final Score
            </p>
            <p className="text-cleared text-2xl font-black">
              {sessionData.finalScore !== null
                ? `${Math.round(sessionData.finalScore)}/100`
                : "—"}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-chamber/60 border border-edge/10">
            <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
              Duration
            </p>
            <p className="text-clean text-2xl font-black">
              {formatDuration(
                sessionData.durationSeconds,
                sessionData.createdAt,
                sessionData.completedAt
              )}
            </p>
          </div>
        </div>

        {/* Consolidated Post-Interview Summary (if saved for Recruitment sessions) */}
        {sessionData.consolidatedSummary &&
          Array.isArray(sessionData.consolidatedSummary.strengths) &&
          Array.isArray(sessionData.consolidatedSummary.improvements) && (
            <div className="mb-8">
              <ConsolidatedSummarySection
                summary={sessionData.consolidatedSummary}
                questionCount={sessionData.turnCount}
              />
            </div>
          )}

        {/* Nonverbal Body-Language Report & Device-Local Replay */}
        <div className="mb-8">
          <SessionVisualReview
            sessionId={sessionData.id}
            nonverbalAnalysis={nonverbalAnalysis}
            playbackTitle="Session Recording Replay"
          />
        </div>

        {/* Conversation Transcript */}
        <div className="p-5 sm:p-6 rounded-xl bg-chamber/60 border border-edge/10">
          <h2 className="text-xl font-black text-clean mb-6">
            Conversation Transcript
          </h2>

          {sessionData.conversationHistory &&
          sessionData.conversationHistory.length > 0 ? (
            <div className="space-y-4">
              {sessionData.conversationHistory.map((turn, index) => (
                <div
                  key={index}
                  className="pb-4 border-b border-edge/10 last:border-b-0"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3">
                    <div className="flex-shrink-0">
                      <span
                        className={`inline-block text-xs font-bold uppercase tracking-widest px-3 py-1 rounded ${
                          turn.role === "user"
                            ? "bg-signal/20 text-signal"
                            : "bg-cleared/20 text-cleared"
                        }`}
                      >
                        {turn.role === "user" ? "You" : characterName}
                      </span>
                    </div>
                    <div className="flex-grow min-w-0">
                      <p className="text-clean text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {turn.content}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-edge text-sm">
              No conversation recorded for this session.
            </p>
          )}
        </div>

        {/* Session Details */}
        <div className="mt-8 p-5 sm:p-6 rounded-xl bg-chamber/60 border border-edge/10">
          <h3 className="text-lg font-black text-clean mb-4">Session Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="min-w-0">
              <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
                Session ID
              </p>
              <p className="text-clean font-mono text-xs break-all">
                {sessionData.id}
              </p>
            </div>
            <div>
              <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
                Module
              </p>
              <p className="text-clean">{moduleLabel}</p>
            </div>
            <div>
              <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
                Started
              </p>
              <p className="text-clean">{formatDate(sessionData.createdAt)}</p>
            </div>
            {sessionData.completedAt && (
              <div>
                <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
                  Completed
                </p>
                <p className="text-clean">
                  {formatDate(sessionData.completedAt)}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
