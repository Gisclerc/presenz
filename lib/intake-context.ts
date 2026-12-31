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

export type PressureLevel = "beginner" | "intermediate" | "advanced" | "expert";

export interface PressureCalibration {
  level: PressureLevel;
  label: string;
  shortDesc: string;
  opponentStyle: string;
  scoringGuidance: string;
  debriefGuidance: string;
  defaultMaxTurns: number;
}

export const PRESSURE_LABELS: Record<PressureLevel, string> = {
  beginner: "Beginner — patient and forgiving opponent",
  intermediate: "Intermediate — opponent pushes back",
  advanced: "Advanced — skeptical and direct opponent",
  expert: "Expert — maximum pressure, no warm-up",
};

const PRESSURE_CALIBRATIONS: Record<PressureLevel, PressureCalibration> = {
  beginner: {
    level: "beginner",
    label: "Beginner",
    shortDesc: "Patient and forgiving opponent",
    opponentStyle:
      "Patient, approachable, and forgiving. Gives the user space to think, avoids aggressive traps or harsh interruptions, offers helpful conversational openings when answers are brief, and warms up quickly when the user stays respectful and clear.",
    scoringGuidance:
      "Grade fairly for a Beginner. Reward foundational calmness, polite clarity, practical de-escalation, and honest effort. Do not penalize for missing advanced executive jargon or complex negotiation maneuvers. Keep feedback encouraging and immediately actionable.",
    debriefGuidance:
      "Frame this debrief for a Beginner building core composure and confidence. Highlight foundational wins clearly and keep next-step improvements practical, supportive, and concrete.",
    defaultMaxTurns: 5,
  },
  intermediate: {
    level: "intermediate",
    label: "Intermediate",
    shortDesc: "Realistic pushback",
    opponentStyle:
      "Realistic, professional, and moderately challenging. Pushes back on vague or weak statements, asks probing follow-up questions, and requires clear specifics before conceding.",
    scoringGuidance:
      "Grade at an Intermediate professional standard. Expect composed delivery under moderate pushback, clear messaging, and practical, context-aware decisions.",
    debriefGuidance:
      "Frame this debrief for an Intermediate practitioner building reliability under pushback. Call out specific phrasing upgrades and strategic adjustments.",
    defaultMaxTurns: 6,
  },
  advanced: {
    level: "advanced",
    label: "Advanced",
    shortDesc: "Skeptical and direct opponent",
    opponentStyle:
      "Skeptical, direct, and high-stakes. Challenges assumptions early, tests composure under friction, resists vague platitudes, and only softens when met with calm accountability and crisp specifics.",
    scoringGuidance:
      "Grade at an Advanced standard. Expect steady composure under direct skepticism, concise high-impact communication, and sharp strategic framing.",
    debriefGuidance:
      "Frame this debrief for an Advanced communicator operating in high-stakes friction. Focus on nuanced composure control, leverage, and decisive execution.",
    defaultMaxTurns: 6,
  },
  expert: {
    level: "expert",
    label: "Expert",
    shortDesc: "Maximum pressure, no warm-up",
    opponentStyle:
      "Maximum pressure, rapid-fire, and unforgiving. Zero warm-up, immediately calls out fluff or deflection, maintains sustained scrutiny, and demands concrete evidence and commanding composure.",
    scoringGuidance:
      "Grade rigorously at an Expert standard. Hold the user to crisp, evidence-backed responses, zero defensiveness, and commanding presence under intense scrutiny.",
    debriefGuidance:
      "Frame this debrief for an Expert performing under peak scrutiny. Be direct, demanding, and exact about pivotal leverage moments.",
    defaultMaxTurns: 6,
  },
};

export function normalizePressureLevel(
  level?: string | null
): PressureLevel | null {
  if (!level || typeof level !== "string") return null;
  const normalized = level.trim().toLowerCase();
  if (
    normalized === "beginner" ||
    normalized === "intermediate" ||
    normalized === "advanced" ||
    normalized === "expert"
  ) {
    return normalized;
  }
  return null;
}

export function getPressureCalibration(
  level?: string | null
): PressureCalibration {
  const normalized = normalizePressureLevel(level) ?? "intermediate";
  return PRESSURE_CALIBRATIONS[normalized];
}

// ─── Recruitment context builder ──────────────────────────────────────────────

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

// ─── Development context builder ──────────────────────────────────────────────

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
    const normalized = normalizePressureLevel(data.c3st_pressure_level);
    const label = normalized
      ? PRESSURE_LABELS[normalized]
      : data.c3st_pressure_level;
    lines.push(`- Pressure Preference: ${label}`);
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
