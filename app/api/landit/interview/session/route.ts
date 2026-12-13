/**
 * Presenz — Interview Session API
 * Migration 2026-08-09: Replaced Clerk + Supabase with Better-Auth + Drizzle
 *
 * POST  /api/landit/interview/session — creates a presenz_sessions record
 * PATCH /api/landit/interview/session — persists final scores, records & completion
 */
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { db, presenzUserProfiles, presenzSessions } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { jobTitle, industry, role, sessionType } = body;

    const profiles = await db
      .select({ id: presenzUserProfiles.id })
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1)
      .catch(() => []);

    const userProfileId = profiles[0]?.id ?? null;
    const typeLabel = sessionType || "behavioral";
    const topicLabel = jobTitle ? `${jobTitle} (${typeLabel})` : `Mock Interview (${typeLabel})`;

    const [newSession] = await db
      .insert(presenzSessions)
      .values({
        clerkUserId: userId,
        userProfileId,
        module: "landit",
        sessionType: typeLabel,
        topicOrScenario: topicLabel,
        status: "active",
        lastActivityAt: new Date(),
        metadata: {
          job_title: jobTitle,
          industry,
          experience_level: role,
          interview_type: typeLabel,
        },
      })
      .returning({ id: presenzSessions.id });

    return NextResponse.json({ sessionId: newSession?.id ?? `local-${Date.now()}` });
  } catch (err) {
    console.error("Session API POST error:", err);
    return NextResponse.json(
      { sessionId: `local-${Date.now()}`, error: "Session creation failed" },
      { status: 200 } // non-fatal
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      sessionId,
      status,
      durationSeconds,
      overallScore,
      subscores,
      records,
      conversationHistory,
      consolidatedSummary,
    } = body;

    if (!sessionId || typeof sessionId !== "string" || !UUID_REGEX.test(sessionId)) {
      return NextResponse.json({ saved: false, reason: "non-persistent session id" });
    }

    const updateFields: Record<string, unknown> = {
      lastActivityAt: new Date(),
    };

    if (status !== undefined) {
      updateFields.status = status === "abandoned" ? "abandoned" : "completed";
      updateFields.completedAt = new Date();
    }

    if (typeof durationSeconds === "number" && Number.isFinite(durationSeconds)) {
      updateFields.durationSeconds = Math.max(0, Math.round(durationSeconds));
    }

    if (typeof overallScore === "number" && Number.isFinite(overallScore)) {
      const scoreStr = overallScore.toFixed(2);
      updateFields.overallScore = scoreStr;
      updateFields.score = scoreStr;
    }

    if (subscores !== undefined) {
      updateFields.subscores = subscores ?? null;
    }

    if (Array.isArray(records)) {
      updateFields.turnCount = records.length;
      updateFields.aiFeedback = records;
    }

    if (Array.isArray(conversationHistory)) {
      updateFields.conversationHistory = conversationHistory;
    }

    if (consolidatedSummary && typeof consolidatedSummary === "object") {
      updateFields.feedback = consolidatedSummary;
    }

    await db
      .update(presenzSessions)
      .set(updateFields)
      .where(
        and(
          eq(presenzSessions.id, sessionId),
          eq(presenzSessions.clerkUserId, userId)
        )
      );

    return NextResponse.json({ saved: true, sessionId });
  } catch (err) {
    console.error("Session API PATCH error:", err);
    return NextResponse.json(
      { saved: false, error: "Session update failed" },
      { status: 200 } // non-fatal
    );
  }
}
