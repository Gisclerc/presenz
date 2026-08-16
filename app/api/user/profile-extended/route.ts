/**
 * Presenz — Extended User Profile API
 * Migration 2026-08-09: Replaced Clerk auth() + Supabase with Better-Auth + Drizzle
 *
 * GET  /api/user/profile-extended → fetch full profile + progress summary
 * POST /api/user/profile-extended → save custom profile fields
 */
import { auth } from "@/lib/auth";
import { db, presenzUserProfiles, presenzSessions, pool } from "@/lib/db";
import { eq, and } from "drizzle-orm";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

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

    const profiles = await db
      .select()
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1);

    const profile = profiles[0] || null;

    // Aggregate completed sessions for progress summary
    const completedSessions = await db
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
      );

    const totalSessions = completedSessions.length;

    const allScores = completedSessions
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((s: any) => parseFloat(String(s.overallScore ?? s.score ?? "0")))
      .filter((v: number) => !isNaN(v) && v > 0);

    const avgScore =
      allScores.length > 0
        ? Math.round(allScores.reduce((a: number, b: number) => a + b, 0) / allScores.length)
        : null;

    return NextResponse.json({
      profile: profile ?? null,
      progress: {
        totalSessions,
        avgScore,
        currentStreak: 0, // TODO: compute from session history
        memberSince: profile?.createdAt ?? null,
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

    const body = await req.json();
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

    if (biggest_challenge && biggest_challenge.length > 200) {
      return NextResponse.json(
        { error: "biggest_challenge must be 200 characters or less" },
        { status: 400 }
      );
    }

    const validYearsExp = ["0-1", "1-3", "3-5", "5-10", "10+", null, undefined, ""];
    if (years_experience && !validYearsExp.includes(years_experience)) {
      return NextResponse.json({ error: "Invalid years_experience value" }, { status: 400 });
    }

    // Build full_name if name parts provided
    let fullNameUpdate: string | undefined;
    if (first_name !== undefined || last_name !== undefined) {
      const fn = first_name || "";
      const ln = last_name || "";
      const combined = [fn, ln].filter(Boolean).join(" ");
      if (combined) fullNameUpdate = combined;
    }

    // Update via raw SQL for extended fields not in the Drizzle schema yet
    // TODO: Add extended fields (job_title, industry, etc.) to Drizzle schema
    try {
      const setParts: string[] = ["updated_at = now()"];
      const values: unknown[] = [];
      let idx = 1;

      const addField = (col: string, val: unknown) => {
        setParts.push(`${col} = $${idx++}`);
        values.push(val ?? null);
      };

      if (fullNameUpdate !== undefined) addField("full_name", fullNameUpdate);
      if (display_name !== undefined) addField("display_name", display_name || null);
      if (job_title !== undefined) addField("job_title", job_title || null);
      if (industry !== undefined) addField("industry", industry || null);
      if (years_experience !== undefined) addField("years_experience", years_experience || null);
      if (location !== undefined) addField("location", location || null);
      if (coaching_goal !== undefined) addField("coaching_goal", coaching_goal || null);
      if (target_role !== undefined) addField("target_role", target_role || null);
      if (coaching_timeline !== undefined) addField("coaching_timeline", coaching_timeline || null);
      if (biggest_challenge !== undefined) addField("biggest_challenge", biggest_challenge || null);
      if (preferred_modules !== undefined) addField("preferred_modules", preferred_modules);
      if (preferred_duration !== undefined) addField("preferred_duration", preferred_duration || null);
      if (preferred_time !== undefined) addField("preferred_time", preferred_time || null);

      if (setParts.length <= 1) {
        return NextResponse.json({ success: true, profile: null });
      }

      values.push(userId);
      const result = await pool.query(
        `UPDATE presenz_user_profiles SET ${setParts.join(", ")}
         WHERE clerk_user_id = $${idx}
         RETURNING *`,
        values
      );

      return NextResponse.json({ success: true, profile: result.rows[0] ?? null });
    } catch (dbErr) {
      // Extended fields may not exist yet — fall back to updating only core fields
      if (fullNameUpdate) {
        await db
          .update(presenzUserProfiles)
          .set({ fullName: fullNameUpdate })
          .where(eq(presenzUserProfiles.clerkUserId, userId));
      }
      return NextResponse.json({ success: true, profile: null });
    }
  } catch (err) {
    console.error("[profile-extended] POST error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
