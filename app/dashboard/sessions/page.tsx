import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Clock, Zap } from "lucide-react";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "All Sessions — Presenz",
};

type ModuleKey = "recruitment" | "development" | "learning";

const MODULE_PARAM_TO_DB: Record<string, ModuleKey> = {
  recruitment: "recruitment",
  development: "development",
  learning: "learning",
};

const FILTER_TABS: { key: ModuleKey | "all"; label: string; href: string }[] = [
  { key: "all", label: "All", href: "/dashboard/sessions" },
  { key: "recruitment", label: "Recruitment", href: "/dashboard/sessions?module=recruitment" },
  { key: "development", label: "Development", href: "/dashboard/sessions?module=development" },
  { key: "learning", label: "Learning", href: "/dashboard/sessions?module=learning" },
];

const MODULE_STYLES: Record<
  string,
  { label: string; bg: string; text: string; border: string }
> = {
  recruitment: {
    label: "Recruitment",
    bg: "bg-signal/10",
    text: "text-signal",
    border: "border-signal/20",
  },
  development: {
    label: "Development",
    bg: "bg-edge/10",
    text: "text-edge",
    border: "border-edge/20",
  },
  learning: {
    label: "Learning",
    bg: "bg-cleared/10",
    text: "text-cleared",
    border: "border-cleared/20",
  },
};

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

function formatSessionDate(dateValue: Date | string): string {
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getEmptyStateCta(filter: ModuleKey | null): { label: string; href: string } {
  if (filter === "development") {
    return { label: "Start a Development Practice", href: "/dashboard/development/session" };
  }
  if (filter === "learning") {
    return { label: "Start a Learning Simulation", href: "/dashboard/learning" };
  }
  return { label: "Start a Mock Interview", href: "/dashboard/recruitment/interview" };
}

interface SessionRow {
  id: string;
  module: string;
  topicOrScenario: string | null;
  status: string;
  turnCount: number;
  finalScore: number | null;
  createdAt: Date | string;
}

export default async function AllSessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id;

  if (!userId) {
    redirect("/sign-in");
  }

  const resolvedSearchParams = await searchParams;
  const rawModule = resolvedSearchParams?.module?.trim().toLowerCase();
  const activeFilter: ModuleKey | null =
    rawModule && rawModule in MODULE_PARAM_TO_DB
      ? MODULE_PARAM_TO_DB[rawModule]
      : null;

  let sessions: SessionRow[] = [];
  let loadError: string | null = null;

  try {
    const query = activeFilter
      ? `SELECT id, module, topic_or_scenario, status, turn_count, overall_score, created_at
         FROM presenz_sessions
         WHERE clerk_user_id = $1 AND module = $2
         ORDER BY created_at DESC
         LIMIT 100`
      : `SELECT id, module, topic_or_scenario, status, turn_count, overall_score, created_at
         FROM presenz_sessions
         WHERE clerk_user_id = $1
         ORDER BY created_at DESC
         LIMIT 100`;

    const params = activeFilter ? [userId, activeFilter] : [userId];
    const result = await pool.query(query, params);

    sessions = result.rows.map((row) => ({
      id: row.id,
      module: row.module,
      topicOrScenario: row.topic_or_scenario,
      status: row.status,
      turnCount: Number(row.turn_count ?? 0),
      finalScore:
        row.overall_score !== null && row.overall_score !== undefined
          ? parseFloat(row.overall_score)
          : null,
      createdAt: row.created_at,
    }));
  } catch (err) {
    console.error("All sessions DB query error:", err);
    loadError = "Unable to load your session history right now.";
  }

  const emptyCta = getEmptyStateCta(activeFilter);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 overflow-x-hidden">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 text-edge text-sm hover:text-clean transition-colors mb-6"
      >
        <ArrowLeft size={14} /> Back to Dashboard
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <span className="text-signal text-xs font-black uppercase tracking-widest block mb-2">
            Performance Archive
          </span>
          <h1 className="text-3xl font-black text-clean mb-1">All Sessions</h1>
          <p className="text-edge text-sm">
            Review past sessions, transcripts, and scores across every Presenz module.
          </p>
        </div>
        <div className="text-xs font-semibold text-edge/70">
          {sessions.length} {sessions.length === 1 ? "session" : "sessions"}
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        className="flex flex-wrap items-center gap-2 mb-6"
        role="navigation"
        aria-label="Filter sessions by module"
      >
        {FILTER_TABS.map((tab) => {
          const isActive =
            (tab.key === "all" && activeFilter === null) ||
            tab.key === activeFilter;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              className={`inline-flex items-center min-h-[40px] px-4 py-2 rounded-full text-xs font-bold transition-all border ${
                isActive
                  ? "bg-signal text-white border-signal"
                  : "bg-chamber/50 text-edge border-edge/15 hover:text-clean hover:border-edge/35"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Error State */}
      {loadError && (
        <div className="p-6 rounded-2xl bg-flag/10 border border-flag/20 text-center">
          <p className="text-clean text-sm font-semibold">{loadError}</p>
        </div>
      )}

      {/* Empty State */}
      {!loadError && sessions.length === 0 && (
        <div className="p-10 rounded-2xl bg-chamber/50 border border-edge/10 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-full bg-signal/10 flex items-center justify-center mb-4">
            <Zap size={20} className="text-signal" />
          </div>
          <h2 className="text-clean font-bold text-base mb-1">
            No sessions found
          </h2>
          <p className="text-edge/70 text-sm max-w-sm mb-5">
            {activeFilter
              ? `You haven't recorded any ${MODULE_STYLES[activeFilter]?.label ?? activeFilter} sessions yet.`
              : "Complete your first practice session to start building your readiness history."}
          </p>
          <Link
            href={emptyCta.href}
            className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-5 py-2.5 rounded-full text-xs transition-all"
          >
            {emptyCta.label} <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {/* Sessions List */}
      {!loadError && sessions.length > 0 && (
        <div className="space-y-3">
          {sessions.map((item) => {
            const modStyle = MODULE_STYLES[item.module] ?? MODULE_STYLES.recruitment;
            const statusColor = getStatusBadgeColor(item.status);
            const turnText = `${item.turnCount} ${item.turnCount === 1 ? "turn" : "turns"}`;

            return (
              <Link
                key={item.id}
                href={`/dashboard/sessions/${item.id}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl bg-chamber/50 hover:bg-chamber/80 border border-edge/10 hover:border-signal/30 transition-all"
              >
                <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 font-black text-xs border ${modStyle.bg} ${modStyle.border}`}
                  >
                    <span className={modStyle.text}>
                      {modStyle.label.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span
                        className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded ${modStyle.bg} ${modStyle.text}`}
                      >
                        {modStyle.label}
                      </span>
                      <span className="text-edge/60 text-xs inline-flex items-center gap-1">
                        <Clock size={11} />
                        {formatSessionDate(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-clean text-sm sm:text-base font-bold truncate">
                      {item.topicOrScenario || `${modStyle.label} Session`}
                    </p>
                    <p className="text-edge/60 text-xs mt-0.5">{turnText}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 flex-shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-edge/10">
                  {item.finalScore !== null ? (
                    <div className="text-left sm:text-right">
                      <p className="text-cleared font-black text-base font-mono tabular-nums leading-none">
                        {Math.round(item.finalScore)}
                        <span className="text-edge/40 text-xs font-normal">/100</span>
                      </p>
                      <p className="text-edge/50 text-[10px] uppercase tracking-wider mt-0.5">
                        Score
                      </p>
                    </div>
                  ) : (
                    <span className="text-edge/40 text-xs font-mono">Unscored</span>
                  )}

                  <span
                    className={`text-xs font-bold uppercase px-2.5 py-1 rounded-full ${statusColor}`}
                  >
                    {item.status}
                  </span>

                  <ArrowRight size={14} className="text-edge/50 hidden sm:block" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
