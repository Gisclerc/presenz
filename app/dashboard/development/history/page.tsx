import { Metadata } from "next";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Mic, TrendingUp, TrendingDown, Minus, ChevronDown } from "lucide-react";
import { ScoreSpark } from "@/components/sessions/ScoreSpark";
import ProgressChart from "@/components/sessions/ProgressChart";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Development — Session History",
};

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface DevelopmentSession {
  id: string;
  created_at: string;
  overall_score: number | null;
  duration_seconds: number | null;
  subscores: {
    clarity?: number;
    structure?: number;
    presence?: number;
    pacing?: number;
    filler_rate?: number;
  } | null;
  ai_feedback: {
    wpm?: number;
    pacingVerdict?: string;
    fillerTotal?: number;
    fillerData?: Record<string, number>;
    recommendations?: string[];
    whatWentWell?: string;
    pacingNote?: string;
    structureAnalysis?: string;
  } | null;
  metadata: {
    drill_type?: string;
    topic?: string;
    target_audience?: string;
  } | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTime(s: number | null): string {
  if (!s) return "—";
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function scoreColor(score: number | null): string {
  if (score === null) return "text-edge/50";
  if (score >= 80) return "text-green-400";
  if (score >= 60) return "text-yellow-400";
  return "text-red-400";
}

function scoreBadgeCss(score: number | null): string {
  if (score === null) return "bg-edge/10 text-edge/50";
  if (score >= 80) return "bg-green-400/10 text-green-400";
  if (score >= 60) return "bg-yellow-400/10 text-yellow-400";
  return "bg-red-400/10 text-red-400";
}

function toFiniteScore(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const parsed = typeof val === "number" ? val : parseFloat(String(val));
  return Number.isFinite(parsed) ? parsed : null;
}

function trendIcon(sessions: DevelopmentSession[]) {
  const scored = sessions.filter(
    (s): s is DevelopmentSession & { overall_score: number } =>
      typeof s.overall_score === "number" && Number.isFinite(s.overall_score)
  );
  if (scored.length < 3) return null;
  const recent = scored.slice(0, 3).map((s) => s.overall_score);
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  const older = scored.slice(3, 6).map((s) => s.overall_score);
  if (older.length === 0) return null;
  const oldAvg = older.reduce((a, b) => a + b, 0) / older.length;
  const diff = avg - oldAvg;
  if (!Number.isFinite(diff)) return null;
  if (diff > 3) return { icon: TrendingUp, color: "text-green-400", label: `+${diff.toFixed(0)} improving` };
  if (diff < -3) return { icon: TrendingDown, color: "text-red-400", label: `${diff.toFixed(0)} declining` };
  return { icon: Minus, color: "text-edge/60", label: "Holding steady" };
}

// ─────────────────────────────────────────────────────────────────────────────
// Expandable Session Row (Client Component inline via server component trick)
// ─────────────────────────────────────────────────────────────────────────────

// We'll render all the data server-side and pass it down.
// The expand/collapse behavior is done via a details/summary HTML element.

function SessionRow({ session, index }: { session: DevelopmentSession; index: number }) {
  const score = session.overall_score ?? null;
  const drillType = session.metadata?.drill_type ?? "Practice Session";
  const topic = session.metadata?.topic;
  const wpm = session.ai_feedback?.wpm;
  const fillerCount = session.ai_feedback?.fillerTotal ?? 0;
  const recommendations = session.ai_feedback?.recommendations ?? [];
  const whatWentWell = session.ai_feedback?.whatWentWell;
  const fillerData = session.ai_feedback?.fillerData ?? {};

  return (
    <details className="group rounded-xl bg-chamber/40 border border-edge/10 hover:border-edge/20 transition-all overflow-hidden">
      <summary className="flex items-center gap-4 px-5 py-4 cursor-pointer list-none">
        {/* Session number */}
        <span className="text-edge/40 text-xs font-mono w-5 flex-shrink-0">
          #{index + 1}
        </span>

        {/* Date + drill */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-clean text-sm font-semibold">{drillType}</span>
          </div>
          <div className="flex items-center gap-3 text-edge/60 text-xs">
            <span>{formatDate(session.created_at)}</span>
            {topic && (
              <>
                <span>·</span>
                <span className="truncate max-w-[160px]">{topic}</span>
              </>
            )}
          </div>
        </div>

        {/* Metrics */}
        <div className="flex items-center gap-4 flex-shrink-0">
          {typeof wpm === "number" && wpm > 0 && (
            <div className="text-center hidden sm:block">
              <div className="text-clean text-sm font-bold">{wpm}</div>
              <div className="text-edge/50 text-xs">WPM</div>
            </div>
          )}
          <div className="text-center hidden sm:block">
            <div
              className={`text-sm font-bold ${
                fillerCount === 0
                  ? "text-green-400"
                  : fillerCount < 5
                  ? "text-yellow-400"
                  : "text-red-400"
              }`}
            >
              {fillerCount}
            </div>
            <div className="text-edge/50 text-xs">fillers</div>
          </div>
          <div className="text-center">
            <div className="text-edge/50 text-xs">duration</div>
            <div className="text-clean text-sm font-mono">{formatTime(session.duration_seconds)}</div>
          </div>

          {/* Overall score badge */}
          <span
            className={`px-3 py-1 rounded-full text-sm font-black ${scoreBadgeCss(score)}`}
          >
            {score !== null ? score : "—"}
          </span>

          <ChevronDown
            size={14}
            className="text-edge/50 group-open:rotate-180 transition-transform flex-shrink-0"
          />
        </div>
      </summary>

      {/* Expanded content */}
      <div className="px-5 pb-5 pt-1 border-t border-edge/10 space-y-4">
        {/* Subscores */}
        {session.subscores && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
            {[
              { key: "clarity", label: "Clarity" },
              { key: "structure", label: "Structure" },
              { key: "presence", label: "Presence" },
              { key: "pacing", label: "Pacing" },
              { key: "filler_rate", label: "Filler" },
            ].map(({ key, label }) => {
              const val = session.subscores?.[key as keyof typeof session.subscores];
              return (
                <div
                  key={key}
                  className="p-2 rounded-lg bg-chamber/60 border border-edge/10 text-center"
                >
                  <div className={`text-lg font-black ${scoreColor(val ?? null)}`}>
                    {val ?? "—"}
                  </div>
                  <div className="text-edge/50 text-xs">{label}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* What went well */}
        {whatWentWell && (
          <div className="p-3 rounded-xl bg-green-400/5 border border-green-400/20">
            <p className="text-green-400 text-xs font-semibold mb-1">What went well</p>
            <p className="text-edge text-xs leading-relaxed">{whatWentWell}</p>
          </div>
        )}

        {/* Filler breakdown */}
        {Object.keys(fillerData).length > 0 && (
          <div>
            <p className="text-edge/60 text-xs font-semibold mb-2">Filler words</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(fillerData)
                .sort(([, a], [, b]) => b - a)
                .map(([word, count]) => (
                  <span
                    key={word}
                    className="px-2 py-0.5 rounded-full bg-red-400/10 border border-red-400/20 text-red-300 text-xs"
                  >
                    &ldquo;{word}&rdquo; ×{count}
                  </span>
                ))}
            </div>
          </div>
        )}

        {/* Recommendations */}
        {recommendations.length > 0 && (
          <div>
            <p className="text-edge/60 text-xs font-semibold mb-2">Coaching recommendations</p>
            <ol className="space-y-1.5">
              {recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-edge leading-relaxed">
                  <span className="flex-shrink-0 w-4 h-4 rounded-full bg-edge/10 text-edge/60 flex items-center justify-center text-[10px] font-bold">
                    {i + 1}
                  </span>
                  {rec}
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Full Session Review Link */}
        <div className="pt-2 border-t border-edge/10 flex justify-end">
          <Link
            href={`/dashboard/sessions/${session.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold text-signal hover:text-clean hover:bg-signal/10 transition-colors"
          >
            View Full Session →
          </Link>
        </div>
      </div>
    </details>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

export default async function DevelopmentHistoryPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id;
  if (!userId) redirect("/sign-in");

  // Fetch sessions
  let sessions: DevelopmentSession[] = [];
  let dbError = false;

  try {
    const result = await pool.query(
      `SELECT id, created_at, overall_score, duration_seconds, subscores, ai_feedback, metadata
       FROM presenz_sessions
       WHERE clerk_user_id = $1 AND module = 'development' AND status = 'completed'
       ORDER BY created_at DESC LIMIT 50`,
      [userId]
    );
    sessions = result.rows.map((row) => {
      const parsedScore =
        row.overall_score !== null && row.overall_score !== undefined
          ? parseFloat(String(row.overall_score))
          : null;
      const parsedDuration = toFiniteScore(row.duration_seconds);
      return {
        ...row,
        created_at:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
        overall_score:
          parsedScore !== null && Number.isFinite(parsedScore)
            ? Math.round(parsedScore)
            : null,
        duration_seconds:
          parsedDuration !== null ? Math.round(parsedDuration) : null,
      } as DevelopmentSession;
    });
  } catch (err) {
    console.error("[development/history] Unexpected error:", err);
    dbError = true;
  }

  // ─── Aggregate stats (strictly numeric — zero string concat / NaN) ────────
  const totalSessions = sessions.length;
  const scoredSessions = sessions.filter(
    (s): s is DevelopmentSession & { overall_score: number } =>
      typeof s.overall_score === "number" && Number.isFinite(s.overall_score)
  );
  const avgScore =
    scoredSessions.length > 0
      ? Math.round(
          scoredSessions.reduce((sum, s) => sum + s.overall_score, 0) /
            scoredSessions.length
        )
      : null;
  const totalFillers = sessions.reduce((sum, s) => {
    const val = toFiniteScore(s.ai_feedback?.fillerTotal);
    return sum + (val ?? 0);
  }, 0);
  const avgFillers =
    totalSessions > 0 ? Math.round(totalFillers / totalSessions) : null;
  const wpmValues = sessions
    .map((s) => toFiniteScore(s.ai_feedback?.wpm))
    .filter((v): v is number => v !== null && v > 0);
  const avgWpm =
    wpmValues.length > 0
      ? Math.round(wpmValues.reduce((sum, v) => sum + v, 0) / wpmValues.length)
      : null;

  const trend = trendIcon(sessions);

  // ─── Chart data ───────────────────────────────────────────────────────────
  const chartData = sessions
    .slice()
    .reverse() // oldest first for chart
    .map((s) => ({
      date: new Date(s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      score:
        typeof s.overall_score === "number" && Number.isFinite(s.overall_score)
          ? s.overall_score
          : 0,
      drillType: s.metadata?.drill_type ?? "Session",
    }));

  const sparkScores = sessions
    .slice(0, 10)
    .map((s) =>
      typeof s.overall_score === "number" && Number.isFinite(s.overall_score)
        ? s.overall_score
        : 0
    );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      {/* Back */}
      <Link
        href="/dashboard/development"
        className="inline-flex items-center gap-2 min-h-[44px] py-2 text-edge text-sm hover:text-clean transition-colors mb-6"
      >
        <ArrowLeft size={14} /> Back to Development
      </Link>

      <div className="mb-8">
        <span className="text-edge text-xs font-black uppercase tracking-widest block mb-2">
          Development · History
        </span>
        <h1 className="text-3xl font-black text-clean mb-2">Session History</h1>
        <p className="text-edge text-sm">
          Track your filler rate, pacing, and clarity over time.
        </p>
      </div>

      {/* DB error banner */}
      {dbError && (
        <div className="mb-6 p-4 rounded-xl bg-yellow-400/10 border border-yellow-400/20">
          <p className="text-yellow-400 text-sm">
            Could not load session history — database may still be initializing. Please try again shortly.
          </p>
        </div>
      )}

      {/* Stats summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <div className="p-4 rounded-xl bg-chamber/40 border border-edge/10 text-center">
          <div className="text-clean font-black text-2xl mb-1">{totalSessions}</div>
          <div className="text-edge/60 text-xs">Total Sessions</div>
        </div>
        <div className="p-4 rounded-xl bg-chamber/40 border border-edge/10 text-center">
          <div
            className={`font-black text-2xl mb-1 ${
              avgScore !== null ? scoreColor(avgScore) : "text-edge/50"
            }`}
          >
            {avgScore ?? "—"}
          </div>
          <div className="text-edge/60 text-xs">Avg Score</div>
        </div>
        <div className="p-4 rounded-xl bg-chamber/40 border border-edge/10 text-center">
          <div
            className={`font-black text-2xl mb-1 ${
              avgFillers === null
                ? "text-edge/50"
                : avgFillers === 0
                ? "text-green-400"
                : avgFillers < 5
                ? "text-yellow-400"
                : "text-red-400"
            }`}
          >
            {avgFillers ?? "—"}
          </div>
          <div className="text-edge/60 text-xs">Avg Fillers</div>
        </div>
        <div className="p-4 rounded-xl bg-chamber/40 border border-edge/10 text-center">
          <div className="text-clean font-black text-2xl mb-1">{avgWpm ?? "—"}</div>
          <div className="text-edge/60 text-xs">Avg WPM</div>
        </div>
      </div>

      {/* Progress Chart — Score Over Time */}
      {chartData.length >= 2 && (
        <div className="mb-6">
          <h2 className="text-edge/50 text-xs uppercase tracking-widest font-medium mb-3">Score Over Time</h2>
          <div className="rounded-xl border border-white/8 bg-[#141416] p-5">
            <ProgressChart data={chartData} />
          </div>
        </div>
      )}

      {/* Trend indicator + sparkline */}
      {totalSessions >= 2 && (
        <div className="mb-6 p-4 rounded-xl bg-chamber/30 border border-edge/10 flex flex-col gap-3">
          {trend && totalSessions >= 3 && (
            <div className="flex items-center gap-3">
              <trend.icon size={18} className={trend.color} />
              <span className={`text-sm font-semibold ${trend.color}`}>{trend.label}</span>
              <span className="text-edge/50 text-xs">(based on last 3 sessions vs previous 3)</span>
            </div>
          )}
          <ScoreSpark scores={sparkScores} />
        </div>
      )}

      {/* Session list */}
      {totalSessions === 0 ? (
        /* Empty state */
        <div>
          <div className="p-12 rounded-2xl bg-chamber/40 border border-edge/10 flex flex-col items-center justify-center text-center mb-6">
            <div className="w-16 h-16 rounded-full bg-edge/10 flex items-center justify-center mb-4">
              <TrendingUp size={28} className="text-edge" />
            </div>
            <h2 className="text-clean font-black text-xl mb-2">
              No sessions yet.
            </h2>
            <p className="text-edge text-sm mb-6 max-w-sm">
              Your session history will appear here. Complete your first Development practice to start tracking your progress.
            </p>
            <Link
              href="/dashboard/development/session"
              className="inline-flex items-center justify-center gap-2 bg-edge/80 hover:bg-edge text-obsidian font-bold px-6 py-3 min-h-[44px] rounded-full text-sm transition-all"
            >
              <Mic size={14} /> Start First Session
            </Link>
          </div>

          {/* Preview of what you'll see */}
          <div className="p-5 rounded-xl bg-chamber/30 border border-edge/10">
            <h3 className="text-clean font-bold text-sm mb-3">
              After your first session, you&apos;ll see:
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                "Overall score per session",
                "Words per minute (WPM) trend",
                "Filler word count over time",
                "Clarity, structure, presence scores",
                "Coaching recommendations history",
                "Improvement trend indicator",
              ].map((item) => (
                <div key={item} className="flex items-center gap-2 text-edge text-xs">
                  <span className="text-edge/30">·</span>
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Session list */
        <div className="space-y-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-clean font-bold text-sm">
              {totalSessions} session{totalSessions !== 1 ? "s" : ""}
            </h2>
            <Link
              href="/dashboard/development/session"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-xs font-semibold text-edge hover:text-clean transition-colors"
            >
              <Mic size={12} /> New Session
            </Link>
          </div>

          {sessions.map((session, i) => (
            <SessionRow key={session.id} session={session} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
