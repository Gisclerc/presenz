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
import { buildC3STContext, type C3STIntakeData } from "@/lib/intake-context";

export const maxDuration = 60; // Allow up to 60s for final-turn triple Gemini calls

// =====================================================================
// SCENARIO PERSONAS — character system prompts for each scenario
// =====================================================================
interface ScenarioPersona {
  title: string;
  description: string;
  industry: string;
  difficulty: "beginner" | "intermediate" | "advanced" | "expert";
  estimatedMinutes: number;
  color: string;
  situationBriefing: string;
  characterName: string;
  characterRole: string;
  systemPrompt: string;
  openingLine: string;
  maxTurns: number;
}

const SCENARIO_PERSONAS: Record<string, ScenarioPersona> = {
  negotiation: {
    title: "Offer Negotiation",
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
};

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
  action: "start" | "respond" | "autosave" | "check" | "abandon";
  scenarioId?: string;
  userMessage?: string;
  conversationHistory?: ConversationTurn[];
  sessionId?: string;
  intakeContext?: C3STIntakeData;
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
      topicOrScenario,
      turnScores,
    } = body;

    // Build intake context prefix for AI injection
    const intakePrefix = intakeContext ? buildC3STContext(intakeContext) : "";

    // ------------------------------------------------------------------
    // ACTION: START — begin a new simulation session
    // ------------------------------------------------------------------
    if (action === "start") {
      if (!scenarioId) {
        return NextResponse.json({ error: "scenarioId is required for start action" }, { status: 400 });
      }
      const persona = SCENARIO_PERSONAS[scenarioId];
      if (!persona) {
        return NextResponse.json({ error: "Unknown scenario" }, { status: 400 });
      }
      // Create session record in DB (status must match session_status enum; slug goes in topic_or_scenario)
      let newSessionId = sessionId;
      try {
        const initialHistory: ConversationTurn[] = [
          { role: "assistant", content: persona.openingLine },
        ];
        const result = await pool.query(
          `INSERT INTO presenz_sessions (
             clerk_user_id, session_type, topic_or_scenario, status, module,
             conversation_history, turn_count, last_activity_at, metadata
           )
           VALUES ($1, 'c3st', $2, 'active', 'c3st', $3, 0, now(), $4) RETURNING id`,
          [
            userId,
            scenarioId,
            JSON.stringify(initialHistory),
            JSON.stringify({
              characterName: persona.characterName,
              characterRole: persona.characterRole,
              maxTurns: persona.maxTurns,
              openingLine: persona.openingLine,
              scenarioId,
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
        characterName: persona.characterName,
        characterRole: persona.characterRole,
        openingLine: persona.openingLine,
        maxTurns: persona.maxTurns,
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
        const autosavePersona = resolvedScenarioId
          ? SCENARIO_PERSONAS[resolvedScenarioId]
          : undefined;
        const metadataPatch: Record<string, unknown> = {};
        if (autosavePersona && resolvedScenarioId) {
          metadataPatch.characterName = autosavePersona.characterName;
          metadataPatch.characterRole = autosavePersona.characterRole;
          metadataPatch.maxTurns = autosavePersona.maxTurns;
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
          `SELECT id, topic_or_scenario, turn_count, created_at FROM presenz_sessions 
           WHERE clerk_user_id = $1 AND module = 'c3st' AND status = 'active' 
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

      const turnNumber = Math.floor(conversationHistory.length / 2) + 1;
      const isLastTurn = turnNumber >= persona.maxTurns;

      // Build messages array for Gemini character response
      const messages: GeminiMessage[] = conversationHistory.map((turn) => ({
        role: turn.role,
        content: turn.content,
      }));
      messages.push({ role: "user", content: trimmedMessage });

      // Build system prompt with optional intake context prefix + plain dialogue formatting rule
      const noMarkdownRule =
        "\n\nDo not use markdown formatting such as asterisks or bolding in your dialogue.";
      const baseSystemPrompt = `${
        intakePrefix ? `${intakePrefix}${persona.systemPrompt}` : persona.systemPrompt
      }${noMarkdownRule}`;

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

      // Score the user's turn
      const scoreContext = conversationHistory
        .slice(-6)
        .map((t) => `${t.role === "user" ? "USER" : "CHARACTER"}: ${t.content}`)
        .join("\n");

      const scoringContext = `SCENARIO: ${scenarioId} — ${persona.characterName} (${persona.characterRole})

RECENT CONVERSATION:
${scoreContext}

USER'S LATEST RESPONSE (the one to evaluate):
"${trimmedMessage}"`;

      let turnScore = { composure: 7, communication: 7, decisionQuality: 7, feedback: "", composureNote: "", communicationNote: "", decisionNote: "" };
      try {
        let scoringText = "{}";
        try {
          scoringText = await generateGeminiText({
            system: SCORING_PROMPT,
            messages: [{ role: "user", content: scoringContext }],
            maxTokens: 400,
            jsonMode: true,
            timeoutMs: 20000,
          });
        } catch (err: unknown) {
          if (err instanceof Error && err.name === "AbortError") {
            console.warn("[C3ST Scoring] Scoring call timed out — using defaults");
          } else {
            throw err;
          }
        }

        const parsed = parseGeminiJson<Partial<typeof turnScore>>(scoringText);
        turnScore = { ...turnScore, ...parsed };
      } catch (parseError) {
        // Scoring failure is non-fatal (F22 — discriminating log)
        console.error("[C3ST Scoring] JSON parse failed — returning default scores. Raw response:", String(parseError).substring(0, 200));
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

        try {
          let debriefText = "{}";
          try {
            debriefText = await generateGeminiText({
              system: DEBRIEF_PROMPT,
              messages: [{
                role: "user",
                content: `SCENARIO: ${scenarioId} — ${persona.characterName}\n\nFULL CONVERSATION:\n${debriefContext}`,
              }],
              maxTokens: 600,
              jsonMode: true,
              timeoutMs: 20000,
            });
          } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
              console.warn("[C3ST Debrief] Debrief call timed out — using default debrief");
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
            characterName: persona.characterName,
            characterRole: persona.characterRole,
            maxTurns: persona.maxTurns,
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
            console.error("[c3st/session] Failed to update completed session record:", updateErr);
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
                  "[c3st/session] Could not resolve scenario UUID for slug:",
                  scenarioId
                );
              }
            } catch (outcomeErr) {
              console.error("[c3st/session] Failed to insert scenario outcome:", outcomeErr);
            }

            // Recalculate live Learning (c3st) score and overall Readiness score (non-fatal)
            try {
              const avgResult = await pool.query(
                `SELECT AVG(overall_score)::float AS avg_score
                 FROM presenz_sessions
                 WHERE clerk_user_id = $1
                   AND module = 'c3st'
                   AND status = 'completed'
                   AND overall_score IS NOT NULL`,
                [userId]
              );

              const rawAvg = avgResult.rows[0]?.avg_score;
              const hasAvg = typeof rawAvg === "number" && Number.isFinite(rawAvg);

              const profileResult = await pool.query(
                `SELECT landit_score, orate_score, c3st_score
                 FROM presenz_user_profiles
                 WHERE clerk_user_id = $1
                 LIMIT 1`,
                [userId]
              );

              if (profileResult.rows.length > 0) {
                const prof = profileResult.rows[0];
                const prevC3st = parseFloat(prof.c3st_score ?? "0") || 0;
                const newC3st = hasAvg
                  ? Math.round(rawAvg * 100) / 100
                  : Math.round(finalScore * 100) / 100;
                const landitScore = parseFloat(prof.landit_score ?? "0") || 0;
                const orateScore = parseFloat(prof.orate_score ?? "0") || 0;
                const readinessScore =
                  Math.round(
                    (landitScore * 0.4 + orateScore * 0.35 + newC3st * 0.25) * 100
                  ) / 100;
                const delta = Math.round((newC3st - prevC3st) * 100) / 100;

                await pool.query(
                  `UPDATE presenz_user_profiles
                   SET c3st_score = $1,
                       readiness_score = $2,
                       last_active_at = now(),
                       updated_at = now()
                   WHERE clerk_user_id = $3`,
                  [newC3st.toFixed(2), readinessScore.toFixed(2), userId]
                );

                await pool.query(
                  `INSERT INTO presenz_readiness_history
                     (clerk_user_id, module, score, delta, trigger_session_id, recorded_at)
                   VALUES ($1, 'c3st', $2, $3, $4, now())`,
                  [userId, newC3st.toFixed(2), delta.toFixed(2), sessionId]
                );
              }
            } catch (readinessErr) {
              console.error(
                "[c3st/session] Readiness recalculation error (non-fatal):",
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
              title: persona.title,
              score: finalScore,
              durationSeconds: computedDuration,
              metadata: {
                sessionId,
                scenarioId,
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
        maxTurns: persona.maxTurns,
        finalScore: finalScore ?? null,
        debrief: debrief ?? null,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("C3ST session error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
