import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import Anthropic from "@anthropic-ai/sdk";
import { pool } from "@/lib/db";
import { buildC3STContext, type C3STIntakeData } from "@/lib/intake-context";

export const maxDuration = 60; // Allow up to 60s for final-turn triple Claude calls

// Helper: wraps a Claude call with an AbortController timeout (F03)
async function withClaudeTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 20000,
  label = 'Claude call'
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const result = await fn(controller.signal);
    clearTimeout(timeout);
    return result;
  } catch (err: unknown) {
    clearTimeout(timeout);
    if (controller.signal.aborted) {
      throw Object.assign(new Error(`${label} timed out after ${timeoutMs}ms`), { name: 'AbortError' });
    }
    throw err;
  }
}

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-4-6";

// =====================================================================
// SCENARIO PERSONAS — character system prompts for each scenario
// =====================================================================
const SCENARIO_PERSONAS: Record<string, {
  characterName: string;
  characterRole: string;
  systemPrompt: string;
  openingLine: string;
  maxTurns: number;
}> = {
  negotiation: {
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

interface SessionRequest {
  action: "start" | "respond" | "autosave" | "check" | "abandon";
  scenarioId?: string;
  userMessage?: string;
  conversationHistory?: ConversationTurn[];
  sessionId?: string;
  intakeContext?: C3STIntakeData;
  turnCount?: number;
  topicOrScenario?: string | null;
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

    const body: SessionRequest = await req.json();
    const { action, scenarioId, userMessage, conversationHistory, sessionId, intakeContext, topicOrScenario } = body;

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
      // Create session record in DB
      let newSessionId = sessionId;
      try {
        const result = await pool.query(
          `INSERT INTO presenz_sessions (clerk_user_id, session_type, scenario_id, status, module, metadata)
           VALUES ($1, 'c3st', $2, 'in_progress', 'c3st', $3) RETURNING id`,
          [userId, scenarioId, JSON.stringify({
            characterName: persona.characterName,
            characterRole: persona.characterRole,
            scenarioId,
            startedAt: new Date().toISOString(),
          })]
        );
        if (result.rows[0]) {
          newSessionId = result.rows[0].id;
        }
      } catch {
        console.warn("Could not create presenz_sessions record");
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
          `UPDATE presenz_sessions SET conversation_history = $1, turn_count = $2, 
           last_activity_at = now(), topic_or_scenario = $3 
           WHERE id = $4 AND clerk_user_id = $5`,
          [
            JSON.stringify(conversationHistory || []),
            conversationHistory ? Math.floor(conversationHistory.length / 2) : 0,
            topicOrScenario || scenarioId || null,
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
           WHERE clerk_user_id = $1 AND status = 'active' 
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
    // ACTION: ABANDON — mark session as abandoned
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
          `UPDATE presenz_sessions SET status = 'abandoned' WHERE id = $1 AND clerk_user_id = $2`,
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
      if (!userMessage) {
        return NextResponse.json({ error: "userMessage required" }, { status: 400 });
      }
      if (!conversationHistory) {
        return NextResponse.json({ error: "conversationHistory required" }, { status: 400 });
      }

      // F08 — IDOR Fix: sessionId is MANDATORY; validate ownership before proceeding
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

      const turnNumber = Math.floor(conversationHistory.length / 2) + 1;
      const isLastTurn = turnNumber >= persona.maxTurns;

      // Build messages array for Claude character response
      const messages: Anthropic.MessageParam[] = conversationHistory.map((turn) => ({
        role: turn.role,
        content: turn.content,
      }));
      messages.push({ role: "user", content: userMessage });

      // Build system prompt with optional intake context prefix
      const baseSystemPrompt = intakePrefix
        ? `${intakePrefix}${persona.systemPrompt}`
        : persona.systemPrompt;

      // If this is the final turn, add a director note to wrap up
      const systemPrompt = isLastTurn
        ? `${baseSystemPrompt}\n\nDIRECTOR NOTE: This is the final exchange. Bring the conversation to a natural conclusion — give a definitive response that resolves or closes the scenario. Stay in character.`
        : baseSystemPrompt;

      // Get character response from Claude (F03 — 20s timeout)
      let characterRes: Anthropic.Message;
      try {
        characterRes = (await withClaudeTimeout(
          (signal) => anthropic.messages.create({
            model: MODEL,
            max_tokens: 300,
            system: systemPrompt,
            messages,
            stream: false,
          }, { signal }),
          20000,
          'Character response'
        )) as Anthropic.Message;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return NextResponse.json({ error: "Character response timed out" }, { status: 504 });
        }
        throw err;
      }

      const characterResponse =
        characterRes.content[0].type === "text"
          ? characterRes.content[0].text
          : "";

      // Score the user's turn
      const scoreContext = conversationHistory
        .slice(-6)
        .map((t) => `${t.role === "user" ? "USER" : "CHARACTER"}: ${t.content}`)
        .join("\n");

      const scoringContext = `SCENARIO: ${scenarioId} — ${persona.characterName} (${persona.characterRole})

RECENT CONVERSATION:
${scoreContext}

USER'S LATEST RESPONSE (the one to evaluate):
"${userMessage}"`;

      let turnScore = { composure: 7, communication: 7, decisionQuality: 7, feedback: "", composureNote: "", communicationNote: "", decisionNote: "" };
      try {
        let scoringText = "{}";
        try {
          const scoreRes = (await withClaudeTimeout(
            (signal) => anthropic.messages.create({
              model: MODEL,
              max_tokens: 400,
              system: SCORING_PROMPT,
              messages: [{ role: "user", content: scoringContext }],
              stream: false,
            }, { signal }),
            20000,
            'Turn scoring'
          )) as Anthropic.Message;
          scoringText = scoreRes.content[0].type === "text" ? scoreRes.content[0].text : "{}";
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') {
            console.warn('[C3ST Scoring] Scoring call timed out — using defaults');
          } else {
            throw err;
          }
        }

        const parsed = JSON.parse(scoringText);
        turnScore = { ...turnScore, ...parsed };
      } catch (parseError) {
        // Scoring failure is non-fatal (F22 — discriminating log)
        console.error('[C3ST Scoring] JSON parse failed — returning default scores. Raw response:', String(parseError).substring(0, 200));
        console.warn("Turn scoring parse failed");
      }

      // If this is the last turn, generate final debrief
      let finalScore = null;
      let debrief = null;

      if (isLastTurn) {
        const fullHistory = [
          ...conversationHistory,
          { role: "user", content: userMessage },
          { role: "assistant", content: characterResponse },
        ];

        const debriefContext = fullHistory
          .map((t) => `${t.role === "user" ? "USER" : "CHARACTER"}: ${t.content}`)
          .join("\n\n");

        try {
          let debriefText = "{}";
          try {
            const debriefRes = (await withClaudeTimeout(
              (signal) => anthropic.messages.create({
                model: MODEL,
                max_tokens: 600,
                system: DEBRIEF_PROMPT,
                messages: [{
                  role: "user",
                  content: `SCENARIO: ${scenarioId} — ${persona.characterName}\n\nFULL CONVERSATION:\n${debriefContext}`,
                }],
                stream: false,
              }, { signal }),
              20000,
              'Final debrief'
            )) as Anthropic.Message;
            debriefText = debriefRes.content[0].type === "text" ? debriefRes.content[0].text : "{}";
          } catch (err: unknown) {
            if (err instanceof Error && err.name === 'AbortError') {
              console.warn('[C3ST Debrief] Debrief call timed out — using default debrief');
            } else {
              throw err;
            }
          }

          debrief = JSON.parse(debriefText);
          finalScore = debrief?.overallScore ?? 70;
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

        // Update session record with final score
        if (sessionId) {
          try {
            const updateResult = await pool.query(
              `UPDATE presenz_sessions SET status = 'completed', overall_score = $1,
               metadata = $2, completed_at = now() WHERE id = $3 AND clerk_user_id = $4`,
              [finalScore, JSON.stringify({ characterName: persona.characterName, characterRole: persona.characterRole, scenarioId, debrief }), sessionId, userId]
            );
            // Only insert outcome record if we owned and successfully updated the session
            if (updateResult.rowCount && updateResult.rowCount > 0) {
              await pool.query(
                `INSERT INTO presenz_scenario_outcomes
                 (session_id, scenario_id, decision_path, outcome_label, debrief_text)
                 VALUES ($1, $2, $3, $4, $5)`,
                [sessionId, scenarioId, JSON.stringify([]), debrief?.outcome ?? '', JSON.stringify(debrief)]
              );
            }
          } catch {
            console.warn("Could not update session record");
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
