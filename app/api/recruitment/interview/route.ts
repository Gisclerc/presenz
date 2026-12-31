// ─────────────────────────────────────────────────────────────────────────────
// /api/recruitment/interview/route.ts — Echo / JDV Labs Sim Team
// Sprint 2 · 2026-08-01 | Updated: 2026-08-02 (intake context injection)
// Sprint R1 · 2026-08-13 (timeout protection, quota enforcement)
// Updated: structured tool-based evaluation scoring + calibrated rubric + full context
//
// Interview session API. Four actions:
//   start         → generates first question, returns session_id + question
//   evaluate      → evaluates user answer, returns feedback + validated scores
//   next_question → generates next question using full role context + history
//   summary       → generates consolidated post-interview debrief across all answers
// ─────────────────────────────────────────────────────────────────────────────

// Vercel/Next.js: allow up to 60s for Gemini responses
export const maxDuration = 60;

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  generateGeminiText,
  isGeminiConfigured,
  parseGeminiJson,
} from "@/lib/gemini";
import { buildRecruitmentContext, type RecruitmentIntakeData } from "@/lib/intake-context";
import { db, presenzUserProfiles, presenzSessions } from "@/lib/db";
import { eq, and, gt, count } from "drizzle-orm";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

type InterviewType = "behavioral" | "technical" | "situational";

interface StartPayload {
  action: "start";
  jobTitle: string;
  industry: string;
  level: string;
  interviewType: InterviewType;
  totalQuestions: number;
  intakeContext?: RecruitmentIntakeData;
}

interface EvaluatePayload {
  action: "evaluate";
  session_id: string;
  questionNumber: number;
  question: string;
  answer: string;
  conversationHistory: ConversationTurn[];
  jobTitle?: string;
  industry?: string;
  level?: string;
  interviewType?: InterviewType;
  intakeContext?: RecruitmentIntakeData;
}

interface NextQuestionPayload {
  action: "next_question";
  session_id: string;
  questionNumber: number;
  totalQuestions: number;
  conversationHistory: ConversationTurn[];
  jobTitle?: string;
  industry?: string;
  level?: string;
  interviewType?: InterviewType;
  intakeContext?: RecruitmentIntakeData;
}

interface ValidatedScores {
  star: number;
  clarity: number;
  specificity: number;
  relevance: number;
}

interface SummaryQuestionInput {
  questionText: string;
  userAnswer: string;
  feedback?: string | null;
  scores?: ValidatedScores | null;
}

interface SummaryPayload {
  action: "summary";
  session_id?: string | null;
  records: SummaryQuestionInput[];
  jobTitle?: string;
  industry?: string;
  level?: string;
  interviewType?: InterviewType;
  intakeContext?: RecruitmentIntakeData;
}

export interface ConsolidatedSummaryStrength {
  title: string;
  detail: string;
  dimension: string;
}

export interface ConsolidatedSummaryImprovement {
  title: string;
  detail: string;
  dimension: string;
  priority: "high" | "medium";
}

export interface ConsolidatedInterviewSummary {
  headline: string;
  readinessVerdict: string;
  executiveSummary: string;
  strengths: ConsolidatedSummaryStrength[];
  improvements: ConsolidatedSummaryImprovement[];
  nextSessionFocus: string;
}

type RequestPayload =
  | StartPayload
  | EvaluatePayload
  | NextQuestionPayload
  | SummaryPayload;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function clampScore(value: unknown): number | null {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(10, Math.max(0, Math.round(num)));
}

function normalizeScores(raw: Record<string, unknown> | null | undefined): ValidatedScores | null {
  if (!raw || typeof raw !== "object") return null;
  const star = clampScore(raw.star ?? raw.starScore ?? raw.structure);
  const clarity = clampScore(raw.clarity ?? raw.clarityScore);
  const specificity = clampScore(raw.specificity ?? raw.specificityScore);
  const relevance = clampScore(raw.relevance ?? raw.relevanceScore);
  if (star === null || clarity === null || specificity === null || relevance === null) {
    return null;
  }
  return { star, clarity, specificity, relevance };
}

function extractFallbackScores(text: string): { cleanFeedback: string; scores: ValidatedScores | null } {
  // Match fenced json blocks regardless of CRLF/spaces/case
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  let scores: ValidatedScores | null = null;
  if (fenceMatch) {
    try {
      scores = normalizeScores(JSON.parse(fenceMatch[1]));
    } catch (parseErr) {
      console.error("[Interview API] Score JSON parse failure:", parseErr, "| Raw match:", fenceMatch[1]);
    }
  }
  if (!scores) {
    // Try raw JSON object containing score keys
    const objMatch = text.match(/\{[^{}]*"star"[^{}]*"relevance"[^{}]*\}/i);
    if (objMatch) {
      try {
        scores = normalizeScores(JSON.parse(objMatch[0]));
      } catch {
        // ignore
      }
    }
  }
  const cleanFeedback = text
    .replace(/```(?:json)?\s*[\s\S]*?\s*```/gi, "")
    .trim();
  return { cleanFeedback, scores };
}

function getStructureCriterion(interviewType?: InterviewType): string {
  switch (interviewType) {
    case "technical":
      return "star (Problem-Solving Structure): How logically they broke down the technical problem, explained trade-offs/approach, detailed implementation, and validated the outcome.";
    case "situational":
      return "star (Decision Structure): How clearly they assessed the scenario, prioritized risks, outlined concrete actions, and anticipated outcomes.";
    default:
      return "star (STAR Structure): How completely they covered Situation -> Task -> Action -> Result with clear ownership and measurable outcome.";
  }
}

function isAcademicInterview(industry?: string, jobTitle?: string, level?: string): boolean {
  const combined = `${industry ?? ""} ${jobTitle ?? ""} ${level ?? ""}`.toLowerCase();
  return (
    combined.includes("academic entrance") ||
    combined.includes("admissions") ||
    combined.includes("law school") ||
    combined.includes("medical school") ||
    combined.includes("high school") ||
    combined.includes("middle school") ||
    combined.includes("undergraduate") ||
    combined.includes("college") ||
    combined.includes("graduate school") ||
    combined.includes("continuing education") ||
    combined.includes("continuing ed") ||
    combined.includes("scholarship")
  );
}

type AcademicTier = "foundation" | "undergraduate" | "applied" | "graduate_professional";

interface AcademicCalibration {
  tier: AcademicTier;
  tierLabel: string;
  interviewerRole: string;
  knowledgeCeiling: string;
  fieldOfStudyRule: string;
  evaluationGuidance: string;
}

/**
 * Deterministic 4-tier academic difficulty algorithm calibrated by
 * Institution Type (`industry`) and Grade / Academic Level (`level`).
 */
function getAcademicCalibration(industry?: string, level?: string): AcademicCalibration {
  const text = `${industry ?? ""} ${level ?? ""}`.toLowerCase();

  // Tier 1: Middle School / High School admissions
  if (
    text.includes("middle school") ||
    (text.includes("high school") && !text.includes("incoming college"))
  ) {
    return {
      tier: "foundation",
      tierLabel: "Tier 1 — Secondary / Prep School Applicant",
      interviewerRole: "a warm, encouraging school admissions interviewer",
      knowledgeCeiling:
        "Keep language simple, friendly, and conversational (1-2 short sentences). Expect everyday school experiences, clubs, hobbies, teamwork, and curiosity — NEVER use technical jargon, college theory, or trick questions.",
      fieldOfStudyRule:
        "Treat any listed subject or interest purely as something they enjoy learning about — ask why they like it or about a class/activity, NEVER quiz them on advanced concepts.",
      evaluationGuidance:
        "Evaluate at a middle/high school student level: reward genuine enthusiasm, clear storytelling about classes/activities/hobbies, and personal reflection. Do NOT expect corporate KPIs, advanced jargon, or professional experience.",
    };
  }

  // Tier 4: Graduate / Law / Medical / Health Professions
  if (
    text.includes("medical school") ||
    text.includes("law school") ||
    text.includes("graduate school") ||
    text.includes("health professions") ||
    text.includes("master's / phd") ||
    text.includes("professional (law / med")
  ) {
    return {
      tier: "graduate_professional",
      tierLabel: "Tier 4 — Graduate / Professional School Applicant",
      interviewerRole: "a thoughtful admissions committee interviewer",
      knowledgeCeiling:
        "Expect undergraduate-level academic readiness, exposure to shadowing/research/internships, and sound ethical reasoning — still ask fair, approachable applicant-level questions (not board exams or licensed-practitioner trivia).",
      fieldOfStudyRule:
        "Use their stated program or discipline to frame questions around motivation, preparation, ethics, or an experience they've already had — avoid obscure textbook trivia.",
      evaluationGuidance:
        "Evaluate at a graduate/professional applicant level: reward clear reasoning, self-awareness, thoughtful reflection on academic/clinical/research/work experiences, and program fit.",
    };
  }

  // Tier 3: Continuing Education / Adult Learner / MBA
  if (
    text.includes("continuing education") ||
    text.includes("continuing ed") ||
    text.includes("adult learner") ||
    text.includes("business school") ||
    text.includes("mba")
  ) {
    return {
      tier: "applied",
      tierLabel: "Tier 3 — Continuing Education / Applied Program Applicant",
      interviewerRole: "a supportive program admissions advisor",
      knowledgeCeiling:
        "Keep questions practical, respectful, and grounded in real-world goals, life/work experience, time management, and motivation to grow — avoid academic gatekeeping or abstract textbook quizzes.",
      fieldOfStudyRule:
        "Treat their stated field as a practical career or learning goal — ask what draws them to it, how they plan to apply it, and what experiences prepared them, NOT technical exam questions.",
      evaluationGuidance:
        "Evaluate at an applied/adult-learner level: reward clear goals, practical examples from work or life, realistic planning, and genuine motivation.",
    };
  }

  // Tier 2 (Default for College / Undergraduate / Freshman / Transfer / Scholarship)
  return {
    tier: "undergraduate",
    tierLabel: "Tier 2 — College / Undergraduate Applicant",
    interviewerRole: "a friendly, conversational college admissions / alumni interviewer",
    knowledgeCeiling:
      "CRITICAL DIFFICULTY CAP: The applicant is a high school student or early undergrad who has NOT taken college-level major courses yet. Keep every question warm, plain-spoken, approachable, and 1-2 sentences long. NEVER quiz them on university-level theory, formulas, algorithms, advanced research methods, or industry jargon.",
    fieldOfStudyRule:
      "CRITICAL FIELD-OF-STUDY RULE: Treat the typed field of study (e.g. Biology, Computer Science, Finance, Psychology) strictly as an AREA OF CURIOSITY, NOT a technical exam. Ask what first sparked their interest, a high school class/project/everyday experience connected to it, or an accessible big-picture question any curious teenager can answer thoughtfully without specialized training.",
    evaluationGuidance:
      "Evaluate fairly for a college/undergraduate applicant: reward authenticity, clear personal stories from high school classes/clubs/jobs/projects, intellectual curiosity, and honest reflection. Do NOT penalize them for lacking corporate metrics, professional experience, or college-level technical terminology.",
  };
}

/**
 * Structured question progression arc so academic interviews start approachable
 * (warm-up) and gently progress across dimensions without overwhelming Q1.
 */
function getAcademicQuestionStage(
  questionNumber: number,
  totalQuestions: number,
  interviewType: InterviewType,
  tier: AcademicTier
): string {
  if (questionNumber <= 1) {
    return "STAGE 1 (Warm-Up — Easy & Approachable): Ask a welcoming opening question about what sparked their interest in their chosen field/path or what excites them most about taking this next step.";
  }
  if (questionNumber === 2) {
    return "STAGE 2 (Personal Experience — Accessible): Ask about a meaningful class, project, club, job, or everyday challenge that shaped how they learn or work with others.";
  }
  if (questionNumber === 3) {
    if (interviewType === "technical") {
      return tier === "graduate_professional"
        ? "STAGE 3 (Academic Curiosity & Reasoning — Moderate): Ask an engaging, fair question about a topic, problem, or trend in their field that fascinates them and how they think about it."
        : "STAGE 3 (Accessible Subject Curiosity — Easy-to-Moderate, NO JARGON): Ask a down-to-earth, non-technical question connected to their stated interest (e.g., a real-world question they'd love to explore in college, or a time they figured out something tricky in a class or hobby) — ZERO textbook quizzing.";
    }
    if (interviewType === "situational") {
      return "STAGE 3 (Everyday Judgment Scenario — Moderate): Present a realistic, relatable campus, classroom, or group-project dilemma (or light ethical choice for grad/med) and ask how they would handle it.";
    }
    return "STAGE 3 (Resilience & Growth — Moderate): Ask about a time something didn't go as planned — a tough class, setback, or disagreement — and what they learned from it.";
  }
  if (questionNumber >= totalQuestions) {
    return "FINAL STAGE (Forward-Looking Closer — Warm & Reflective): Ask what they hope to explore, learn, or contribute once enrolled, or one thing they want the admissions committee to remember about them.";
  }
  return "STAGE 4 (Community & Contribution — Moderate): Ask how they like to get involved in a community, collaborate with peers from different backgrounds, or balance their interests and responsibilities.";
}

// ─── Action: start ────────────────────────────────────────────────────────────

async function handleStart(payload: StartPayload) {
  const { jobTitle, industry, level, interviewType, totalQuestions, intakeContext } = payload;

  const contextPrefix = intakeContext ? buildRecruitmentContext(intakeContext) : "";
  const academic = isAcademicInterview(industry, jobTitle, level);
  const calibration = academic ? getAcademicCalibration(industry, level) : null;
  const stageInstruction =
    academic && calibration
      ? getAcademicQuestionStage(1, totalQuestions, interviewType, calibration.tier)
      : "";

  const systemPrompt =
    academic && calibration
      ? `${contextPrefix}You are ${calibration.interviewerRole} conducting an academic entrance interview.
Calibration: ${calibration.tierLabel}
Institution Type: ${industry}
Applicant Grade / Level: ${level}
Stated Field / School Interest: ${jobTitle}

DIFFICULTY & TONE RULES:
- ${calibration.knowledgeCeiling}
- ${calibration.fieldOfStudyRule}
- ${stageInstruction}
- Ask ONE clear, natural, conversational question (1-2 sentences max). No multi-part compound interrogation.
- Do NOT answer the question yourself. Output ONLY the question — no preamble, no label, no numbering.`
      : `${contextPrefix}You are an expert interview coach and hiring manager at a top ${industry} company.
You are conducting a ${interviewType} interview for a ${level} ${jobTitle} candidate.
Your job is to ask challenging, relevant interview questions one at a time.
Keep each question clear, direct, and under 3 sentences.
Do NOT answer the question yourself. Ask only — no preamble, no explanation.`;

  const userMessage =
    academic && calibration
      ? `Generate question 1 of ${totalQuestions} following ${stageInstruction}.
Institution Type: ${industry}
Grade / Level: ${level}
Field / Program Interest: ${jobTitle}
Focus: ${interviewType}

Output ONLY the single, approachable interview question. No label, no numbering, no preamble.`
      : `Generate question 1 of ${totalQuestions} for this ${interviewType} interview.
Role: ${jobTitle}
Industry: ${industry}
Level: ${level}

Output ONLY the interview question. No label, no numbering, no preamble.`;

  let rawQuestion = "";
  try {
    rawQuestion = await generateGeminiText({
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      maxTokens: 256,
      timeoutMs: 20000,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out. Please try again." }, { status: 504 });
    }
    throw err;
  }

  const question =
    rawQuestion.trim() ||
    "Tell me about a challenging project you worked on and how you approached it.";

  const sessionId = crypto.randomUUID();

  return NextResponse.json({
    session_id: sessionId,
    question,
    totalQuestions,
    questionNumber: 1,
  });
}

// ─── Action: evaluate ─────────────────────────────────────────────────────────

const EVALUATE_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    feedback: {
      type: "STRING",
      description:
        "Concise, direct, actionable coaching feedback under 150 words referencing specific strengths and gaps in the candidate's actual answer. Do not include JSON or score numbers in the feedback text.",
    },
    star: {
      type: "INTEGER",
      description: "0-10 integer score for answer structure (STAR / problem-solving / decision framework).",
    },
    clarity: {
      type: "INTEGER",
      description: "0-10 integer score for clarity, organization, and conciseness.",
    },
    specificity: {
      type: "INTEGER",
      description: "0-10 integer score for concrete details, personal actions, and measurable outcomes.",
    },
    relevance: {
      type: "INTEGER",
      description: "0-10 integer score for how directly the answer addressed the actual question and target role.",
    },
  },
  required: ["feedback", "star", "clarity", "specificity", "relevance"],
};

async function handleEvaluate(payload: EvaluatePayload) {
  const {
    question,
    answer,
    questionNumber,
    jobTitle,
    industry,
    level,
    interviewType,
    intakeContext,
  } = payload;

  const contextPrefix = intakeContext ? buildRecruitmentContext(intakeContext) : "";
  const academic = isAcademicInterview(industry, jobTitle, level);
  const calibration = academic ? getAcademicCalibration(industry, level) : null;

  const roleContext = [
    jobTitle ? `${academic ? "Target School / Field" : "Target Role"}: ${jobTitle}` : null,
    industry ? `${academic ? "Institution Type" : "Industry"}: ${industry}` : null,
    level ? `${academic ? "Grade / Level" : "Experience Level"}: ${level}` : null,
    interviewType ? `Interview Type: ${interviewType}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const structureCriterion = getStructureCriterion(interviewType);

  const systemPrompt = `${contextPrefix}You are a rigorous, fair, expert ${academic ? "academic admissions" : "interview"} coach evaluating a candidate's response.
${roleContext ? `Interview Context: ${roleContext}\n` : ""}${calibration ? `Level Calibration (${calibration.tierLabel}): ${calibration.evaluationGuidance}\n` : ""}
Return ONLY a valid JSON object matching the schema with your feedback and strictly calibrated 0-10 integer scores.

Scoring Criteria:
- ${structureCriterion}
- clarity: How coherent, well-paced, and easy to follow the response was.
- specificity: ${academic ? "How concrete, authentic, and example-driven the answer was using personal stories, classes, projects, or reflections appropriate for their grade level." : "How concrete, example-driven, and outcome-oriented the answer was (penalize vague claims or missing metrics/details)."}
- relevance: How directly and completely the answer addressed the exact question asked for this ${academic ? "academic level and program" : "role and level"}.

STRICT CALIBRATION RUBRIC (use the FULL 0-10 scale — do NOT default to 7):
- 0-1: Non-answer, gibberish, off-topic, refusal ("I don't know"), or <10 words with no substance.
- 2-3: Extremely weak or vague; misses the question, lacks structure, no concrete example or action.
- 4-5: Below bar; touches the topic but stays generic, rambles, or omits actions/results.
- 6-7: Solid/adequate; answers the question with some structure and context, but could add clearer personal details or reflection.
- 8-9: Strong; clear structure, authentic personal examples, concrete reflection/outcome, and well-calibrated to the applicant's level.
- 10: Exceptional; crisp, compelling, genuine, specific, and directly tailored to the question with zero fluff.

Score each dimension independently (it is normal for e.g. relevance to be 8 while specificity is 4).
Keep feedback under 150 words, direct, encouraging yet honest, and grounded in what the candidate actually wrote.`;

  const userMessage = `Question ${questionNumber}: "${question}"

Candidate's Answer:
"""
${answer}
"""

Evaluate this response honestly using the full 0-10 rubric and return the JSON object with feedback, star, clarity, specificity, and relevance.`;

  let rawText = "";
  try {
    rawText = await generateGeminiText({
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      maxTokens: 600,
      temperature: 0.2,
      jsonMode: true,
      responseSchema: EVALUATE_RESPONSE_SCHEMA,
      timeoutMs: 25000,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out. Please try again." }, { status: 504 });
    }
    throw err;
  }

  // Primary path: structured JSON output
  try {
    const parsed = parseGeminiJson<Record<string, unknown>>(rawText);
    const scores = normalizeScores(parsed);
    const feedback =
      typeof parsed.feedback === "string" && parsed.feedback.trim()
        ? parsed.feedback.trim()
        : "Good attempt. Try to add more concrete details and measurable outcomes.";

    if (scores) {
      return NextResponse.json({ feedback, scores });
    }
  } catch (parseErr) {
    console.error("[Interview API] Structured JSON parse fallback:", parseErr);
  }

  // Fallback path if model returned unstructured text
  const { cleanFeedback, scores } = extractFallbackScores(rawText);

  return NextResponse.json({
    feedback:
      cleanFeedback ||
      "Good attempt. Try to be more specific with concrete examples and measurable results.",
    scores,
  });
}

// ─── Action: next_question ────────────────────────────────────────────────────

async function handleNextQuestion(payload: NextQuestionPayload) {
  const {
    questionNumber,
    totalQuestions,
    conversationHistory,
    jobTitle,
    industry,
    level,
    interviewType,
    intakeContext,
  } = payload;

  const contextPrefix = intakeContext ? buildRecruitmentContext(intakeContext) : "";
  const roleDetails = [
    jobTitle ? `Role: ${jobTitle}` : null,
    industry ? `Industry: ${industry}` : null,
    level ? `Level: ${level}` : null,
    interviewType ? `Interview Type: ${interviewType}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  // Build context from conversation history (last 8 turns to stay within limits)
  const recentHistory = conversationHistory.slice(-8);
  const historyText = recentHistory
    .map((t) => `${t.role === "user" ? "Candidate" : "Interviewer"}: ${t.content}`)
    .join("\n\n");

  const academic = isAcademicInterview(industry, jobTitle, level);
  const calibration = academic ? getAcademicCalibration(industry, level) : null;
  const stageInstruction =
    academic && calibration
      ? getAcademicQuestionStage(
          questionNumber,
          totalQuestions,
          interviewType ?? "behavioral",
          calibration.tier
        )
      : "";

  const systemPrompt =
    academic && calibration
      ? `${contextPrefix}You are ${calibration.interviewerRole} conducting an academic entrance interview.
Calibration: ${calibration.tierLabel}
Institution Type: ${industry ?? "Academic Entrance"}
Applicant Grade / Level: ${level ?? "Undergraduate"}
Stated Field / School Interest: ${jobTitle || "their target academic program"}

DIFFICULTY & PROGRESSION RULES:
- ${calibration.knowledgeCeiling}
- ${calibration.fieldOfStudyRule}
- ${stageInstruction}
- Build naturally on the conversation so far without repeating themes already covered.
- Ask ONE clear, conversational question (1-2 sentences max). Avoid intimidating jargon or multi-part interrogation.
- Output ONLY the question — no label, no numbering, no preamble.`
      : `${contextPrefix}You are an expert interview coach and hiring manager${industry ? ` in ${industry}` : ""} conducting a structured ${interviewType ?? "behavioral"} interview${jobTitle ? ` for a ${level ? `${level} ` : ""}${jobTitle}` : ""}.
Generate the next interview question. Build naturally on the conversation so far while staying aligned with the target role, level, and interview type.
Ask a different angle or competency — don't repeat themes already covered.
Keep the question clear, direct, and under 3 sentences.
Output ONLY the question — no label, no numbering, no preamble.`;

  const userMessage = `Generate question ${questionNumber} of ${totalQuestions}.
${roleDetails ? `\n${roleDetails}\n` : ""}
Conversation so far:
${historyText}

Output only the next interview question.`;

  let rawQuestion = "";
  try {
    rawQuestion = await generateGeminiText({
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      maxTokens: 256,
      timeoutMs: 20000,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out. Please try again." }, { status: 504 });
    }
    throw err;
  }

  const question =
    rawQuestion.trim() ||
    `Describe a time you had to adapt quickly to an unexpected change in your work.`;

  return NextResponse.json({
    question,
    questionNumber,
    totalQuestions,
  });
}

// ─── Action: summary ──────────────────────────────────────────────────────────

const SUMMARY_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    headline: {
      type: "STRING",
      description:
        "One crisp, direct verdict sentence (max 18 words) summarizing the candidate's overall interview performance. Zero fluff; never say 'Good job' or 'Don't worry'.",
    },
    readinessVerdict: {
      type: "STRING",
      description:
        "Short calibrated readiness label: 'Interview Ready', 'Close to Ready', 'Building Readiness', or 'Needs Foundation'.",
    },
    executiveSummary: {
      type: "STRING",
      description:
        "2-3 sharp sentences synthesizing cross-question patterns across all answered questions, highlighting what separated their strongest answers from weaker ones.",
    },
    strengths: {
      type: "ARRAY",
      description:
        "2 to 4 distinct things the candidate did well across the interview, grounded in specific answers.",
      items: {
        type: "OBJECT",
        properties: {
          title: {
            type: "STRING",
            description: "Crisp 2-5 word strength title.",
          },
          detail: {
            type: "STRING",
            description:
              "1-2 direct sentences explaining what they executed well, referencing concrete evidence from their answers.",
          },
          dimension: {
            type: "STRING",
            description:
              "Primary dimension: 'STAR Structure', 'Clarity', 'Specificity', 'Relevance', or 'Presence'.",
          },
        },
        required: ["title", "detail", "dimension"],
      },
    },
    improvements: {
      type: "ARRAY",
      description:
        "2 to 4 concrete areas needing improvement across the interview, ordered from highest to moderate leverage.",
      items: {
        type: "OBJECT",
        properties: {
          title: {
            type: "STRING",
            description: "Crisp 2-5 word improvement area title.",
          },
          detail: {
            type: "STRING",
            description:
              "1-2 direct sentences naming the recurring gap and the exact adjustment to make next time.",
          },
          dimension: {
            type: "STRING",
            description:
              "Primary dimension: 'STAR Structure', 'Clarity', 'Specificity', 'Relevance', or 'Delivery'.",
          },
          priority: {
            type: "STRING",
            description: "Either 'high' or 'medium'.",
          },
        },
        required: ["title", "detail", "dimension", "priority"],
      },
    },
    nextSessionFocus: {
      type: "STRING",
      description:
        "One concrete, immediately executable focus or drill for the candidate's next practice session (1-2 sentences).",
    },
  },
  required: [
    "headline",
    "readinessVerdict",
    "executiveSummary",
    "strengths",
    "improvements",
    "nextSessionFocus",
  ],
};

function computeSummaryStats(records: SummaryQuestionInput[]) {
  const scored = records.filter((r) => r.scores != null);
  if (scored.length === 0) {
    return {
      overallScore: 0,
      star: 0,
      clarity: 0,
      specificity: 0,
      relevance: 0,
    };
  }
  const avg = (getter: (s: ValidatedScores) => number) =>
    Math.round(
      (scored.reduce((sum, r) => sum + getter(r.scores!), 0) / scored.length) *
        10
    ) / 10;

  const star = avg((s) => s.star);
  const clarity = avg((s) => s.clarity);
  const specificity = avg((s) => s.specificity);
  const relevance = avg((s) => s.relevance);
  const overallScore = Math.round(((star + clarity + specificity + relevance) / 4) * 10);
  return { overallScore, star, clarity, specificity, relevance };
}

function buildFallbackSummary(
  records: SummaryQuestionInput[],
  academic: boolean
): ConsolidatedInterviewSummary {
  const stats = computeSummaryStats(records);
  const dimensions = [
    {
      label: "STAR Structure",
      score: stats.star,
      strengthDetail:
        "You consistently organized your responses with clear framing from context to action and takeaway.",
      gapDetail:
        "Tighten your answer arc: open with brief context, spend the core on your personal actions, and close with the outcome.",
    },
    {
      label: "Clarity",
      score: stats.clarity,
      strengthDetail:
        "Your delivery stayed coherent and easy to follow across multiple questions without losing the thread.",
      gapDetail:
        "Lead with a direct one-sentence thesis before adding context so your main point lands immediately.",
    },
    {
      label: "Specificity",
      score: stats.specificity,
      strengthDetail: academic
        ? "You grounded your answers in authentic personal experiences, classes, and concrete reflections."
        : "You backed up claims with concrete examples, personal ownership, and tangible outcomes.",
      gapDetail: academic
        ? "Replace general statements with one specific class, project, club, or personal moment that proves your point."
        : "Anchor every answer with at least one concrete example, specific action you owned, and measurable result.",
    },
    {
      label: "Relevance",
      score: stats.relevance,
      strengthDetail:
        "You stayed aligned with what each prompt actually asked and tailored your responses to the target setting.",
      gapDetail:
        "Tie each closing sentence explicitly back to the exact prompt and why it matters for your target role or program.",
    },
  ].sort((a, b) => b.score - a.score);

  const topTwo = dimensions.slice(0, 2);
  const bottomTwo = dimensions.slice(-2).reverse();

  const readinessVerdict =
    stats.overallScore >= 80
      ? "Interview Ready"
      : stats.overallScore >= 65
      ? "Close to Ready"
      : stats.overallScore >= 45
      ? "Building Readiness"
      : "Needs Foundation";

  return {
    headline:
      stats.overallScore >= 75
        ? `Strong baseline across ${records.length} questions, led by ${topTwo[0].label.toLowerCase()}.`
        : `Clear areas to tighten across ${records.length} questions — start with ${bottomTwo[0].label.toLowerCase()}.`,
    readinessVerdict,
    executiveSummary: `Across ${records.length} evaluated ${
      records.length === 1 ? "question" : "questions"
    }, your overall calibrated score was ${stats.overallScore}/100. Your strongest performance appeared in ${
      topTwo[0].label
    } (${topTwo[0].score}/10), while ${bottomTwo[0].label} (${
      bottomTwo[0].score
    }/10) represents your highest-leverage upgrade before a live interview.`,
    strengths: topTwo.map((d) => ({
      title: `Consistent ${d.label}`,
      detail: `${d.strengthDetail} (Averaged ${d.score}/10 across the session.)`,
      dimension: d.label,
    })),
    improvements: bottomTwo.map((d, idx) => ({
      title: `Sharpen ${d.label}`,
      detail: `${d.gapDetail} (Averaged ${d.score}/10 across the session.)`,
      dimension: d.label,
      priority: idx === 0 ? "high" : "medium",
    })),
    nextSessionFocus: `Run one more 5-question round focused on raising ${bottomTwo[0].label} above 8/10 by preparing 3 concrete stories in advance and closing every answer with a clear outcome.`,
  };
}

function normalizeSummary(
  raw: Record<string, unknown> | null | undefined,
  fallback: ConsolidatedInterviewSummary
): ConsolidatedInterviewSummary {
  if (!raw || typeof raw !== "object") return fallback;

  const headline =
    typeof raw.headline === "string" && raw.headline.trim()
      ? raw.headline.trim()
      : fallback.headline;

  const readinessVerdict =
    typeof raw.readinessVerdict === "string" && raw.readinessVerdict.trim()
      ? raw.readinessVerdict.trim()
      : fallback.readinessVerdict;

  const executiveSummary =
    typeof raw.executiveSummary === "string" && raw.executiveSummary.trim()
      ? raw.executiveSummary.trim()
      : fallback.executiveSummary;

  const rawStrengths = Array.isArray(raw.strengths) ? raw.strengths : [];
  const strengths: ConsolidatedSummaryStrength[] = rawStrengths
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => ({
      title: typeof item.title === "string" ? item.title.trim() : "",
      detail: typeof item.detail === "string" ? item.detail.trim() : "",
      dimension:
        typeof item.dimension === "string" && item.dimension.trim()
          ? item.dimension.trim()
          : "Overall",
    }))
    .filter((item) => item.title && item.detail)
    .slice(0, 4);

  const rawImprovements = Array.isArray(raw.improvements) ? raw.improvements : [];
  const improvements: ConsolidatedSummaryImprovement[] = rawImprovements
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item, idx) => ({
      title: typeof item.title === "string" ? item.title.trim() : "",
      detail: typeof item.detail === "string" ? item.detail.trim() : "",
      dimension:
        typeof item.dimension === "string" && item.dimension.trim()
          ? item.dimension.trim()
          : "Overall",
      priority: (item.priority === "high" || item.priority === "medium"
        ? item.priority
        : idx === 0
        ? "high"
        : "medium") as "high" | "medium",
    }))
    .filter((item) => item.title && item.detail)
    .slice(0, 4);

  const nextSessionFocus =
    typeof raw.nextSessionFocus === "string" && raw.nextSessionFocus.trim()
      ? raw.nextSessionFocus.trim()
      : fallback.nextSessionFocus;

  return {
    headline,
    readinessVerdict,
    executiveSummary,
    strengths: strengths.length > 0 ? strengths : fallback.strengths,
    improvements: improvements.length > 0 ? improvements : fallback.improvements,
    nextSessionFocus,
  };
}

async function handleSummary(payload: SummaryPayload) {
  const {
    records,
    jobTitle,
    industry,
    level,
    interviewType,
    intakeContext,
  } = payload;

  const contextPrefix = intakeContext ? buildRecruitmentContext(intakeContext) : "";
  const academic = isAcademicInterview(industry, jobTitle, level);
  const calibration = academic ? getAcademicCalibration(industry, level) : null;
  const stats = computeSummaryStats(records);
  const fallback = buildFallbackSummary(records, academic);

  const roleContext = [
    jobTitle ? `${academic ? "Target School / Field" : "Target Role"}: ${jobTitle}` : null,
    industry ? `${academic ? "Institution Type" : "Industry"}: ${industry}` : null,
    level ? `${academic ? "Grade / Level" : "Experience Level"}: ${level}` : null,
    interviewType ? `Interview Type: ${interviewType}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const transcriptBlock = records
    .map((r, i) => {
      const scoreLine = r.scores
        ? `Scores (0-10): STAR=${r.scores.star}, Clarity=${r.scores.clarity}, Specificity=${r.scores.specificity}, Relevance=${r.scores.relevance}`
        : "Scores: Not scored";
      const truncatedAnswer = (r.userAnswer || "(No answer recorded)").slice(0, 900);
      const truncatedFeedback = (r.feedback || "").slice(0, 450);
      return [
        `--- Question ${i + 1} ---`,
        `Q: ${r.questionText}`,
        `Candidate Answer: ${truncatedAnswer}`,
        scoreLine,
        truncatedFeedback ? `Per-Question Note: ${truncatedFeedback}` : null,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  const systemPrompt = `${contextPrefix}You are Presenz's Master Coach — an uncompromisingly direct, objectively calibrated, quietly empowering ${
    academic ? "academic admissions" : "interview"
  } performance coach.
${roleContext ? `Session Context: ${roleContext}\n` : ""}${
    calibration ? `Level Calibration (${calibration.tierLabel}): ${calibration.evaluationGuidance}\n` : ""
  }
Your job is to synthesize a consolidated post-interview performance debrief across ALL answered questions so the user clearly understands:
1. What they did well (recurring strengths grounded in specific moments from their answers).
2. What areas need improvement (concrete, high-leverage gaps observed across their answers and exactly how to fix them).
3. One sharp next-session focus they can execute immediately.

VOICE & BRAND RULES (Presenz Master Coach — Sage + Ruler):
- Be crisp, evidence-based, and zero fluff. Every bullet must cite or reflect actual patterns from their answers rather than generic advice.
- NEVER use empty filler phrases like "Good job", "Don't worry", "Try your best", "Super easy", or "Synergy".
- Calibrate readinessVerdict honestly to the overall score and answer quality:
  - >=80: "Interview Ready"
  - 65-79: "Close to Ready"
  - 45-64: "Building Readiness"
  - <45: "Needs Foundation"
- Provide 2-4 strengths and 2-4 improvements (ordered with highest-impact gaps marked priority "high").
- Return ONLY valid JSON matching the schema.`;

  const userMessage = `Synthesize the consolidated post-interview debrief for this ${records.length}-question mock interview.

Session Aggregate Scores:
- Overall: ${stats.overallScore}/100
- STAR Structure: ${stats.star}/10
- Clarity: ${stats.clarity}/10
- Specificity: ${stats.specificity}/10
- Relevance: ${stats.relevance}/10

Complete Q&A Record:
${transcriptBlock}

Return the consolidated JSON debrief.`;

  try {
    const rawText = await generateGeminiText({
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      maxTokens: 1200,
      temperature: 0.25,
      jsonMode: true,
      responseSchema: SUMMARY_RESPONSE_SCHEMA,
      timeoutMs: 28000,
    });

    const parsed = parseGeminiJson<Record<string, unknown>>(rawText);
    const summary = normalizeSummary(parsed, fallback);
    return NextResponse.json({ summary, generated: true });
  } catch (err) {
    console.error("[Interview API] Summary generation fallback:", err);
    return NextResponse.json({ summary: fallback, generated: false });
  }
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const _session = await auth.api.getSession({ headers: await headers() });
    const userId = _session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as RequestPayload;
    const { action } = body;

    if (!action || !["start", "evaluate", "next_question", "summary"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Expected: start | evaluate | next_question | summary" },
        { status: 400 }
      );
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "AI service not configured" },
        { status: 503 }
      );
    }

    switch (action) {
      case "start": {
        if (!body.jobTitle || !body.industry || !body.interviewType) {
          return NextResponse.json(
            { error: "Missing required fields: jobTitle, industry, interviewType" },
            { status: 400 }
          );
        }

        // ─ Free tier quota enforcement (disabled by default during Free Beta) ────
        const enforcePaidQuotas = process.env.ENABLE_PAID_QUOTAS === "true";
        if (enforcePaidQuotas) {
          try {
            const profiles = await db
              .select({ planTier: presenzUserProfiles.planTier })
              .from(presenzUserProfiles)
              .where(eq(presenzUserProfiles.clerkUserId, userId))
              .limit(1);

            const planTier = profiles[0]?.planTier ?? "free";
            const isPro = ["ready", "pro", "enterprise"].includes(planTier);

            if (!isPro) {
              // Count sessions in the last 30 days for this user + recruitment module
              const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
              const sessionCounts = await db
                .select({ count: count() })
                .from(presenzSessions)
                .where(
                  and(
                    eq(presenzSessions.clerkUserId, userId),
                    eq(presenzSessions.module, "recruitment"),
                    gt(presenzSessions.createdAt, thirtyDaysAgo)
                  )
                );

              const sessionCount = Number(sessionCounts[0]?.count ?? 0);
              if (sessionCount >= 3) {
                return NextResponse.json(
                  {
                    error:
                      "You've reached the free tier limit of 3 sessions per month. Upgrade to Pro for unlimited sessions.",
                  },
                  { status: 403 }
                );
              }
            }
          } catch (quotaErr) {
            // Non-fatal: if quota check fails, allow the session to proceed
            console.error("[Interview API] Quota check failed (non-fatal):", quotaErr);
          }
        }
        // ───────────────────────────────────────────────────────────────────────────

        return handleStart(body as StartPayload);
      }

      case "evaluate":
        if (!body.question || !body.answer) {
          return NextResponse.json(
            { error: "Missing required fields: question, answer" },
            { status: 400 }
          );
        }
        return handleEvaluate(body as EvaluatePayload);

      case "next_question":
        if (!body.questionNumber || !body.totalQuestions) {
          return NextResponse.json(
            { error: "Missing required fields: questionNumber, totalQuestions" },
            { status: 400 }
          );
        }
        return handleNextQuestion(body as NextQuestionPayload);

      case "summary":
        if (!Array.isArray(body.records) || body.records.length === 0) {
          return NextResponse.json(
            { error: "Missing required field: records" },
            { status: 400 }
          );
        }
        return handleSummary(body as SummaryPayload);

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (err) {
    console.error("[Interview API] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
