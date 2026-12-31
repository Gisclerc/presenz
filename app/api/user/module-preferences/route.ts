/**
 * Presenz — Module Preferences API Route
 * Supports Unified Cross-Module Profile Sync (DEC-007) across Recruitment,
 * Development, and Learning so users never re-enter Industry, Role, or Career Level.
 */
import { auth } from "@/lib/auth";
import { db, presenzUserProfiles, pool } from "@/lib/db";
import { logUserActivity, mapDbModuleToActivityModule } from "@/lib/activity";
import {
  experienceToDevelopmentDefaults,
  experienceToPressureLevel,
  normalizePressureLevel,
  pressureLevelToExperience,
  type SharedProfile,
} from "@/lib/intake-context";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

type Module = "recruitment" | "development" | "learning";

type PrefRow = Record<string, unknown>;

const EMPTY_SHARED_PROFILE: SharedProfile = {
  industry: "",
  role: "",
  experience: "",
  pressureLevel: "",
  sourceModule: null,
};

function cleanStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

function getRowTimestamp(row: PrefRow | null): number {
  if (!row) return 0;
  const raw = row.intake_completed_at ?? row.updated_at;
  if (!raw) return 0;
  const ms = new Date(String(raw)).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function buildSharedAndPrefill(
  rows: PrefRow[],
  targetModule: Module
): {
  targetRow: PrefRow | null;
  sharedProfile: SharedProfile;
  prefill: PrefRow | null;
} {
  const recruitmentRow = rows.find((r) => r.module === "recruitment") ?? null;
  const developmentRow = rows.find((r) => r.module === "development") ?? null;
  const learningRow = rows.find((r) => r.module === "learning") ?? null;
  const targetRow = rows.find((r) => r.module === targetModule) ?? null;

  const recInd = cleanStr(recruitmentRow?.recruitment_industry);
  const recRole = cleanStr(recruitmentRow?.recruitment_target_role);
  const recExp = cleanStr(recruitmentRow?.recruitment_experience);
  const recCompleted = Boolean(recruitmentRow?.intake_completed_at);

  const learnInd = cleanStr(learningRow?.learning_industry);
  const learnRole = cleanStr(learningRow?.learning_role);
  const learnPress =
    normalizePressureLevel(cleanStr(learningRow?.learning_pressure_level)) ?? "";
  const learnCompleted = Boolean(learningRow?.intake_completed_at);

  const hasRecData = Boolean(recInd || recRole || recExp);
  const hasLearnData = Boolean(learnInd || learnRole || learnPress);

  // Choose primary order for shared profile resolution
  let preferLearningFirst = false;
  if (targetModule === "learning") {
    preferLearningFirst = learnCompleted || (!recCompleted && hasLearnData);
  } else if (targetModule === "recruitment") {
    preferLearningFirst = !recCompleted && !hasRecData && hasLearnData;
  } else {
    // development: prefer whichever module was explicitly completed more recently
    if (recCompleted && learnCompleted) {
      preferLearningFirst = getRowTimestamp(learningRow) > getRowTimestamp(recruitmentRow);
    } else if (learnCompleted && !recCompleted) {
      preferLearningFirst = true;
    } else if (!hasRecData && hasLearnData) {
      preferLearningFirst = true;
    }
  }

  const industry = preferLearningFirst ? learnInd || recInd : recInd || learnInd;
  const role = preferLearningFirst ? learnRole || recRole : recRole || learnRole;
  const experience = preferLearningFirst
    ? pressureLevelToExperience(learnPress) || recExp
    : recExp || pressureLevelToExperience(learnPress);
  const pressureLevel = preferLearningFirst
    ? learnPress || experienceToPressureLevel(recExp)
    : experienceToPressureLevel(recExp) || learnPress;

  let sourceModule: "recruitment" | "learning" | null = null;
  if (industry || role || experience || pressureLevel) {
    if (preferLearningFirst && hasLearnData) {
      sourceModule = "learning";
    } else if (hasRecData) {
      sourceModule = "recruitment";
    } else if (hasLearnData) {
      sourceModule = "learning";
    }
  }

  const sharedProfile: SharedProfile = {
    industry,
    role,
    experience,
    pressureLevel,
    sourceModule,
  };

  let prefill: PrefRow | null = null;

  if (targetModule === "learning") {
    const carriedFromRecruitment = !learnCompleted && hasRecData;
    const mergedIndustry = learnInd || recInd;
    const mergedRole = learnRole || recRole;
    const mergedPressure = learnPress || experienceToPressureLevel(recExp);

    if (learningRow || mergedIndustry || mergedRole || mergedPressure) {
      prefill = {
        ...(learningRow ?? {}),
        module: "learning",
        learning_industry: mergedIndustry,
        learning_role: mergedRole,
        learning_pressure_level: mergedPressure,
        ...(carriedFromRecruitment ? { synced_from: "recruitment" } : { synced_from: null }),
      };
    }
  } else if (targetModule === "recruitment") {
    const carriedFromLearning = !recCompleted && hasLearnData;
    const mergedIndustry = recInd || learnInd;
    const mergedRole = recRole || learnRole;
    const mergedExp = recExp || pressureLevelToExperience(learnPress);

    if (recruitmentRow || mergedIndustry || mergedRole || mergedExp) {
      prefill = {
        ...(recruitmentRow ?? {}),
        module: "recruitment",
        recruitment_industry: mergedIndustry,
        recruitment_target_role: mergedRole,
        recruitment_experience: mergedExp,
        ...(carriedFromLearning ? { synced_from: "learning" } : { synced_from: null }),
      };
    }
  } else {
    // development
    const hasShared = Boolean(industry || role || experience || pressureLevel);
    const defaults = experienceToDevelopmentDefaults(
      experience || pressureLevelToExperience(pressureLevel)
    );
    const existingContext = cleanStr(developmentRow?.development_context);
    const existingAudience = cleanStr(developmentRow?.development_audience);

    if (developmentRow || hasShared) {
      prefill = {
        ...(developmentRow ?? {}),
        module: "development",
        development_context: existingContext || defaults.development_context,
        development_audience: existingAudience || defaults.development_audience,
        shared_industry: industry,
        shared_role: role,
        shared_experience: experience,
        shared_pressure_level: pressureLevel,
        synced_from: hasShared ? sourceModule : null,
      };
    }
  }

  return { targetRow, sharedProfile, prefill };
}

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
      return NextResponse.json({
        preferences: null,
        sharedProfile: EMPTY_SHARED_PROFILE,
        prefill: null,
      });
    }

    try {
      const result = await pool.query(
        `SELECT * FROM presenz_module_preferences
         WHERE user_profile_id = $1`,
        [profile.id]
      );
      const { targetRow, sharedProfile, prefill } = buildSharedAndPrefill(
        result.rows as PrefRow[],
        targetModule
      );
      return NextResponse.json({
        preferences: targetRow,
        sharedProfile,
        prefill,
      });
    } catch (dbErr) {
      if (getPgErrorCode(dbErr) === "42P01") {
        // Table doesn't exist yet — return empty gracefully
        return NextResponse.json({
          preferences: null,
          sharedProfile: EMPTY_SHARED_PROFILE,
          prefill: null,
        });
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

    const nowIso = new Date().toISOString();

    // Build upsert data for target module
    const upsertData: Record<string, unknown> = {
      user_profile_id: profile.id,
      module: targetModule,
      intake_skipped: intake_skipped ?? false,
      updated_at: nowIso,
    };

    if (!intake_skipped) {
      upsertData.intake_completed_at = nowIso;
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

      // ─── Automatic Cross-Module Propagation (non-destructive) ────────────
      if (!intake_skipped) {
        if (targetModule === "recruitment") {
          const recInd = cleanStr(fields.recruitment_industry);
          const recRole = cleanStr(fields.recruitment_target_role);
          const mappedPressure = experienceToPressureLevel(
            cleanStr(fields.recruitment_experience)
          );

          if (recInd || recRole || mappedPressure) {
            await pool.query(
              `INSERT INTO presenz_module_preferences (
                 user_profile_id,
                 module,
                 intake_skipped,
                 learning_industry,
                 learning_role,
                 learning_pressure_level,
                 updated_at
               )
               VALUES ($1, 'learning', false, $2, $3, $4, $5)
               ON CONFLICT (user_profile_id, module)
               DO UPDATE SET
                 learning_industry = CASE
                   WHEN presenz_module_preferences.intake_completed_at IS NULL
                   THEN COALESCE(NULLIF(EXCLUDED.learning_industry, ''), presenz_module_preferences.learning_industry)
                   ELSE COALESCE(NULLIF(presenz_module_preferences.learning_industry, ''), EXCLUDED.learning_industry)
                 END,
                 learning_role = CASE
                   WHEN presenz_module_preferences.intake_completed_at IS NULL
                   THEN COALESCE(NULLIF(EXCLUDED.learning_role, ''), presenz_module_preferences.learning_role)
                   ELSE COALESCE(NULLIF(presenz_module_preferences.learning_role, ''), EXCLUDED.learning_role)
                 END,
                 learning_pressure_level = CASE
                   WHEN presenz_module_preferences.intake_completed_at IS NULL
                   THEN COALESCE(NULLIF(EXCLUDED.learning_pressure_level, ''), presenz_module_preferences.learning_pressure_level)
                   ELSE COALESCE(NULLIF(presenz_module_preferences.learning_pressure_level, ''), EXCLUDED.learning_pressure_level)
                 END,
                 updated_at = EXCLUDED.updated_at`,
              [
                profile.id,
                recInd || null,
                recRole || null,
                mappedPressure || null,
                nowIso,
              ]
            );
          }
        } else if (targetModule === "learning") {
          const learnInd = cleanStr(fields.learning_industry);
          const learnRole = cleanStr(fields.learning_role);
          const mappedExp = pressureLevelToExperience(
            cleanStr(fields.learning_pressure_level)
          );

          if (learnInd || learnRole || mappedExp) {
            await pool.query(
              `INSERT INTO presenz_module_preferences (
                 user_profile_id,
                 module,
                 intake_skipped,
                 recruitment_industry,
                 recruitment_target_role,
                 recruitment_experience,
                 updated_at
               )
               VALUES ($1, 'recruitment', false, $2, $3, $4, $5)
               ON CONFLICT (user_profile_id, module)
               DO UPDATE SET
                 recruitment_industry = CASE
                   WHEN presenz_module_preferences.intake_completed_at IS NULL
                   THEN COALESCE(NULLIF(EXCLUDED.recruitment_industry, ''), presenz_module_preferences.recruitment_industry)
                   ELSE COALESCE(NULLIF(presenz_module_preferences.recruitment_industry, ''), EXCLUDED.recruitment_industry)
                 END,
                 recruitment_target_role = CASE
                   WHEN presenz_module_preferences.intake_completed_at IS NULL
                   THEN COALESCE(NULLIF(EXCLUDED.recruitment_target_role, ''), presenz_module_preferences.recruitment_target_role)
                   ELSE COALESCE(NULLIF(presenz_module_preferences.recruitment_target_role, ''), EXCLUDED.recruitment_target_role)
                 END,
                 recruitment_experience = CASE
                   WHEN presenz_module_preferences.intake_completed_at IS NULL
                   THEN COALESCE(NULLIF(EXCLUDED.recruitment_experience, ''), presenz_module_preferences.recruitment_experience)
                   ELSE COALESCE(NULLIF(presenz_module_preferences.recruitment_experience, ''), EXCLUDED.recruitment_experience)
                 END,
                 updated_at = EXCLUDED.updated_at`,
              [
                profile.id,
                learnInd || null,
                learnRole || null,
                mappedExp || null,
                nowIso,
              ]
            );
          }
        }
      }

      // Fetch all module rows to return updated sharedProfile + prefill
      const allRowsResult = await pool.query(
        `SELECT * FROM presenz_module_preferences WHERE user_profile_id = $1`,
        [profile.id]
      );
      const { sharedProfile, prefill } = buildSharedAndPrefill(
        allRowsResult.rows as PrefRow[],
        targetModule
      );

      await logUserActivity({
        userId,
        module: mapDbModuleToActivityModule(targetModule),
        service: "onboarding",
        action: "updated",
        title: "Saved module preferences",
        metadata: { intakeSkipped: Boolean(intake_skipped) },
      });

      return NextResponse.json({
        preferences: result.rows[0],
        sharedProfile,
        prefill,
      });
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
