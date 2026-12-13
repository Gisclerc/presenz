import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/sessions/[sessionId]
 * Returns single session by id with full conversationHistory
 * Auth required + ownership check
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }



    // Query for session with ownership check
    const result = await pool.query(
      `SELECT 
        id, 
        module, 
        topic_or_scenario, 
        status, 
        turn_count, 
        overall_score,
        conversation_history,
        feedback,
        created_at,
        completed_at,
        metadata
       FROM presenz_sessions 
       WHERE id = $1 AND clerk_user_id = $2`,
      [sessionId, userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const parseJsonSafe = <T,>(value: unknown, fallback: T): T => {
      if (value === null || value === undefined) return fallback;
      if (typeof value === "string") {
        try {
          return JSON.parse(value) as T;
        } catch {
          return fallback;
        }
      }
      return value as T;
    };

    const row = result.rows[0];
    const sessionData = {
      id: row.id,
      module: row.module,
      topicOrScenario: row.topic_or_scenario,
      status: row.status,
      turnCount: row.turn_count,
      finalScore: row.overall_score ? parseFloat(row.overall_score) : null,
      conversationHistory: parseJsonSafe(row.conversation_history, []),
      consolidatedSummary: parseJsonSafe(row.feedback, null),
      createdAt: row.created_at,
      completedAt: row.completed_at,
      metadata: parseJsonSafe(row.metadata, {}),
    };

    return NextResponse.json(sessionData);
  } catch (err) {
    console.error("Session detail error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
