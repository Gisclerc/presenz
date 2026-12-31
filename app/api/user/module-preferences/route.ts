/**
 * Presenz — Module Preferences API Route
 * Migration 2026-08-09: Replaced Clerk auth() + Supabase with Better-Auth + Drizzle
 *
 * NOTE: presenz_module_preferences table is not in the current Drizzle schema
 * because it wasn't in the original schema.sql. Keeping raw SQL via pool until
 * the table is formally added to the Drizzle schema.
 * TODO: Add presenz_module_preferences to lib/db/schema.ts
 */
import { auth } from "@/lib/auth";
import { db, presenzUserProfiles, pool } from "@/lib/db";
import { logUserActivity, mapDbModuleToActivityModule } from "@/lib/activity";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

type Module = "recruitment" | "development" | "learning";

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  if (typeof e.code === "string") return e.code;
  if (e.cause && typeof e.cause.code === "string") return e.cause.code;
  return undefined;
}

async function ensureModulePreferencesTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS presenz_module_preferences (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_profile_id uuid NOT NULL,
      module text NOT NULL,
      intake_skipped boolean NOT NULL DEFAULT false,
      intake_completed_at timestamptz,
      recruitment_industry text,
      recruitment_target_role text,
      recruitment_experience text,
      recruitment_practice_areas text[],
      recruitment_challenge text,
      development_context text,
      development_audience text,
      development_weaknesses text[],
      development_session_goal text,
      learning_industry text,
      learning_role text,
      learning_pressure_level text,
      learning_scenario_goals text[],
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (user_profile_id, module)
    );
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS presenz_module_preferences_user_module_idx
    ON presenz_module_preferences (user_profile_id, module);
  `);
}

async function getUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id || null;
}

// ─── GET ──────────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const targetModule = req.nextUrl.searchParams.get("module") as Module | null;
    if (!targetModule || !["recruitment", "development", "learning"].includes(targetModule)) {
      return NextResponse.json(
        { error: "Invalid module. Expected: recruitment | development | learning" },
        { status: 400 }
      );
    }

    // Resolve user profile
    const profiles = await db
      .select({ id: presenzUserProfiles.id })
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1);

    const profile = profiles[0];
    if (!profile) {
      return NextResponse.json({ preferences: null });
    }

    try {
      const result = await pool.query(
        `SELECT * FROM presenz_module_preferences
         WHERE user_profile_id = $1 AND module = $2
         LIMIT 1`,
        [profile.id, targetModule]
      );
      return NextResponse.json({ preferences: result.rows[0] ?? null });
    } catch (dbErr) {
      if (getPgErrorCode(dbErr) === "42P01") {
        // Table doesn't exist yet — return empty gracefully
        return NextResponse.json({ preferences: null });
      }
      console.error("[module-preferences GET] DB error:", dbErr);
      return NextResponse.json({ error: "Failed to load module preferences" }, { status: 500 });
    }
  } catch (err) {
    console.error("[module-preferences GET] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ─── POST ─────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const userId = await getUserId();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { module: targetModule, intake_skipped, ...fields } = body;

    if (!targetModule || !["recruitment", "development", "learning"].includes(targetModule)) {
      return NextResponse.json(
        { error: "Invalid module. Expected: recruitment | development | learning" },
        { status: 400 }
      );
    }

    // Resolve user profile
    const profiles = await db
      .select({ id: presenzUserProfiles.id })
      .from(presenzUserProfiles)
      .where(eq(presenzUserProfiles.clerkUserId, userId))
      .limit(1);

    const profile = profiles[0];
    if (!profile) {
      return NextResponse.json({ error: "User profile not found" }, { status: 404 });
    }

    // Build upsert data — same fields as original
    const upsertData: Record<string, unknown> = {
      user_profile_id: profile.id,
      module: targetModule,
      intake_skipped: intake_skipped ?? false,
      updated_at: new Date().toISOString(),
    };

    if (!intake_skipped) {
      upsertData.intake_completed_at = new Date().toISOString();
    }

    if (targetModule === "recruitment") {
      if (fields.recruitment_industry !== undefined) upsertData.recruitment_industry = fields.recruitment_industry;
      if (fields.recruitment_target_role !== undefined) upsertData.recruitment_target_role = fields.recruitment_target_role;
      if (fields.recruitment_experience !== undefined) upsertData.recruitment_experience = fields.recruitment_experience;
      if (fields.recruitment_practice_areas !== undefined) upsertData.recruitment_practice_areas = fields.recruitment_practice_areas;
      if (fields.recruitment_challenge !== undefined) upsertData.recruitment_challenge = fields.recruitment_challenge;
    } else if (targetModule === "development") {
      if (fields.development_context !== undefined) upsertData.development_context = fields.development_context;
      if (fields.development_audience !== undefined) upsertData.development_audience = fields.development_audience;
      if (fields.development_weaknesses !== undefined) upsertData.development_weaknesses = fields.development_weaknesses;
      if (fields.development_session_goal !== undefined) upsertData.development_session_goal = fields.development_session_goal;
    } else if (targetModule === "learning") {
      if (fields.learning_industry !== undefined) upsertData.learning_industry = fields.learning_industry;
      if (fields.learning_role !== undefined) upsertData.learning_role = fields.learning_role;
      if (fields.learning_pressure_level !== undefined) upsertData.learning_pressure_level = fields.learning_pressure_level;
      if (fields.learning_scenario_goals !== undefined) upsertData.learning_scenario_goals = fields.learning_scenario_goals;
    }

    const cols = Object.keys(upsertData);
    const vals = Object.values(upsertData);
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
    const updateCols = cols
      .filter((c) => c !== "user_profile_id" && c !== "module")
      .map((c) => `${c} = EXCLUDED.${c}`)
      .join(", ");
    const upsertSql = `INSERT INTO presenz_module_preferences (${cols.join(", ")})
         VALUES (${placeholders})
         ON CONFLICT (user_profile_id, module)
         DO UPDATE SET ${updateCols}
         RETURNING *`;

    try {
      let result;
      try {
        result = await pool.query(upsertSql, vals);
      } catch (dbErr) {
        console.error("[module-preferences POST] DB error:", dbErr);
        if (getPgErrorCode(dbErr) === "42P01") {
          await ensureModulePreferencesTable();
          result = await pool.query(upsertSql, vals);
        } else {
          throw dbErr;
        }
      }

      await logUserActivity({
        userId,
        module: mapDbModuleToActivityModule(targetModule),
        service: "onboarding",
        action: "updated",
        title: "Saved module preferences",
        metadata: { intakeSkipped: Boolean(intake_skipped) },
      });

      return NextResponse.json({ preferences: result.rows[0] });
    } catch (dbErr) {
      console.error("[module-preferences POST] Persistent DB failure:", dbErr);
      return NextResponse.json(
        { error: "Failed to save module preferences" },
        { status: 500 }
      );
    }
  } catch (err) {
    console.error("[module-preferences POST] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
