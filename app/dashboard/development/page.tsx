import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Mic, BarChart2, BookOpen, Target, Flame } from "lucide-react";
import ModuleProfileBar from "@/components/intake/ModuleProfileBar";
import { EvaluationPreviewCard } from "@/components/evaluation/EvaluationPreviewCard";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Development — Verbal Confidence",
};

const tools = [
  {
    id: "session",
    name: "Practice Session",
    description:
      "Speak freely. We detect filler words, analyze your pacing (WPM), score your clarity, and deliver specific feedback.",
    icon: Mic,
    href: "/dashboard/development/session",
    cta: "Start Practice",
    color: "#C8C8C8",
    badge: "Core",
  },
  {
    id: "history",
    name: "Session History",
    description:
      "Track your progress over time. See your filler rate drop, pacing improve, and clarity score climb.",
    icon: BarChart2,
    href: "/dashboard/development/history",
    cta: "View History",
    color: "#C8C8C8",
    badge: null,
  },
  {
    id: "library",
    name: "Exercise Library",
    description:
      "Targeted drills for specific issues — filler word elimination, pacing control, pause mastery, vocal variety.",
    icon: BookOpen,
    href: "#",
    cta: "Coming Soon",
    color: "#C8C8C8",
    badge: "Soon",
    disabled: true,
  },
];

interface DevelopmentStat {
  totalSessions: number;
  avgScore: number | null;
  streakDays: number;
}

async function getUserStats(userId: string): Promise<DevelopmentStat> {
  try {
    const result = await pool.query(
      `SELECT total_sessions, avg_overall_score, current_streak_days
       FROM public_speaking_progress WHERE user_id = $1 LIMIT 1`,
      [userId]
    );
    const data = result.rows[0];
    const parsedAvg =
      data?.avg_overall_score !== null && data?.avg_overall_score !== undefined
        ? parseFloat(String(data.avg_overall_score))
        : null;
    return {
      totalSessions: data?.total_sessions ?? 0,
      avgScore:
        parsedAvg !== null && Number.isFinite(parsedAvg)
          ? Math.round(parsedAvg)
          : null,
      streakDays: data?.current_streak_days ?? 0,
    };
  } catch {
    return { totalSessions: 0, avgScore: null, streakDays: 0 };
  }
}

export default async function DevelopmentPage() {
  // Fetch real user stats if authenticated
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id;
  const stats: DevelopmentStat = userId
    ? await getUserStats(userId)
    : { totalSessions: 0, avgScore: null, streakDays: 0 };

  // No redirect — guests can browse the tools
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="mb-10">
        <span className="text-edge text-xs font-black uppercase tracking-widest block mb-2">
          Development · Verbal Confidence
        </span>
        <h1 className="text-3xl font-black text-clean mb-3">
          Own the room before you enter it.
        </h1>
        <p className="text-edge text-sm max-w-lg">
          Your voice is your most underrated professional tool. Development trains it —
          systematically, specifically, and without fluff.
        </p>
      </div>

      {/* BUG-003: Real user stats strip */}
      {userId && (
        <div className="grid grid-cols-3 gap-3 mb-6 p-4 rounded-2xl bg-chamber/40 border border-edge/10">
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1.5 text-edge/50 mb-1">
              <Mic size={13} />
              <span className="text-xs uppercase tracking-widest font-medium">Sessions</span>
            </div>
            <span className="text-2xl font-black text-clean tabular-nums">
              {stats.totalSessions}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1.5 text-edge/50 mb-1">
              <Target size={13} />
              <span className="text-xs uppercase tracking-widest font-medium">Avg Score</span>
            </div>
            <span className="text-2xl font-black text-clean tabular-nums">
              {stats.avgScore !== null ? stats.avgScore : '—'}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1.5 text-edge/50 mb-1">
              <Flame size={13} />
              <span className="text-xs uppercase tracking-widest font-medium">Streak</span>
            </div>
            <span className="text-2xl font-black text-clean tabular-nums">
              {stats.streakDays}d
            </span>
          </div>
        </div>
      )}

      {/* Pre-Session Evaluation Transparency Preview */}
      <EvaluationPreviewCard module="development" className="mb-6" />

      {/* Active Speaking Profile Bar + Cross-Module Synced Intake Modal */}
      <ModuleProfileBar module="development" />

      {/* What Development measures */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        {[
          { metric: "Filler Rate", desc: "Ums, uhs, likes per minute", icon: "🚫" },
          { metric: "Pacing (WPM)", desc: "130-160 WPM is the target", icon: "⚡" },
          { metric: "Clarity Score", desc: "AI-rated sentence clarity", icon: "💎" },
          { metric: "Structure Score", desc: "Opening, body, and close quality", icon: "📐" },
        ].map((item) => (
          <div
            key={item.metric}
            className="p-3 rounded-xl bg-chamber/40 border border-edge/10"
          >
            <span className="text-lg block mb-1">{item.icon}</span>
            <div className="text-clean font-bold text-xs mb-0.5">
              {item.metric}
            </div>
            <div className="text-edge/60 text-xs">{item.desc}</div>
          </div>
        ))}
      </div>

      {/* Tools */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <div
              key={tool.id}
              className={`p-6 rounded-2xl bg-chamber/60 border border-edge/10 transition-all duration-300 ${
                tool.disabled ? "opacity-60" : "hover:border-edge/30"
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-edge/10 flex items-center justify-center">
                  <Icon size={20} className="text-edge" />
                </div>
                {tool.badge && (
                  <span className="text-xs font-bold px-2 py-1 rounded-full bg-edge/10 text-edge">
                    {tool.badge}
                  </span>
                )}
              </div>

              <h3 className="text-clean font-black text-lg mb-2">{tool.name}</h3>
              <p className="text-edge text-sm leading-relaxed mb-5">
                {tool.description}
              </p>

              {tool.disabled ? (
                <span className="text-edge/40 text-sm font-semibold">
                  {tool.cta}
                </span>
              ) : (
                <Link
                  href={tool.href}
                  className="inline-flex items-center gap-2 py-2 min-h-[44px] text-sm font-bold text-edge hover:text-clean transition-colors"
                >
                  {tool.cta} <ArrowRight size={14} />
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {/* The truth box */}
      <div className="mt-8 p-6 rounded-2xl bg-edge/5 border border-edge/10">
        <h3 className="text-clean font-bold text-sm mb-2">
          Why verbal coaching matters
        </h3>
        <p className="text-edge text-sm leading-relaxed">
          Studies show that speakers who average more than 8 filler words per
          minute are perceived as significantly less credible. Pacing above 180
          WPM in interviews correlates with lower offer rates. Development makes these
          patterns visible — and then trains them out of you.
        </p>
      </div>
    </div>
  );
}
