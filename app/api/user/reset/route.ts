// ─────────────────────────────────────────────────────────────────────────────
// POST /api/user/reset
//
// Resets a user's Presenz training & preference data so they can start over
// cleanly from onboarding while strictly retaining their account information
// (Better-Auth user/login/email/name/avatar, plan tier, and org membership).
// ─────────────────────────────────────────────────────────────────────────────

import { auth } from "@/lib/auth";
import {
  db,
  pool,
  presenzUserProfiles,
  presenzModulePreferences,
  presenzSessions,
  presenzReadinessHistory,
  presenzUsage,
} from "@/lib/db";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { MODULE_FOCUS_COOKIE } from "@/lib/module-focus";

export async function POST() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Look up the user's profile row (keep core account fields intact)
    const profiles = await db
      .select({ id: presenzUserProfiles.id })
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1);

    const profileId = profiles[0]?.id ?? null;

    // 1. Delete module intake preferences (Recruitment, Development, Learning)
    if (profileId) {
      await db
        .delete(presenzModulePreferences)
        .where(eq(presenzModulePreferences.userProfileId, profileId))
        .catch(() => {});
    }

    // 2. Delete dependent session child records, then sessions themselves
    const userSessions = await db
      .select({ id: presenzSessions.id })
      .from(presenzSessions)
      .where(eq(presenzSessions.clerkUserId, userId));

    const sessionIds = userSessions.map((s) => s.id);
    if (sessionIds.length > 0) {
      await pool
        .query(`DELETE FROM presenz_transcript_turns WHERE session_id = ANY($1::uuid[])`, [sessionIds])
        .catch(() => {});
      await pool
        .query(`DELETE FROM presenz_interview_questions WHERE session_id = ANY($1::uuid[])`, [sessionIds])
        .catch(() => {});
      await pool
        .query(`DELETE FROM presenz_speech_metrics WHERE session_id = ANY($1::uuid[])`, [sessionIds])
        .catch(() => {});
      await pool
        .query(`DELETE FROM presenz_scenario_outcomes WHERE session_id = ANY($1::uuid[])`, [sessionIds])
        .catch(() => {});
    }

    await db
      .delete(presenzSessions)
      .where(eq(presenzSessions.clerkUserId, userId));

    // 3. Delete readiness history, monthly usage counters, and optional legacy progress tables
    await db
      .delete(presenzReadinessHistory)
      .where(eq(presenzReadinessHistory.clerkUserId, userId))
      .catch(() => {});

    await db
      .delete(presenzUsage)
      .where(eq(presenzUsage.clerkUserId, userId))
      .catch(() => {});

    await pool
      .query(`DELETE FROM presenz_resume_analyses WHERE clerk_user_id = $1`, [userId])
      .catch(() => {});

    await pool
      .query(`DELETE FROM public_speaking_progress WHERE user_id = $1`, [userId])
      .catch(() => {});

    // 4. Reset onboarding, goals, scores, and module settings on presenz_user_profiles
    //    while preserving account identity (email, fullName, avatarUrl, planTier, orgId)
    await db
      .update(presenzUserProfiles)
      .set({
        role: null,
        primaryGoal: null,
        activeModules: ["recruitment", "development", "learning"],
        onboardingComplete: false,
        readinessScore: "0",
        recruitmentScore: "0",
        developmentScore: "0",
        learningScore: "0",
        lastActiveAt: null,
        updatedAt: new Date(),
      })
      .where(eq(presenzUserProfiles.clerkUserId, userId));

    // Also clear any optional extended profile columns if present in DB
    await pool
      .query(
        `UPDATE presenz_user_profiles
         SET display_name = NULL,
             job_title = NULL,
             industry = NULL,
             years_experience = NULL,
             location = NULL,
             coaching_goal = NULL,
             target_role = NULL,
             coaching_timeline = NULL,
             biggest_challenge = NULL,
             preferred_modules = NULL,
             preferred_duration = NULL,
             preferred_time = NULL
         WHERE clerk_user_id = $1`,
        [userId]
      )
      .catch(() => {});

    const res = NextResponse.json({ success: true });
    res.cookies.set(MODULE_FOCUS_COOKIE, "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
    });
    return res;
  } catch (err) {
    console.error("[user/reset POST] Error:", err);
    return NextResponse.json(
      { error: "Failed to reset profile data. Please try again." },
      { status: 500 }
    );
  }
}
