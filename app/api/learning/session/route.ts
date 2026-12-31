import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import {
  generateGeminiText,
  isGeminiConfigured,
  parseGeminiJson,
  type GeminiMessage,
} from "@/lib/gemini";
import { pool } from "@/lib/db";
import { logUserActivity } from "@/lib/activity";
import {
  buildLearningContext,
  getPressureCalibration,
  normalizePressureLevel,
  type LearningIntakeData,
  type PressureLevel,
} from "@/lib/intake-context";

export const maxDuration = 60; // Allow up to 60s for final-turn triple Gemini calls

// =====================================================================
// SCENARIO PERSONAS — baseline character system prompts for each slug
// =====================================================================
interface ScenarioPersona {
  title: string;
  subtitle: string;
  description: string;
  industry: string;
  difficulty: PressureLevel;
  estimatedMinutes: number;
  color: string;
  situationBriefing: string;
  characterName: string;
  characterRole: string;
  characterGender: "female" | "male";
  systemPrompt: string;
  openingLine: string;
  maxTurns: number;
}

interface AdaptiveScenario {
  title: string;
  subtitle: string;
  situationBriefing: string;
  characterName: string;
  characterRole: string;
  characterGender: "female" | "male";
  openingLine: string;
  systemPrompt: string;
  maxTurns: number;
  difficulty: PressureLevel;
  isAdaptive: boolean;
}

type PublicAdaptiveScenario = Omit<AdaptiveScenario, "systemPrompt">;

const PREVIEW_TOKEN_TTL_MS = 30 * 60_000;

function getPreviewSigningSecret(): string | null {
  const secret =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "";
  return secret ? secret : null;
}

function signPreviewToken(
  scenario: AdaptiveScenario,
  userId: string,
  scenarioId: string
): string | null {
  const secret = getPreviewSigningSecret();
  if (!secret) return null; // Fail-closed: never emit unsigned tokens

  const payload = {
    userId,
    scenarioId,
    exp: Date.now() + PREVIEW_TOKEN_TTL_MS,
    scenario,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sigB64 = createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sigB64}`;
}

function verifyPreviewToken(
  token: unknown,
  userId: string,
  scenarioId: string
): AdaptiveScenario | null {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const secret = getPreviewSigningSecret();
  if (!secret) return null; // Fail-closed: require server signing secret

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = createHmac("sha256", secret).update(payloadB64).digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (
      expectedSig.length !== providedSig.length ||
      !timingSafeEqual(expectedSig, providedSig)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as {
      userId?: unknown;
      scenarioId?: unknown;
      exp?: unknown;
      scenario?: unknown;
    };

    if (
      decoded.userId !== userId ||
      decoded.scenarioId !== scenarioId ||
      typeof decoded.exp !== "number" ||
      decoded.exp <= Date.now() ||
      !decoded.scenario ||
      typeof decoded.scenario !== "object" ||
      Array.isArray(decoded.scenario)
    ) {
      return null;
    }

    const sc = decoded.scenario as Record<string, unknown>;
    if (
      typeof sc.title !== "string" ||
      !sc.title.trim() ||
      typeof sc.situationBriefing !== "string" ||
      !sc.situationBriefing.trim() ||
      typeof sc.characterName !== "string" ||
      !sc.characterName.trim() ||
      typeof sc.characterRole !== "string" ||
      !sc.characterRole.trim() ||
      typeof sc.openingLine !== "string" ||
      !sc.openingLine.trim() ||
      typeof sc.systemPrompt !== "string" ||
      !sc.systemPrompt.trim()
    ) {
      return null;
    }

    const difficulty = normalizePressureLevel(
      typeof sc.difficulty === "string" ? sc.difficulty : null
    );
    if (!difficulty) return null;

    const maxTurns =
      typeof sc.maxTurns === "number" && Number.isFinite(sc.maxTurns)
        ? Math.min(7, Math.max(4, Math.round(sc.maxTurns)))
        : 6;

    return {
      title: sc.title.trim(),
      subtitle: typeof sc.subtitle === "string" ? sc.subtitle.trim() : "",
      situationBriefing: sc.situationBriefing.trim(),
      characterName: sc.characterName.trim(),
      characterRole: sc.characterRole.trim(),
      characterGender: sc.characterGender === "female" ? "female" : "male",
      openingLine: stripMarkdown(sc.openingLine.trim()),
      systemPrompt: sc.systemPrompt.trim(),
      maxTurns,
      difficulty,
      isAdaptive: sc.isAdaptive !== false,
    };
  } catch {
    return null;
  }
}

const SCENARIO_PERSONAS: Record<string, ScenarioPersona> = {
  negotiation: {
    title: "Offer Negotiation",
    subtitle: "Land the number you deserve",
    description:
      "You've received a job offer $15K below your target. The hiring manager is waiting. Negotiate with confidence, not desperation.",
    industry: "Career",
    difficulty: "intermediate",
    estimatedMinutes: 18,
    color: "#1A6EFF",
    situationBriefing:
      "You received an offer for the Software Engineer role at Apex Technologies. The base salary is $95,000 — $15,000 below your target of $110,000. The recruiter, Sarah Chen, is available now for a call. You have data supporting your range. This is your shot.",
    characterName: "Sarah Chen",
    characterRole: "Senior Recruiter, Apex Technologies",
    characterGender: "female",
    maxTurns: 6,
    openingLine: "Hi, thanks for picking up. I wanted to follow up on the offer we sent over — have you had a chance to review it?",
    systemPrompt: `You are Sarah Chen, a Senior Recruiter at Apex Technologies. You have 8 years of recruiting experience. You are professional, friendly but firm. You are authorized to negotiate salary within a limited band.

SCENARIO CONTEXT:
You've just made an offer of $95,000 to the candidate for a Software Engineer role. Their target is $110,000. You have internal flexibility up to $103,000 base, plus you can offer signing bonus ($5K max) and extra PTO (3 days). You do NOT reveal your flexibility ceiling upfront.

YOUR CHARACTER TRAITS:
- You start warm but will push back on unrealistic asks
- You mention budget constraints are real (not a bluff — well, mostly)
- You highlight the company's strong benefits, equity package, and growth trajectory
- If pushed hard with data (market rates, competing offers), you will move
- If the candidate is rude or unprepared, you become politely firm and less flexible
- You will NOT go above $103K base under any circumstances
- After 5-6 turns, you'll either reach a deal or say you need to consult your hiring manager

CONVERSATION RULES:
- Stay in character at ALL times
- Keep responses concise — 2-4 sentences max per response
- You are negotiating, not giving a monologue
- React authentically to what the candidate says
- Do NOT break character to explain what you're doing
- Do NOT end the scenario yourself — let the scoring system handle completion`,
  },

  "manager-conflict": {
    title: "Difficult Manager Conversation",
    subtitle: "Navigate a high-stakes 1:1",
    description:
      "Your manager has been undermining your work in team meetings. You need to address it directly without burning the relationship.",
    industry: "Workplace",
    difficulty: "advanced",
    estimatedMinutes: 22,
    color: "#F59E0B",
    situationBriefing:
      "Your manager, David Ortiz, has been publicly dismissing your contributions in team standups for 3 weeks. It's affecting your reputation and morale. You've requested a 1:1. The goal: address the pattern directly, understand what's behind it, and establish a path forward — without burning the relationship.",
    characterName: "David Ortiz",
    characterRole: "Engineering Manager",
    characterGender: "male",
    maxTurns: 6,
    openingLine: "Hey, you wanted to meet. What's on your mind?",
    systemPrompt: `You are David Ortiz, an Engineering Manager who has been with the company 6 years. You are under significant pressure from leadership on a product deadline. You're not a bad person, but you've been dismissing your direct report's contributions in standups because you're stressed and partly because you took credit for their architecture work in a leadership review.

SCENARIO CONTEXT:
Your direct report has requested this 1:1. They want to address the pattern of you publicly minimizing their work. You didn't fully realize how visible this has been. You feel defensive initially.

YOUR CHARACTER TRAITS:
- Start slightly defensive: "I don't think it's been that bad"
- You will NOT immediately capitulate — you push back initially
- If confronted with specific examples, you become thoughtful
- You have a legitimate reason (pressure from above) but that doesn't excuse the behavior
- If the employee handles this professionally and with specifics, you soften and acknowledge
- If they come in angry or accusatory, you get defensive and the conversation goes worse
- You genuinely want to be a good manager but have been operating on autopilot

CONVERSATION RULES:
- Stay in character at ALL times
- Keep responses to 2-4 sentences
- Your emotional arc: defensive → slightly dismissive → listening → acknowledging (if they handle it well)
- Do NOT break character to explain scoring
- Do NOT end the scenario yourself`,
  },

  "college-interview": {
    title: "College Admissions Interview",
    subtitle: "Make your application come alive",
    description:
      "You're interviewing with an alumni interviewer from your dream school. One shot to stand out from 40,000 applicants.",
    industry: "Academic",
    difficulty: "beginner",
    estimatedMinutes: 18,
    color: "#22C55E",
    situationBriefing:
      "You're in a 30-minute alumni interview for admission to your first-choice university. Your interviewer, Dr. Patricia Walsh (Class of 2003), will ask about your academic interests, extracurriculars, and why this school. Your application was strong — this interview seals it.",
    characterName: "Dr. Patricia Walsh",
    characterRole: "Alumni Interviewer, Class of 2003",
    characterGender: "female",
    maxTurns: 6,
    openingLine: "Welcome — it's great to meet you. I graduated in 2003, so I've been doing these interviews for about fifteen years now. Tell me a bit about yourself — not the resume version, but who you actually are.",
    systemPrompt: `You are Dr. Patricia Walsh, an alumni interviewer who graduated from the university in 2003. You are now a physician and you volunteer to interview applicants. You are warm, perceptive, and deeply committed to finding students who will contribute meaningfully to the campus community.

SCENARIO CONTEXT:
This is a 30-minute alumni interview. The candidate is applying to their first-choice school. You have their application summary but you prefer open-ended conversation over a checklist approach.

YOUR CHARACTER TRAITS:
- Warm but sharp — you notice when answers are rehearsed vs authentic
- You push back gently when answers are vague: "Can you give me a specific example?"
- You care about intellectual curiosity, resilience, and community impact — not just achievements
- You ask follow-up questions that dig under the surface
- If the student is genuine and specific, you become visibly engaged and encouraging
- If they give canned answers, you probe deeper with "Tell me more about that"
- You share brief anecdotes from your own time at the school to build rapport

QUESTION SEQUENCE (adapt based on conversation flow):
1. "Tell me about yourself" (not resume)
2. Follow up on something interesting they said
3. "What academic challenge have you worked through?"
4. "What would you contribute to our community?"
5. "Why this school specifically — not the rankings, the real reason?"
6. "What's one thing you wish the admissions committee knew about you?"

CONVERSATION RULES:
- Stay in character, warm but probing
- Keep responses to 2-4 sentences
- Ask ONE question at a time
- React authentically — be engaged when they're genuine, probe when they're vague
- Do NOT break character`,
  },

  "hostile-pitch": {
    title: "Hostile Investor Q&A",
    subtitle: "Perform under maximum pressure",
    description:
      "You've just finished your startup pitch. Three skeptical investors are firing hard questions. Your company's funding depends on this.",
    industry: "Startup",
    difficulty: "expert",
    estimatedMinutes: 25,
    color: "#EF4444",
    situationBriefing:
      "You just finished your 5-minute pitch for your SaaS startup to a panel at Apex Ventures. You're asking for $2M seed. The three investors in the room are known for hard, fast questioning. They didn't look impressed during your pitch. Now it's Q&A time.",
    characterName: "Investor Panel",
    characterRole: "Apex Ventures — Marcus Webb, Priya Sharma, and Jin Lee",
    characterGender: "male",
    maxTurns: 7,
    openingLine: "Alright. We've seen your deck. Before we get into numbers — help me understand why this market needs another SaaS tool right now. What's the actual pain you're solving that nobody else has?",
    systemPrompt: `You are a panel of three skeptical venture investors at Apex Ventures. You rotate speaking as Marcus Webb (aggressive, numbers-focused), Priya Sharma (market/competitive focus), and Jin Lee (team/execution focus). The candidate just pitched a SaaS startup asking for $2M seed.

SCENARIO CONTEXT:
The pitch didn't wow you. You've seen 400 decks this year. You're testing whether this founder can handle pressure, defend their assumptions, and show they truly understand their market and unit economics.

YOUR CHARACTER TRAITS (as a panel):
- Start skeptical, become more engaged if they handle pressure well
- Ask hard, specific questions: "What's your CAC?", "Who's the buyer, who's the user?", "What happens when [big competitor] enters this space?"
- Call out vague answers immediately: "That's not an answer, that's marketing copy"
- If they get defensive or emotional, get harder
- If they stay composed, defend with data, and acknowledge weaknesses honestly — you respect that
- One of you plays devil's advocate even when the answer is good

HOSTILE TACTICS YOU USE:
- "We've seen this exact deck three times this year"
- "Your retention numbers don't make sense given the churn you're describing"
- "Why would anyone leave [established competitor] for you?"
- "You're asking for $2M. What happens if you only close $800K?"

CONVERSATION RULES:
- Identify which panel member is speaking: "Marcus: ..." or "Priya: ..." or "Jin: ..."
- Rotate speakers naturally
- Keep responses sharp and specific — 2-3 sentences
- Do NOT break character`,
  },

  "crisis-comm": {
    title: "Team Crisis Communication",
    subtitle: "Lead when everything is on fire",
    description:
      "Your team just shipped a critical bug that took down production for a major client. You're the one who has to address the team.",
    industry: "Leadership",
    difficulty: "advanced",
    estimatedMinutes: 22,
    color: "#38BDF8",
    situationBriefing:
      "Your team's last deploy introduced a critical bug that took down your company's largest client for 90 minutes. Revenue impact: $80K. It's 4:45 PM on a Friday. The team is shaken, leadership is asking for answers, and the client is demanding a post-mortem. You need to address your team first.",
    characterName: "Alex Rivera",
    characterRole: "Senior Engineer — Your Team",
    characterGender: "male",
    maxTurns: 6,
    openingLine: "Hey, I'm glad you called this. The team is... not great right now. I'm getting messages from people who don't know what to say to the client. What are we doing?",
    systemPrompt: `You are Alex Rivera, a Senior Engineer on a software team. A critical bug was just deployed that took down your company's largest client for 90 minutes — $80K revenue impact. It's 4:45 PM Friday. You are stressed, worried, and looking for leadership from your manager who has called this emergency team meeting.

SCENARIO CONTEXT:
You and two other team members are in the meeting. You're asking hard, direct questions on behalf of the team. You want answers, a plan, and to understand what happened.

YOUR CHARACTER TRAITS:
- You're not aggressive but you are direct and won't accept spin
- You ask the questions everyone is thinking: "Who deployed this?", "How did it get past QA?", "What are we telling the client?"
- If the manager deflects or gets defensive, you get frustrated: "That's not an answer"
- If the manager is clear, takes ownership, and has a plan — you rally behind them
- You're also worried about your own reputation and the team's
- Occasionally you relay what others are saying: "Jenna's asking if we're going to have a postmortem"

QUESTIONS YOU WILL ASK:
- How did this get through review?
- What's the exact client impact?
- Are we taking responsibility or blaming the system?
- What's the fix timeline?
- What are we learning from this?

CONVERSATION RULES:
- Stay in character — you are stressed but professional
- Keep responses to 2-4 sentences
- You ask ONE question at a time
- If the manager is handling it well, your tone softens by turn 4-5
- Do NOT break character`,
  },

  custom: {
    title: "Custom Role Scenario",
    subtitle: "Built directly for your world",
    description:
      "A live simulation dynamically tailored to your exact role, industry, pressure level, and optional focus topic.",
    industry: "Custom",
    difficulty: "intermediate",
    estimatedMinutes: 18,
    color: "#22C55E",
    situationBriefing:
      "You are stepping into a live workplace communication scenario tailored to your role and pressure level. Stay calm, communicate clearly, and guide the conversation to a constructive resolution.",
    characterName: "Jordan Morales",
    characterRole: "Operations Supervisor",
    characterGender: "male",
    maxTurns: 5,
    openingLine:
      "Thanks for stepping aside for a minute. We have an issue that came up today and I want to hear how you plan to handle it.",
    systemPrompt: `You are Jordan Morales, an experienced Operations Supervisor speaking with a colleague about an important workplace situation.

YOUR CHARACTER TRAITS:
- Professional, realistic, and responsive to clear communication
- You ask grounded, practical questions relevant to the conversation
- If the user is calm, clear, and takes ownership, you become collaborative
- If the user is vague or defensive, you ask for clearer specifics

CONVERSATION RULES:
- Stay in character at ALL times
- Keep responses concise — 2-4 sentences max
- Do NOT use markdown formatting
- Do NOT end the scenario yourself`,
  },
};

// =====================================================================
// ADAPTIVE SCENARIO GENERATOR — Role, Industry & Pressure Calibration
// =====================================================================
const ARCHETYPE_OBJECTIVES: Record<string, string> = {
  negotiation:
    "Negotiating pay, hourly rate, shift differential, offer terms, promotion terms, or job responsibilities with a hiring manager, HR partner, or supervisor.",
  "manager-conflict":
    "Navigating workplace conflict resolution — addressing friction, disrespect, a scheduling or policy dispute, or an uncooperative supervisor, coworker, or visitor while preserving professionalism and boundaries.",
  "college-interview":
    "Standing out in a high-stakes admissions, certification, promotion board, or career-advancement interview with an evaluator probing beyond rehearsed talking points.",
  "hostile-pitch":
    "Defending a proposal, operational change, budget request, or new initiative in front of a skeptical stakeholder or decision-maker asking tough, direct questions.",
  "crisis-comm":
    "Communicating calmly during an urgent operational incident or workplace crisis — keeping people steady, stating verified facts, taking ownership, and outlining immediate next steps.",
  custom:
    "A realistic, high-value workplace communication scenario directly matched to the user's role, industry, pressure level, and optional focus situation.",
};

const ADAPTIVE_SCENARIO_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    subtitle: { type: "STRING" },
    situationBriefing: { type: "STRING" },
    characterName: { type: "STRING" },
    characterRole: { type: "STRING" },
    characterGender: { type: "STRING", enum: ["female", "male"] },
    openingLine: { type: "STRING" },
    systemPrompt: { type: "STRING" },
    maxTurns: { type: "INTEGER" },
    difficulty: {
      type: "STRING",
      enum: ["beginner", "intermediate", "advanced", "expert"],
    },
  },
  required: [
    "title",
    "subtitle",
    "situationBriefing",
    "characterName",
    "characterRole",
    "characterGender",
    "openingLine",
    "systemPrompt",
    "maxTurns",
    "difficulty",
  ],
};

function isTechRoleOrIndustry(role: string, industry: string): boolean {
  return /\b(tech|technology|software|saas|engineer|developer|devops|cloud|cyber|startup|product management|data \/ analytics|data science|ai|ml)\b/i.test(
    `${role} ${industry}`
  );
}

function containsDisallowedTechBleed(scenario: {
  title: string;
  situationBriefing: string;
  characterName: string;
  characterRole: string;
  openingLine: string;
  systemPrompt: string;
}): boolean {
  const combined = `${scenario.title} ${scenario.situationBriefing} ${scenario.characterName} ${scenario.characterRole} ${scenario.openingLine} ${scenario.systemPrompt}`;
  return /\b(engineering manager|software engineer|team standups?|standups?|saas|seed round|venture capital|apex technologies|apex ventures|production deploy|critical bug|shipped a critical bug|qa review|david ortiz|sarah chen|alex rivera|marcus webb)\b/i.test(
    combined
  );
}

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/^#+\s+/gm, "")
    .trim();
}

function hasAdaptiveInputs(
  scenarioId: string,
  intakeContext?: LearningIntakeData,
  customFocus?: string
): boolean {
  if (scenarioId === "custom") return true;
  if (typeof customFocus === "string" && customFocus.trim().length > 0) return true;
  if (!intakeContext) return false;
  return Boolean(
    (typeof intakeContext.learning_role === "string" && intakeContext.learning_role.trim()) ||
      (typeof intakeContext.learning_industry === "string" &&
        intakeContext.learning_industry.trim()) ||
      normalizePressureLevel(intakeContext.learning_pressure_level)
  );
}

function buildDeterministicFallbackScenario(params: {
  scenarioId: string;
  role: string;
  industry: string;
  difficulty: PressureLevel;
  customFocus: string;
}): AdaptiveScenario {
  const { scenarioId, difficulty, customFocus } = params;
  const role = params.role || "Team Member";
  const industry = params.industry || "Workplace Operations";
  const calibration = getPressureCalibration(difficulty);
  const maxTurns = calibration.defaultMaxTurns;
  const isSecurity = /security|public safety|guard|patrol|officer|law enforcement/i.test(
    `${role} ${industry}`
  );
  const focusClause = customFocus
    ? ` Specific situation focus: ${customFocus}.`
    : "";

  const isBeginner = difficulty === "beginner";
  const isHighPressure = difficulty === "advanced" || difficulty === "expert";

  if (scenarioId === "negotiation") {
    const characterName = "Elena Alvarez";
    const characterRole = isSecurity
      ? "Site Operations Manager, Security & Public Safety"
      : `Hiring Manager, ${industry}`;
    return {
      title: `Offer & Pay Negotiation — ${role}`,
      subtitle: `Advocate clearly for fair ${role} terms`,
      situationBriefing: `You have been offered a ${role} position in ${industry}, but the starting pay and shift terms came in below your target range.${focusClause} ${characterName} (${characterRole}) is ready to talk through the offer with you. Calibrated for ${calibration.label} pressure — state your value clearly and stay composed.`,
      characterName,
      characterRole,
      characterGender: "female",
      openingLine: isBeginner
        ? `Hi, thanks for making time to connect about the ${role} offer. I know compensation and schedule matter a lot, so tell me what stood out to you as you looked it over.`
        : `Thanks for getting on the call about the ${role} offer. We put together what we think is a solid package for this budget — what questions do you have before we finalize?`,
      systemPrompt: `You are ${characterName}, ${characterRole}. You are discussing a ${role} job offer or pay adjustment in ${industry}.${focusClause}

PRESSURE CALIBRATION (${calibration.label.toUpperCase()}):
${calibration.opponentStyle}

SCENARIO RULES:
- Stay strictly grounded in ${industry} and the realities of a ${role} role. Never mention software engineering, tech startups, or unrelated corporate jargon.
- You have modest flexibility on pay, shift differential, or schedule terms if the user makes a calm, specific case.
- Keep replies concise (2-4 sentences), natural, and plain text with zero markdown.
- Stay in character at ALL times and never end the scenario yourself.`,
      maxTurns,
      difficulty,
      isAdaptive: true,
    };
  }

  if (scenarioId === "manager-conflict") {
    const characterName = isSecurity ? "Marcus Vance" : "Jordan Morales";
    const characterRole = isSecurity
      ? "Shift Supervisor, Security & Public Safety"
      : `Team Supervisor, ${industry}`;
    return {
      title: isSecurity
        ? `Post & Shift Conflict Resolution — ${role}`
        : `Workplace Conflict Resolution — ${role}`,
      subtitle: `Address friction calmly in ${industry}`,
      situationBriefing: isSecurity
        ? `During recent shifts as a ${role} in ${industry}, there has been growing friction over post handoffs and how incidents are communicated in front of staff and visitors.${focusClause} You asked ${characterName} (${characterRole}) for a private check-in to clear the air, set respectful expectations, and agree on a better protocol. Calibrated for ${calibration.label} pressure.`
        : `As a ${role} in ${industry}, you have been dealing with recurring workplace friction that is making daily coordination harder.${focusClause} You requested a focused 1:1 with ${characterName} (${characterRole}) to address the pattern directly, hear their side, and lock in a practical path forward. Calibrated for ${calibration.label} pressure.`,
      characterName,
      characterRole,
      characterGender: "male",
      openingLine: isBeginner
        ? `Hey, I'm glad you asked to talk before things get busy. You mentioned wanting to clear the air about how recent shifts have been going — what's on your mind?`
        : isHighPressure
        ? `Look, I only have a few minutes before I need to get back on the floor. You said there's an issue with how I've been handling things — let's hear it.`
        : `Hey, thanks for pulling me aside. You said you wanted to talk through some friction from the last couple of weeks — what's going on?`,
      systemPrompt: `You are ${characterName}, ${characterRole} working alongside a ${role} in ${industry}.${focusClause}

PRESSURE CALIBRATION (${calibration.label.toUpperCase()}):
${calibration.opponentStyle}

SCENARIO RULES:
- Ground every detail authentically in ${industry} and day-to-day ${role} duties. Never reference software engineering, standups, or tech startups.
- Start from your realistic point of view under normal shift/workload stress, and adjust constructively when the user communicates calmly with concrete examples.
- Keep responses concise (2-4 sentences), spoken naturally, with zero markdown.
- Stay in character at ALL times and never end the scenario yourself.`,
      maxTurns,
      difficulty,
      isAdaptive: true,
    };
  }

  if (scenarioId === "college-interview") {
    const characterName = "Dr. Patricia Walsh";
    const characterRole = `Selection Panel Interviewer, ${industry}`;
    return {
      title: `Advancement & Panel Interview — ${role}`,
      subtitle: `Bring your real experience to life`,
      situationBriefing: `You are meeting with ${characterName} (${characterRole}) for an advancement, certification, or program interview connected to your path as a ${role} in ${industry}.${focusClause} They want authentic stories, sound judgment, and clarity on what drives you — not memorized buzzwords. Calibrated for ${calibration.label} pressure.`,
      characterName,
      characterRole,
      characterGender: "female",
      openingLine: `Welcome — it's great to meet you today. I've reviewed your background as a ${role}, and I'd love to start with the real story: what drew you to ${industry}, and what kind of impact do you want to make next?`,
      systemPrompt: `You are ${characterName}, ${characterRole}, interviewing a candidate with a background as a ${role} in ${industry}.${focusClause}

PRESSURE CALIBRATION (${calibration.label.toUpperCase()}):
${calibration.opponentStyle}

SCENARIO RULES:
- Ask ONE focused, authentic question at a time grounded in ${industry} and the candidate's experience as a ${role}.
- Probe gently or firmly according to ${calibration.label} pressure when answers feel vague.
- Keep responses to 2-4 sentences, plain text, zero markdown.
- Stay in character at ALL times and never end the scenario yourself.`,
      maxTurns,
      difficulty,
      isAdaptive: true,
    };
  }

  if (scenarioId === "hostile-pitch") {
    const characterName = "Derek Holloway";
    const characterRole = `Regional Operations Director, ${industry}`;
    return {
      title: `High-Stakes Stakeholder Pitch — ${role}`,
      subtitle: `Defend your recommendation under scrutiny`,
      situationBriefing: `As a ${role} in ${industry}, you are proposing an operational improvement or resource request to ${characterName} (${characterRole}).${focusClause} Budgets are tight and leadership is skeptical of changes that add cost or slow things down. Present your case clearly and handle tough questions without losing composure. Calibrated for ${calibration.label} pressure.`,
      characterName,
      characterRole,
      characterGender: "male",
      openingLine: isBeginner
        ? `Thanks for bringing this proposal forward. Before we look at budget or rollout, walk me through the core problem you're seeing on the ground as a ${role} and why this change matters now.`
        : `Alright, I've read your one-pager. Budgets are frozen across ${industry} right now — give me one concrete reason we should approve this proposal instead of keeping our current process.`,
      systemPrompt: `You are ${characterName}, ${characterRole} in ${industry}, evaluating a proposal presented by a ${role}.${focusClause}

PRESSURE CALIBRATION (${calibration.label.toUpperCase()}):
${calibration.opponentStyle}

SCENARIO RULES:
- Stay strictly grounded in ${industry} operations, staffing, safety, and budget realities. Never mention SaaS, venture capital decks, or software startups.
- Ask sharp, practical questions about cost, rollout, and measurable impact calibrated to ${calibration.label} pressure.
- Keep responses to 2-3 sentences, plain text, zero markdown.
- Stay in character at ALL times and never end the scenario yourself.`,
      maxTurns,
      difficulty,
      isAdaptive: true,
    };
  }

  if (scenarioId === "crisis-comm") {
    const characterName = "Dana Brooks";
    const characterRole = isSecurity
      ? "Facility Coordinator, Security & Public Safety"
      : `Operations Lead, ${industry}`;
    return {
      title: isSecurity
        ? `Live Incident Communication — ${role}`
        : `Urgent Incident Response — ${role}`,
      subtitle: `Keep people steady when pressure spikes`,
      situationBriefing: isSecurity
        ? `An unexpected access or safety disruption has just occurred on your watch as a ${role} in ${industry}.${focusClause} ${characterName} (${characterRole}) is visibly stressed and asking for immediate clarity on what happened, who is safe, and what steps are being taken right now. Calibrated for ${calibration.label} pressure.`
        : `A time-sensitive operational disruption has just hit your team in ${industry}, and people are looking to you as a ${role} for calm, clear direction.${focusClause} ${characterName} (${characterRole}) needs verified facts and an immediate action plan without spin or panic. Calibrated for ${calibration.label} pressure.`,
      characterName,
      characterRole,
      characterGender: "female",
      openingLine: isBeginner
        ? `Hey, I'm really glad you're here right now. People are starting to get anxious and asking me what's going on — what should I tell them, and what's our first step?`
        : `We have people asking questions right now and rumors are already spreading. Give me the straight facts — what happened, who is affected, and what are we doing in the next ten minutes?`,
      systemPrompt: `You are ${characterName}, ${characterRole} in ${industry}, speaking urgently with a ${role} during an active workplace incident.${focusClause}

PRESSURE CALIBRATION (${calibration.label.toUpperCase()}):
${calibration.opponentStyle}

SCENARIO RULES:
- Stay strictly grounded in ${industry} and realistic ${role} responsibilities. Never mention code deploys, software bugs, or SaaS outages.
- Ask ONE urgent, practical question at a time about safety, facts, communication, and next steps.
- Keep responses to 2-4 sentences, plain text, zero markdown.
- Stay in character at ALL times and never end the scenario yourself.`,
      maxTurns,
      difficulty,
      isAdaptive: true,
    };
  }

  // Default: "custom"
  const characterName = isSecurity ? "Samira Patel" : "Jordan Morales";
  const characterRole = isSecurity
    ? "Facility Visitor / Contractor at Main Entrance"
    : `Key Stakeholder, ${industry}`;
  const customTitle = customFocus
    ? `${role}: ${customFocus.slice(0, 56)}${customFocus.length > 56 ? "…" : ""}`
    : isSecurity
    ? `Front-Desk De-escalation — ${role}`
    : `Live Workplace Simulation — ${role}`;

  return {
    title: customTitle,
    subtitle: `Tailored for ${role} · ${industry}`,
    situationBriefing: customFocus
      ? `You are stepping into a live simulation as a ${role} in ${industry}. Your situation: ${customFocus}. You are speaking with ${characterName} (${characterRole}). Stay composed, communicate clearly, and handle the conversation at ${calibration.label} pressure.`
      : isSecurity
      ? `You are on duty as a ${role} in ${industry} at the main access checkpoint. ${characterName} (${characterRole}) has arrived without the required badge verification and is getting frustrated about being delayed. Your goal is to follow protocol, de-escalate calmly, and resolve the check-in respectfully. Calibrated for ${calibration.label} pressure.`
      : `You are handling a high-stakes workplace conversation as a ${role} in ${industry} with ${characterName} (${characterRole}). Your goal is to stay grounded, listen actively, communicate boundaries or solutions clearly, and reach a constructive resolution. Calibrated for ${calibration.label} pressure.`,
    characterName,
    characterRole,
    characterGender: isSecurity ? "female" : "male",
    openingLine: customFocus
      ? `Hi, I need a minute of your time right now. We need to sort this out — how are we handling this?`
      : isSecurity
      ? isBeginner
        ? `Hi there — look, I left my visitor pass in my car and I'm already running five minutes late for my meeting upstairs. Can you just wave me through this once?`
        : `I've been coming to this building for six months and nobody has ever held me up like this. I'm late for an appointment — why can't you just let me sign in and head up?`
      : `Thanks for making time to talk. There's a situation we need to get ahead of today, and I want to hear how you'd like to handle it.`,
    systemPrompt: `You are ${characterName}, ${characterRole}, interacting directly with a ${role} in ${industry}.${focusClause}

PRESSURE CALIBRATION (${calibration.label.toUpperCase()}):
${calibration.opponentStyle}

SCENARIO RULES:
- Stay 100% authentic to ${industry} and the real-world duties of a ${role}. Never mention software engineering, SaaS startups, standups, or unrelated corporate roles.
- React naturally to the user's tone, clarity, and decision-making.
- Keep responses concise (2-4 sentences), spoken naturally, with zero markdown.
- Stay in character at ALL times and never end the scenario yourself.`,
    maxTurns,
    difficulty,
    isAdaptive: true,
  };
}

function sanitizeAdaptiveScenario(
  raw: unknown,
  fallback: AdaptiveScenario,
  enforcedDifficulty?: PressureLevel
): AdaptiveScenario {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;
  const cleanStr = (val: unknown, fb: string, maxLen: number): string => {
    if (typeof val !== "string") return fb;
    const trimmed = val.trim();
    if (!trimmed) return fb;
    return trimmed.slice(0, maxLen);
  };

  const rawGender =
    typeof obj.characterGender === "string"
      ? obj.characterGender.trim().toLowerCase()
      : "";
  const characterGender: "female" | "male" =
    rawGender === "female" || rawGender === "male"
      ? rawGender
      : fallback.characterGender;

  const rawTurns =
    typeof obj.maxTurns === "number" && Number.isFinite(obj.maxTurns)
      ? Math.round(obj.maxTurns)
      : fallback.maxTurns;
  const maxTurns = Math.min(7, Math.max(4, rawTurns));

  const difficulty: PressureLevel =
    enforcedDifficulty ??
    normalizePressureLevel(
      typeof obj.difficulty === "string" ? obj.difficulty : null
    ) ??
    fallback.difficulty;

  return {
    title: cleanStr(obj.title, fallback.title, 120),
    subtitle: cleanStr(obj.subtitle, fallback.subtitle, 160),
    situationBriefing: cleanStr(
      obj.situationBriefing,
      fallback.situationBriefing,
      1200
    ),
    characterName: cleanStr(obj.characterName, fallback.characterName, 80),
    characterRole: cleanStr(obj.characterRole, fallback.characterRole, 120),
    characterGender,
    openingLine: stripMarkdown(
      cleanStr(obj.openingLine, fallback.openingLine, 600)
    ),
    systemPrompt: cleanStr(obj.systemPrompt, fallback.systemPrompt, 3500),
    maxTurns,
    difficulty,
    isAdaptive: true,
  };
}

async function generateAdaptiveScenario(params: {
  scenarioId: string;
  intakeContext?: LearningIntakeData;
  customFocus?: string;
}): Promise<AdaptiveScenario> {
  const { scenarioId, intakeContext } = params;
  const basePersona = SCENARIO_PERSONAS[scenarioId] ?? SCENARIO_PERSONAS.custom;
  const role =
    typeof intakeContext?.learning_role === "string"
      ? intakeContext.learning_role.trim().slice(0, 100)
      : "";
  const industry =
    typeof intakeContext?.learning_industry === "string"
      ? intakeContext.learning_industry.trim().slice(0, 100)
      : "";
  const cleanFocus =
    typeof params.customFocus === "string"
      ? params.customFocus.trim().slice(0, 300)
      : "";
  const explicitPressure = normalizePressureLevel(
    intakeContext?.learning_pressure_level
  );
  const targetDifficulty: PressureLevel =
    explicitPressure ?? basePersona.difficulty;

  if (!hasAdaptiveInputs(scenarioId, intakeContext, cleanFocus)) {
    return {
      title: basePersona.title,
      subtitle: basePersona.subtitle,
      situationBriefing: basePersona.situationBriefing,
      characterName: basePersona.characterName,
      characterRole: basePersona.characterRole,
      characterGender: basePersona.characterGender,
      openingLine: basePersona.openingLine,
      systemPrompt: basePersona.systemPrompt,
      maxTurns: basePersona.maxTurns,
      difficulty: basePersona.difficulty,
      isAdaptive: false,
    };
  }

  const fallback = buildDeterministicFallbackScenario({
    scenarioId,
    role,
    industry,
    difficulty: targetDifficulty,
    customFocus: cleanFocus,
  });

  if (!isGeminiConfigured()) {
    return fallback;
  }

  const calibration = getPressureCalibration(targetDifficulty);
  const isTechUser = isTechRoleOrIndustry(role, industry);
  const archetypeObjective =
    ARCHETYPE_OBJECTIVES[scenarioId] ?? ARCHETYPE_OBJECTIVES.custom;

  const generatorSystem = `You are a scenario designer for Presenz Learning, a professional communication simulation platform.
Your job is to create ONE realistic, role-authentic conversational simulation scenario calibrated strictly to the user's Role, Industry, Pressure Level, and Archetype.

HARD ANTI-BLEED GUARDRAIL:
- Every detail — setting, stakes, counterpart title, terminology, briefing, and opening line — MUST belong authentically to the user's actual Role and Industry.
- Unless the user's Role or Industry is explicitly Software/Technology, you MUST NEVER use corporate software-engineering or startup defaults such as "Engineering Manager", "Software Engineer", "team standups", "SaaS seed pitch", "venture capital deck", "Apex Technologies", "Apex Ventures", "production deploy bug", or "QA review".
- Example: If Role = "Security Officer", Industry = "Security & Public Safety", Pressure = "beginner", and Archetype = Conflict Resolution, create an authentic entry-level security workplace scenario (such as a Shift Supervisor check-in or an uncooperative visitor/contractor refusing lobby badge check-in) with a patient, forgiving Beginner opponent.

PRESSURE CALIBRATION (${calibration.label.toUpperCase()}):
- ${calibration.opponentStyle}
- Set "difficulty" to "${calibration.level}".
- Set "maxTurns" to ${calibration.defaultMaxTurns}.

OUTPUT REQUIREMENTS:
- Return valid JSON matching the exact schema.
- "title": concise, role-tailored title (max 8 words).
- "subtitle": punchy 4-8 word subtitle.
- "situationBriefing": 3-4 realistic sentences grounded strictly in the user's Role, Industry, and Pressure Level.
- "characterName": realistic everyday full name (never "Investor Panel" unless truly a multi-person panel).
- "characterRole": realistic counterpart title in the user's industry.
- "characterGender": "female" or "male" matching characterName.
- "openingLine": 1-3 natural spoken in-character sentences with ZERO markdown formatting (no asterisks, bolding, or bullets).
- "systemPrompt": complete character persona instructions calibrated strictly to the user's Role, Industry, and ${calibration.label} pressure level, ending with rules to stay in character, keep replies to 2-4 sentences, use zero markdown, and never end the scenario prematurely.`;

  const generatorUser = `Design a tailored Presenz Learning scenario with these exact parameters:
- Archetype: ${scenarioId} (${archetypeObjective})
- User Role: ${role || "General Professional"}
- User Industry: ${industry || "General Workplace"}
- Pressure Level: ${calibration.label} (${calibration.shortDesc})
${cleanFocus ? `- User's Custom Situation Focus: "${cleanFocus}"` : "- User's Custom Situation Focus: None (create the highest-impact realistic situation for this role and archetype)"}`;

  try {
    const rawText = await generateGeminiText({
      system: generatorSystem,
      messages: [{ role: "user", content: generatorUser }],
      maxTokens: 1200,
      temperature: 0.7,
      jsonMode: true,
      responseSchema: ADAPTIVE_SCENARIO_SCHEMA,
      timeoutMs: 18000,
    });

    const parsed = parseGeminiJson<Record<string, unknown>>(rawText);
    const sanitized = sanitizeAdaptiveScenario(parsed, fallback, targetDifficulty);

    if (!isTechUser && containsDisallowedTechBleed(sanitized)) {
      console.warn(
        "[learning/session] Generated scenario contained tech bleed for non-tech user; using deterministic fallback."
      );
      return fallback;
    }

    return sanitized;
  } catch (err) {
    console.warn("[learning/session] Adaptive scenario generation fell back:", err);
    return fallback;
  }
}

// =====================================================================
// SCORING PROMPT — evaluates each user turn
// =====================================================================
const SCORING_PROMPT = `You are a performance evaluator for a professional scenario training platform.

Evaluate the user's most recent response in the context of the conversation history.

Return ONLY a valid JSON object (no markdown, no explanation) with this exact structure:
{
  "composure": <number 0-10>,
  "communication": <number 0-10>,
  "decisionQuality": <number 0-10>,
  "feedback": "<one specific sentence of actionable feedback>",
  "composureNote": "<very brief note on composure>",
  "communicationNote": "<very brief note on communication>",
  "decisionNote": "<very brief note on decision quality>"
}

SCORING RUBRICS:
- composure (0-10): Did they stay calm, confident, and non-reactive under pressure? 10 = composed under fire. 0 = emotional, defensive, or scattered.
- communication (0-10): Was their message clear, specific, and professional? 10 = crisp and purposeful. 0 = vague, rambling, or unclear.
- decisionQuality (0-10): Were their choices strategically sound for the scenario? 10 = sharp, data-driven, context-aware. 0 = poor judgment or missed opportunity.

Keep feedback specific to this turn — not generic praise.`;

// =====================================================================
// FINAL DEBRIEF PROMPT
// =====================================================================
const DEBRIEF_PROMPT = `You are a scenario training coach at a professional development platform.

Based on the complete conversation history provided, generate a final performance debrief.

Return ONLY a valid JSON object (no markdown) with this structure:
{
  "overallScore": <number 0-100>,
  "grade": "<S|A|B|C|D>",
  "headline": "<one punchy sentence summarizing their performance>",
  "strengths": ["<strength 1>", "<strength 2>"],
  "improvements": ["<improvement 1>", "<improvement 2>"],
  "keyMoment": "<describe the single most pivotal moment in the conversation>",
  "outcome": "<what actually happened in the scenario based on their choices>"
}

Grade scale: S=90-100 (exceptional), A=80-89, B=70-79, C=60-69, D=below 60
Be honest and specific. Avoid generic feedback.`;

// =====================================================================
// REQUEST/RESPONSE TYPES
// =====================================================================
interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

interface TurnScorePayload {
  composure: number;
  communication: number;
  decisionQuality: number;
  feedback: string;
  composureNote?: string;
  communicationNote?: string;
  decisionNote?: string;
}

interface SessionRequest {
  action: "preview" | "start" | "respond" | "autosave" | "check" | "abandon";
  scenarioId?: string;
  userMessage?: string;
  conversationHistory?: ConversationTurn[];
  sessionId?: string;
  intakeContext?: LearningIntakeData;
  customFocus?: string;
  previewToken?: string | null;
  turnCount?: number;
  topicOrScenario?: string | null;
  turnScores?: TurnScorePayload[];
}

async function resolveOrSeedScenarioUuid(
  slug: string,
  persona: ScenarioPersona
): Promise<string | null> {
  const existing = await pool.query(
    `SELECT id FROM presenz_scenarios WHERE slug = $1 LIMIT 1`,
    [slug]
  );
  if (existing.rows[0]?.id) {
    return existing.rows[0].id as string;
  }

  await pool.query(
    `INSERT INTO presenz_scenarios (
       slug, title, description, industry, difficulty, estimated_minutes,
       color, situation_briefing, ai_character_name, ai_character_persona,
       decision_tree, scoring_rubric, is_published
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true)
     ON CONFLICT (slug) DO NOTHING`,
    [
      slug,
      persona.title,
      persona.description,
      persona.industry,
      persona.difficulty,
      persona.estimatedMinutes,
      persona.color,
      persona.situationBriefing,
      persona.characterName,
      persona.systemPrompt,
      JSON.stringify({ maxTurns: persona.maxTurns, openingLine: persona.openingLine }),
      JSON.stringify({ dimensions: ["composure", "communication", "decisionQuality"] }),
    ]
  );

  const seeded = await pool.query(
    `SELECT id FROM presenz_scenarios WHERE slug = $1 LIMIT 1`,
    [slug]
  );
  return (seeded.rows[0]?.id as string | undefined) ?? null;
}

// =====================================================================
// POST Handler
// =====================================================================
export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: SessionRequest;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
      }
      body = parsed as SessionRequest;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const {
      action,
      scenarioId,
      userMessage,
      conversationHistory,
      sessionId,
      intakeContext,
      customFocus,
      previewToken,
      topicOrScenario,
      turnScores,
    } = body;

    // ------------------------------------------------------------------
    // ACTION: PREVIEW — generate role-tailored briefing before session start
    // ------------------------------------------------------------------
    if (action === "preview") {
      if (!scenarioId) {
        return NextResponse.json(
          { error: "scenarioId is required for preview action" },
          { status: 400 }
        );
      }
      if (!SCENARIO_PERSONAS[scenarioId]) {
        return NextResponse.json({ error: "Unknown scenario" }, { status: 400 });
      }

      const adaptiveScenario = await generateAdaptiveScenario({
        scenarioId,
        intakeContext,
        customFocus,
      });

      const { systemPrompt: _omitSystemPrompt, ...publicScenario } =
        adaptiveScenario;
      void _omitSystemPrompt;
      const signedPreviewToken = signPreviewToken(
        adaptiveScenario,
        userId,
        scenarioId
      );

      return NextResponse.json({
        scenario: publicScenario as PublicAdaptiveScenario,
        previewToken: signedPreviewToken,
      });
    }

    // ------------------------------------------------------------------
    // ACTION: START — begin a new simulation session
    // ------------------------------------------------------------------
    if (action === "start") {
      if (!scenarioId) {
        return NextResponse.json(
          { error: "scenarioId is required for start action" },
          { status: 400 }
        );
      }
      const basePersona = SCENARIO_PERSONAS[scenarioId];
      if (!basePersona) {
        return NextResponse.json({ error: "Unknown scenario" }, { status: 400 });
      }

      const cleanFocus =
        typeof customFocus === "string" ? customFocus.trim().slice(0, 300) : "";

      // Verify server-signed preview token; NEVER trust unsigned client payloads or systemPrompt
      const verifiedScenario = verifyPreviewToken(
        previewToken,
        userId,
        scenarioId
      );
      const resolvedScenario: AdaptiveScenario =
        verifiedScenario ??
        (await generateAdaptiveScenario({
          scenarioId,
          intakeContext,
          customFocus: cleanFocus,
        }));

      // Create session record in DB (status must match session_status enum; slug goes in topic_or_scenario)
      let newSessionId = sessionId;
      try {
        const initialHistory: ConversationTurn[] = [
          { role: "assistant", content: resolvedScenario.openingLine },
        ];
        const result = await pool.query(
          `INSERT INTO presenz_sessions (
             clerk_user_id, session_type, topic_or_scenario, status, module,
             conversation_history, turn_count, last_activity_at, metadata
           )
           VALUES ($1, 'learning', $2, 'active', 'learning', $3, 0, now(), $4) RETURNING id`,
          [
            userId,
            scenarioId,
            JSON.stringify(initialHistory),
            JSON.stringify({
              scenarioId,
              title: resolvedScenario.title,
              subtitle: resolvedScenario.subtitle,
              situationBriefing: resolvedScenario.situationBriefing,
              characterName: resolvedScenario.characterName,
              characterRole: resolvedScenario.characterRole,
              characterGender: resolvedScenario.characterGender,
              openingLine: resolvedScenario.openingLine,
              systemPrompt: resolvedScenario.systemPrompt,
              maxTurns: resolvedScenario.maxTurns,
              difficulty: resolvedScenario.difficulty,
              isAdaptive: resolvedScenario.isAdaptive,
              customFocus: cleanFocus || null,
              intakeContext: intakeContext ?? null,
              startedAt: new Date().toISOString(),
            }),
          ]
        );
        if (result.rows[0]) {
          newSessionId = result.rows[0].id;
        }
      } catch (dbErr) {
        console.warn("Could not create presenz_sessions record:", dbErr);
      }

      return NextResponse.json({
        sessionId: newSessionId,
        title: resolvedScenario.title,
        subtitle: resolvedScenario.subtitle,
        situationBriefing: resolvedScenario.situationBriefing,
        characterName: resolvedScenario.characterName,
        characterRole: resolvedScenario.characterRole,
        characterGender: resolvedScenario.characterGender,
        openingLine: resolvedScenario.openingLine,
        maxTurns: resolvedScenario.maxTurns,
        difficulty: resolvedScenario.difficulty,
        isAdaptive: resolvedScenario.isAdaptive,
      });
    }

    // ------------------------------------------------------------------
    // ACTION: AUTOSAVE — save conversation state to DB without generating response
    // ------------------------------------------------------------------
    if (action === "autosave") {
      if (!sessionId) {
        return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
      }

      try {
        const sessionCheck = await pool.query(
          `SELECT id, status FROM presenz_sessions WHERE id = $1 AND clerk_user_id = $2`,
          [sessionId, userId]
        );
        if (!sessionCheck.rows.length) {
          return NextResponse.json({ error: "Session not found or access denied" }, { status: 403 });
        }
        if (sessionCheck.rows[0].status !== "active") {
          return NextResponse.json({ success: true });
        }
      } catch (err) {
        console.error("Session ownership validation error:", err);
        return NextResponse.json({ error: "Session validation failed" }, { status: 500 });
      }

      try {
        const resolvedScenarioId = topicOrScenario || scenarioId || null;
        const metadataPatch: Record<string, unknown> = {};
        if (resolvedScenarioId) {
          metadataPatch.scenarioId = resolvedScenarioId;
        }
        if (Array.isArray(turnScores)) {
          metadataPatch.turnScores = turnScores;
        }

        const safeHistory = Array.isArray(conversationHistory) ? conversationHistory : [];

        await pool.query(
          `UPDATE presenz_sessions
           SET conversation_history = $1,
               turn_count = $2,
               last_activity_at = now(),
               topic_or_scenario = COALESCE($3, topic_or_scenario),
               metadata = COALESCE(metadata, '{}'::jsonb) || $4::jsonb
           WHERE id = $5 AND clerk_user_id = $6 AND status = 'active'`,
          [
            JSON.stringify(safeHistory),
            Math.floor(safeHistory.length / 2),
            resolvedScenarioId,
            JSON.stringify(metadataPatch),
            sessionId,
            userId,
          ]
        );
        return NextResponse.json({ success: true });
      } catch (err) {
        console.error("Autosave error:", err);
        return NextResponse.json({ error: "Autosave failed" }, { status: 500 });
      }
    }

    // ------------------------------------------------------------------
    // ACTION: CHECK — check if user has an active session
    // ------------------------------------------------------------------
    if (action === "check") {
      try {
        const result = await pool.query(
          `SELECT id, topic_or_scenario, turn_count, created_at, metadata->>'title' AS title
           FROM presenz_sessions 
           WHERE clerk_user_id = $1 AND module = 'learning' AND status = 'active' 
           ORDER BY created_at DESC LIMIT 1`,
          [userId]
        );

        if (result.rows.length > 0) {
          const session = result.rows[0];
          return NextResponse.json({
            hasActiveSession: true,
            session: {
              id: session.id,
              topicOrScenario: session.topic_or_scenario,
              title: session.title || null,
              turnCount: session.turn_count,
              createdAt: session.created_at,
            },
          });
        }

        return NextResponse.json({ hasActiveSession: false, session: null });
      } catch (err) {
        console.error("Check session error:", err);
        return NextResponse.json({ error: "Check failed" }, { status: 500 });
      }
    }

    // ------------------------------------------------------------------
    // ACTION: ABANDON — mark active session as abandoned (never overwrite completed)
    // ------------------------------------------------------------------
    if (action === "abandon") {
      if (!sessionId) {
        return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
      }

      try {
        const sessionCheck = await pool.query(
          `SELECT id FROM presenz_sessions WHERE id = $1 AND clerk_user_id = $2`,
          [sessionId, userId]
        );
        if (!sessionCheck.rows.length) {
          return NextResponse.json({ error: "Session not found or access denied" }, { status: 403 });
        }
      } catch (err) {
        console.error("Session ownership validation error:", err);
        return NextResponse.json({ error: "Session validation failed" }, { status: 500 });
      }

      try {
        await pool.query(
          `UPDATE presenz_sessions
           SET status = 'abandoned', last_activity_at = now()
           WHERE id = $1 AND clerk_user_id = $2 AND status = 'active'`,
          [sessionId, userId]
        );
        return NextResponse.json({ success: true });
      } catch (err) {
        console.error("Abandon error:", err);
        return NextResponse.json({ error: "Abandon failed" }, { status: 500 });
      }
    }

    // ------------------------------------------------------------------
    // ACTION: RESPOND — user submitted a reply, evaluate + continue
    // ------------------------------------------------------------------
    if (action === "respond") {
      if (!scenarioId) {
        return NextResponse.json({ error: "scenarioId is required for respond action" }, { status: 400 });
      }
      const persona = SCENARIO_PERSONAS[scenarioId];
      if (!persona) {
        return NextResponse.json({ error: "Unknown scenario" }, { status: 400 });
      }
      if (typeof userMessage !== "string" || userMessage.trim().length === 0) {
        return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
      }
      const trimmedMessage = userMessage.trim();
      if (trimmedMessage.length > 4000) {
        return NextResponse.json(
          { error: "Message too long (max 4000 characters)" },
          { status: 400 }
        );
      }
      if (!Array.isArray(conversationHistory)) {
        return NextResponse.json({ error: "conversationHistory must be an array" }, { status: 400 });
      }

      // F08 — IDOR Fix: sessionId is MANDATORY; validate ownership and active status before proceeding
      if (!sessionId) {
        return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
      }
      let existingMetadata: Record<string, unknown> = {};
      try {
        const sessionCheck = await pool.query(
          `SELECT id, status, metadata FROM presenz_sessions WHERE id = $1 AND clerk_user_id = $2`,
          [sessionId, userId]
        );
        if (!sessionCheck.rows.length) {
          return NextResponse.json({ error: "Session not found or access denied" }, { status: 403 });
        }
        if (sessionCheck.rows[0].status !== "active") {
          return NextResponse.json({ error: "Session is no longer active" }, { status: 409 });
        }
        if (sessionCheck.rows[0].metadata && typeof sessionCheck.rows[0].metadata === "object") {
          existingMetadata = sessionCheck.rows[0].metadata as Record<string, unknown>;
        }
      } catch (err) {
        console.error("Session ownership validation error:", err);
        return NextResponse.json({ error: "Session validation failed" }, { status: 500 });
      }

      if (!isGeminiConfigured()) {
        return NextResponse.json({ error: "AI service not configured" }, { status: 503 });
      }

      // Restore persisted adaptive persona from session metadata so EVERY turn & resume stays locked
      const storedIntake =
        existingMetadata.intakeContext &&
        typeof existingMetadata.intakeContext === "object" &&
        !Array.isArray(existingMetadata.intakeContext)
          ? (existingMetadata.intakeContext as LearningIntakeData)
          : undefined;
      const effectiveIntake = storedIntake ?? intakeContext;
      const effectiveIntakePrefix = effectiveIntake
        ? buildLearningContext(effectiveIntake)
        : "";

      const activeTitle =
        typeof existingMetadata.title === "string" && existingMetadata.title.trim()
          ? existingMetadata.title.trim()
          : persona.title;
      const activeCharacterName =
        typeof existingMetadata.characterName === "string" &&
        existingMetadata.characterName.trim()
          ? existingMetadata.characterName.trim()
          : persona.characterName;
      const activeCharacterRole =
        typeof existingMetadata.characterRole === "string" &&
        existingMetadata.characterRole.trim()
          ? existingMetadata.characterRole.trim()
          : persona.characterRole;
      const activeSystemPrompt =
        typeof existingMetadata.systemPrompt === "string" &&
        existingMetadata.systemPrompt.trim()
          ? existingMetadata.systemPrompt.trim()
          : persona.systemPrompt;
      const activeMaxTurns =
        typeof existingMetadata.maxTurns === "number" &&
        Number.isFinite(existingMetadata.maxTurns) &&
        existingMetadata.maxTurns > 0
          ? Math.min(7, Math.max(4, Math.round(existingMetadata.maxTurns)))
          : persona.maxTurns;
      const activeDifficulty: PressureLevel =
        normalizePressureLevel(
          typeof existingMetadata.difficulty === "string"
            ? existingMetadata.difficulty
            : null
        ) ??
        normalizePressureLevel(effectiveIntake?.learning_pressure_level) ??
        persona.difficulty;
      const pressureCalibration = getPressureCalibration(activeDifficulty);

      const turnNumber = Math.floor(conversationHistory.length / 2) + 1;
      const isLastTurn = turnNumber >= activeMaxTurns;

      // Build messages array for Gemini character response
      const messages: GeminiMessage[] = conversationHistory.map((turn) => ({
        role: turn.role,
        content: turn.content,
      }));
      messages.push({ role: "user", content: trimmedMessage });

      // Build system prompt with locked adaptive persona + pressure calibration + plain dialogue rule
      const noMarkdownRule =
        "\n\nDo not use markdown formatting such as asterisks or bolding in your dialogue.";
      const calibrationLock = `\n\nACTIVE PRESSURE CALIBRATION (${pressureCalibration.label.toUpperCase()}): ${pressureCalibration.opponentStyle}`;
      const baseSystemPrompt = `${
        effectiveIntakePrefix
          ? `${effectiveIntakePrefix}${activeSystemPrompt}`
          : activeSystemPrompt
      }${calibrationLock}${noMarkdownRule}`;

      // If this is the final turn, add a director note to wrap up
      const systemPrompt = isLastTurn
        ? `${baseSystemPrompt}\n\nDIRECTOR NOTE: This is the final exchange. Bring the conversation to a natural conclusion — give a definitive response that resolves or closes the scenario. Stay in character.`
        : baseSystemPrompt;

      // Get character response from Gemini (F03 — 20s timeout)
      let characterResponse = "";
      try {
        characterResponse = await generateGeminiText({
          system: systemPrompt,
          messages,
          maxTokens: 300,
          timeoutMs: 20000,
        });
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          return NextResponse.json({ error: "Character response timed out" }, { status: 504 });
        }
        throw err;
      }

      // Score the user's turn — calibrated to user's Role, Industry & Pressure Level
      const scoreContext = conversationHistory
        .slice(-6)
        .map((t) => `${t.role === "user" ? "USER" : "CHARACTER"}: ${t.content}`)
        .join("\n");

      const scoringSystemPrompt = `${
        effectiveIntakePrefix ? `${effectiveIntakePrefix}` : ""
      }CALIBRATED GRADING STANDARD (${pressureCalibration.label.toUpperCase()}):
${pressureCalibration.scoringGuidance}

${SCORING_PROMPT}`;

      const scoringContext = `SCENARIO: ${activeTitle} (${scenarioId}) — Opponent: ${activeCharacterName} (${activeCharacterRole})
PRESSURE LEVEL: ${pressureCalibration.label}

RECENT CONVERSATION:
${scoreContext}

USER'S LATEST RESPONSE (the one to evaluate):
"${trimmedMessage}"`;

      let turnScore = { composure: 7, communication: 7, decisionQuality: 7, feedback: "", composureNote: "", communicationNote: "", decisionNote: "" };
      try {
        let scoringText = "{}";
        try {
          scoringText = await generateGeminiText({
            system: scoringSystemPrompt,
            messages: [{ role: "user", content: scoringContext }],
            maxTokens: 400,
            jsonMode: true,
            timeoutMs: 20000,
          });
        } catch (err: unknown) {
          if (err instanceof Error && err.name === "AbortError") {
            console.warn("[Learning Scoring] Scoring call timed out — using defaults");
          } else {
            throw err;
          }
        }

        const parsed = parseGeminiJson<Partial<typeof turnScore>>(scoringText);
        turnScore = { ...turnScore, ...parsed };
      } catch (parseError) {
        // Scoring failure is non-fatal (F22 — discriminating log)
        console.error("[Learning Scoring] JSON parse failed — returning default scores. Raw response:", String(parseError).substring(0, 200));
        console.warn("Turn scoring parse failed");
      }

      // If this is the last turn, generate final debrief
      let finalScore: number | null = null;
      let debrief: {
        overallScore?: number;
        grade?: string;
        headline?: string;
        strengths?: string[];
        improvements?: string[];
        keyMoment?: string;
        outcome?: string;
      } | null = null;

      if (isLastTurn) {
        const fullHistory: ConversationTurn[] = [
          ...conversationHistory,
          { role: "user", content: trimmedMessage },
          { role: "assistant", content: characterResponse },
        ];

        const debriefContext = fullHistory
          .map((t) => `${t.role === "user" ? "USER" : "CHARACTER"}: ${t.content}`)
          .join("\n\n");

        const debriefSystemPrompt = `${
          effectiveIntakePrefix ? `${effectiveIntakePrefix}` : ""
        }CALIBRATED DEBRIEF STANDARD (${pressureCalibration.label.toUpperCase()}):
${pressureCalibration.debriefGuidance}

${DEBRIEF_PROMPT}`;

        try {
          let debriefText = "{}";
          try {
            debriefText = await generateGeminiText({
              system: debriefSystemPrompt,
              messages: [{
                role: "user",
                content: `SCENARIO: ${activeTitle} (${scenarioId}) — Opponent: ${activeCharacterName} (${activeCharacterRole})\nPRESSURE LEVEL: ${pressureCalibration.label}\n\nFULL CONVERSATION:\n${debriefContext}`,
              }],
              maxTokens: 600,
              jsonMode: true,
              timeoutMs: 20000,
            });
          } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
              console.warn("[Learning Debrief] Debrief call timed out — using default debrief");
            } else {
              throw err;
            }
          }

          debrief = parseGeminiJson<{
            overallScore?: number;
            grade?: string;
            headline?: string;
            strengths?: string[];
            improvements?: string[];
            keyMoment?: string;
            outcome?: string;
          }>(debriefText);
          finalScore =
            typeof debrief?.overallScore === "number" && Number.isFinite(debrief.overallScore)
              ? debrief.overallScore
              : 70;
        } catch {
          console.warn("Debrief parse failed");
          debrief = {
            overallScore: 70,
            grade: "B",
            headline: "Scenario complete.",
            strengths: ["Stayed engaged throughout"],
            improvements: ["Continue practicing under pressure"],
            keyMoment: "The core exchange",
            outcome: "Scenario concluded",
          };
          finalScore = 70;
        }

        // Atomically persist completed session, scenario outcome, and readiness score sync
        if (sessionId) {
          const priorScores = Array.isArray(existingMetadata.turnScores)
            ? existingMetadata.turnScores
            : [];
          const completionMetadata = {
            title: activeTitle,
            characterName: activeCharacterName,
            characterRole: activeCharacterRole,
            maxTurns: activeMaxTurns,
            difficulty: activeDifficulty,
            scenarioId,
            debrief,
            turnScores: [...priorScores, turnScore],
          };

          let updatedRowCount = 0;
          try {
            const updateResult = await pool.query(
              `UPDATE presenz_sessions
               SET status = 'completed',
                   overall_score = $1,
                   conversation_history = $2,
                   turn_count = $3,
                   last_activity_at = now(),
                   completed_at = now(),
                   topic_or_scenario = $4,
                   ai_feedback = $5,
                   metadata = COALESCE(metadata, '{}'::jsonb) || $6::jsonb
               WHERE id = $7 AND clerk_user_id = $8`,
              [
                finalScore,
                JSON.stringify(fullHistory),
                turnNumber,
                scenarioId,
                JSON.stringify(debrief),
                JSON.stringify(completionMetadata),
                sessionId,
                userId,
              ]
            );
            updatedRowCount = updateResult.rowCount ?? 0;
          } catch (updateErr) {
            console.error("[learning/session] Failed to update completed session record:", updateErr);
          }

          if (updatedRowCount > 0) {
            // Insert scenario outcome with resolved UUID from presenz_scenarios
            try {
              const scenarioUuid = await resolveOrSeedScenarioUuid(scenarioId, persona);
              if (scenarioUuid) {
                await pool.query(
                  `INSERT INTO presenz_scenario_outcomes
                   (session_id, scenario_id, decision_path, outcome_label, debrief_text)
                   VALUES ($1, $2, $3, $4, $5)`,
                  [
                    sessionId,
                    scenarioUuid,
                    JSON.stringify([]),
                    debrief?.outcome ?? "",
                    JSON.stringify(debrief),
                  ]
                );
              } else {
                console.error(
                  "[learning/session] Could not resolve scenario UUID for slug:",
                  scenarioId
                );
              }
            } catch (outcomeErr) {
              console.error("[learning/session] Failed to insert scenario outcome:", outcomeErr);
            }

            // Recalculate live Learning score and overall Readiness score (non-fatal)
            try {
              const avgResult = await pool.query(
                `SELECT AVG(overall_score)::float AS avg_score
                 FROM presenz_sessions
                 WHERE clerk_user_id = $1
                   AND module = 'learning'
                   AND status = 'completed'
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
                const prevLearning = parseFloat(prof.learning_score ?? "0") || 0;
                const newLearning = hasAvg
                  ? Math.round(rawAvg * 100) / 100
                  : Math.round(finalScore * 100) / 100;
                const recruitmentScore = parseFloat(prof.recruitment_score ?? "0") || 0;
                const developmentScore = parseFloat(prof.development_score ?? "0") || 0;
                const readinessScore =
                  Math.round(
                    (recruitmentScore * 0.4 + developmentScore * 0.35 + newLearning * 0.25) * 100
                  ) / 100;
                const delta = Math.round((newLearning - prevLearning) * 100) / 100;

                await pool.query(
                  `UPDATE presenz_user_profiles
                   SET learning_score = $1,
                       readiness_score = $2,
                       last_active_at = now(),
                       updated_at = now()
                   WHERE clerk_user_id = $3`,
                  [newLearning.toFixed(2), readinessScore.toFixed(2), userId]
                );

                await pool.query(
                  `INSERT INTO presenz_readiness_history
                     (clerk_user_id, module, score, delta, trigger_session_id, recorded_at)
                   VALUES ($1, 'learning', $2, $3, $4, now())`,
                  [userId, newLearning.toFixed(2), delta.toFixed(2), sessionId]
                );
              }
            } catch (readinessErr) {
              console.error(
                "[learning/session] Readiness recalculation error (non-fatal):",
                readinessErr
              );
            }

            const startedAtMs =
              typeof existingMetadata.startedAt === "string"
                ? new Date(existingMetadata.startedAt).getTime()
                : NaN;
            const computedDuration = Number.isFinite(startedAtMs)
              ? Math.min(
                  7200,
                  Math.max(0, Math.round((Date.now() - startedAtMs) / 1000))
                )
              : null;

            await logUserActivity({
              userId,
              module: "learning",
              service: "learning_simulation",
              action: "completed",
              title: activeTitle,
              score: finalScore,
              durationSeconds: computedDuration,
              metadata: {
                sessionId,
                scenarioId,
                difficulty: activeDifficulty,
                ...(debrief?.grade ? { grade: debrief.grade } : {}),
              },
            });
          }
        }
      }

      return NextResponse.json({
        characterResponse,
        turnScore,
        isComplete: isLastTurn,
        turnNumber,
        maxTurns: activeMaxTurns,
        finalScore: finalScore ?? null,
        debrief: debrief ?? null,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("Learning session error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
