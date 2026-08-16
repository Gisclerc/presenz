/**
 * Presenz — Interview Session API
 * Migration 2026-08-09: Replaced Clerk + Supabase with Better-Auth + Drizzle
 *
 * POST /api/landit/interview/session
 * Creates a presenz_sessions record for a new interview session.
 * Returns { sessionId }
 */
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { db, presenzUserProfiles, presenzSessions } from "@/lib/db";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { jobTitle, industry, role, sessionType } = body;

    // Get user profile for FK
    const profiles = await db
      .select({ id: presenzUserProfiles.id })
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1)
      .catch(() => []);

    const userProfileId = profiles[0]?.id ?? null;

    const [newSession] = await db
      .insert(presenzSessions)
      .values({
        clerkUserId: userId,
        userProfileId,
        module: "landit",
        sessionType: sessionType || "behavioral",
        status: "active",
        metadata: {
          job_title: jobTitle,
          industry,
          experience_level: role,
          interview_type: sessionType,
        },
      })
      .returning({ id: presenzSessions.id });

    return NextResponse.json({ sessionId: newSession?.id ?? `local-${Date.now()}` });
  } catch (err) {
    console.error("Session API error:", err);
    return NextResponse.json(
      { sessionId: `local-${Date.now()}`, error: "Session creation failed" },
      { status: 200 } // non-fatal
    );
  }
}
