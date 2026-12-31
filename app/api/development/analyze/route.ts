import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { generateGeminiText, parseGeminiJson } from "@/lib/gemini";
import { pool } from "@/lib/db";
import { logUserActivity } from "@/lib/activity";
import {
  buildDevelopmentContext,
  pressureLevelToExperience,
  type DevelopmentIntakeData,
} from "@/lib/intake-context";

export const maxDuration = 60;

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/development/analyze
//
// Accepts: { transcript, drillType, topic, duration, targetAudience }
// Returns: full speech coaching analysis from Gemini
// Saves:   presenz_sessions + presenz_speech_metrics
// ─────────────────────────────────────────────────────────────────────────────

// Strict fillers — flag from 1st occurrence (clear verbal tics)
const STRICT_FILLERS = ["um", "uh", "like", "you know", "literally"];

// Contextual words — only flag if they appear 3+ times (legitimate in normal speech)
const CONTEXTUAL_FILLERS = [
  "basically", "right", "so", "well", "actually",
  "honestly", "I mean", "kind of", "sort of", "you see",
];

const CONTEXTUAL_THRESHOLD = 3;

function countFillers(transcript: string): { total: number; breakdown: Record<string, number> } {
  const lower = transcript.toLowerCase();
  const breakdown: Record<string, number> = {};
  let total = 0;

  // Strict fillers: count from first occurrence
  for (const filler of STRICT_FILLERS) {
    const regex = new RegExp(`\\b${filler.replace(" ", "\\s+")}\\b`, "gi");
    const matches = lower.match(regex);
    const count = matches ? matches.length : 0;
    if (count > 0) {
      breakdown[filler] = count;
      total += count;
    }
  }

  // Contextual fillers: only flag if they appear >= CONTEXTUAL_THRESHOLD times
  // Score proportionally to excess usage (count - threshold + 1), not from first instance
  for (const filler of CONTEXTUAL_FILLERS) {
    const regex = new RegExp(`\\b${filler.replace(" ", "\\s+")}\\b`, "gi");
    const matches = lower.match(regex);
    const count = matches ? matches.length : 0;
    if (count >= CONTEXTUAL_THRESHOLD) {
      const excessCount = count - CONTEXTUAL_THRESHOLD + 1; // score excess usage, not total
      breakdown[filler] = count;       // show real count for transparency
      total += excessCount;            // penalize only excess occurrences
    }
  }

  return { total, breakdown };
}

function countWords(transcript: string): number {
  return transcript
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

function calcWPM(wordCount: number, durationSeconds: number): number {
  if (durationSeconds <= 0) return 0;
  return Math.round((wordCount / durationSeconds) * 60);
}

function getPacingVerdict(wpm: number): "too_slow" | "ideal" | "too_fast" {
  if (wpm < 110) return "too_slow";
  if (wpm > 175) return "too_fast";
  return "ideal";
}

export async function POST(req: NextRequest) {
  // ─── Auth ──────────────────────────────────────────────────────────────────
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ─── Parse body ────────────────────────────────────────────────────────────
  let body: {
    transcript: string;
    drillType: string;
    topic: string;
    duration: number | null; // seconds — null if user never started timer
    targetAudience: string;
    intakeContext?: DevelopmentIntakeData;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { transcript, drillType, topic, duration, targetAudience, intakeContext } = body;

  // Hydrate shared career context from DB if not already included on intakeContext
  let resolvedIntakeContext: DevelopmentIntakeData | undefined = intakeContext;
  if (!resolvedIntakeContext?.shared_industry && !resolvedIntakeContext?.shared_role) {
    try {
      const prefRes = await pool.query(
        `SELECT mp.module,
                mp.recruitment_industry,
                mp.recruitment_target_role,
                mp.recruitment_experience,
                mp.learning_industry,
                mp.learning_role,
                mp.learning_pressure_level
         FROM presenz_module_preferences mp
         INNER JOIN presenz_user_profiles up ON up.id = mp.user_profile_id
         WHERE up.clerk_user_id = $1
           AND mp.module IN ('recruitment', 'learning')`,
        [userId]
      );
      const rec = prefRes.rows.find((r) => r.module === "recruitment");
      const learn = prefRes.rows.find((r) => r.module === "learning");
      const sharedIndustry =
        (typeof rec?.recruitment_industry === "string" && rec.recruitment_industry.trim()) ||
        (typeof learn?.learning_industry === "string" && learn.learning_industry.trim()) ||
        "";
      const sharedRole =
        (typeof rec?.recruitment_target_role === "string" && rec.recruitment_target_role.trim()) ||
        (typeof learn?.learning_role === "string" && learn.learning_role.trim()) ||
        "";
      const sharedExperience =
        (typeof rec?.recruitment_experience === "string" && rec.recruitment_experience.trim()) ||
        pressureLevelToExperience(
          typeof learn?.learning_pressure_level === "string"
            ? learn.learning_pressure_level
            : null
        );
      const sharedPressure =
        typeof learn?.learning_pressure_level === "string"
          ? learn.learning_pressure_level.trim()
          : "";
      if (sharedIndustry || sharedRole || sharedExperience || sharedPressure) {
        resolvedIntakeContext = {
          ...(resolvedIntakeContext ?? {}),
          ...(sharedIndustry ? { shared_industry: sharedIndustry } : {}),
          ...(sharedRole ? { shared_role: sharedRole } : {}),
          ...(sharedExperience ? { shared_experience: sharedExperience } : {}),
          ...(sharedPressure ? { shared_pressure_level: sharedPressure } : {}),
        };
      }
    } catch {
      // Non-fatal — proceed with client intakeContext if table/rows unavailable
    }
  }

  // Build intake context prefix for AI injection
  const intakePrefix = resolvedIntakeContext
    ? buildDevelopmentContext(resolvedIntakeContext)
    : "";

  if (!transcript || transcript.trim().length < 20) {
    return NextResponse.json(
      { error: "Transcript too short — minimum 20 characters" },
      { status: 400 }
    );
  }

  if (typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0) {
    return NextResponse.json(
      { error: "A recorded voice session is required to analyze vocal delivery and pacing." },
      { status: 400 }
    );
  }

  // ─── Local calculations ────────────────────────────────────────────────────
  // ─── Rate limiting (per-user, 30s cooldown) ─────────────────────────────────
  try {
    const rlResult = await pool.query(
      `SELECT completed_at FROM presenz_sessions
       WHERE clerk_user_id = $1 AND module = 'development'
       ORDER BY completed_at DESC LIMIT 1`,
      [userId]
    );
    const recentSession = rlResult.rows[0];
    if (recentSession?.completed_at) {
      const lastMs = new Date(recentSession.completed_at).getTime();
      if (Date.now() - lastMs < 30_000) {
        return NextResponse.json(
          { error: "Please wait 30 seconds before analyzing another speech session." },
          { status: 429 }
        );
      }
    }
  } catch (rlErr) {
    console.warn("[development/analyze] Rate limit check failed:", rlErr);
  }

  const wordCount = countWords(transcript);
  const wpm = calcWPM(wordCount, duration);
  const pacingVerdict = wpm > 0 ? getPacingVerdict(wpm) : "ideal";
  const fillerData = countFillers(transcript);

  // ─── Gemini analysis ───────────────────────────────────────────────────────
  const systemPrompt = `${intakePrefix}You are an expert public speaking coach with 20+ years of experience coaching executives, TEDx speakers, and professionals. Analyze speech transcripts and provide detailed, actionable feedback. Be encouraging but honest. Focus on what will make the biggest difference to this speaker's confidence and impact. Always return valid JSON matching the exact schema requested.`;

  const userPrompt = `Analyze this speech transcript and provide coaching feedback.

CONTEXT:
- Drill type: ${drillType}
- Topic: ${topic}
- Target audience: ${targetAudience}
- Duration: ${duration} seconds
- Word count: ${wordCount}
- Words per minute: ${wpm} (ideal range: 130-160 WPM)
- Pacing verdict: ${pacingVerdict}
- Filler words detected: ${JSON.stringify(fillerData.breakdown)}
- Total fillers: ${fillerData.total}

TRANSCRIPT:
"""
${transcript}
"""

Return ONLY a JSON object with exactly this schema:
{
  "clarityScore": <number 0-100>,
  "structureScore": <number 0-100>,
  "presenceScore": <number 0-100>,
  "overallScore": <number 0-100>,
  "recommendations": [
    "<specific coaching recommendation 1>",
    "<specific coaching recommendation 2>",
    "<specific coaching recommendation 3>"
  ],
  "whatWentWell": "<2 sentences about what the speaker did well>",
  "structureAnalysis": "<1-2 sentences analyzing opening/body/close>",
  "pacingNote": "<1 sentence coaching note on their pacing>",
  "fillerNote": "<1 sentence on filler words — skip if zero fillers>"
}

Scoring guidelines:
- clarityScore: How easy to follow? Clear sentences? Logical flow?
- structureScore: Does it have a clear opening, body, and close? Is it organized?
- presenceScore: Confidence, authority, engagement. Would audience trust this speaker?
- overallScore: Weighted average, but also gut-check — how effective was this speech?

For context: ${drillType === "Investor Pitch" ? "This is a pitch context — structure and presence matter most." : drillType === "Conference Talk" ? "This is a conference talk — clarity and engagement are paramount." : drillType === "Interview Answer" ? "This is an interview answer — STAR structure and specificity matter." : "Focus on overall effectiveness for the target audience."}`;

  let aiAnalysis: {
    clarityScore: number;
    structureScore: number;
    presenceScore: number;
    overallScore: number;
    recommendations: string[];
    whatWentWell: string;
    structureAnalysis: string;
    pacingNote: string;
    fillerNote?: string;
  };

  try {
    const rawText = await generateGeminiText({
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: userPrompt,
        },
      ],
      maxTokens: 1024,
      jsonMode: true,
      timeoutMs: 25000,
    });

    aiAnalysis = parseGeminiJson<typeof aiAnalysis>(rawText);
  } catch (err) {
    console.error("[development/analyze] Gemini analysis failed:", err);
    // Fallback scoring if Gemini fails
    aiAnalysis = {
      clarityScore: 70,
      structureScore: 65,
      presenceScore: 70,
      overallScore: 68,
      recommendations: [
        "Reduce filler words — aim for under 3 per minute",
        "Add a clear opening statement to anchor your speech",
        "Practice your close — end with a strong call to action or summary",
      ],
      whatWentWell: "You completed the drill and engaged with the material. That takes courage.",
      structureAnalysis: "Analysis temporarily unavailable — please retry.",
      pacingNote: wpm < 110 ? "Your pace is on the slower side — try to increase energy." : wpm > 175 ? "You spoke quite fast — slow down and let points land." : "Your pace is in a good range.",
    };
  }

  // ─── Save to Database ──────────────────────────────────────────────────────
  let sessionId: string | null = null;

  try {
    const subscores = {
      clarity: aiAnalysis.clarityScore,
      structure: aiAnalysis.structureScore,
      presence: aiAnalysis.presenceScore,
      pacing: (() => {
        if (wpm === 0) return 100; // No timing data — skip pacing score
        if (pacingVerdict === "ideal") return 100;
        // SIP formula: max(40, 100 - round(deviation / 2))
        if (pacingVerdict === "too_fast") return Math.max(40, 100 - Math.round((wpm - 175) / 2));
        return Math.max(40, 100 - Math.round((110 - wpm) / 2));
      })(),
      filler_rate: Math.max(0, 100 - fillerData.total * 5),
    };

    const aiFeedback = {
      ...aiAnalysis,
      fillerData: fillerData.breakdown,
      fillerTotal: fillerData.total,
      wpm,
      pacingVerdict,
      wordCount,
    };

    const safeDrillType =
      typeof drillType === "string" && drillType.trim()
        ? drillType.trim()
        : "Speech Practice";
    const safeTopic = typeof topic === "string" ? topic.trim() : "";
    const topicOrScenario = safeTopic
      ? `${safeDrillType} — ${safeTopic}`
      : safeDrillType;

    const assistantFeedbackText = [
      aiAnalysis.whatWentWell,
      ...(aiAnalysis.recommendations || []).map((r, i) => `${i + 1}. ${r}`),
    ]
      .filter(Boolean)
      .join("\n\n");

    const conversationHistory = [
      { role: "user", content: transcript },
      { role: "assistant", content: assistantFeedbackText },
    ];

    // Insert session record
    const sessionResult = await pool.query(
      `INSERT INTO presenz_sessions
       (clerk_user_id, module, session_type, status, overall_score, subscores, ai_feedback,
        transcript_text, duration_seconds, completed_at, metadata,
        topic_or_scenario, turn_count, conversation_history, last_activity_at)
       VALUES ($1, 'development', 'speech_coaching', 'completed', $2, $3, $4, $5, $6, now(), $7,
               $8, 1, $9, now())
       RETURNING id`,
      [
        userId,
        aiAnalysis.overallScore,
        JSON.stringify(subscores),
        JSON.stringify(aiFeedback),
        transcript,
        duration,
        JSON.stringify({ drill_type: drillType, topic, target_audience: targetAudience }),
        topicOrScenario,
        JSON.stringify(conversationHistory),
      ]
    );

    sessionId = sessionResult.rows[0]?.id ?? null;

    if (sessionId) {
      // Recalculate live Development score and overall Readiness score (non-fatal)
      try {
        const avgResult = await pool.query(
          `SELECT AVG(overall_score)::float AS avg_score
           FROM presenz_sessions
           WHERE clerk_user_id = $1
             AND module = 'development'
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
          const prevDevelopment = parseFloat(prof.development_score ?? "0") || 0;
          const newDevelopment = hasAvg
            ? Math.round(rawAvg * 100) / 100
            : Math.round(aiAnalysis.overallScore * 100) / 100;
          const recruitmentScore = parseFloat(prof.recruitment_score ?? "0") || 0;
          const learningScore = parseFloat(prof.learning_score ?? "0") || 0;
          const readinessScore =
            Math.round(
              (recruitmentScore * 0.4 + newDevelopment * 0.35 + learningScore * 0.25) * 100
            ) / 100;
          const delta = Math.round((newDevelopment - prevDevelopment) * 100) / 100;

          await pool.query(
            `UPDATE presenz_user_profiles
             SET development_score = $1,
                 readiness_score = $2,
                 last_active_at = now(),
                 updated_at = now()
             WHERE clerk_user_id = $3`,
            [newDevelopment.toFixed(2), readinessScore.toFixed(2), userId]
          );

          await pool.query(
            `INSERT INTO presenz_readiness_history
               (clerk_user_id, module, score, delta, trigger_session_id, recorded_at)
             VALUES ($1, 'development', $2, $3, $4, now())`,
            [userId, newDevelopment.toFixed(2), delta.toFixed(2), sessionId]
          );
        }
      } catch (readinessErr) {
        console.error("[development/analyze] Readiness recalculation error (non-fatal):", readinessErr);
      }
      // Insert speech metrics
      try {
        await pool.query(
          `INSERT INTO presenz_speech_metrics
           (session_id, filler_count, filler_rate_per_min, filler_breakdown,
            total_words, total_duration_ms, wpm_overall, pacing_verdict, clarity_score)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            sessionId,
            fillerData.total,
            duration && duration > 0 ? Math.round((fillerData.total / duration) * 60 * 10) / 10 : 0,
            JSON.stringify(fillerData.breakdown),
            wordCount,
            duration ? duration * 1000 : null,
            wpm,
            pacingVerdict,
            aiAnalysis.clarityScore,
          ]
        );
      } catch (metricsErr) {
        console.error("[development/analyze] Metrics insert error:", metricsErr);
      }

      // ─── Upsert public_speaking_progress (aggregate tracking) ─────────────
      try {
        // Fetch existing progress for rolling avg calculation
        const existingRes = await pool.query(
          `SELECT * FROM public_speaking_progress WHERE user_id = $1`,
          [userId]
        ).catch(() => ({ rows: [] }));
        const existing = existingRes.rows[0] ?? null;

        const n = (existing?.total_sessions ?? 0) + 1;
        const prevAvg = (field: string, curr: number) => {
          const prev = (existing as Record<string, number> | null)?.[field] ?? 0;
          return ((prev * (n - 1)) + curr) / n;
        };

        const newOverallAvg = prevAvg("avg_overall_score", aiAnalysis.overallScore);
        const newClarityAvg = prevAvg("avg_clarity_score", aiAnalysis.clarityScore);
        const newStructureAvg = prevAvg("avg_structure_score", aiAnalysis.structureScore);
        const newPresenceAvg = prevAvg("avg_presence_score", aiAnalysis.presenceScore);
        const pacingScore = subscores.pacing;
        const newPacingAvg = prevAvg("avg_pacing_score", pacingScore);
        const newFillerAvg = prevAvg("avg_filler_count", fillerData.total);
        const newWpmAvg = wpm > 0 ? prevAvg("avg_wpm", wpm) : (existing?.avg_wpm ?? 0);
        const newBestScore = Math.max(existing?.best_overall_score ?? 0, aiAnalysis.overallScore);

        // Best scores by drill
        const existingBestByDrill = (existing?.best_scores_by_drill as Record<string, number>) ?? {};
        if (drillType) {
          existingBestByDrill[drillType] = Math.max(existingBestByDrill[drillType] ?? 0, aiAnalysis.overallScore);
        }

        // Total practice time
        const addedSeconds = duration ?? 0;
        const newTotalSeconds = (existing?.total_practice_seconds ?? 0) + addedSeconds;

        // Streak calculation
        const today = new Date().toISOString().split("T")[0];
        const lastDate = existing?.last_session_date;
        let newStreak = 1;
        if (lastDate) {
          const diff = Math.floor((new Date(today).getTime() - new Date(lastDate).getTime()) / 86400000);
          if (diff === 0) newStreak = existing?.current_streak_days ?? 1; // same day
          else if (diff === 1) newStreak = (existing?.current_streak_days ?? 0) + 1; // consecutive
          // else streak broken — reset to 1
        }
        const newLongestStreak = Math.max(existing?.longest_streak_days ?? 0, newStreak);

        // Filler trend (compare first 3 vs last 3 sessions)
        const newFillerBaseline = n <= 3
          ? ((existing?.filler_baseline ?? 0) * (n - 1) + fillerData.total) / n
          : (existing?.filler_baseline ?? newFillerAvg);
        const newFillerCurrentAvg = n >= 3
          ? prevAvg("filler_current_avg", fillerData.total)
          : null;
        let fillerTrend = "stable";
        if (newFillerCurrentAvg !== null && newFillerBaseline > 0) {
          const diff = newFillerBaseline - newFillerCurrentAvg;
          if (diff > 0.5) fillerTrend = "improving";
          else if (diff < -0.5) fillerTrend = "worsening";
        }

        // Score trend (compare recent vs previous 3-session window)
        let scoreTrend = "stable";
        if (n >= 6) {
          const prevScore = existing?.avg_overall_score ?? newOverallAvg;
          if (newOverallAvg - prevScore > 2) scoreTrend = "improving";
          else if (newOverallAvg - prevScore < -2) scoreTrend = "declining";
        }

        await pool.query(
          `INSERT INTO public_speaking_progress (
            user_id, total_sessions, total_practice_seconds,
            avg_overall_score, avg_clarity_score, avg_structure_score,
            avg_presence_score, avg_pacing_score, avg_filler_count, avg_wpm,
            best_overall_score, best_scores_by_drill, most_practiced_drill,
            current_streak_days, longest_streak_days, last_session_date,
            filler_baseline, filler_current_avg, filler_trend, score_trend, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,now())
          ON CONFLICT (user_id) DO UPDATE SET
            total_sessions = EXCLUDED.total_sessions,
            total_practice_seconds = EXCLUDED.total_practice_seconds,
            avg_overall_score = EXCLUDED.avg_overall_score,
            avg_clarity_score = EXCLUDED.avg_clarity_score,
            avg_structure_score = EXCLUDED.avg_structure_score,
            avg_presence_score = EXCLUDED.avg_presence_score,
            avg_pacing_score = EXCLUDED.avg_pacing_score,
            avg_filler_count = EXCLUDED.avg_filler_count,
            avg_wpm = EXCLUDED.avg_wpm,
            best_overall_score = EXCLUDED.best_overall_score,
            best_scores_by_drill = EXCLUDED.best_scores_by_drill,
            most_practiced_drill = EXCLUDED.most_practiced_drill,
            current_streak_days = EXCLUDED.current_streak_days,
            longest_streak_days = EXCLUDED.longest_streak_days,
            last_session_date = EXCLUDED.last_session_date,
            filler_baseline = EXCLUDED.filler_baseline,
            filler_current_avg = EXCLUDED.filler_current_avg,
            filler_trend = EXCLUDED.filler_trend,
            score_trend = EXCLUDED.score_trend,
            updated_at = now()`,
          [
            userId, n, newTotalSeconds,
            Math.round(newOverallAvg*10)/10, Math.round(newClarityAvg*10)/10,
            Math.round(newStructureAvg*10)/10, Math.round(newPresenceAvg*10)/10,
            Math.round(newPacingAvg*10)/10, Math.round(newFillerAvg*10)/10,
            Math.round(newWpmAvg*10)/10, newBestScore,
            JSON.stringify(existingBestByDrill), drillType ?? existing?.most_practiced_drill,
            newStreak, newLongestStreak, today,
            Math.round(newFillerBaseline*10)/10,
            newFillerCurrentAvg !== null ? Math.round(newFillerCurrentAvg*10)/10 : null,
            fillerTrend, scoreTrend
          ]
        ).catch((progressErr: unknown) => {
          console.warn("[development/analyze] Progress upsert failed:", progressErr);
        });
      } catch (progressErr) {
        console.warn("[development/analyze] Progress upsert failed:", progressErr);
      }
    }
  } catch (dbErr) {
    console.error("[development/analyze] DB error:", dbErr);
  }

  // ─── Log service-level activity (non-blocking) ────────────────────────────
  await logUserActivity({
    userId,
    module: "development",
    service: "speech_drill",
    action: "completed",
    title:
      typeof topic === "string" && topic.trim()
        ? topic.trim()
        : typeof drillType === "string" && drillType.trim()
        ? drillType.trim()
        : "Speech Drill",
    score: aiAnalysis.overallScore,
    durationSeconds: duration,
    metadata: {
      ...(sessionId ? { sessionId } : {}),
      wpm,
      fillerCount: fillerData.total,
      drillType,
    },
  });

  // ─── Return result ─────────────────────────────────────────────────────────
  return NextResponse.json({
    sessionId,
    // Raw metrics
    wordCount,
    wpm,
    pacingVerdict,
    fillerCount: fillerData.total,
    fillerBreakdown: fillerData.breakdown,
    // AI scores
    clarityScore: aiAnalysis.clarityScore,
    structureScore: aiAnalysis.structureScore,
    presenceScore: aiAnalysis.presenceScore,
    overallScore: aiAnalysis.overallScore,
    // AI coaching
    recommendations: aiAnalysis.recommendations,
    whatWentWell: aiAnalysis.whatWentWell,
    structureAnalysis: aiAnalysis.structureAnalysis,
    pacingNote: aiAnalysis.pacingNote,
    fillerNote: aiAnalysis.fillerNote,
  });
}
