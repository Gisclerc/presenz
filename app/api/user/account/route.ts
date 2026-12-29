// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/user/account
//
// Permanently deletes the authenticated user's Presenz training records,
// profile, and Better-Auth account/session rows. Requires explicit
// `{ confirmation: "DELETE" }` confirmation payload.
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
import { MODULE_FOCUS_COOKIE } from "@/lib/module-focus";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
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

    if (body.confirmation !== "DELETE") {
      return NextResponse.json(
        { error: "Type DELETE to confirm account deletion." },
        { status: 400 }
      );
    }

    // 1. Look up user profile row
    const profiles = await db
      .select({ id: presenzUserProfiles.id })
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1);

    const profileId = profiles[0]?.id ?? null;

    // 2. Delete module preferences
    if (profileId) {
      await db
        .delete(presenzModulePreferences)
        .where(eq(presenzModulePreferences.userProfileId, profileId))
        .catch(() => {});
    }

    // 3. Delete dependent session child records, then sessions
    const userSessions = await db
      .select({ id: presenzSessions.id })
      .from(presenzSessions)
      .where(eq(presenzSessions.clerkUserId, userId));

    const sessionIds = userSessions.map((s) => s.id);
    if (sessionIds.length > 0) {
      await pool
        .query(
          `DELETE FROM presenz_transcript_turns WHERE session_id = ANY($1::uuid[])`,
          [sessionIds]
        )
        .catch(() => {});
      await pool
        .query(
          `DELETE FROM presenz_interview_questions WHERE session_id = ANY($1::uuid[])`,
          [sessionIds]
        )
        .catch(() => {});
      await pool
        .query(
          `DELETE FROM presenz_speech_metrics WHERE session_id = ANY($1::uuid[])`,
          [sessionIds]
        )
        .catch(() => {});
      await pool
        .query(
          `DELETE FROM presenz_scenario_outcomes WHERE session_id = ANY($1::uuid[])`,
          [sessionIds]
        )
        .catch(() => {});
    }

    await db
      .delete(presenzSessions)
      .where(eq(presenzSessions.clerkUserId, userId));

    // 4. Delete readiness history, monthly usage, resume analyses, and legacy progress
    await db
      .delete(presenzReadinessHistory)
      .where(eq(presenzReadinessHistory.clerkUserId, userId))
      .catch(() => {});

    await db
      .delete(presenzUsage)
      .where(eq(presenzUsage.clerkUserId, userId))
      .catch(() => {});

    await pool
      .query(`DELETE FROM presenz_resume_analyses WHERE clerk_user_id = $1`, [
        userId,
      ])
      .catch(() => {});

    await pool
      .query(`DELETE FROM public_speaking_progress WHERE user_id = $1`, [userId])
      .catch(() => {});

    await pool
      .query(`DELETE FROM presenz_user_activity WHERE user_id = $1`, [userId])
      .catch(() => {});

    // 5. Delete Presenz profile row
    await db
      .delete(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId));

    // 6. Delete Better-Auth sessions, accounts, and user row
    await pool.query(`DELETE FROM "session" WHERE "userId" = $1`, [userId]);
    await pool.query(`DELETE FROM "account" WHERE "userId" = $1`, [userId]);
    await pool.query(`DELETE FROM "user" WHERE "id" = $1`, [userId]);

    const res = NextResponse.json({ success: true });
    res.cookies.set(MODULE_FOCUS_COOKIE, "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
    });
    return res;
  } catch (err) {
    console.error("[user/account DELETE] Error:", err);
    return NextResponse.json(
      { error: "Failed to delete account. Please try again." },
      { status: 500 }
    );
  }
}
