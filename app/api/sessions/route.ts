import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/sessions
 * Returns last 5 sessions for authenticated user across all modules
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Query presenz_sessions for the user (order by created_at DESC, limit 5)
    const result = await pool.query(
      `SELECT 
        id, 
        module, 
        topic_or_scenario, 
        status, 
        turn_count, 
        overall_score, 
        created_at 
       FROM presenz_sessions 
       WHERE clerk_user_id = $1 
       ORDER BY created_at DESC 
       LIMIT 5`,
      [userId]
    );

    const sessions = result.rows.map((row: any) => ({
      id: row.id,
      module: row.module,
      topicOrScenario: row.topic_or_scenario,
      status: row.status,
      turnCount: row.turn_count,
      finalScore: row.overall_score ? parseFloat(row.overall_score) : null,
      createdAt: row.created_at,
    }));

    return NextResponse.json({ sessions });
  } catch (err) {
    console.error("Sessions list error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
