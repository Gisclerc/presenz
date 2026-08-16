// ─────────────────────────────────────────────────────────────────────────────
// lib/intake-context.ts — Presenz Intake Context Builder
// Sprint: Intake Forms — 2026-08-02
//
// Builds AI system prompt prefixes from saved intake data.
// Injected before role-specific Claude instructions on every API call.
// Max ~200 tokens per prefix.
// ─────────────────────────────────────────────────────────────────────────────

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LandItIntakeData {
  landit_industry?: string;
  landit_target_role?: string;
  landit_experience?: string;
  landit_practice_areas?: string[];
  landit_challenge?: string;
}

export interface OrateIntakeData {
  orate_context?: string;
  orate_audience?: string;
  orate_weaknesses?: string[];
  orate_session_goal?: string;
}

export interface C3STIntakeData {
  c3st_industry?: string;
  c3st_role?: string;
  c3st_pressure_level?: string;
  c3st_scenario_goals?: string[];
}

export type IntakeData = LandItIntakeData | OrateIntakeData | C3STIntakeData;

// ─── Experience label map ─────────────────────────────────────────────────────

const EXPERIENCE_LABELS: Record<string, string> = {
  student: "Student / Intern (0 years)",
  early: "Early Career (1-2 years)",
  building: "Building Momentum (3-5 years)",
  seasoned: "Seasoned Professional (6-10 years)",
  senior: "Senior / Lead (10+ years)",
};

const PRESSURE_LABELS: Record<string, string> = {
  beginner: "Beginner — patient and forgiving opponent",
  intermediate: "Intermediate — opponent pushes back",
  advanced: "Advanced — skeptical and direct opponent",
  expert: "Expert — maximum pressure, no warm-up",
};

// ─── LandIt context builder ───────────────────────────────────────────────────

export function buildLandItContext(data: LandItIntakeData): string {
  const lines: string[] = [];

  if (data.landit_industry) lines.push(`- Industry: ${data.landit_industry}`);
  if (data.landit_target_role) lines.push(`- Target Role: ${data.landit_target_role}`);
  if (data.landit_experience) {
    lines.push(`- Experience Level: ${EXPERIENCE_LABELS[data.landit_experience] ?? data.landit_experience}`);
  }
  if (data.landit_practice_areas?.length) {
    const areas = data.landit_practice_areas
      .map((a) => a.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))
      .join(", ");
    lines.push(`- Practicing Today: ${areas}`);
  }
  if (data.landit_challenge) {
    lines.push(`- Self-Reported Challenge: "${data.landit_challenge}"`);
  }

  if (lines.length === 0) return "";

  return `USER CONTEXT:
${lines.join("\n")}

Use this context to personalize question difficulty, role-specific examples, and feedback framing.
Prioritize addressing their stated challenge when giving feedback.

`;
}

// ─── Orate context builder ────────────────────────────────────────────────────

export function buildOrateContext(data: OrateIntakeData): string {
  const lines: string[] = [];

  if (data.orate_context) {
    const ctx = data.orate_context.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    lines.push(`- Speaking Context: ${ctx}`);
  }
  if (data.orate_audience) {
    const aud = data.orate_audience.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    lines.push(`- Typical Audience: ${aud}`);
  }
  if (data.orate_weaknesses?.length) {
    const weaknesses = data.orate_weaknesses
      .map((w) => w.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))
      .join(", ");
    lines.push(`- Self-Reported Weaknesses: ${weaknesses}`);
  }
  if (data.orate_session_goal) {
    lines.push(`- Session Goal: "${data.orate_session_goal}"`);
  }

  if (lines.length === 0) return "";

  return `USER CONTEXT:
${lines.join("\n")}

Weight your feedback toward their stated weaknesses.
Frame recommendations for their specific audience type.

`;
}

// ─── C3ST context builder ─────────────────────────────────────────────────────

export function buildC3STContext(data: C3STIntakeData): string {
  const lines: string[] = [];

  if (data.c3st_industry) lines.push(`- Industry: ${data.c3st_industry}`);
  if (data.c3st_role) lines.push(`- Role: ${data.c3st_role}`);
  if (data.c3st_pressure_level) {
    lines.push(`- Pressure Preference: ${PRESSURE_LABELS[data.c3st_pressure_level] ?? data.c3st_pressure_level}`);
  }
  if (data.c3st_scenario_goals?.length) {
    const goals = data.c3st_scenario_goals
      .map((g) => g.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))
      .join(", ");
    lines.push(`- Training Goals: ${goals}`);
  }

  if (lines.length === 0) return "";

  return `USER CONTEXT:
${lines.join("\n")}

Calibrate your character's difficulty and response intensity to match their pressure level preference.
Tailor scenario details (companies, dollar amounts, context) to their industry and role where possible.

`;
}
