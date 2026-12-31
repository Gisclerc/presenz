"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Zap } from "lucide-react";

interface Session {
  id: string;
  module: string;
  topicOrScenario: string | null;
  status: string;
  turnCount: number;
  finalScore: number | null;
  createdAt: string;
}

const moduleColors: Record<string, { bg: string; text: string }> = {
  recruitment: { bg: "bg-signal/10", text: "text-signal" },
  development: { bg: "bg-edge/10", text: "text-edge" },
  learning: { bg: "bg-cleared/10", text: "text-cleared" },
};

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function getModuleLabel(module: string): string {
  const labels: Record<string, string> = {
    recruitment: "Recruitment",
    development: "Development",
    learning: "Learning",
  };
  return labels[module] || module;
}

function getStatusBadgeColor(status: string): string {
  switch (status) {
    case "completed":
      return "bg-cleared/20 text-cleared";
    case "abandoned":
      return "bg-edge/20 text-edge";
    case "active":
      return "bg-signal/20 text-signal";
    default:
      return "bg-edge/10 text-edge/60";
  }
}

export function RecentSessions() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchSessions() {
      try {
        const response = await fetch("/api/sessions");
        if (!response.ok) {
          setError("Failed to load sessions");
          return;
        }
        const data = await response.json();
        setSessions(data.sessions || []);
      } catch (err) {
        console.error("Error fetching sessions:", err);
        setError("Error loading sessions");
      } finally {
        setLoading(false);
      }
    }

    fetchSessions();
  }, []);

  if (loading) {
    return (
      <div className="p-6 rounded-2xl bg-chamber/40 border border-edge/10">
        <h3 className="text-clean font-bold text-sm uppercase tracking-wider mb-4">
          Recent Sessions
        </h3>
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="animate-pulse">
            <div className="w-12 h-12 rounded-full bg-edge/10 mb-3"></div>
            <div className="h-4 w-32 bg-edge/10 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-2xl bg-chamber/40 border border-edge/10">
        <h3 className="text-clean font-bold text-sm uppercase tracking-wider mb-4">
          Recent Sessions
        </h3>
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <p className="text-edge text-sm">{error}</p>
        </div>
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="p-6 rounded-2xl bg-chamber/40 border border-edge/10">
        <h3 className="text-clean font-bold text-sm uppercase tracking-wider mb-4">
          Recent Sessions
        </h3>
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="w-12 h-12 rounded-full bg-signal/10 flex items-center justify-center mb-3">
            <Zap size={20} className="text-signal" />
          </div>
          <p className="text-edge text-sm mb-1">No sessions yet.</p>
          <p className="text-edge/50 text-xs">
            Complete your first session to see your activity here.
          </p>
          <Link
            href="/dashboard/recruitment/interview"
            className="mt-4 text-signal text-xs font-semibold hover:text-depth transition-colors inline-flex items-center gap-1"
          >
            Start with a mock interview <ArrowRight size={12} />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 rounded-2xl bg-chamber/40 border border-edge/10">
      <h3 className="text-clean font-bold text-sm uppercase tracking-wider mb-4">
        Recent Sessions
      </h3>
      <div className="space-y-3">
        {sessions.map((session) => {
          const moduleColor = moduleColors[session.module] || moduleColors.recruitment;
          const moduleName = getModuleLabel(session.module);
          const statusColor = getStatusBadgeColor(session.status);

          return (
            <Link
              key={session.id}
              href={`/dashboard/sessions/${session.id}`}
              className="flex items-center justify-between p-4 rounded-lg bg-obsidian/30 hover:bg-obsidian/50 transition-colors border border-edge/10 hover:border-cleared/20"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 font-bold text-xs ${moduleColor.bg}`}
                >
                  <span className={moduleColor.text}>
                    {moduleName.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-clean text-sm font-semibold truncate">
                    {session.topicOrScenario || moduleName}
                  </p>
                  <p className="text-edge/60 text-xs">
                    {session.turnCount} {session.turnCount === 1 ? "turn" : "turns"} • {formatDate(session.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                {session.finalScore !== null && (
                  <div className="text-right">
                    <p className="text-clean font-bold text-sm">
                      {Math.round(session.finalScore)}
                    </p>
                    <p className="text-edge/60 text-xs">score</p>
                  </div>
                )}
                <span className={`text-xs font-bold uppercase px-2 py-1 rounded ${statusColor}`}>
                  {session.status}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      <Link
        href="/dashboard/sessions"
        className="mt-4 block text-center text-cleared text-xs font-semibold hover:text-signal transition-colors"
      >
        View All Sessions →
      </Link>
    </div>
  );
}
