/**
 * Presenz — Extended User Profile API
 * Migration 2026-08-09: Replaced Clerk auth() + Supabase with Better-Auth + Drizzle
 *
 * GET  /api/user/profile-extended → fetch full profile + progress summary
 * POST /api/user/profile-extended → save custom profile fields
 */
import { auth } from "@/lib/auth";
import { db, presenzSessions, pool } from "@/lib/db";
import { eq, and } from "drizzle-orm";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const VALID_YEARS_EXP = new Set(["0-1", "1-3", "3-5", "5-10", "10+", ""]);
const VALID_MODULES = new Set(["recruitment", "development", "learning"]);

let columnsReadyPromise: Promise<void> | null = null;

function ensureExtendedProfileColumns(): Promise<void> {
  if (!columnsReadyPromise) {
    columnsReadyPromise = pool
      .query(`
        ALTER TABLE presenz_user_profiles
          ADD COLUMN IF NOT EXISTS display_name TEXT,
          ADD COLUMN IF NOT EXISTS job_title TEXT,
          ADD COLUMN IF NOT EXISTS industry TEXT,
          ADD COLUMN IF NOT EXISTS years_experience TEXT,
          ADD COLUMN IF NOT EXISTS location TEXT,
          ADD COLUMN IF NOT EXISTS coaching_goal TEXT,
          ADD COLUMN IF NOT EXISTS target_role TEXT,
          ADD COLUMN IF NOT EXISTS coaching_timeline TEXT,
          ADD COLUMN IF NOT EXISTS biggest_challenge TEXT,
          ADD COLUMN IF NOT EXISTS preferred_modules TEXT[],
          ADD COLUMN IF NOT EXISTS preferred_duration TEXT,
          ADD COLUMN IF NOT EXISTS preferred_time TEXT;
      `)
      .then(() => undefined)
      .catch((err) => {
        columnsReadyPromise = null;
        throw err;
      });
  }
  return columnsReadyPromise;
}

function deriveNameParts(fullName: unknown): {
  first_name: string | null;
  last_name: string | null;
} {
  if (typeof fullName !== "string" || !fullName.trim()) {
    return { first_name: null, last_name: null };
  }
  const parts = fullName.trim().split(/\s+/);
  return {
    first_name: parts[0] || null,
    last_name: parts.slice(1).join(" "),
  };
}

function computeUtcStreak(activeDays: string[]): number {
  const activeDaySet = new Set(activeDays);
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

  return streakDays;
}

async function getUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id || null;
}

// ─────────────────────────────────────────────────────────────────────────────
// GET
// ─────────────────────────────────────────────────────────────────────────────

export async function GET() {
  try {
    const userId = await getUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureExtendedProfileColumns();

    const [profileRes, completedSessions, daysRes] = await Promise.all([
      pool.query(
        `SELECT * FROM presenz_user_profiles WHERE clerk_user_id = $1 LIMIT 1`,
        [userId]
      ),
      db
        .select({
          overallScore: presenzSessions.overallScore,
          score: presenzSessions.score,
          createdAt: presenzSessions.createdAt,
          module: presenzSessions.module,
        })
        .from(presenzSessions)
        .where(
          and(
            eq(presenzSessions.clerkUserId, userId),
            eq(presenzSessions.status, "completed")
          )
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

    const row = profileRes.rows[0] ?? null;
    const profile = row
      ? {
          ...row,
          ...deriveNameParts(row.full_name),
        }
      : null;

    const totalSessions = completedSessions.length;

    const allScores = completedSessions
      .map((s) => parseFloat(String(s.overallScore ?? s.score ?? "0")))
      .filter((v) => !isNaN(v) && v > 0);

    const avgScore =
      allScores.length > 0
        ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length)
        : null;

    const currentStreak = computeUtcStreak(
      daysRes.rows.map((r: { active_day: string }) => r.active_day)
    );

    return NextResponse.json({
      profile,
      progress: {
        totalSessions,
        avgScore,
        currentStreak,
        memberSince: row?.created_at ?? null,
      },
    });
  } catch (err) {
    console.error("[profile-extended] GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST
// ─────────────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const {
      first_name,
      last_name,
      display_name,
      job_title,
      industry,
      years_experience,
      location,
      coaching_goal,
      target_role,
      coaching_timeline,
      biggest_challenge,
      preferred_modules,
      preferred_duration,
      preferred_time,
    } = body;

    if (biggest_challenge !== undefined && biggest_challenge !== null) {
      if (typeof biggest_challenge !== "string" || biggest_challenge.length > 200) {
        return NextResponse.json(
          { error: "biggest_challenge must be 200 characters or less" },
          { status: 400 }
        );
      }
    }

    if (years_experience !== undefined && years_experience !== null) {
      if (
        typeof years_experience !== "string" ||
        !VALID_YEARS_EXP.has(years_experience)
      ) {
        return NextResponse.json(
          { error: "Invalid years_experience value" },
          { status: 400 }
        );
      }
    }

    let sanitizedPreferredModules: string[] | null | undefined;
    if (preferred_modules !== undefined) {
      if (preferred_modules === null) {
        sanitizedPreferredModules = null;
      } else if (
        !Array.isArray(preferred_modules) ||
        !preferred_modules.every(
          (m): m is string => typeof m === "string" && VALID_MODULES.has(m)
        )
      ) {
        return NextResponse.json(
          { error: "Invalid preferred_modules value" },
          { status: 400 }
        );
      } else {
        sanitizedPreferredModules = Array.from(new Set(preferred_modules));
      }
    }

    // Build full_name if name parts provided
    let fullNameUpdate: string | undefined;
    if (first_name !== undefined || last_name !== undefined) {
      const fn = typeof first_name === "string" ? first_name.trim() : "";
      const ln = typeof last_name === "string" ? last_name.trim() : "";
      const combined = [fn, ln].filter(Boolean).join(" ");
      if (combined) fullNameUpdate = combined;
    }

    await ensureExtendedProfileColumns();

    const setParts: string[] = ["updated_at = now()"];
    const values: unknown[] = [];
    let idx = 1;

    const addField = (col: string, val: unknown) => {
      setParts.push(`${col} = $${idx++}`);
      values.push(val ?? null);
    };

    const normalizeText = (val: unknown): string | null => {
      if (typeof val !== "string") return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    if (fullNameUpdate !== undefined) addField("full_name", fullNameUpdate);
    if (display_name !== undefined) addField("display_name", normalizeText(display_name));
    if (job_title !== undefined) addField("job_title", normalizeText(job_title));
    if (industry !== undefined) addField("industry", normalizeText(industry));
    if (years_experience !== undefined) {
      addField("years_experience", normalizeText(years_experience));
    }
    if (location !== undefined) addField("location", normalizeText(location));
    if (coaching_goal !== undefined) {
      addField("coaching_goal", normalizeText(coaching_goal));
    }
    if (target_role !== undefined) addField("target_role", normalizeText(target_role));
    if (coaching_timeline !== undefined) {
      addField("coaching_timeline", normalizeText(coaching_timeline));
    }
    if (biggest_challenge !== undefined) {
      addField("biggest_challenge", normalizeText(biggest_challenge));
    }
    if (sanitizedPreferredModules !== undefined) {
      addField("preferred_modules", sanitizedPreferredModules);
    }
    if (preferred_duration !== undefined) {
      addField("preferred_duration", normalizeText(preferred_duration));
    }
    if (preferred_time !== undefined) {
      addField("preferred_time", normalizeText(preferred_time));
    }

    if (setParts.length <= 1) {
      const currentRes = await pool.query(
        `SELECT * FROM presenz_user_profiles WHERE clerk_user_id = $1 LIMIT 1`,
        [userId]
      );
      if (currentRes.rows.length === 0) {
        return NextResponse.json({ error: "Profile not found" }, { status: 404 });
      }
      const row = currentRes.rows[0];
      return NextResponse.json({
        success: true,
        profile: { ...row, ...deriveNameParts(row.full_name) },
      });
    }

    values.push(userId);
    const result = await pool.query(
      `UPDATE presenz_user_profiles SET ${setParts.join(", ")}
       WHERE clerk_user_id = $${idx}
       RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    if (fullNameUpdate) {
      try {
        await pool.query(
          `UPDATE "user" SET name = $1, "updatedAt" = now() WHERE id = $2`,
          [fullNameUpdate, userId]
        );
      } catch (syncErr) {
        console.warn("[profile-extended] Better-Auth user.name sync failed:", syncErr);
      }
    }

    const row = result.rows[0];
    return NextResponse.json({
      success: true,
      profile: {
        ...row,
        ...deriveNameParts(row.full_name),
      },
    });
  } catch (err) {
    console.error("[profile-extended] POST error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
