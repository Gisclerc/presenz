// ─────────────────────────────────────────────────────────────────────────────
// /api/landit/interview/route.ts — Echo / JDV Labs Sim Team
// Sprint 2 · 2026-08-01 | Updated: 2026-08-02 (intake context injection)
// Sprint R1 · 2026-08-13 (timeout protection, quota enforcement)
//
// Interview session API. Three actions:
//   start         → generates first question, returns session_id + question
//   evaluate      → evaluates user answer, returns feedback + scores JSON block
//   next_question → generates next question using conversation history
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

interface StartPayload {
  action: "start";
  jobTitle: string;
  industry: string;
  level: string;
  interviewType: "behavioral" | "technical" | "situational";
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
  intakeContext?: LandItIntakeData;
}

interface NextQuestionPayload {
  action: "next_question";
  session_id: string;
  questionNumber: number;
  totalQuestions: number;
  conversationHistory: ConversationTurn[];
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
    message.content[0].type === "text"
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

async function handleEvaluate(client: Anthropic, payload: EvaluatePayload) {
  const { question, answer, questionNumber, intakeContext } = payload;

  const contextPrefix = intakeContext ? buildLandItContext(intakeContext) : "";

  const systemPrompt = `${contextPrefix}You are an expert interview coach evaluating candidate responses.
Provide concise, actionable feedback on the answer. Be direct and specific.

After your feedback paragraph(s), output a JSON block with scores:

\`\`\`json
{
  "star": <0-10>,
  "clarity": <0-10>,
  "specificity": <0-10>,
  "relevance": <0-10>
}
\`\`\`

Score definitions:
- star: How well they followed Situation → Task → Action → Result structure
- clarity: How clear and easy to follow the response was  
- specificity: How concrete and example-driven (not vague/generic)
- relevance: How well it addressed the actual question asked

Keep feedback under 150 words. Be encouraging but honest.`;

  const userMessage = `Question ${questionNumber}: "${question}"

Candidate's Answer:
"${answer}"

Evaluate this response.`;

  // AbortController — 20s timeout per action (Sprint R1)
  const controllerEval = new AbortController();
  const timeoutEval = setTimeout(() => controllerEval.abort(), 20000);
  let messageEval: Awaited<ReturnType<typeof client.messages.create>>;
  try {
    messageEval = await client.messages.create(
      {
        model: getModel(),
        max_tokens: 512,
        system: systemPrompt,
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

  const feedback =
    messageEval.content[0].type === "text"
      ? messageEval.content[0].text.trim()
      : "Good attempt. Try to be more specific with concrete examples using the STAR method.";

  // Parse scores out of Claude's embedded JSON block
  const scoreMatch = feedback.match(/```json\n([\s\S]*?)\n```/);
  let scores = null;
  if (scoreMatch) {
    try {
      scores = JSON.parse(scoreMatch[1]);
    } catch (parseErr) {
      console.error("[Interview API] Score JSON parse failure:", parseErr, "| Raw match:", scoreMatch[1]);
      // scores remains null
    }
  } else {
    console.error("[Interview API] No score JSON block found in evaluate response. Scores will be null.");
  }
  const cleanFeedback = feedback.replace(/```json[\s\S]*?```/g, "").trim();

  return NextResponse.json({ feedback: cleanFeedback, scores });
}

// ─── Action: next_question ────────────────────────────────────────────────────

async function handleNextQuestion(
  client: Anthropic,
  payload: NextQuestionPayload
) {
  const { questionNumber, totalQuestions, conversationHistory } = payload;

  // Build context from conversation history (last 6 turns to stay within limits)
  const recentHistory = conversationHistory.slice(-6);
  const historyText = recentHistory
    .map((t) => `${t.role === "user" ? "Candidate" : "Interviewer"}: ${t.content}`)
    .join("\n\n");

  const systemPrompt = `You are an expert interview coach conducting a structured interview.
Generate the next interview question. Build naturally on the conversation so far.
Ask a different angle or topic — don't repeat themes already covered.
Keep the question clear, direct, and under 3 sentences.
Output ONLY the question — no label, no numbering, no preamble.`;

  const userMessage = `Generate question ${questionNumber} of ${totalQuestions}.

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
    messageNext.content[0].type === "text"
      ? messageNext.content[0].text.trim()
      : `Question ${questionNumber}: Describe a time you had to adapt quickly to an unexpected change.`;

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
