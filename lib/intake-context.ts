// ─────────────────────────────────────────────────────────────────────────────
// lib/intake-context.ts — Presenz Intake Context Builder
// Sprint: Intake Forms — 2026-08-02
//
// Builds AI system prompt prefixes from saved intake data.
// Injected before role-specific Claude instructions on every API call.
// Max ~200 tokens per prefix.
// ─────────────────────────────────────────────────────────────────────────────

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RecruitmentIntakeData {
  recruitment_industry?: string;
  recruitment_target_role?: string;
  recruitment_experience?: string;
  recruitment_practice_areas?: string[];
  recruitment_challenge?: string;
}

export interface DevelopmentIntakeData {
  development_context?: string;
  development_audience?: string;
  development_weaknesses?: string[];
  development_session_goal?: string;
  shared_industry?: string;
  shared_role?: string;
  shared_experience?: string;
  shared_pressure_level?: string;
}

export interface LearningIntakeData {
  learning_industry?: string;
  learning_role?: string;
  learning_pressure_level?: string;
  learning_scenario_goals?: string[];
}

export type IntakeData = RecruitmentIntakeData | DevelopmentIntakeData | LearningIntakeData;

export interface SharedProfile {
  industry: string;
  role: string;
  experience: string;
  pressureLevel: string;
  sourceModule: "recruitment" | "learning" | null;
}

// ─── Unified Industry List ────────────────────────────────────────────────────

export const PRESENZ_INDUSTRIES: readonly string[] = [
  "Technology / Software",
  "Security & Public Safety",
  "Healthcare",
  "Finance / Banking",
  "Hospitality & Retail",
  "Government / Public Sector",
  "Trades & Logistics",
  "Education",
  "Consulting",
  "Sales",
  "Marketing",
  "Operations",
  "Product Management",
  "Design / UX",
  "Data / Analytics",
  "Legal",
  "Real Estate",
  "Nonprofit / Community",
  "Other",
];

// ─── Experience label map ─────────────────────────────────────────────────────

export const EXPERIENCE_LABELS: Record<string, string> = {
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

// ─── Cross-Module Bidirectional Mapping Helpers ───────────────────────────────

export function experienceToPressureLevel(
  experience?: string | null
): PressureLevel | "" {
  if (!experience || typeof experience !== "string") return "";
  switch (experience.trim().toLowerCase()) {
    case "student":
    case "early":
      return "beginner";
    case "building":
      return "intermediate";
    case "seasoned":
      return "advanced";
    case "senior":
      return "expert";
    default:
      return "";
  }
}

export function pressureLevelToExperience(pressure?: string | null): string {
  const normalized = normalizePressureLevel(pressure);
  switch (normalized) {
    case "beginner":
      return "early";
    case "intermediate":
      return "building";
    case "advanced":
      return "seasoned";
    case "expert":
      return "senior";
    default:
      return "";
  }
}

export function experienceToDevelopmentDefaults(experience?: string | null): {
  development_audience: string;
  development_context: string;
} {
  if (!experience || typeof experience !== "string") {
    return { development_audience: "", development_context: "" };
  }
  switch (experience.trim().toLowerCase()) {
    case "student":
    case "early":
      return { development_audience: "peers", development_context: "everyday" };
    case "building":
      return { development_audience: "peers", development_context: "presentation" };
    case "seasoned":
      return { development_audience: "clients", development_context: "presentation" };
    case "senior":
      return { development_audience: "executives", development_context: "pitch" };
    default:
      return { development_audience: "", development_context: "" };
  }
}

// ─── Recruitment context builder ──────────────────────────────────────────────

export function buildRecruitmentContext(data: RecruitmentIntakeData): string {
  const lines: string[] = [];

  if (data.recruitment_industry) lines.push(`- Industry: ${data.recruitment_industry}`);
  if (data.recruitment_target_role) lines.push(`- Target Role: ${data.recruitment_target_role}`);
  if (data.recruitment_experience) {
    lines.push(`- Experience Level: ${EXPERIENCE_LABELS[data.recruitment_experience] ?? data.recruitment_experience}`);
  }
  if (data.recruitment_practice_areas?.length) {
    const areas = data.recruitment_practice_areas
      .map((a) => a.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))
      .join(", ");
    lines.push(`- Practicing Today: ${areas}`);
  }
  if (data.recruitment_challenge) {
    lines.push(`- Self-Reported Challenge: "${data.recruitment_challenge}"`);
  }

  if (lines.length === 0) return "";

  return `USER CONTEXT:
${lines.join("\n")}

Use this context to personalize question difficulty, role-specific examples, and feedback framing.
Prioritize addressing their stated challenge when giving feedback.

`;
}

// ─── Development context builder ──────────────────────────────────────────────

export function buildDevelopmentContext(data: DevelopmentIntakeData): string {
  const lines: string[] = [];

  if (data.shared_industry) {
    lines.push(`- Industry: ${data.shared_industry}`);
  }
  if (data.shared_role) {
    lines.push(`- Role: ${data.shared_role}`);
  }
  if (data.shared_experience) {
    lines.push(
      `- Career Level: ${EXPERIENCE_LABELS[data.shared_experience] ?? data.shared_experience}`
    );
  } else if (data.shared_pressure_level) {
    const normalized = normalizePressureLevel(data.shared_pressure_level);
    const label = normalized ? PRESSURE_LABELS[normalized] : data.shared_pressure_level;
    lines.push(`- Career / Pressure Level: ${label}`);
  }
  if (data.development_context) {
    const ctx = data.development_context.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    lines.push(`- Speaking Context: ${ctx}`);
  }
  if (data.development_audience) {
    const aud = data.development_audience.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    lines.push(`- Typical Audience: ${aud}`);
  }
  if (data.development_weaknesses?.length) {
    const weaknesses = data.development_weaknesses
      .map((w) => w.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()))
      .join(", ");
    lines.push(`- Self-Reported Weaknesses: ${weaknesses}`);
  }
  if (data.development_session_goal) {
    lines.push(`- Session Goal: "${data.development_session_goal}"`);
  }

  if (lines.length === 0) return "";

  return `USER CONTEXT:
${lines.join("\n")}

Weight your feedback toward their stated weaknesses.
Frame recommendations for their specific role, industry, and audience type.

`;
}

// ─── Learning context builder ─────────────────────────────────────────────────

export function buildLearningContext(data: LearningIntakeData): string {
  const lines: string[] = [];

  if (data.learning_industry) lines.push(`- Industry: ${data.learning_industry}`);
  if (data.learning_role) lines.push(`- Role: ${data.learning_role}`);
  if (data.learning_pressure_level) {
    const normalized = normalizePressureLevel(data.learning_pressure_level);
    const label = normalized
      ? PRESSURE_LABELS[normalized]
      : data.learning_pressure_level;
    lines.push(`- Pressure Preference: ${label}`);
  }
  if (data.learning_scenario_goals?.length) {
    const goals = data.learning_scenario_goals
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
