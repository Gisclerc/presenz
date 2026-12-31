import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { ensureContactTables, getAdminAccess } from "@/lib/admin";
import {
  CORE_TRACKED_SERVICES,
  ACTIVITY_SERVICE_DEFAULT_MODULE,
  ensureActivityTable,
  getActivityServiceLabel,
  mapDbModuleToActivityModule,
  type ActivityModule,
  type ActivityService,
} from "@/lib/activity";
import {
  humanizeScenarioTitle,
  type AdminAnalyticsResponse,
  type AdminUserRosterItem,
  type AnalyticsRange,
  type DailyTimelinePoint,
  type RecentActivityItem,
  type ServiceBreakdownItem,
} from "@/lib/admin-analytics-types";

export const dynamic = "force-dynamic";

const VALID_RANGES = new Set<AnalyticsRange>(["7d", "30d", "all"]);
const DAY_MS = 86_400_000;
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
  clerk_user_id: string;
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
  clerk_user_id: string;
  filename: string | null;
  ats_score: number | null;
  created_at: string | Date;
}

interface ActivityRow {
  id: string;
  user_id: string;
  module: string;
  service: string;
  action: string;
  title: string | null;
  score: string | number | null;
  duration_seconds: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string | Date;
}

interface UnifiedEvent {
  id: string;
  userId: string;
  module: ActivityModule;
  service: string;
  serviceLabel: string;
  action: string;
  title: string | null;
  score: number | null;
  durationSeconds: number | null;
  createdAtMs: number;
  createdAt: string;
  isCompletedSession: boolean;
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

function utcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function startOfUtcDay(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function roundAvg(sum: number, count: number): number | null {
  if (count <= 0) return null;
  return Math.round((sum / count) * 10) / 10;
}

function mapSessionModuleToService(dbModule: string): {
  module: ActivityModule;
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

export async function GET(req: NextRequest) {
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

    const rangeRaw = req.nextUrl.searchParams.get("range")?.trim().toLowerCase();
    const range: AnalyticsRange = !rangeRaw
      ? "30d"
      : VALID_RANGES.has(rangeRaw as AnalyticsRange)
      ? (rangeRaw as AnalyticsRange)
      : "30d";

    if (rangeRaw && !VALID_RANGES.has(rangeRaw as AnalyticsRange)) {
      return NextResponse.json(
        { error: "Invalid range. Must be 7d, 30d, or all." },
        { status: 400 }
      );
    }

    await Promise.all([ensureActivityTable(), ensureContactTables()]);

    const [
      authUsersRes,
      profilesRes,
      sessionsRes,
      resumesRes,
      activitiesRes,
      unreadRes,
    ] = await Promise.all([
      pool
        .query<AuthUserRow>(
          `SELECT id, name, email, "createdAt" FROM "user" ORDER BY "createdAt" DESC`
        )
        .catch(() => ({ rows: [] as AuthUserRow[] })),
      pool
        .query<ProfileRow>(
          `SELECT id, clerk_user_id, email, full_name, role, primary_goal,
                  active_modules, onboarding_complete, readiness_score,
                  recruitment_score, development_score, learning_score, edu_verified,
                  last_active_at, created_at
           FROM presenz_user_profiles`
        )
        .catch(() => ({ rows: [] as ProfileRow[] })),
      pool
        .query<SessionRow>(
          `SELECT id, clerk_user_id, module, session_type, status,
                  topic_or_scenario, overall_score, score, duration_seconds,
                  started_at, completed_at, created_at
           FROM presenz_sessions
           ORDER BY COALESCE(completed_at, created_at) DESC
           LIMIT 5000`
        )
        .catch(() => ({ rows: [] as SessionRow[] })),
      pool
        .query<ResumeRow>(
          `SELECT id, clerk_user_id, filename, ats_score, created_at
           FROM presenz_resume_analyses
           ORDER BY created_at DESC
           LIMIT 2000`
        )
        .catch(() => ({ rows: [] as ResumeRow[] })),
      pool
        .query<ActivityRow>(
          `SELECT id, user_id, module, service, action, title, score,
                  duration_seconds, metadata, created_at
           FROM presenz_user_activity
           ORDER BY created_at DESC
           LIMIT 5000`
        )
        .catch(() => ({ rows: [] as ActivityRow[] })),
      pool
        .query<{ unread_count: number }>(
          `SELECT COUNT(*)::int AS unread_count
           FROM presenz_contact_messages
           WHERE status = 'new'`
        )
        .catch(() => ({ rows: [{ unread_count: 0 }] })),
    ]);

    // ─── Build canonical user map (union of Better-Auth users + profiles) ─────
    const profileByUserId = new Map<string, ProfileRow>();
    for (const prof of profilesRes.rows) {
      profileByUserId.set(prof.clerk_user_id, prof);
    }

    interface InternalUserRecord {
      id: string;
      name: string;
      email: string;
      eduVerified: boolean;
      role: string | null;
      primaryGoal: string | null;
      activeModules: ("recruitment" | "development" | "learning")[];
      onboardingComplete: boolean;
      createdAtMs: number;
      createdAt: string;
      lastActiveAtMs: number | null;
      profileScores: {
        overall: number | null;
        recruitment: number | null;
        development: number | null;
        learning: number | null;
      };
    }

    const userMap = new Map<string, InternalUserRecord>();
    const nowMs = Date.now();

    for (const u of authUsersRes.rows) {
      const prof = profileByUserId.get(u.id);
      const createdAtIso =
        toIsoString(u.createdAt) ??
        toIsoString(prof?.created_at) ??
        new Date(nowMs).toISOString();
      const createdAtMs = toMs(createdAtIso) ?? nowMs;
      const email = (u.email || prof?.email || "").trim();
      const name =
        (u.name || prof?.full_name || email.split("@")[0] || "Presenz User").trim();

      userMap.set(u.id, {
        id: u.id,
        name,
        email,
        eduVerified: Boolean(prof?.edu_verified) || email.toLowerCase().endsWith(".edu"),
        role: prof?.role ?? null,
        primaryGoal: prof?.primary_goal ?? null,
        activeModules: normalizeActiveModules(prof?.active_modules),
        onboardingComplete: Boolean(prof?.onboarding_complete),
        createdAtMs,
        createdAt: createdAtIso,
        lastActiveAtMs: toMs(prof?.last_active_at),
        profileScores: {
          overall: parsePositiveScore(prof?.readiness_score),
          recruitment: parsePositiveScore(prof?.recruitment_score),
          development: parsePositiveScore(prof?.development_score),
          learning: parsePositiveScore(prof?.learning_score),
        },
      });
    }

    // Include any profiles whose Better-Auth user row isn't present
    for (const prof of profilesRes.rows) {
      if (userMap.has(prof.clerk_user_id)) continue;
      const createdAtIso =
        toIsoString(prof.created_at) ?? new Date(nowMs).toISOString();
      const createdAtMs = toMs(createdAtIso) ?? nowMs;
      const email = (prof.email ?? "").trim();
      const name = (
        prof.full_name ||
        (email ? email.split("@")[0] : "") ||
        "Presenz User"
      ).trim();

      userMap.set(prof.clerk_user_id, {
        id: prof.clerk_user_id,
        name,
        email,
        eduVerified: Boolean(prof.edu_verified) || email.toLowerCase().endsWith(".edu"),
        role: prof.role ?? null,
        primaryGoal: prof.primary_goal ?? null,
        activeModules: normalizeActiveModules(prof.active_modules),
        onboardingComplete: Boolean(prof.onboarding_complete),
        createdAtMs,
        createdAt: createdAtIso,
        lastActiveAtMs: toMs(prof.last_active_at),
        profileScores: {
          overall: parsePositiveScore(prof.readiness_score),
          recruitment: parsePositiveScore(prof.recruitment_score),
          development: parsePositiveScore(prof.development_score),
          learning: parsePositiveScore(prof.learning_score),
        },
      });
    }

    // ─── Synthesize & deduplicate events across historical + activity tables ──
    const unifiedEvents: UnifiedEvent[] = [];
    const knownSessionIds = new Set<string>();
    const sessionTimestampsByKey = new Map<string, number[]>();
    const resumeTimestampsByUser = new Map<string, number[]>();

    for (const s of sessionsRes.rows) {
      const { module: actModule, service } = mapSessionModuleToService(s.module);
      const tsIso =
        toIsoString(s.completed_at) ??
        toIsoString(s.created_at) ??
        toIsoString(s.started_at);
      const tsMs = toMs(tsIso);
      if (!tsIso || tsMs === null) continue;

      knownSessionIds.add(s.id);
      const dedupKey = `${s.clerk_user_id}:${service}`;
      const list = sessionTimestampsByKey.get(dedupKey) ?? [];
      list.push(tsMs);
      const startedMs = toMs(s.started_at);
      if (startedMs !== null && startedMs !== tsMs) {
        list.push(startedMs);
      }
      sessionTimestampsByKey.set(dedupKey, list);

      const scoreVal =
        parseNullableNumber(s.overall_score) ?? parseNullableNumber(s.score);
      const title =
        actModule === "learning"
          ? humanizeScenarioTitle(s.topic_or_scenario)
          : s.topic_or_scenario?.trim() || getActivityServiceLabel(service);

      unifiedEvents.push({
        id: `session:${s.id}`,
        userId: s.clerk_user_id,
        module: actModule,
        service,
        serviceLabel: getActivityServiceLabel(service),
        action: s.status || "completed",
        title,
        score: scoreVal !== null ? Math.round(scoreVal * 10) / 10 : null,
        durationSeconds:
          typeof s.duration_seconds === "number" && Number.isFinite(s.duration_seconds)
            ? s.duration_seconds
            : null,
        createdAtMs: tsMs,
        createdAt: tsIso,
        isCompletedSession: s.status === "completed",
      });
    }

    for (const r of resumesRes.rows) {
      const tsIso = toIsoString(r.created_at);
      const tsMs = toMs(tsIso);
      if (!tsIso || tsMs === null) continue;

      const list = resumeTimestampsByUser.get(r.clerk_user_id) ?? [];
      list.push(tsMs);
      resumeTimestampsByUser.set(r.clerk_user_id, list);

      const atsScore = parseNullableNumber(r.ats_score);
      unifiedEvents.push({
        id: `resume:${r.id}`,
        userId: r.clerk_user_id,
        module: "recruitment",
        service: "resume_analysis",
        serviceLabel: getActivityServiceLabel("resume_analysis"),
        action: "analyzed",
        title: r.filename?.trim() || "Resume Upload",
        score: atsScore !== null ? Math.round(atsScore * 10) / 10 : null,
        durationSeconds: null,
        createdAtMs: tsMs,
        createdAt: tsIso,
        isCompletedSession: false,
      });
    }

    for (const act of activitiesRes.rows) {
      const tsIso = toIsoString(act.created_at);
      const tsMs = toMs(tsIso);
      if (!tsIso || tsMs === null) continue;

      const service = act.service.trim();
      const metaSessionId =
        act.metadata && typeof act.metadata.sessionId === "string"
          ? act.metadata.sessionId
          : null;

      // Deduplicate against presenz_sessions
      if (
        service === "mock_interview" ||
        service === "speech_drill" ||
        service === "learning_simulation"
      ) {
        if (metaSessionId && knownSessionIds.has(metaSessionId)) {
          continue;
        }
        const timestamps = sessionTimestampsByKey.get(`${act.user_id}:${service}`);
        if (
          timestamps &&
          timestamps.some((t) => Math.abs(t - tsMs) <= DEDUP_WINDOW_MS)
        ) {
          continue;
        }
      }

      // Deduplicate against presenz_resume_analyses
      if (service === "resume_analysis") {
        const timestamps = resumeTimestampsByUser.get(act.user_id);
        if (
          timestamps &&
          timestamps.some((t) => Math.abs(t - tsMs) <= DEDUP_WINDOW_MS)
        ) {
          continue;
        }
      }

      const actModule = mapDbModuleToActivityModule(act.module);
      const scoreVal = parseNullableNumber(act.score);

      unifiedEvents.push({
        id: `activity:${act.id}`,
        userId: act.user_id,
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
        createdAtMs: tsMs,
        createdAt: tsIso,
        isCompletedSession:
          act.action === "completed" &&
          (service === "mock_interview" ||
            service === "speech_drill" ||
            service === "learning_simulation"),
      });
    }

    // Sort newest first
    unifiedEvents.sort((a, b) => b.createdAtMs - a.createdAtMs);

    // ─── Compute range cutoff & daily timeline bounds ─────────────────────────
    const todayStartUtc = startOfUtcDay(nowMs);
    let rangeStartMs: number | null = null;
    let timelineStartUtc = todayStartUtc - 29 * DAY_MS;

    if (range === "7d") {
      rangeStartMs = todayStartUtc - 6 * DAY_MS;
      timelineStartUtc = rangeStartMs;
    } else if (range === "30d") {
      rangeStartMs = todayStartUtc - 29 * DAY_MS;
      timelineStartUtc = rangeStartMs;
    } else {
      // "all": show up to 90 days ending today, minimum 14 days
      let earliestMs = todayStartUtc - 13 * DAY_MS;
      for (const u of userMap.values()) {
        if (u.createdAtMs < earliestMs) earliestMs = u.createdAtMs;
      }
      for (const ev of unifiedEvents) {
        if (ev.createdAtMs < earliestMs) earliestMs = ev.createdAtMs;
      }
      const ninetyDaysAgo = todayStartUtc - 89 * DAY_MS;
      timelineStartUtc = Math.max(ninetyDaysAgo, startOfUtcDay(earliestMs));
    }

    const eventsInRange =
      rangeStartMs === null
        ? unifiedEvents
        : unifiedEvents.filter((ev) => ev.createdAtMs >= rangeStartMs);

    // ─── KPIs, service breakdown, module summary (scoped to range) ────────────
    const activeUsersInRangeSet = new Set<string>();
    let completedSessionsInRange = 0;
    let totalScoreSum = 0;
    let totalScoreCount = 0;

    const moduleAcc: Record<
      "recruitment" | "development" | "learning",
      { actions: number; users: Set<string>; scoreSum: number; scoreCount: number }
    > = {
      recruitment: { actions: 0, users: new Set(), scoreSum: 0, scoreCount: 0 },
      development: { actions: 0, users: new Set(), scoreSum: 0, scoreCount: 0 },
      learning: { actions: 0, users: new Set(), scoreSum: 0, scoreCount: 0 },
    };

    const serviceAcc = new Map<
      ActivityService,
      { count: number; users: Set<string>; scoreSum: number; scoreCount: number }
    >();
    for (const svc of CORE_TRACKED_SERVICES) {
      serviceAcc.set(svc, { count: 0, users: new Set(), scoreSum: 0, scoreCount: 0 });
    }

    for (const ev of eventsInRange) {
      activeUsersInRangeSet.add(ev.userId);
      if (ev.isCompletedSession) completedSessionsInRange += 1;
      if (ev.score !== null) {
        totalScoreSum += ev.score;
        totalScoreCount += 1;
      }

      if (
        ev.module === "recruitment" ||
        ev.module === "development" ||
        ev.module === "learning"
      ) {
        const mAcc = moduleAcc[ev.module];
        mAcc.actions += 1;
        mAcc.users.add(ev.userId);
        if (ev.score !== null) {
          mAcc.scoreSum += ev.score;
          mAcc.scoreCount += 1;
        }
      }

      const sAcc = serviceAcc.get(ev.service as ActivityService);
      if (sAcc) {
        sAcc.count += 1;
        sAcc.users.add(ev.userId);
        if (ev.score !== null) {
          sAcc.scoreSum += ev.score;
          sAcc.scoreCount += 1;
        }
      }
    }

    let newUsersInRange = 0;
    for (const u of userMap.values()) {
      if (rangeStartMs === null || u.createdAtMs >= rangeStartMs) {
        newUsersInRange += 1;
      }
      if (
        u.lastActiveAtMs !== null &&
        (rangeStartMs === null || u.lastActiveAtMs >= rangeStartMs)
      ) {
        activeUsersInRangeSet.add(u.id);
      }
    }

    // ─── Build Daily Timeline ─────────────────────────────────────────────────
    const timelineMap = new Map<string, DailyTimelinePoint>();
    for (let dayMs = timelineStartUtc; dayMs <= todayStartUtc; dayMs += DAY_MS) {
      const key = utcDateKey(dayMs);
      timelineMap.set(key, {
        date: key,
        signups: 0,
        recruitment: 0,
        development: 0,
        learning: 0,
        total: 0,
      });
    }

    for (const u of userMap.values()) {
      const key = utcDateKey(u.createdAtMs);
      const bucket = timelineMap.get(key);
      if (bucket) {
        bucket.signups += 1;
      }
    }

    for (const ev of eventsInRange) {
      const key = utcDateKey(ev.createdAtMs);
      const bucket = timelineMap.get(key);
      if (!bucket) continue;
      if (ev.module === "recruitment") bucket.recruitment += 1;
      else if (ev.module === "development") bucket.development += 1;
      else if (ev.module === "learning") bucket.learning += 1;
      bucket.total += 1;
    }

    const dailyTimeline = Array.from(timelineMap.values());

    // ─── Build Service Breakdown ──────────────────────────────────────────────
    const serviceBreakdown: ServiceBreakdownItem[] = CORE_TRACKED_SERVICES.map(
      (svc) => {
        const acc = serviceAcc.get(svc)!;
        return {
          service: svc,
          label: getActivityServiceLabel(svc),
          module: ACTIVITY_SERVICE_DEFAULT_MODULE[svc],
          count: acc.count,
          uniqueUsers: acc.users.size,
          avgScore: roundAvg(acc.scoreSum, acc.scoreCount),
        };
      }
    ).sort((a, b) => b.count - a.count);

    // ─── Build Recent Activity Feed (latest 30 in range) ──────────────────────
    const recentActivity: RecentActivityItem[] = eventsInRange
      .slice(0, 30)
      .map((ev) => {
        const u = userMap.get(ev.userId);
        return {
          id: ev.id,
          userId: ev.userId,
          userName: u?.name || "Presenz User",
          userEmail: u?.email || "",
          module: ev.module,
          service: ev.service,
          serviceLabel: ev.serviceLabel,
          action: ev.action,
          title: ev.title,
          score: ev.score,
          durationSeconds: ev.durationSeconds,
          createdAt: ev.createdAt,
        };
      });

    // ─── Build All-Time User Roster ───────────────────────────────────────────
    const perUserAcc = new Map<
      string,
      {
        totalActions: number;
        totalSessions: number;
        lastEventMs: number | null;
        scoreSum: number;
        scoreCount: number;
        servicesUsed: Set<string>;
        moduleCounts: { recruitment: number; development: number; learning: number };
        moduleScores: {
          recruitment: { sum: number; count: number };
          development: { sum: number; count: number };
          learning: { sum: number; count: number };
        };
      }
    >();

    for (const ev of unifiedEvents) {
      let acc = perUserAcc.get(ev.userId);
      if (!acc) {
        acc = {
          totalActions: 0,
          totalSessions: 0,
          lastEventMs: null,
          scoreSum: 0,
          scoreCount: 0,
          servicesUsed: new Set(),
          moduleCounts: { recruitment: 0, development: 0, learning: 0 },
          moduleScores: {
            recruitment: { sum: 0, count: 0 },
            development: { sum: 0, count: 0 },
            learning: { sum: 0, count: 0 },
          },
        };
        perUserAcc.set(ev.userId, acc);
      }

      acc.totalActions += 1;
      if (
        ev.service === "mock_interview" ||
        ev.service === "speech_drill" ||
        ev.service === "learning_simulation"
      ) {
        acc.totalSessions += 1;
      }
      if (acc.lastEventMs === null || ev.createdAtMs > acc.lastEventMs) {
        acc.lastEventMs = ev.createdAtMs;
      }
      if (ev.score !== null) {
        acc.scoreSum += ev.score;
        acc.scoreCount += 1;
      }
      acc.servicesUsed.add(ev.service);
      if (
        ev.module === "recruitment" ||
        ev.module === "development" ||
        ev.module === "learning"
      ) {
        acc.moduleCounts[ev.module] += 1;
        if (ev.score !== null) {
          acc.moduleScores[ev.module].sum += ev.score;
          acc.moduleScores[ev.module].count += 1;
        }
      }
    }

    const users: AdminUserRosterItem[] = Array.from(userMap.values())
      .map((u) => {
        const acc = perUserAcc.get(u.id);
        const lastActiveMs =
          acc?.lastEventMs !== null && acc?.lastEventMs !== undefined
            ? u.lastActiveAtMs !== null
              ? Math.max(acc.lastEventMs, u.lastActiveAtMs)
              : acc.lastEventMs
            : u.lastActiveAtMs;

        const rScore =
          u.profileScores.recruitment ??
          roundAvg(
            acc?.moduleScores.recruitment.sum ?? 0,
            acc?.moduleScores.recruitment.count ?? 0
          );
        const dScore =
          u.profileScores.development ??
          roundAvg(
            acc?.moduleScores.development.sum ?? 0,
            acc?.moduleScores.development.count ?? 0
          );
        const lScore =
          u.profileScores.learning ??
          roundAvg(
            acc?.moduleScores.learning.sum ?? 0,
            acc?.moduleScores.learning.count ?? 0
          );
        const computedAvg = roundAvg(acc?.scoreSum ?? 0, acc?.scoreCount ?? 0);
        const overallScore = u.profileScores.overall ?? computedAvg;

        return {
          id: u.id,
          name: u.name,
          email: u.email,
          eduVerified: u.eduVerified,
          role: u.role,
          primaryGoal: u.primaryGoal,
          activeModules: u.activeModules,
          onboardingComplete: u.onboardingComplete,
          createdAt: u.createdAt,
          lastActiveAt:
            lastActiveMs !== null ? new Date(lastActiveMs).toISOString() : null,
          totalActions: acc?.totalActions ?? 0,
          totalSessions: acc?.totalSessions ?? 0,
          avgScore: computedAvg ?? overallScore,
          scores: {
            overall: overallScore,
            recruitment: rScore,
            development: dScore,
            learning: lScore,
          },
          servicesUsed: acc ? Array.from(acc.servicesUsed) : [],
          moduleCounts: acc?.moduleCounts ?? {
            recruitment: 0,
            development: 0,
            learning: 0,
          },
        };
      })
      .sort((a, b) => {
        const aTime = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
        const bTime = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
        if (bTime !== aTime) return bTime - aTime;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    const payload: AdminAnalyticsResponse = {
      range,
      generatedAt: new Date(nowMs).toISOString(),
      kpis: {
        totalUsers: userMap.size,
        activeUsersInRange: activeUsersInRangeSet.size,
        newUsersInRange,
        totalServiceActions: eventsInRange.length,
        completedSessions: completedSessionsInRange,
        avgOverallScore: roundAvg(totalScoreSum, totalScoreCount),
        unreadMessages: Number(unreadRes.rows[0]?.unread_count) || 0,
      },
      dailyTimeline,
      serviceBreakdown,
      moduleSummary: {
        recruitment: {
          actions: moduleAcc.recruitment.actions,
          users: moduleAcc.recruitment.users.size,
          avgScore: roundAvg(
            moduleAcc.recruitment.scoreSum,
            moduleAcc.recruitment.scoreCount
          ),
        },
        development: {
          actions: moduleAcc.development.actions,
          users: moduleAcc.development.users.size,
          avgScore: roundAvg(
            moduleAcc.development.scoreSum,
            moduleAcc.development.scoreCount
          ),
        },
        learning: {
          actions: moduleAcc.learning.actions,
          users: moduleAcc.learning.users.size,
          avgScore: roundAvg(
            moduleAcc.learning.scoreSum,
            moduleAcc.learning.scoreCount
          ),
        },
      },
      recentActivity,
      users,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[api/admin/analytics] GET error:", err);
    return NextResponse.json(
      { error: "Failed to load platform analytics" },
      { status: 500 }
    );
  }
}
