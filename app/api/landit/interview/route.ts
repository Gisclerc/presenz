// ─────────────────────────────────────────────────────────────────────────────
// /api/landit/interview/route.ts — Echo / JDV Labs Sim Team
// Sprint 2 · 2026-08-01 | Updated: 2026-08-02 (intake context injection)
// Sprint R1 · 2026-08-13 (timeout protection, quota enforcement)
// Updated: structured tool-based evaluation scoring + calibrated rubric + full context
//
// Interview session API. Three actions:
//   start         → generates first question, returns session_id + question
//   evaluate      → evaluates user answer, returns feedback + validated scores
//   next_question → generates next question using full role context + history
// ─────────────────────────────────────────────────────────────────────────────

// Vercel/Next.js: allow up to 60s for Claude responses
export const maxDuration = 60;

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { buildLandItContext, type LandItIntakeData } from "@/lib/intake-context";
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
  intakeContext?: LandItIntakeData;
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
  intakeContext?: LandItIntakeData;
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
  intakeContext?: LandItIntakeData;
}

interface ValidatedScores {
  star: number;
  clarity: number;
  specificity: number;
  relevance: number;
}

type RequestPayload = StartPayload | EvaluatePayload | NextQuestionPayload;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey === "[SENSITIVE]") {
    throw new Error("AI service not configured");
  }
  return new Anthropic({ apiKey });
}

function getModel(): string {
  return process.env.CLAUDE_MODEL ?? "claude-sonnet-4-6";
}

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

// ─── Action: start ────────────────────────────────────────────────────────────

async function handleStart(client: Anthropic, payload: StartPayload) {
  const { jobTitle, industry, level, interviewType, totalQuestions, intakeContext } = payload;

  const contextPrefix = intakeContext ? buildLandItContext(intakeContext) : "";

  const systemPrompt = `${contextPrefix}You are an expert interview coach and hiring manager at a top ${industry} company.
You are conducting a ${interviewType} interview for a ${level} ${jobTitle} candidate.
Your job is to ask challenging, relevant interview questions one at a time.
Keep each question clear, direct, and under 3 sentences.
Do NOT answer the question yourself. Ask only — no preamble, no explanation.`;

  const userMessage = `Generate question 1 of ${totalQuestions} for this ${interviewType} interview.
Role: ${jobTitle}
Industry: ${industry}
Level: ${level}

Output ONLY the interview question. No label, no numbering, no preamble.`;

  // AbortController — 20s timeout per action (Sprint R1)
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let message: Awaited<ReturnType<typeof client.messages.create>>;
  try {
    message = await client.messages.create(
      {
        model: getModel(),
        max_tokens: 256,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      },
      { signal: controller.signal }
    );
  } catch (err: unknown) {
    clearTimeout(timeout);
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out. Please try again." }, { status: 504 });
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }

  const question =
    message.content[0]?.type === "text"
      ? message.content[0].text.trim()
      : "Tell me about a challenging project you worked on and how you approached it.";

  const sessionId = crypto.randomUUID();

  return NextResponse.json({
    session_id: sessionId,
    question,
    totalQuestions,
    questionNumber: 1,
  });
}

// ─── Action: evaluate ─────────────────────────────────────────────────────────

const EVALUATE_TOOL: Anthropic.Tool = {
  name: "submit_interview_evaluation",
  description:
    "Submit concise, actionable coaching feedback and strictly calibrated 0-10 scores for the candidate's interview answer.",
  input_schema: {
    type: "object",
    properties: {
      feedback: {
        type: "string",
        description:
          "Concise, direct, actionable coaching feedback under 150 words referencing specific strengths and gaps in the candidate's actual answer. Do not include JSON or score numbers in the feedback text.",
      },
      star: {
        type: "integer",
        minimum: 0,
        maximum: 10,
        description: "0-10 integer score for answer structure (STAR / problem-solving / decision framework).",
      },
      clarity: {
        type: "integer",
        minimum: 0,
        maximum: 10,
        description: "0-10 integer score for clarity, organization, and conciseness.",
      },
      specificity: {
        type: "integer",
        minimum: 0,
        maximum: 10,
        description: "0-10 integer score for concrete details, personal actions, and measurable outcomes.",
      },
      relevance: {
        type: "integer",
        minimum: 0,
        maximum: 10,
        description: "0-10 integer score for how directly the answer addressed the actual question and target role.",
      },
    },
    required: ["feedback", "star", "clarity", "specificity", "relevance"],
  },
};

async function handleEvaluate(client: Anthropic, payload: EvaluatePayload) {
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

  const contextPrefix = intakeContext ? buildLandItContext(intakeContext) : "";
  const roleContext = [
    jobTitle ? `Target Role: ${jobTitle}` : null,
    industry ? `Industry: ${industry}` : null,
    level ? `Experience Level: ${level}` : null,
    interviewType ? `Interview Type: ${interviewType}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const structureCriterion = getStructureCriterion(interviewType);

  const systemPrompt = `${contextPrefix}You are a rigorous, fair, expert interview coach evaluating a candidate's response.
${roleContext ? `Interview Context: ${roleContext}\n` : ""}
Use the submit_interview_evaluation tool to return your feedback and calibrated 0-10 integer scores.

Scoring Criteria:
- ${structureCriterion}
- clarity: How coherent, well-paced, and easy to follow the response was.
- specificity: How concrete, example-driven, and outcome-oriented the answer was (penalize vague claims or missing metrics/details).
- relevance: How directly and completely the answer addressed the exact question asked for this role and level.

STRICT CALIBRATION RUBRIC (use the FULL 0-10 scale — do NOT default to 7):
- 0-1: Non-answer, gibberish, off-topic, refusal ("I don't know"), or <10 words with no substance.
- 2-3: Extremely weak or vague; misses the question, lacks structure, no concrete example or action.
- 4-5: Below bar; touches the topic but stays generic, rambles, or omits actions/results.
- 6-7: Solid/adequate; answers the question with some structure and context, but misses sharp metrics, depth, or clear personal ownership.
- 8-9: Strong; clear structure, concrete personal actions, measurable impact, and well-calibrated to the target level.
- 10: Exceptional; crisp, compelling, specific, measurable, and directly tailored to the role with zero fluff.

Score each dimension independently (it is normal for e.g. relevance to be 8 while specificity is 4).
Keep feedback under 150 words, direct, encouraging yet honest, and grounded in what the candidate actually wrote.`;

  const userMessage = `Question ${questionNumber}: "${question}"

Candidate's Answer:
"""
${answer}
"""

Evaluate this response honestly using the full 0-10 rubric via submit_interview_evaluation.`;

  // AbortController — 25s timeout per evaluation
  const controllerEval = new AbortController();
  const timeoutEval = setTimeout(() => controllerEval.abort(), 25000);
  let messageEval: Awaited<ReturnType<typeof client.messages.create>>;
  try {
    messageEval = await client.messages.create(
      {
        model: getModel(),
        max_tokens: 600,
        temperature: 0.2,
        system: systemPrompt,
        tools: [EVALUATE_TOOL],
        tool_choice: { type: "tool", name: "submit_interview_evaluation" },
        messages: [{ role: "user", content: userMessage }],
      },
      { signal: controllerEval.signal }
    );
  } catch (err: unknown) {
    clearTimeout(timeoutEval);
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out. Please try again." }, { status: 504 });
    }
    throw err;
  } finally {
    clearTimeout(timeoutEval);
  }

  // Primary path: structured tool_use output
  const toolBlock = messageEval.content.find(
    (block): block is Anthropic.ToolUseBlock =>
      block.type === "tool_use" && block.name === "submit_interview_evaluation"
  );

  if (toolBlock && toolBlock.input && typeof toolBlock.input === "object") {
    const input = toolBlock.input as Record<string, unknown>;
    const scores = normalizeScores(input);
    const feedback =
      typeof input.feedback === "string" && input.feedback.trim()
        ? input.feedback.trim()
        : "Good attempt. Try to add more concrete details and measurable outcomes.";

    return NextResponse.json({ feedback, scores });
  }

  // Fallback path if model returned a text block instead of tool_use
  const textBlock = messageEval.content.find(
    (block): block is Anthropic.TextBlock => block.type === "text"
  );
  const rawText = textBlock?.text.trim() ?? "";
  const { cleanFeedback, scores } = extractFallbackScores(rawText);

  return NextResponse.json({
    feedback:
      cleanFeedback ||
      "Good attempt. Try to be more specific with concrete examples and measurable results.",
    scores,
  });
}

// ─── Action: next_question ────────────────────────────────────────────────────

async function handleNextQuestion(
  client: Anthropic,
  payload: NextQuestionPayload
) {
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

  const contextPrefix = intakeContext ? buildLandItContext(intakeContext) : "";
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

  const systemPrompt = `${contextPrefix}You are an expert interview coach and hiring manager${industry ? ` in ${industry}` : ""} conducting a structured ${interviewType ?? "behavioral"} interview${jobTitle ? ` for a ${level ? `${level} ` : ""}${jobTitle}` : ""}.
Generate the next interview question. Build naturally on the conversation so far while staying aligned with the target role, level, and interview type.
Ask a different angle or competency — don't repeat themes already covered.
Keep the question clear, direct, and under 3 sentences.
Output ONLY the question — no label, no numbering, no preamble.`;

  const userMessage = `Generate question ${questionNumber} of ${totalQuestions}.
${roleDetails ? `\n${roleDetails}\n` : ""}
Conversation so far:
${historyText}

Output only the next interview question.`;

  // AbortController — 20s timeout per action (Sprint R1)
  const controllerNext = new AbortController();
  const timeoutNext = setTimeout(() => controllerNext.abort(), 20000);
  let messageNext: Awaited<ReturnType<typeof client.messages.create>>;
  try {
    messageNext = await client.messages.create(
      {
        model: getModel(),
        max_tokens: 256,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      },
      { signal: controllerNext.signal }
    );
  } catch (err: unknown) {
    clearTimeout(timeoutNext);
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out. Please try again." }, { status: 504 });
    }
    throw err;
  } finally {
    clearTimeout(timeoutNext);
  }

  const question =
    messageNext.content[0]?.type === "text"
      ? messageNext.content[0].text.trim()
      : `Describe a time you had to adapt quickly to an unexpected change in your work.`;

  return NextResponse.json({
    question,
    questionNumber,
    totalQuestions,
  });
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

    if (!action || !["start", "evaluate", "next_question"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Expected: start | evaluate | next_question" },
        { status: 400 }
      );
    }

    let client: Anthropic;
    try {
      client = getClient();
    } catch {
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

        // ─ Free tier quota enforcement (Sprint R1) ───────────────────────────────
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
                  eq(presenzSessions.module, "landit"),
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
        // ───────────────────────────────────────────────────────────────────────────

        return handleStart(client, body as StartPayload);
      }

      case "evaluate":
        if (!body.question || !body.answer) {
          return NextResponse.json(
            { error: "Missing required fields: question, answer" },
            { status: 400 }
          );
        }
        return handleEvaluate(client, body as EvaluatePayload);

      case "next_question":
        if (!body.questionNumber || !body.totalQuestions) {
          return NextResponse.json(
            { error: "Missing required fields: questionNumber, totalQuestions" },
            { status: 400 }
          );
        }
        return handleNextQuestion(client, body as NextQuestionPayload);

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
