// ─────────────────────────────────────────────────────────────────────────────
// app/api/demo/intro-rate/route.ts
// Public, zero-login 30-second "Introduce Yourself" multimodal rating endpoint.
//
// Privacy & Security Guarantees (DEC-002):
// - Zero raw video uploads: accepts only compressed audio (<= 2.2 MB) and
//   up to 5 compressed JPEG keyframes (<= 900 KB base64 total).
// - Strictly ephemeral: audio, frames, and transcripts are NEVER stored.
// - Origin allowlist, silent honeypot, and salted SHA-256 IP rate limiting
//   (3 successful demos / hashed-IP / 24h in Neon Postgres).
// - Deterministic server-side speech telemetry (WPM, pacing, fillers) paired
//   with single-pass Gemini 2.5 Flash multimodal coaching.
// ─────────────────────────────────────────────────────────────────────────────

export const maxDuration = 60;
export const dynamic = "force-dynamic";

import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import {
  generateGeminiText,
  isGeminiConfigured,
  parseGeminiJson,
  type GeminiInlineData,
} from "@/lib/gemini";

const DAILY_DEMO_LIMIT = 3;
const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const MIN_DURATION_SECONDS = 3;
const MAX_DURATION_SECONDS = 35;
const MIN_AUDIO_BYTES = 501; // strictly > 500 bytes
const MAX_AUDIO_BYTES = Math.floor(2.2 * 1024 * 1024); // 2.2 MB
const MAX_KEYFRAMES = 5;
const MAX_TOTAL_KEYFRAME_BASE64_BYTES = 900_000;
const MIN_TRANSCRIPT_WORDS = 5;

// Strict fillers — flag from 1st occurrence (matches /api/development/analyze)
const STRICT_FILLERS = ["um", "uh", "like", "you know", "literally"];

// Contextual words — only flag if they appear 3+ times (matches /api/development/analyze)
const CONTEXTUAL_FILLERS = [
  "basically",
  "right",
  "so",
  "well",
  "actually",
  "honestly",
  "I mean",
  "kind of",
  "sort of",
  "you see",
];
const CONTEXTUAL_THRESHOLD = 3;

const ALLOWED_EXACT_ORIGINS = new Set([
  "https://presenz.tech",
  "https://www.presenz.tech",
  "https://presenz-beta.vercel.app",
]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/wav",
  "audio/flac",
  "audio/aac",
]);

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

// Fallback in-memory rate-limit map used ONLY if Postgres is unreachable
const memoryRateLimits = new Map<string, number[]>();
let tableInitPromise: Promise<void> | null = null;

function isAllowedOrigin(originHeader: string | null): boolean {
  if (!originHeader || !originHeader.trim()) {
    return true;
  }

  const trimmed = originHeader.trim();
  if (ALLOWED_EXACT_ORIGINS.has(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    if (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (host === "localhost" || host === "127.0.0.1")
    ) {
      return true;
    }

    if (parsed.protocol === "https:" && host.endsWith(".vercel.app")) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

function extractClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function hashClientIp(ip: string): string {
  const salt = process.env.BETTER_AUTH_SECRET || "presenz-demo-salt";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

function stripDataUrl(raw: string): { mimeFromDataUrl: string | null; base64: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (match) {
    return {
      mimeFromDataUrl: match[1].trim().toLowerCase(),
      base64: match[2].replace(/\s+/g, ""),
    };
  }
  return {
    mimeFromDataUrl: null,
    base64: trimmed.replace(/\s+/g, ""),
  };
}

function normalizeAudioMimeType(rawType: string): string {
  const base = rawType.split(";")[0].trim().toLowerCase();
  // Mobile & desktop browser MediaRecorder MIME normalization (matches /api/recruitment/transcribe)
  if (base === "video/mp4" || base === "audio/x-m4a" || base === "audio/m4a") {
    return "audio/mp4";
  }
  if (base === "video/webm") {
    return "audio/webm";
  }
  if (base === "audio/x-wav") {
    return "audio/wav";
  }
  if (ALLOWED_AUDIO_MIMES.has(base)) {
    return base;
  }
  return "audio/webm";
}

function normalizeImageMimeType(rawType: string | null): string {
  const base = (rawType || "").split(";")[0].trim().toLowerCase();
  if (base === "image/jpg") return "image/jpeg";
  if (ALLOWED_IMAGE_MIMES.has(base)) return base;
  return "image/jpeg";
}

function countWords(transcript: string): number {
  const cleaned = transcript.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
}

function countFillers(transcript: string): {
  total: number;
  breakdown: Record<string, number>;
} {
  const lower = transcript.toLowerCase();
  const breakdown: Record<string, number> = {};
  let total = 0;

  for (const filler of STRICT_FILLERS) {
    const regex = new RegExp(`\\b${filler.replace(" ", "\\s+")}\\b`, "gi");
    const matches = lower.match(regex);
    const count = matches ? matches.length : 0;
    if (count > 0) {
      breakdown[filler] = count;
      total += count;
    }
  }

  for (const filler of CONTEXTUAL_FILLERS) {
    const regex = new RegExp(`\\b${filler.replace(" ", "\\s+")}\\b`, "gi");
    const matches = lower.match(regex);
    const count = matches ? matches.length : 0;
    if (count >= CONTEXTUAL_THRESHOLD) {
      const excessCount = count - CONTEXTUAL_THRESHOLD + 1;
      breakdown[filler] = count;
      total += excessCount;
    }
  }

  return { total, breakdown };
}

function getPacingVerdict(wpm: number): "too_slow" | "ideal" | "too_fast" {
  if (wpm < 110) return "too_slow";
  if (wpm > 175) return "too_fast";
  return "ideal";
}

function clampScore(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function getReadinessBand(
  score: number
): "Room Ready" | "Strong Foundation" | "Developing Presence" | "Needs Polish" {
  if (score >= 85) return "Room Ready";
  if (score >= 70) return "Strong Foundation";
  if (score >= 55) return "Developing Presence";
  return "Needs Polish";
}

function sanitizeStringArray(
  value: unknown,
  fallback: string[],
  maxItems = 3
): string[] {
  if (!Array.isArray(value)) return fallback;
  const cleaned = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
  return cleaned.length > 0 ? cleaned : fallback;
}

async function ensureRateLimitTable(): Promise<void> {
  if (!tableInitPromise) {
    tableInitPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS presenz_demo_rate_limits (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          ip_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_presenz_demo_rate_limits_ip_created
          ON presenz_demo_rate_limits (ip_hash, created_at DESC)
      `);
    })().catch((err) => {
      tableInitPromise = null;
      throw err;
    });
  }
  await tableInitPromise;
}

async function getRecentDemoUsageCount(ipHash: string): Promise<{
  count: number;
  usingDb: boolean;
}> {
  try {
    await ensureRateLimitTable();
    const res = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM presenz_demo_rate_limits
       WHERE ip_hash = $1
         AND created_at >= now() - INTERVAL '24 hours'`,
      [ipHash]
    );
    return { count: res.rows[0]?.count ?? 0, usingDb: true };
  } catch (err) {
    console.warn(
      "[demo/intro-rate] Postgres rate-limit read failed, using in-memory fallback:",
      err instanceof Error ? err.message : err
    );
    const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
    const recent = (memoryRateLimits.get(ipHash) ?? []).filter((ts) => ts >= cutoff);
    memoryRateLimits.set(ipHash, recent);
    return { count: recent.length, usingDb: false };
  }
}

async function recordDemoUsage(ipHash: string, usingDb: boolean): Promise<void> {
  if (usingDb) {
    try {
      await pool.query(
        `INSERT INTO presenz_demo_rate_limits (ip_hash) VALUES ($1)`,
        [ipHash]
      );
      return;
    } catch (err) {
      console.warn(
        "[demo/intro-rate] Postgres rate-limit insert failed, recording in memory:",
        err instanceof Error ? err.message : err
      );
    }
  }

  const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
  const recent = (memoryRateLimits.get(ipHash) ?? []).filter((ts) => ts >= cutoff);
  recent.push(Date.now());
  memoryRateLimits.set(ipHash, recent);
}

interface RawKeyframeInput {
  timestampSeconds?: unknown;
  base64?: unknown;
  mimeType?: unknown;
}

interface GeminiIntroRating {
  transcript?: unknown;
  vocalClarity?: unknown;
  messageImpact?: unknown;
  presenceAndEyeContact?: unknown;
  framingAndPosture?: unknown;
  overallScore?: unknown;
  headline?: unknown;
  executiveSummary?: unknown;
  strengths?: unknown;
  improvements?: unknown;
  rewrittenHook?: unknown;
}

export async function POST(req: NextRequest) {
  try {
    // 1. Same-origin check
    if (!isAllowedOrigin(req.headers.get("origin"))) {
      return NextResponse.json(
        { error: "Forbidden origin." },
        { status: 403 }
      );
    }

    // 2. Parse JSON body
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400 }
      );
    }

    // 3. Silent honeypot guard
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json({ success: true }, { status: 200 });
    }

    // 4. Strict input validation & size caps
    const durationSeconds = body.durationSeconds;
    if (
      typeof durationSeconds !== "number" ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds < MIN_DURATION_SECONDS ||
      durationSeconds > MAX_DURATION_SECONDS
    ) {
      return NextResponse.json(
        {
          error: `Recording duration must be between ${MIN_DURATION_SECONDS} and ${MAX_DURATION_SECONDS} seconds.`,
        },
        { status: 400 }
      );
    }

    if (typeof body.audioBase64 !== "string" || !body.audioBase64.trim()) {
      return NextResponse.json(
        { error: "Audio recording is required." },
        { status: 400 }
      );
    }

    const parsedAudio = stripDataUrl(body.audioBase64);
    if (!parsedAudio.base64) {
      return NextResponse.json(
        { error: "Audio recording payload is empty." },
        { status: 400 }
      );
    }

    const decodedAudio = Buffer.from(parsedAudio.base64, "base64");
    if (decodedAudio.length < MIN_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio recording is too short or empty. Please speak for at least 3 seconds." },
        { status: 400 }
      );
    }
    if (decodedAudio.length > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio recording exceeds the 2.2 MB limit. Keep your introduction under 30 seconds." },
        { status: 400 }
      );
    }

    const requestedAudioMime =
      typeof body.audioMimeType === "string" && body.audioMimeType.trim()
        ? body.audioMimeType
        : parsedAudio.mimeFromDataUrl || "audio/webm";
    const audioMimeType = normalizeAudioMimeType(requestedAudioMime);

    // Optional keyframes (0..5)
    const inlineKeyframes: GeminiInlineData[] = [];
    const keyframeTimestamps: number[] = [];

    if (body.keyframes !== undefined && body.keyframes !== null) {
      if (!Array.isArray(body.keyframes)) {
        return NextResponse.json(
          { error: "Keyframes must be an array." },
          { status: 400 }
        );
      }
      if (body.keyframes.length > MAX_KEYFRAMES) {
        return NextResponse.json(
          { error: `At most ${MAX_KEYFRAMES} keyframes are permitted.` },
          { status: 400 }
        );
      }

      let totalKeyframeBase64Bytes = 0;
      for (const rawItem of body.keyframes as RawKeyframeInput[]) {
        if (!rawItem || typeof rawItem !== "object") {
          return NextResponse.json(
            { error: "Each keyframe must be an object." },
            { status: 400 }
          );
        }
        if (typeof rawItem.base64 !== "string" || !rawItem.base64.trim()) {
          continue;
        }
        const parsedImg = stripDataUrl(rawItem.base64);
        if (!parsedImg.base64) continue;

        totalKeyframeBase64Bytes += parsedImg.base64.length;
        if (totalKeyframeBase64Bytes > MAX_TOTAL_KEYFRAME_BASE64_BYTES) {
          return NextResponse.json(
            { error: "Visual keyframe payload exceeds the 900 KB limit." },
            { status: 400 }
          );
        }

        const mimeType = normalizeImageMimeType(
          typeof rawItem.mimeType === "string" && rawItem.mimeType.trim()
            ? rawItem.mimeType
            : parsedImg.mimeFromDataUrl
        );
        const ts = Number(rawItem.timestampSeconds);
        keyframeTimestamps.push(
          Number.isFinite(ts) && ts >= 0 ? Math.round(ts * 10) / 10 : 0
        );
        inlineKeyframes.push({
          mimeType,
          data: parsedImg.base64,
        });
      }
    }

    const mode: "video_audio" | "audio_only" =
      inlineKeyframes.length > 0 ? "video_audio" : "audio_only";

    // 5. Gemini availability check
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "AI rating service is not configured right now. Please try again shortly." },
        { status: 503 }
      );
    }

    // 6. Check 24-hour hashed-IP rate limit (do NOT increment until valid speech confirmed)
    const ipHash = hashClientIp(extractClientIp(req));
    const usage = await getRecentDemoUsageCount(ipHash);
    if (usage.count >= DAILY_DEMO_LIMIT) {
      return NextResponse.json(
        {
          error:
            "You've used your 3 free demo checks for today. Create a free beta account for unlimited sessions!",
          rateLimited: true,
          remainingToday: 0,
        },
        { status: 429 }
      );
    }

    // 7. Single-pass multimodal Gemini 2.5 Flash evaluation
    const systemPrompt = [
      "You are Presenz's elite executive communication, interview, and presence coach.",
      "Evaluate a 15–30 second self-introduction where the speaker was prompted:",
      '"Introduce yourself in 30 seconds — your name, what you do, and one strength that sets you apart."',
      "",
      "CRITICAL RULES:",
      "1. TRANSCRIPTION INTEGRITY: Literally transcribe ONLY clear human words actually spoken in the attached audio. NEVER invent, guess, complete, or hallucinate words. If the audio is silent, background noise only, or unintelligible, return an empty string \"\" for transcript.",
      "2. HONEST, EVIDENCE-BASED COACHING: Ground every strength and improvement in what the speaker actually said (and, if video frames are attached, what is directly visible in the frames). Be warm, direct, and constructive — never generic.",
      "3. SCIENTIFIC VISUAL GUARDRAIL: When keyframes are provided, evaluate ONLY observable executive presence and framing cues: eye contact toward the camera lens, natural warmth and composure, head/shoulder framing, lighting clarity, and upright posture. NEVER make pseudoscientific deception, lie-detection, or mind-reading claims.",
      mode === "audio_only"
        ? "4. AUDIO-ONLY MODE: No camera frames were provided. You MUST set presenceAndEyeContact to null and framingAndPosture to null, and do not mention camera, eye contact, lighting, or posture."
        : "4. VIDEO + AUDIO MODE: Evaluate both vocal delivery/message and the attached JPEG keyframes captured across the introduction.",
      "5. Return ONLY valid JSON matching the requested schema.",
    ].join("\n");

    const userPrompt = [
      `MODE: ${mode}`,
      `RECORDED DURATION: ${Math.round(durationSeconds * 10) / 10} seconds`,
      mode === "video_audio"
        ? `ATTACHED KEYFRAMES: ${inlineKeyframes.length} JPEG snapshots at timestamps [${keyframeTimestamps.join("s, ")}s]`
        : "ATTACHED KEYFRAMES: none (audio-only mode)",
      "",
      "Listen carefully to the attached audio" +
        (mode === "video_audio" ? " and inspect the attached JPEG frames." : "."),
      "Return ONLY a JSON object with this exact structure:",
      "{",
      '  "transcript": "<exact verbatim spoken words, or empty string if silent/inaudible>",',
      '  "vocalClarity": <integer 0-100>,',
      '  "messageImpact": <integer 0-100>,',
      mode === "video_audio"
        ? '  "presenceAndEyeContact": <integer 0-100>,'
        : '  "presenceAndEyeContact": null,',
      mode === "video_audio"
        ? '  "framingAndPosture": <integer 0-100>,'
        : '  "framingAndPosture": null,',
      '  "overallScore": <integer 0-100>,',
      '  "headline": "<concise 6-10 word punchy verdict>",',
      '  "executiveSummary": "<2 honest, constructive sentences summarizing first impression and biggest lever>",',
      '  "strengths": ["<specific win 1 referencing actual words/cues>", "<specific win 2>"],',
      '  "improvements": ["<concrete actionable fix 1>", "<concrete actionable fix 2>"],',
      '  "rewrittenHook": "<a sharper 1-sentence opening tailored to what this speaker actually said>"',
      "}",
    ].join("\n");

    const inlineData: GeminiInlineData[] = [
      {
        mimeType: audioMimeType,
        data: parsedAudio.base64,
      },
      ...inlineKeyframes,
    ];

    let rawGeminiText: string;
    try {
      rawGeminiText = await generateGeminiText({
        system: systemPrompt,
        messages: [
          {
            role: "user",
            content: userPrompt,
            inlineData,
          },
        ],
        jsonMode: true,
        temperature: 0.2,
        maxTokens: 1600,
        timeoutMs: 45000,
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return NextResponse.json(
          { error: "Analysis timed out. Please try a shorter 15–30 second recording." },
          { status: 504 }
        );
      }
      console.error("[demo/intro-rate] Gemini error:", err);
      return NextResponse.json(
        { error: "Our AI coach hit a snag analyzing your recording. Please try again." },
        { status: 502 }
      );
    }

    let parsed: GeminiIntroRating;
    try {
      parsed = parseGeminiJson<GeminiIntroRating>(rawGeminiText);
    } catch (parseErr) {
      console.error("[demo/intro-rate] JSON parse error:", parseErr);
      return NextResponse.json(
        { error: "Could not interpret the AI evaluation. Please try recording again." },
        { status: 502 }
      );
    }

    // 8. Verify real speech (>= 5 real words); do NOT burn quota on silent recordings
    const rawTranscript =
      typeof parsed.transcript === "string" ? parsed.transcript.trim() : "";
    const cleanedTranscript = /^\[?silence\]?$/i.test(rawTranscript)
      ? ""
      : rawTranscript;
    const wordCount = countWords(cleanedTranscript);

    if (!cleanedTranscript || wordCount < MIN_TRANSCRIPT_WORDS) {
      return NextResponse.json(
        {
          error:
            "We couldn't hear a clear spoken introduction. Check your microphone and speak clearly for 10–30 seconds.",
          silent: true,
        },
        { status: 422 }
      );
    }

    // 9. Deterministic server-side speech telemetry
    const roundedDuration = Math.round(durationSeconds * 10) / 10;
    const wpm = Math.round((wordCount / durationSeconds) * 60);
    const pacingVerdict = getPacingVerdict(wpm);
    const fillerData = countFillers(cleanedTranscript);

    // 10. Safely clamp all scores and assemble structured response
    const vocalClarity = clampScore(parsed.vocalClarity, 72);
    const messageImpact = clampScore(parsed.messageImpact, 70);
    const presenceAndEyeContact =
      mode === "video_audio"
        ? clampScore(parsed.presenceAndEyeContact, 72)
        : null;
    const framingAndPosture =
      mode === "video_audio"
        ? clampScore(parsed.framingAndPosture, 72)
        : null;

    const fallbackOverall =
      mode === "video_audio" &&
      presenceAndEyeContact !== null &&
      framingAndPosture !== null
        ? Math.round(
            vocalClarity * 0.3 +
              messageImpact * 0.3 +
              presenceAndEyeContact * 0.25 +
              framingAndPosture * 0.15
          )
        : Math.round(vocalClarity * 0.5 + messageImpact * 0.5);

    const overallScore = clampScore(parsed.overallScore, fallbackOverall);
    const readinessBand = getReadinessBand(overallScore);

    const headline =
      typeof parsed.headline === "string" && parsed.headline.trim()
        ? parsed.headline.trim()
        : readinessBand === "Room Ready"
        ? "Composed, clear, and immediately credible."
        : "Strong foundation with clear room to sharpen.";

    const executiveSummary =
      typeof parsed.executiveSummary === "string" && parsed.executiveSummary.trim()
        ? parsed.executiveSummary.trim()
        : "You delivered a clear self-introduction with genuine presence. Tightening your opening hook and pacing will make your first impression land even stronger.";

    const strengths = sanitizeStringArray(parsed.strengths, [
      "Spoke directly to the prompt with a clear personal introduction.",
      pacingVerdict === "ideal"
        ? `Maintained an ideal conversational pace at ${wpm} WPM.`
        : "Delivered steady vocal energy throughout the clip.",
    ]);

    const improvements = sanitizeStringArray(parsed.improvements, [
      "Lead with your role and signature differentiator in the first five seconds.",
      fillerData.total > 0
        ? "Replace filler words with a half-second confident pause between ideas."
        : "Pause briefly before your closing strength so it lands with authority.",
    ]);

    const rewrittenHook =
      typeof parsed.rewrittenHook === "string" && parsed.rewrittenHook.trim()
        ? parsed.rewrittenHook.trim()
        : "Hi, I'm [Your Name] — I help teams solve high-stakes problems by turning complex goals into measurable results.";

    // 11. Consume 1 demo credit ONLY after valid speech + rating succeeded
    await recordDemoUsage(ipHash, usage.usingDb);
    const remainingToday = Math.max(0, DAILY_DEMO_LIMIT - (usage.count + 1));

    return NextResponse.json(
      {
        mode,
        framesAnalyzed: inlineKeyframes.length,
        remainingToday,
        durationSeconds: roundedDuration,
        transcript: cleanedTranscript,
        wordCount,
        wpm,
        pacingVerdict,
        fillerCount: fillerData.total,
        fillerBreakdown: fillerData.breakdown,
        overallScore,
        readinessBand,
        scores: {
          vocalClarity,
          messageImpact,
          presenceAndEyeContact,
          framingAndPosture,
        },
        headline,
        executiveSummary,
        strengths,
        improvements,
        rewrittenHook,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[demo/intro-rate] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to complete your demo rating right now. Please try again." },
      { status: 500 }
    );
  }
}
