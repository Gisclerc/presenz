/**
 * Presenz — Dashboard Page
 * Migration 2026-08-09: Replaced Clerk auth()/currentUser() + Supabase with Better-Auth + Drizzle
 */
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { db, pool, presenzUserProfiles } from "@/lib/db";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import {
  IconSessionsCompleted,
  IconScoreTrend,
  IconActiveStreak,
  IconLandIt,
  IconOrate,
  IconC3ST,
} from "@/components/icons/PresenzIcons";
import { RecentSessions } from "@/components/dashboard/RecentSessions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard — Your Readiness Hub",
};

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type AccountType = "individual" | "enterprise_employee" | "enterprise_admin";

interface UserProfile {
  id: string;
  clerkUserId: string;
  fullName: string | null;
  email: string | null;
  accountType: AccountType;
  orgId: string | null;
  planTier: string;
  role?: string | null;
  primaryGoal?: string | null;
  onboardingComplete: boolean;
  readinessScore: string;
  landitScore: string;
  orateScore: string;
  c3stScore: string;
  activeModules: string[] | null;
  createdAt: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// Data Fetching
// ─────────────────────────────────────────────────────────────────────────────

async function getOrCreateUserProfile(
  userId: string,
  email: string | null,
  name: string | null,
  image: string | null
): Promise<UserProfile | null> {
  try {
    const rows = await db
      .select()
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1);

    if (rows.length > 0) {
      return rows[0] as unknown as UserProfile;
    }

    // Auto-create profile (fallback if Better-Auth hook didn't fire)
    console.log(`[dashboard] Auto-creating profile for user ${userId}`);
    const [newProfile] = await db
      .insert(presenzUserProfiles)
      .values({
        clerkUserId: userId,
        email,
        fullName: name,
        avatarUrl: image,
        accountType: "individual",
        onboardingComplete: false,
        planTier: "free",
        readinessScore: "0",
        landitScore: "0",
        orateScore: "0",
        c3stScore: "0",
        activeModules: ["landit", "orate", "c3st"],
      })
      .onConflictDoNothing({ target: presenzUserProfiles.clerkUserId })
      .returning();

    return (newProfile as unknown as UserProfile) || null;
  } catch (err) {
    console.error("[dashboard] Profile fetch/create error:", err);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard Config
// ─────────────────────────────────────────────────────────────────────────────

const modules = [
  {
    id: "landit",
    name: "Recruitment",
    tagline: "CAREER READINESS",
    description: "Resume analysis, AI cover letters, mock interviews, salary negotiation.",
    color: "#1A6EFF",
    href: "/dashboard/landit",
    available: true,
    ModuleIcon: IconLandIt,
    iconSrc: "/images/icons/icon-interview-prep.jpg",
    ctas: [
      { label: "Resume Analysis", href: "/dashboard/landit/resume" },
      { label: "Cover Letter", href: "/dashboard/landit/cover" },
      { label: "Mock Interview", href: "/dashboard/landit/interview" },
      { label: "Salary Research", href: "/dashboard/landit/salary" },
    ],
    stat: "4 tools",
  },
  {
    id: "orate",
    name: "Development",
    tagline: "VERBAL CONFIDENCE",
    description: "Filler word detection, pacing analysis, presence coaching, speaking drills.",
    color: "#C8C8C8",
    href: "/dashboard/orate",
    available: true,
    ModuleIcon: IconOrate,
    iconSrc: "/images/icons/icon-public-speaking.jpg",
    ctas: [
      { label: "Practice Session", href: "/dashboard/orate/session" },
      { label: "Session History", href: "/dashboard/orate/history" },
    ],
    stat: "2 modes",
  },
  {
    id: "c3st",
    name: "Learning",
    tagline: "PERFORMANCE SIMULATION",
    description: "High-pressure scenario simulations, decision audits, composure scoring.",
    color: "#22C55E",
    href: "/dashboard/learning",
    available: true,
    proGate: false,
    ModuleIcon: IconC3ST,
    iconSrc: "/images/icons/icon-scenario-training.jpg",
    ctas: [{ label: "Start Simulation", href: "/dashboard/learning" }],
    stat: "5 scenarios",
  },
];

interface DashboardQuickStatsData {
  sessionsCompleted: number;
  scoreTrend: string;
  activeStreak: string;
}

async function getDashboardQuickStats(
  userId: string
): Promise<DashboardQuickStatsData> {
  try {
    const [countRes, trendRes, daysRes] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS completed_count
         FROM presenz_sessions
         WHERE clerk_user_id = $1 AND status = 'completed'`,
        [userId]
      ),
      pool.query(
        `SELECT overall_score::float AS score
         FROM presenz_sessions
         WHERE clerk_user_id = $1
           AND status = 'completed'
           AND overall_score IS NOT NULL
         ORDER BY COALESCE(completed_at, created_at) DESC
         LIMIT 2`,
        [userId]
      ),
      pool.query(
        `SELECT DISTINCT TO_CHAR(COALESCE(completed_at, created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS active_day
         FROM presenz_sessions
         WHERE clerk_user_id = $1
         ORDER BY active_day DESC
         LIMIT 365`,
        [userId]
      ),
    ]);

    const sessionsCompleted = Number(countRes.rows[0]?.completed_count ?? 0);

    let scoreTrend = "—";
    if (trendRes.rows.length >= 2) {
      const latest = Number(trendRes.rows[0].score);
      const previous = Number(trendRes.rows[1].score);
      const diff = Math.round(latest - previous);
      scoreTrend = diff > 0 ? `+${diff} pts` : diff < 0 ? `${diff} pts` : "0 pts";
    } else if (trendRes.rows.length === 1) {
      scoreTrend = "Baseline";
    }

    const activeDaySet = new Set(
      daysRes.rows.map((r: { active_day: string }) => r.active_day)
    );
    const now = new Date();
    const toUtcKey = (d: Date) => d.toISOString().slice(0, 10);
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const yesterdayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1)
    );

    let streakDays = 0;
    let cursor: Date | null = null;
    if (activeDaySet.has(toUtcKey(todayUtc))) {
      cursor = todayUtc;
    } else if (activeDaySet.has(toUtcKey(yesterdayUtc))) {
      cursor = yesterdayUtc;
    }

    while (cursor && activeDaySet.has(toUtcKey(cursor))) {
      streakDays += 1;
      cursor = new Date(
        Date.UTC(
          cursor.getUTCFullYear(),
          cursor.getUTCMonth(),
          cursor.getUTCDate() - 1
        )
      );
    }

    const activeStreak = `${streakDays} ${streakDays === 1 ? "day" : "days"}`;
    return { sessionsCompleted, scoreTrend, activeStreak };
  } catch (err) {
    console.error("[dashboard] Quick stats query error:", err);
    return { sessionsCompleted: 0, scoreTrend: "—", activeStreak: "0 days" };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Page Component
// ─────────────────────────────────────────────────────────────────────────────

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return <GuestDashboard />;
  }

  const user = session.user;
  const firstName = user.name?.trim().split(/\s+/)[0] || "there";
  const email = user.email || null;
  const name = user.name || null;
  const image = (user as { image?: string }).image || null;

  const [profile, quickStatsData] = await Promise.all([
    getOrCreateUserProfile(user.id, email, name, image),
    getDashboardQuickStats(user.id),
  ]);

  if (profile === null) {
    return (
      <DashboardContent
        firstName={firstName}
        profile={null}
        quickStatsData={quickStatsData}
      />
    );
  }

  if (!profile.onboardingComplete) {
    redirect("/dashboard/onboarding");
  }

  if (profile.accountType === "enterprise_admin") {
    redirect("/dashboard/admin");
  }

  return (
    <DashboardContent
      firstName={firstName}
      profile={profile}
      quickStatsData={quickStatsData}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard UI
// ─────────────────────────────────────────────────────────────────────────────

function DashboardContent({
  firstName,
  profile,
  quickStatsData,
}: {
  firstName: string;
  profile: UserProfile | null;
  quickStatsData: DashboardQuickStatsData;
}) {
  const readinessScore = parseFloat(profile?.readinessScore ?? "0");
  const quickStats = [
    {
      label: "Sessions Completed",
      value: String(quickStatsData.sessionsCompleted),
      icon: IconSessionsCompleted,
      color: "#1A6EFF",
    },
    {
      label: "Score Trend",
      value: quickStatsData.scoreTrend,
      icon: IconScoreTrend,
      color: "#22C55E",
    },
    {
      label: "Active Streak",
      value: quickStatsData.activeStreak,
      icon: IconActiveStreak,
      color: "#F59E0B",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-10">
        <h1 className="text-3xl font-black text-clean mb-2">
          Welcome back, {firstName}.
        </h1>
        <p className="text-edge text-sm">
          Your readiness score updates after every session. Keep training.
        </p>
      </div>

      {/* Academic Entrance Interview Quick-Start (shown for Students / Academic goal) */}
      {(profile?.primaryGoal === "academic_entrance" || profile?.role === "student") && (
        <div className="mb-8 p-6 rounded-2xl bg-cleared/10 border border-cleared/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="text-cleared text-xs font-black uppercase tracking-widest block mb-1">
              Student Path · Academic Entrance Interview
            </span>
            <h2 className="text-clean font-black text-lg mb-1">
              Ready to practice your admissions interview?
            </h2>
            <p className="text-edge text-xs max-w-xl">
              Run a realistic alumni admissions simulation or practice structured academic interview questions with instant AI scoring.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 flex-shrink-0">
            <Link
              href="/dashboard/learning/session/college-interview"
              className="inline-flex items-center gap-2 bg-cleared hover:bg-cleared/90 text-obsidian font-bold px-4 py-2.5 rounded-full text-xs transition-all"
            >
              Admissions Simulation <ArrowRight size={13} />
            </Link>
            <Link
              href="/dashboard/landit/interview?preset=academic"
              className="inline-flex items-center gap-2 border border-cleared/40 text-clean hover:bg-cleared/10 font-semibold px-4 py-2.5 rounded-full text-xs transition-all"
            >
              Academic Mock Interview <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      )}

      {/* Readiness Score Widget */}
      <div className="mb-8 p-8 rounded-2xl bg-chamber/60 border border-signal/20 relative overflow-hidden">
        <div className="absolute inset-0 bg-glow-radial opacity-20 pointer-events-none" />
        <div className="relative flex items-start justify-between flex-wrap gap-6">
          <div>
            <span className="text-signal text-xs font-black uppercase tracking-widest block mb-3">
              Overall Presenz Readiness
            </span>
            <div className="flex items-end gap-3 mb-3">
              <span className="text-7xl font-black text-clean leading-none">
                {Math.round(readinessScore)}
              </span>
              <span className="text-edge text-2xl mb-2">/ 100</span>
            </div>
            <div className="w-64 h-2 bg-obsidian/80 rounded-full mb-3">
              <div
                className="h-full rounded-full bg-signal transition-all duration-1000"
                style={{ width: `${readinessScore}%` }}
              />
            </div>
            <p className="text-edge text-sm">
              {readinessScore === 0
                ? "Complete your first session to start building your score."
                : readinessScore < 40
                ? "You're getting started. Consistency is the key."
                : readinessScore < 70
                ? "Solid progress. Keep pushing across all three modules."
                : "High performance. You're building real readiness."}
            </p>
          </div>
          <div className="flex gap-6">
            <div className="text-center">
              <div className="text-signal text-2xl font-black">
                {Math.round(parseFloat(profile?.landitScore ?? "0"))}
              </div>
              <div className="text-edge/60 text-xs mt-1">Recruitment (40%)</div>
            </div>
            <div className="text-center">
              <div className="text-edge text-2xl font-black">
                {Math.round(parseFloat(profile?.orateScore ?? "0"))}
              </div>
              <div className="text-edge/60 text-xs mt-1">Development (35%)</div>
            </div>
            <div className="text-center">
              <div className="text-cleared text-2xl font-black">
                {Math.round(parseFloat(profile?.c3stScore ?? "0"))}
              </div>
              <div className="text-edge/60 text-xs mt-1">Learning (25%)</div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {quickStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="p-4 rounded-xl bg-chamber/40 border border-edge/10 flex items-center gap-3"
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${stat.color}15` }}
              >
                <Icon size={16} color={stat.color} />
              </div>
              <div>
                <div className="text-clean font-bold text-sm">{stat.value}</div>
                <div className="text-edge/60 text-xs">{stat.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Module Cards */}
      <h2 className="text-clean font-black text-lg mb-4 uppercase tracking-wider">
        Your Modules
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        {modules.map((mod) => (
          <div
            key={mod.id}
            className="relative p-6 rounded-2xl bg-chamber/60 border flex flex-col transition-all duration-300 hover:border-opacity-40"
            style={{ borderColor: `${mod.color}20` }}
          >
            {mod.proGate && (
              <div className="absolute top-4 right-4">
                <span className="inline-flex items-center gap-1 bg-edge/10 text-edge/60 text-xs px-2 py-1 rounded-full">
                  <Lock size={10} />
                  Pro
                </span>
              </div>
            )}
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 overflow-hidden"
              style={{ backgroundColor: `${mod.color}12` }}
            >
              {mod.iconSrc ? (
                <img
                  src={mod.iconSrc}
                  alt={mod.name}
                  width={48}
                  height={48}
                  className="w-full h-full object-cover rounded-xl"
                />
              ) : (
                <mod.ModuleIcon size={22} color={mod.color} />
              )}
            </div>
            <span
              className="text-xs font-black tracking-widest uppercase block mb-3"
              style={{ color: mod.color }}
            >
              {mod.tagline}
            </span>
            <h3 className="text-xl font-black text-clean mb-2">{mod.name}</h3>
            <p className="text-edge text-sm mb-5 leading-relaxed flex-1">
              {mod.description}
            </p>
            <div className="space-y-2 mb-5">
              {mod.ctas.map((cta) => (
                <Link
                  key={cta.href}
                  href={cta.href}
                  className="flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-semibold transition-all hover:bg-obsidian/50"
                  style={{ color: mod.color, backgroundColor: `${mod.color}08` }}
                >
                  {cta.label}
                  <ArrowRight size={12} />
                </Link>
              ))}
            </div>
            <Link
              href={mod.href}
              className="inline-flex items-center gap-2 text-sm font-bold transition-all"
              style={{ color: mod.color }}
            >
              Open {mod.name}
              <ArrowRight size={14} />
            </Link>
          </div>
        ))}
      </div>

      {/* Recent Sessions */}
      <RecentSessions />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Guest Dashboard
// ─────────────────────────────────────────────────────────────────────────────

function GuestDashboard() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8 p-5 rounded-2xl bg-signal/10 border border-signal/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <p className="text-clean font-bold text-sm mb-1">
            You&apos;re exploring Presenz as a guest.
          </p>
          <p className="text-edge text-sm">
            Sign in to track your progress and save your sessions.
          </p>
        </div>
        <Link
          href="/sign-in"
          className="flex-shrink-0 inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold px-5 py-2.5 rounded-full transition-all text-sm"
        >
          Sign In / Sign Up <ArrowRight size={14} />
        </Link>
      </div>
      <div className="mb-10">
        <h1 className="text-3xl font-black text-clean mb-2">
          Welcome to Presenz.
        </h1>
        <p className="text-edge text-sm">
          Sign in to start building your readiness score.
        </p>
      </div>
    </div>
  );
}
