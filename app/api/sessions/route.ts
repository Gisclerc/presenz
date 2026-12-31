import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

const VALID_MODULES = new Set(["recruitment", "development", "learning"]);

/**
 * GET /api/sessions
 * Returns sessions for authenticated user across all modules.
 * Optional query params:
 *   - limit: integer 1..50 (default 5)
 *   - module: "recruitment" | "development" | "learning"
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawLimit = searchParams.get("limit");
    const parsedLimit = rawLimit ? parseInt(rawLimit, 10) : 5;
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(50, parsedLimit)
        : 5;

    const rawModule = searchParams.get("module");
    const moduleFilter =
      rawModule && VALID_MODULES.has(rawModule) ? rawModule : null;

    const result = moduleFilter
      ? await pool.query(
          `SELECT 
            id, 
            module, 
            topic_or_scenario, 
            status, 
            turn_count, 
            overall_score, 
            created_at 
           FROM presenz_sessions 
           WHERE clerk_user_id = $1 AND module = $2
           ORDER BY created_at DESC 
           LIMIT $3`,
          [userId, moduleFilter, limit]
        )
      : await pool.query(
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
           LIMIT $2`,
          [userId, limit]
        );

    const sessions = result.rows.map((row: Record<string, unknown>) => ({
      id: row.id,
      module: row.module,
      topicOrScenario: row.topic_or_scenario,
      status: row.status,
      turnCount: row.turn_count,
      finalScore:
        row.overall_score !== null && row.overall_score !== undefined
          ? parseFloat(String(row.overall_score))
          : null,
      createdAt: row.created_at,
    }));

    return NextResponse.json({ sessions });
  } catch (err) {
    console.error("Sessions list error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
