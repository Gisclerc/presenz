import { pool } from "@/lib/db";

export type ActivityModule =
  | "recruitment"
  | "development"
  | "learning"
  | "account";

export type ActivityService =
  | "mock_interview"
  | "resume_analysis"
  | "cover_letter"
  | "salary_research"
  | "speech_drill"
  | "learning_simulation"
  | "visual_analysis"
  | "onboarding"
  | "profile_update";

export const ACTIVITY_MODULE_LABELS: Record<ActivityModule, string> = {
  recruitment: "Recruitment",
  development: "Development",
  learning: "Learning",
  account: "Account",
};

export const ACTIVITY_SERVICE_LABELS: Record<ActivityService, string> = {
  mock_interview: "Mock Interview",
  resume_analysis: "Resume Analysis",
  cover_letter: "Cover Letter",
  salary_research: "Salary Research",
  speech_drill: "Speech Drill",
  learning_simulation: "Learning Simulation",
  visual_analysis: "Visual Analysis",
  onboarding: "Onboarding",
  profile_update: "Profile Update",
};

export const ACTIVITY_SERVICE_DEFAULT_MODULE: Record<
  ActivityService,
  ActivityModule
> = {
  mock_interview: "recruitment",
  resume_analysis: "recruitment",
  cover_letter: "recruitment",
  salary_research: "recruitment",
  speech_drill: "development",
  learning_simulation: "learning",
  visual_analysis: "development",
  onboarding: "account",
  profile_update: "account",
};

export const CORE_TRACKED_SERVICES: ActivityService[] = [
  "mock_interview",
  "speech_drill",
  "learning_simulation",
  "resume_analysis",
  "cover_letter",
  "salary_research",
  "visual_analysis",
];

export function mapDbModuleToActivityModule(
  dbModule: string | null | undefined
): ActivityModule {
  const normalized = (dbModule ?? "").trim().toLowerCase();
  if (normalized === "landit" || normalized === "recruitment") {
    return "recruitment";
  }
  if (normalized === "orate" || normalized === "development") {
    return "development";
  }
  if (normalized === "c3st" || normalized === "learning") {
    return "learning";
  }
  return "account";
}

export function getActivityModuleLabel(mod: string): string {
  if (mod in ACTIVITY_MODULE_LABELS) {
    return ACTIVITY_MODULE_LABELS[mod as ActivityModule];
  }
  return "Account";
}

export function getActivityServiceLabel(service: string): string {
  if (service in ACTIVITY_SERVICE_LABELS) {
    return ACTIVITY_SERVICE_LABELS[service as ActivityService];
  }
  return service
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const MAX_TITLE_LENGTH = 160;
const MAX_METADATA_VALUE_LENGTH = 200;
const MAX_METADATA_JSON_LENGTH = 2048;

const BLOCKED_METADATA_KEY_PATTERN =
  /(resume|transcript|audio|base64|password|secret|token|apikey|api_key|cookie|authorization|private|keyframe)/i;

function sanitizeTitle(title: string | null | undefined): string | null {
  if (typeof title !== "string") return null;
  const collapsed = title.replace(/\s+/g, " ").trim();
  if (!collapsed) return null;
  if (collapsed.length <= MAX_TITLE_LENGTH) return collapsed;
  return `${collapsed.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

function sanitizeMetadata(
  metadata: Record<string, unknown> | null | undefined
): Record<string, string | number | boolean | null> | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (!key || BLOCKED_METADATA_KEY_PATTERN.test(key)) continue;
    if (value === null || value === undefined) continue;
    if (typeof value === "boolean") {
      safe[key] = value;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      safe[key] = Math.round(value * 100) / 100;
    } else if (typeof value === "string") {
      const cleaned = value.replace(/\s+/g, " ").trim();
      if (cleaned) {
        safe[key] =
          cleaned.length <= MAX_METADATA_VALUE_LENGTH
            ? cleaned
            : `${cleaned.slice(0, MAX_METADATA_VALUE_LENGTH - 1)}…`;
      }
    }
  }

  if (Object.keys(safe).length === 0) return null;

  try {
    const serialized = JSON.stringify(safe);
    if (serialized.length > MAX_METADATA_JSON_LENGTH) {
      return null;
    }
  } catch {
    return null;
  }

  return safe;
}

let ensureActivityTablePromise: Promise<void> | null = null;

export async function ensureActivityTable(): Promise<void> {
  if (!ensureActivityTablePromise) {
    ensureActivityTablePromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS presenz_user_activity (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id TEXT NOT NULL,
          module TEXT NOT NULL,
          service TEXT NOT NULL,
          action TEXT NOT NULL,
          title TEXT,
          score NUMERIC(5,2),
          duration_seconds INTEGER,
          metadata JSONB,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS presenz_user_activity_user_created_idx
          ON presenz_user_activity (user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS presenz_user_activity_module_service_idx
          ON presenz_user_activity (module, service, created_at DESC);
        CREATE INDEX IF NOT EXISTS presenz_user_activity_created_idx
          ON presenz_user_activity (created_at DESC);
      `);
    })().catch((err) => {
      ensureActivityTablePromise = null;
      throw err;
    });
  }

  return ensureActivityTablePromise;
}

export interface LogUserActivityParams {
  userId: string;
  module: ActivityModule;
  service: ActivityService;
  action: string;
  title?: string | null;
  score?: number | null;
  durationSeconds?: number | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Records a lightweight service-level event in presenz_user_activity.
 * Strictly non-blocking & fail-safe: NEVER throws or breaks a user API request.
 */
export async function logUserActivity(
  params: LogUserActivityParams
): Promise<void> {
  try {
    const userId = typeof params.userId === "string" ? params.userId.trim() : "";
    const action = typeof params.action === "string" ? params.action.trim() : "";
    if (!userId || !action) return;

    const safeTitle = sanitizeTitle(params.title);
    const safeScore =
      typeof params.score === "number" && Number.isFinite(params.score)
        ? Math.max(0, Math.min(100, Math.round(params.score * 100) / 100))
        : null;
    const safeDuration =
      typeof params.durationSeconds === "number" &&
      Number.isFinite(params.durationSeconds) &&
      params.durationSeconds >= 0
        ? Math.round(params.durationSeconds)
        : null;
    const safeMetadata = sanitizeMetadata(params.metadata);

    await ensureActivityTable();

    await pool.query(
      `INSERT INTO presenz_user_activity (
         user_id,
         module,
         service,
         action,
         title,
         score,
         duration_seconds,
         metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        userId,
        params.module,
        params.service,
        action.slice(0, 64),
        safeTitle,
        safeScore !== null ? safeScore.toFixed(2) : null,
        safeDuration,
        safeMetadata ? JSON.stringify(safeMetadata) : null,
      ]
    );
  } catch (err) {
    console.warn("[presenz/activity] Non-fatal activity logging error:", err);
  }
}
