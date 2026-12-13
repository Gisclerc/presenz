import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  ConsolidatedSummarySection,
  type ConsolidatedInterviewSummary,
} from "@/components/sessions/InterviewResultsLayout";

export const metadata: Metadata = {
  title: "Session Review — Presenz",
};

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
  conversationHistory: ConversationTurn[];
  consolidatedSummary?: ConsolidatedInterviewSummary | null;
  createdAt: string;
  completedAt: string | null;
  metadata: Record<string, any>;
}

// Helper function to get character name from metadata
function getCharacterName(metadata: Record<string, any> | null): string {
  if (metadata && metadata.characterName) {
    return metadata.characterName;
  }
  return "Character";
}

// Helper function to format date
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

  // Fetch session data from the API
  let sessionData: SessionDetail | null = null;
  let error: string | null = null;

  try {
    const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3002";
    const response = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
      headers: {
        Cookie: (await headers()).get("cookie") || "",
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        redirect("/dashboard");
      }
      error = "Failed to load session";
    } else {
      sessionData = await response.json();
    }
  } catch (err) {
    console.error("Session fetch error:", err);
    error = "Error loading session";
  }

  if (error || !sessionData) {
    return (
      <div className="min-h-screen bg-chamber/40 p-4 sm:p-6 lg:p-8">
        <div className="max-w-4xl mx-auto">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-edge hover:text-clean transition-colors mb-6"
          >
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>
          <div className="text-center py-12">
            <p className="text-edge">{error || "Session not found"}</p>
          </div>
        </div>
      </div>
    );
  }

  const characterName = getCharacterName(sessionData.metadata);
  const moduleLabel = sessionData.module.toUpperCase();
  const statusBadgeColor =
    sessionData.status === "completed"
      ? "bg-cleared/20 text-cleared"
      : sessionData.status === "abandoned"
        ? "bg-edge/20 text-edge"
        : "bg-signal/20 text-signal";

  return (
    <div className="min-h-screen bg-chamber/40 p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-edge hover:text-clean transition-colors mb-6"
          >
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>

          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-4xl font-black text-clean mb-2">
                {sessionData.topicOrScenario || "Session Review"}
              </h1>
              <p className="text-edge">
                {characterName} • {moduleLabel} • {formatDate(sessionData.createdAt)}
              </p>
            </div>
            <div className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest ${statusBadgeColor}`}>
              {sessionData.status}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="p-4 rounded-xl bg-chamber/60 border border-cleared/10">
            <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
              Turns Completed
            </p>
            <p className="text-clean text-2xl font-black">
              {sessionData.turnCount}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-chamber/60 border border-cleared/10">
            <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
              Final Score
            </p>
            <p className="text-cleared text-2xl font-black">
              {sessionData.finalScore !== null
                ? Math.round(sessionData.finalScore)
                : "—"}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-chamber/60 border border-cleared/10">
            <p className="text-edge text-xs uppercase tracking-widest font-semibold mb-1">
              Duration
            </p>
            <p className="text-clean text-2xl font-black">
              {sessionData.completedAt
                ? Math.round(
                    (new Date(sessionData.completedAt).getTime() -
                      new Date(sessionData.createdAt).getTime()) /
                      60000
                  )
                : "—"}
              m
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

        {/* Conversation Transcript */}
        <div className="p-6 rounded-xl bg-chamber/60 border border-cleared/10">
          <h2 className="text-xl font-black text-clean mb-6">
            Conversation Transcript
          </h2>

          {sessionData.conversationHistory && sessionData.conversationHistory.length > 0 ? (
            <div className="space-y-4">
              {sessionData.conversationHistory.map((turn, index) => (
                <div key={index} className="pb-4 border-b border-cleared/10 last:border-b-0">
                  <div className="flex items-start gap-3">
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
                    <div className="flex-grow">
                      <p className="text-clean text-sm leading-relaxed">
                        {turn.content}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-edge">No conversation recorded for this session.</p>
          )}
        </div>

        {/* Session Details */}
        <div className="mt-8 p-6 rounded-xl bg-chamber/60 border border-cleared/10">
          <h3 className="text-lg font-black text-clean mb-4">Session Details</h3>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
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
