import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { getAdminAccess } from "@/lib/admin";
import {
  ensureActivityTable,
  getActivityModuleLabel,
  getActivityServiceLabel,
  mapDbModuleToActivityModule,
  type ActivityModule,
  type ActivityService,
} from "@/lib/activity";
import {
  humanizeScenarioTitle,
  type AdminUserDetailResponse,
  type UserActivityTimelineItem,
  type UserScoreTimelinePoint,
} from "@/lib/admin-analytics-types";

export const dynamic = "force-dynamic";

const DEDUP_WINDOW_MS = 120_000;

interface AuthUserRow {
  id: string;
  name: string | null;
  email: string;
  createdAt: string | Date;
}

interface ProfileRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  full_name: string | null;
  role: string | null;
  primary_goal: string | null;
  active_modules: string[] | null;
  onboarding_complete: boolean | null;
  plan_tier: string | null;
  readiness_score: string | number | null;
  recruitment_score: string | number | null;
  development_score: string | number | null;
  learning_score: string | number | null;
  edu_verified: boolean | null;
  last_active_at: string | Date | null;
  created_at: string | Date | null;
}

interface SessionRow {
  id: string;
  module: string;
  session_type: string | null;
  status: string;
  topic_or_scenario: string | null;
  overall_score: string | number | null;
  score: string | number | null;
  duration_seconds: number | null;
  started_at: string | Date | null;
  completed_at: string | Date | null;
  created_at: string | Date;
}

interface ResumeRow {
  id: string;
  filename: string | null;
  ats_score: number | null;
  created_at: string | Date;
}

interface SpeechMetricsRow {
  session_id: string;
  wpm_overall: string | number | null;
  filler_count: number | null;
}

interface ReadinessHistoryRow {
  id: string;
  module: string;
  score: string | number;
  trigger_session_id: string | null;
  recorded_at: string | Date;
}

interface ModulePrefRow {
  id: string;
  module: string;
  intake_skipped: boolean | null;
  intake_completed_at: string | Date | null;
  created_at: string | Date | null;
  updated_at: string | Date | null;
}

interface ActivityRow {
  id: string;
  module: string;
  service: string;
  action: string;
  title: string | null;
  score: string | number | null;
  duration_seconds: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string | Date;
}

function toIsoString(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function toMs(val: string | Date | null | undefined): number | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  const ms = d.getTime();
  return Number.isNaN(ms) ? null : ms;
}

function parseNullableNumber(val: string | number | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = typeof val === "number" ? val : Number(val);
  return Number.isFinite(num) ? num : null;
}

function parsePositiveScore(val: string | number | null | undefined): number | null {
  const num = parseNullableNumber(val);
  if (num === null || num <= 0) return null;
  return Math.round(num * 10) / 10;
}

function roundAvg(sum: number, count: number): number | null {
  if (count <= 0) return null;
  return Math.round((sum / count) * 10) / 10;
}

function normalizeActiveModules(
  mods: string[] | null | undefined
): ("recruitment" | "development" | "learning")[] {
  if (!Array.isArray(mods)) return [];
  const result = new Set<"recruitment" | "development" | "learning">();
  for (const m of mods) {
    const mapped = mapDbModuleToActivityModule(m);
    if (
      mapped === "recruitment" ||
      mapped === "development" ||
      mapped === "learning"
    ) {
      result.add(mapped);
    }
  }
  return Array.from(result);
}

function mapSessionModuleToService(dbModule: string): {
  module: "recruitment" | "development" | "learning";
  service: ActivityService;
} {
  const normalized = dbModule.trim().toLowerCase();
  if (normalized === "recruitment") {
    return { module: "recruitment", service: "mock_interview" };
  }
  if (normalized === "development") {
    return { module: "development", service: "speech_drill" };
  }
  return { module: "learning", service: "learning_simulation" };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isAdmin = await getAdminAccess(session.user.id, session.user.email);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Forbidden — Platform Super Admin access required" },
        { status: 403 }
      );
    }

    const { userId: rawUserId } = await params;
    const userId = typeof rawUserId === "string" ? rawUserId.trim() : "";
    if (!userId || userId.length > 128) {
      return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
    }

    await ensureActivityTable();

    const [authUserRes, profileRes] = await Promise.all([
      pool
        .query<AuthUserRow>(
          `SELECT id, name, email, "createdAt" FROM "user" WHERE id = $1 LIMIT 1`,
          [userId]
        )
        .catch(() => ({ rows: [] as AuthUserRow[] })),
      pool
        .query<ProfileRow>(
          `SELECT id, clerk_user_id, email, full_name, role, primary_goal,
                  active_modules, onboarding_complete, plan_tier,
                  readiness_score, recruitment_score, development_score, learning_score,
                  edu_verified, last_active_at, created_at
           FROM presenz_user_profiles
           WHERE clerk_user_id = $1
           LIMIT 1`,
          [userId]
        )
        .catch(() => ({ rows: [] as ProfileRow[] })),
    ]);

    const authUser = authUserRes.rows[0] ?? null;
    const profile = profileRes.rows[0] ?? null;

    if (!authUser && !profile) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const [
      sessionsRes,
      resumesRes,
      speechMetricsRes,
      readinessRes,
      prefsRes,
      activitiesRes,
    ] = await Promise.all([
      pool
        .query<SessionRow>(
          `SELECT id, module, session_type, status, topic_or_scenario,
                  overall_score, score, duration_seconds, started_at,
                  completed_at, created_at
           FROM presenz_sessions
           WHERE clerk_user_id = $1
           ORDER BY COALESCE(completed_at, created_at) DESC
           LIMIT 250`,
          [userId]
        )
        .catch(() => ({ rows: [] as SessionRow[] })),
      pool
        .query<ResumeRow>(
          `SELECT id, filename, ats_score, created_at
           FROM presenz_resume_analyses
           WHERE clerk_user_id = $1
           ORDER BY created_at DESC
           LIMIT 100`,
          [userId]
        )
        .catch(() => ({ rows: [] as ResumeRow[] })),
      pool
        .query<SpeechMetricsRow>(
          `SELECT m.session_id, m.wpm_overall, m.filler_count
           FROM presenz_speech_metrics m
           INNER JOIN presenz_sessions s ON s.id = m.session_id
           WHERE s.clerk_user_id = $1`,
          [userId]
        )
        .catch(() => ({ rows: [] as SpeechMetricsRow[] })),
      pool
        .query<ReadinessHistoryRow>(
          `SELECT id, module, score, trigger_session_id, recorded_at
           FROM presenz_readiness_history
           WHERE clerk_user_id = $1
           ORDER BY recorded_at ASC
           LIMIT 200`,
          [userId]
        )
        .catch(() => ({ rows: [] as ReadinessHistoryRow[] })),
      profile?.id
        ? pool
            .query<ModulePrefRow>(
              `SELECT id, module, intake_skipped, intake_completed_at, created_at, updated_at
               FROM presenz_module_preferences
               WHERE user_profile_id = $1`,
              [profile.id]
            )
            .catch(() => ({ rows: [] as ModulePrefRow[] }))
        : Promise.resolve({ rows: [] as ModulePrefRow[] }),
      pool
        .query<ActivityRow>(
          `SELECT id, module, service, action, title, score,
                  duration_seconds, metadata, created_at
           FROM presenz_user_activity
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT 250`,
          [userId]
        )
        .catch(() => ({ rows: [] as ActivityRow[] })),
    ]);

    // ─── Module stats & score timeline ────────────────────────────────────────
    const knownSessionIds = new Set<string>();
    const sessionTimestampsByService = new Map<string, number[]>();
    const resumeTimestamps: number[] = [];
    const prefTimestampsByModule = new Map<string, number[]>();

    let rSessions = 0;
    let rScoreSum = 0;
    let rScoreCount = 0;
    let rCoverLetters = 0;
    let rSalaryChecks = 0;

    let dSessions = 0;
    let dScoreSum = 0;
    let dScoreCount = 0;

    let lSessions = 0;
    let lScoreSum = 0;
    let lScoreCount = 0;

    const scoreTimeline: UserScoreTimelinePoint[] = [];
    const scoredSessionIds = new Set<string>();
    const rawTimelineItems: (UserActivityTimelineItem & { tsMs: number })[] = [];

    for (const s of sessionsRes.rows) {
      const { module: actModule, service } = mapSessionModuleToService(s.module);
      const tsIso =
        toIsoString(s.completed_at) ??
        toIsoString(s.created_at) ??
        toIsoString(s.started_at);
      const tsMs = toMs(tsIso);
      if (!tsIso || tsMs === null) continue;

      knownSessionIds.add(s.id);
      const list = sessionTimestampsByService.get(service) ?? [];
      list.push(tsMs);
      const startedMs = toMs(s.started_at);
      if (startedMs !== null && startedMs !== tsMs) {
        list.push(startedMs);
      }
      sessionTimestampsByService.set(service, list);

      const scoreVal =
        parseNullableNumber(s.overall_score) ?? parseNullableNumber(s.score);
      const roundedScore =
        scoreVal !== null ? Math.round(scoreVal * 10) / 10 : null;
      const title =
        actModule === "learning"
          ? humanizeScenarioTitle(s.topic_or_scenario)
          : s.topic_or_scenario?.trim() || getActivityServiceLabel(service);
      const dur =
        typeof s.duration_seconds === "number" && Number.isFinite(s.duration_seconds)
          ? s.duration_seconds
          : null;

      if (actModule === "recruitment") {
        rSessions += 1;
        if (roundedScore !== null) {
          rScoreSum += roundedScore;
          rScoreCount += 1;
        }
      } else if (actModule === "development") {
        dSessions += 1;
        if (roundedScore !== null) {
          dScoreSum += roundedScore;
          dScoreCount += 1;
        }
      } else {
        lSessions += 1;
        if (roundedScore !== null) {
          lScoreSum += roundedScore;
          lScoreCount += 1;
        }
      }

      if (roundedScore !== null) {
        scoredSessionIds.add(s.id);
        scoreTimeline.push({
          id: `session:${s.id}`,
          date: tsIso,
          module: actModule,
          label: getActivityServiceLabel(service),
          topic: title,
          score: roundedScore,
          durationSeconds: dur,
        });
      }

      rawTimelineItems.push({
        id: `session:${s.id}`,
        module: actModule,
        service,
        serviceLabel: getActivityServiceLabel(service),
        action: s.status || "completed",
        title,
        score: roundedScore,
        durationSeconds: dur,
        createdAt: tsIso,
        tsMs,
      });
    }

    for (const r of resumesRes.rows) {
      const tsIso = toIsoString(r.created_at);
      const tsMs = toMs(tsIso);
      if (!tsIso || tsMs === null) continue;

      resumeTimestamps.push(tsMs);
      const atsScore = parseNullableNumber(r.ats_score);
      const roundedScore =
        atsScore !== null ? Math.round(atsScore * 10) / 10 : null;
      const title = r.filename?.trim() || "Resume Upload";

      if (roundedScore !== null) {
        scoreTimeline.push({
          id: `resume:${r.id}`,
          date: tsIso,
          module: "recruitment",
          label: "Resume ATS",
          topic: title,
          score: roundedScore,
          durationSeconds: null,
        });
      }

      rawTimelineItems.push({
        id: `resume:${r.id}`,
        module: "recruitment",
        service: "resume_analysis",
        serviceLabel: getActivityServiceLabel("resume_analysis"),
        action: "analyzed",
        title,
        score: roundedScore,
        durationSeconds: null,
        createdAt: tsIso,
        tsMs,
      });
    }

    // Add readiness history points not already covered by a session dot
    for (const rh of readinessRes.rows) {
      if (rh.trigger_session_id && scoredSessionIds.has(rh.trigger_session_id)) {
        continue;
      }
      const tsIso = toIsoString(rh.recorded_at);
      const scoreVal = parseNullableNumber(rh.score);
      if (!tsIso || scoreVal === null) continue;
      const mapped = mapDbModuleToActivityModule(rh.module);
      if (
        mapped !== "recruitment" &&
        mapped !== "development" &&
        mapped !== "learning"
      ) {
        continue;
      }
      scoreTimeline.push({
        id: `readiness:${rh.id}`,
        date: tsIso,
        module: mapped,
        label: `${getActivityModuleLabel(mapped)} Readiness`,
        topic: `${getActivityModuleLabel(mapped)} Readiness Snapshot`,
        score: Math.round(scoreVal * 10) / 10,
        durationSeconds: null,
      });
    }

    for (const pref of prefsRes.rows) {
      const tsIso =
        toIsoString(pref.intake_completed_at) ??
        toIsoString(pref.updated_at) ??
        toIsoString(pref.created_at);
      const tsMs = toMs(tsIso);
      if (!tsIso || tsMs === null) continue;

      const mapped = mapDbModuleToActivityModule(pref.module);
      const list = prefTimestampsByModule.get(mapped) ?? [];
      list.push(tsMs);
      prefTimestampsByModule.set(mapped, list);

      rawTimelineItems.push({
        id: `pref:${pref.id}`,
        module: mapped,
        service: "onboarding",
        serviceLabel: getActivityServiceLabel("onboarding"),
        action: pref.intake_skipped ? "skipped" : "completed",
        title: `${getActivityModuleLabel(mapped)} module preferences saved`,
        score: null,
        durationSeconds: null,
        createdAt: tsIso,
        tsMs,
      });
    }

    // Merge presenz_user_activity with deduplication
    for (const act of activitiesRes.rows) {
      const tsIso = toIsoString(act.created_at);
      const tsMs = toMs(tsIso);
      if (!tsIso || tsMs === null) continue;

      const service = act.service.trim();
      const actModule: ActivityModule = mapDbModuleToActivityModule(act.module);
      const metaSessionId =
        act.metadata && typeof act.metadata.sessionId === "string"
          ? act.metadata.sessionId
          : null;

      if (
        service === "mock_interview" ||
        service === "speech_drill" ||
        service === "learning_simulation"
      ) {
        if (metaSessionId && knownSessionIds.has(metaSessionId)) {
          continue;
        }
        const timestamps = sessionTimestampsByService.get(service);
        if (
          timestamps &&
          timestamps.some((t) => Math.abs(t - tsMs) <= DEDUP_WINDOW_MS)
        ) {
          continue;
        }
      }

      if (
        service === "resume_analysis" &&
        resumeTimestamps.some((t) => Math.abs(t - tsMs) <= DEDUP_WINDOW_MS)
      ) {
        continue;
      }

      if (service === "onboarding") {
        const prefTimes = prefTimestampsByModule.get(actModule);
        if (
          prefTimes &&
          prefTimes.some((t) => Math.abs(t - tsMs) <= DEDUP_WINDOW_MS)
        ) {
          continue;
        }
      }

      if (service === "cover_letter") rCoverLetters += 1;
      if (service === "salary_research") rSalaryChecks += 1;

      const scoreVal = parseNullableNumber(act.score);
      rawTimelineItems.push({
        id: `activity:${act.id}`,
        module: actModule,
        service,
        serviceLabel: getActivityServiceLabel(service),
        action: act.action,
        title: act.title?.trim() || getActivityServiceLabel(service),
        score: scoreVal !== null ? Math.round(scoreVal * 10) / 10 : null,
        durationSeconds:
          typeof act.duration_seconds === "number" &&
          Number.isFinite(act.duration_seconds)
            ? act.duration_seconds
            : null,
        createdAt: tsIso,
        tsMs,
      });
    }

    // Add Account Created anchor event
    const createdAtIso =
      toIsoString(authUser?.createdAt) ??
      toIsoString(profile?.created_at) ??
      new Date().toISOString();
    const createdAtMs = toMs(createdAtIso) ?? Date.now();

    rawTimelineItems.push({
      id: `account-created:${userId}`,
      module: "account",
      service: "profile_update",
      serviceLabel: "Account Created",
      action: "created",
      title: "Joined Presenz",
      score: null,
      durationSeconds: null,
      createdAt: createdAtIso,
      tsMs: createdAtMs,
    });

    // Sort scoreTimeline oldest -> newest; activityTimeline newest -> oldest (max 100)
    scoreTimeline.sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    rawTimelineItems.sort((a, b) => b.tsMs - a.tsMs);

    const activityTimeline: UserActivityTimelineItem[] = rawTimelineItems
      .slice(0, 100)
      .map((item) => ({
        id: item.id,
        module: item.module,
        service: item.service,
        serviceLabel: item.serviceLabel,
        action: item.action,
        title: item.title,
        score: item.score,
        durationSeconds: item.durationSeconds,
        createdAt: item.createdAt,
      }));

    // Compute speech WPM & filler averages
    let wpmSum = 0;
    let wpmCount = 0;
    let fillerSum = 0;
    let fillerCount = 0;
    for (const m of speechMetricsRes.rows) {
      const w = parseNullableNumber(m.wpm_overall);
      if (w !== null && w > 0) {
        wpmSum += w;
        wpmCount += 1;
      }
      if (typeof m.filler_count === "number" && Number.isFinite(m.filler_count)) {
        fillerSum += m.filler_count;
        fillerCount += 1;
      }
    }

    const email = (authUser?.email || profile?.email || "").trim();
    const name = (
      authUser?.name ||
      profile?.full_name ||
      (email ? email.split("@")[0] : "") ||
      "Presenz User"
    ).trim();

    const latestNonAccountMs =
      rawTimelineItems.find((it) => it.id !== `account-created:${userId}`)
        ?.tsMs ?? null;
    const profileLastActiveMs = toMs(profile?.last_active_at);
    const resolvedLastActiveMs =
      latestNonAccountMs !== null && profileLastActiveMs !== null
        ? Math.max(latestNonAccountMs, profileLastActiveMs)
        : latestNonAccountMs ?? profileLastActiveMs;

    const rAvg = roundAvg(rScoreSum, rScoreCount);
    const dAvg = roundAvg(dScoreSum, dScoreCount);
    const lAvg = roundAvg(lScoreSum, lScoreCount);

    const payload: AdminUserDetailResponse = {
      user: {
        id: userId,
        name,
        email,
        eduVerified:
          Boolean(profile?.edu_verified) || email.toLowerCase().endsWith(".edu"),
        role: profile?.role ?? null,
        primaryGoal: profile?.primary_goal ?? null,
        activeModules: normalizeActiveModules(profile?.active_modules),
        onboardingComplete: Boolean(profile?.onboarding_complete),
        planTier: profile?.plan_tier ?? "free",
        createdAt: createdAtIso,
        lastActiveAt:
          resolvedLastActiveMs !== null
            ? new Date(resolvedLastActiveMs).toISOString()
            : null,
        scores: {
          overall:
            parsePositiveScore(profile?.readiness_score) ??
            roundAvg(
              rScoreSum + dScoreSum + lScoreSum,
              rScoreCount + dScoreCount + lScoreCount
            ),
          recruitment: parsePositiveScore(profile?.recruitment_score) ?? rAvg,
          development: parsePositiveScore(profile?.development_score) ?? dAvg,
          learning: parsePositiveScore(profile?.learning_score) ?? lAvg,
        },
      },
      moduleStats: {
        recruitment: {
          sessions: rSessions,
          resumes: resumesRes.rows.length,
          coverLetters: rCoverLetters,
          salaryChecks: rSalaryChecks,
          avgScore: rAvg,
        },
        development: {
          sessions: dSessions,
          avgScore: dAvg,
          avgWpm: roundAvg(wpmSum, wpmCount),
          avgFillers: roundAvg(fillerSum, fillerCount),
        },
        learning: {
          sessions: lSessions,
          avgScore: lAvg,
        },
      },
      scoreTimeline,
      activityTimeline,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[api/admin/users/[userId]] GET error:", err);
    return NextResponse.json(
      { error: "Failed to load user telemetry" },
      { status: 500 }
    );
  }
}
