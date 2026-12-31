/**
 * Presenz — Interview Session API
 * Migration 2026-08-09: Replaced Clerk + Supabase with Better-Auth + Drizzle
 *
 * POST  /api/recruitment/interview/session — creates a presenz_sessions record
 * PATCH /api/recruitment/interview/session — persists final scores, records & completion
 */
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { db, pool, presenzUserProfiles, presenzSessions } from "@/lib/db";
import { logUserActivity } from "@/lib/activity";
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
        module: "recruitment",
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

    await logUserActivity({
      userId,
      module: "recruitment",
      service: "mock_interview",
      action: "started",
      title: topicLabel,
      metadata: newSession?.id
        ? { sessionId: newSession.id, sessionType: typeLabel }
        : { sessionType: typeLabel },
    });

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
      nonverbalAnalysis,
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

    const updatedRows = await db
      .update(presenzSessions)
      .set(updateFields)
      .where(
        and(
          eq(presenzSessions.id, sessionId),
          eq(presenzSessions.clerkUserId, userId)
        )
      )
      .returning({ topicOrScenario: presenzSessions.topicOrScenario });

    // Non-destructive JSONB merge if nonverbalAnalysis is supplied via PATCH
    if (nonverbalAnalysis && typeof nonverbalAnalysis === "object") {
      const nvScore =
        typeof (nonverbalAnalysis as { overallScore?: unknown }).overallScore === "number"
          ? (nonverbalAnalysis as { overallScore: number }).overallScore
          : null;
      await pool.query(
        `UPDATE presenz_sessions
         SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('nonverbalAnalysis', $1::jsonb),
             subscores = CASE
               WHEN $2::numeric IS NOT NULL
               THEN COALESCE(subscores, '{}'::jsonb) || jsonb_build_object('nonverbal', $2::numeric)
               ELSE subscores
             END
         WHERE id = $3 AND clerk_user_id = $4`,
        [JSON.stringify(nonverbalAnalysis), nvScore, sessionId, userId]
      );
    }

    // Recalculate live Recruitment and overall Readiness score when completed or scored
    const shouldRecalculate =
      status === "completed" ||
      (typeof overallScore === "number" &&
        Number.isFinite(overallScore) &&
        status !== "abandoned");

    if (shouldRecalculate) {
      try {
        const avgResult = await pool.query(
          `SELECT AVG(overall_score)::float AS avg_score
           FROM presenz_sessions
           WHERE clerk_user_id = $1
             AND module = 'recruitment'
             AND overall_score IS NOT NULL`,
          [userId]
        );

        const rawAvg = avgResult.rows[0]?.avg_score;
        const hasAvg = typeof rawAvg === "number" && Number.isFinite(rawAvg);

        const profileResult = await pool.query(
          `SELECT recruitment_score, development_score, learning_score
           FROM presenz_user_profiles
           WHERE clerk_user_id = $1
           LIMIT 1`,
          [userId]
        );

        if (profileResult.rows.length > 0) {
          const prof = profileResult.rows[0];
          const prevRecruitment = parseFloat(prof.recruitment_score ?? "0") || 0;
          const newRecruitment = hasAvg
            ? Math.round(rawAvg * 100) / 100
            : prevRecruitment;
          const developmentScore = parseFloat(prof.development_score ?? "0") || 0;
          const learningScore = parseFloat(prof.learning_score ?? "0") || 0;
          const readinessScore =
            Math.round(
              (newRecruitment * 0.4 + developmentScore * 0.35 + learningScore * 0.25) * 100
            ) / 100;
          const delta = Math.round((newRecruitment - prevRecruitment) * 100) / 100;

          await pool.query(
            `UPDATE presenz_user_profiles
             SET recruitment_score = $1,
                 readiness_score = $2,
                 last_active_at = now(),
                 updated_at = now()
             WHERE clerk_user_id = $3`,
            [newRecruitment.toFixed(2), readinessScore.toFixed(2), userId]
          );

          await pool.query(
            `INSERT INTO presenz_readiness_history
               (clerk_user_id, module, score, delta, trigger_session_id, recorded_at)
             VALUES ($1, 'recruitment', $2, $3, $4, now())`,
            [userId, newRecruitment.toFixed(2), delta.toFixed(2), sessionId]
          );
        }
      } catch (readinessErr) {
        console.error("Readiness recalculation error (non-fatal):", readinessErr);
      }
    }

    if (status === "completed") {
      await logUserActivity({
        userId,
        module: "recruitment",
        service: "mock_interview",
        action: "completed",
        title: updatedRows[0]?.topicOrScenario || "Mock Interview",
        score:
          typeof overallScore === "number" && Number.isFinite(overallScore)
            ? overallScore
            : null,
        durationSeconds:
          typeof durationSeconds === "number" && Number.isFinite(durationSeconds)
            ? Math.max(0, Math.round(durationSeconds))
            : null,
        metadata: { sessionId },
      });
    }

    return NextResponse.json({ saved: true, sessionId });
  } catch (err) {
    console.error("Session API PATCH error:", err);
    return NextResponse.json(
      { saved: false, error: "Session update failed" },
      { status: 200 } // non-fatal
    );
  }
}
