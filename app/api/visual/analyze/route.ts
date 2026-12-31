// ─────────────────────────────────────────────────────────────────────────────
// app/api/visual/analyze/route.ts — Hybrid Nonverbal & Paraverbal Analysis API
//
// Accepts on-device MediaPipe landmark telemetry + up to 8 compressed JPEG
// keyframes -> calls Gemini 2.5 Flash Multimodal Vision with Presenz's
// 4-pillar Nonverbal Intelligence Brain -> persists structured nonverbal report
// to presenz_sessions.metadata.nonverbalAnalysis & subscores.nonverbal.
//
// Includes deterministic evidence-based fallback so results never crash.
// ─────────────────────────────────────────────────────────────────────────────

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { logUserActivity, mapDbModuleToActivityModule } from "@/lib/activity";
import {
  generateGeminiText,
  isGeminiConfigured,
  parseGeminiJson,
  type GeminiInlineData,
} from "@/lib/gemini";
import {
  NONVERBAL_RESPONSE_SCHEMA,
  PRESENZ_NONVERBAL_BRAIN_SYSTEM_PROMPT,
  buildDeterministicNonverbalFallback,
  buildNonverbalAnalysisPrompt,
  sanitizeNonverbalResult,
  type NonverbalAnalysisResult,
  type NonverbalModule,
  type VisualKeyframePayload,
  type VisualTelemetrySummary,
  type VisualTrackingEngine,
} from "@/lib/nonverbal-brain";

const VALID_MODULES = new Set<NonverbalModule>(["recruitment", "development", "learning"]);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_KEYFRAMES = 8;
const MAX_TOTAL_BASE64_BYTES = 3 * 1024 * 1024; // 3 MB

function stripDataUrlPrefix(raw: string): { mimeType: string; base64: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return { mimeType: match[1] || "image/jpeg", base64: match[2].trim() };
  }
  return { mimeType: "image/jpeg", base64: trimmed };
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const moduleVal = body.module;
    if (
      typeof moduleVal !== "string" ||
      !VALID_MODULES.has(moduleVal as NonverbalModule)
    ) {
      return NextResponse.json(
        { error: "Invalid module. Expected 'recruitment', 'development', or 'learning'." },
        { status: 400 }
      );
    }
    const targetModule = moduleVal as NonverbalModule;

    const rawTelemetry =
      body.telemetry && typeof body.telemetry === "object"
        ? (body.telemetry as VisualTelemetrySummary)
        : null;

    const rawKeyframes = Array.isArray(body.keyframes)
      ? (body.keyframes as VisualKeyframePayload[])
      : [];

    if (!rawTelemetry && rawKeyframes.length === 0) {
      return NextResponse.json(
        {
          error:
            "At least one of 'telemetry' or non-empty 'keyframes' is required for visual analysis.",
        },
        { status: 400 }
      );
    }

    // Sanitize & cap keyframes (max 8 frames, < 3 MB total base64)
    const inlineImages: GeminiInlineData[] = [];
    const keyframeTimestamps: number[] = [];
    let totalBase64Bytes = 0;

    for (const frame of rawKeyframes.slice(0, MAX_KEYFRAMES)) {
      if (!frame || typeof frame !== "object") continue;
      const rawData =
        typeof frame.base64 === "string"
          ? frame.base64
          : typeof (frame as unknown as { dataUrl?: unknown }).dataUrl === "string"
          ? ((frame as unknown as { dataUrl: string }).dataUrl)
          : "";

      if (!rawData.trim()) continue;

      const parsed = stripDataUrlPrefix(rawData);
      if (!parsed.base64) continue;

      totalBase64Bytes += parsed.base64.length;
      if (totalBase64Bytes > MAX_TOTAL_BASE64_BYTES) {
        return NextResponse.json(
          { error: "Visual keyframe payload exceeds 3 MB limit." },
          { status: 413 }
        );
      }

      const mimeType =
        typeof frame.mimeType === "string" && frame.mimeType.startsWith("image/")
          ? frame.mimeType
          : parsed.mimeType;

      inlineImages.push({
        mimeType,
        data: parsed.base64,
      });

      const ts = Number(frame.timestampSeconds);
      keyframeTimestamps.push(Number.isFinite(ts) && ts >= 0 ? Math.round(ts) : 0);
    }

    if (!rawTelemetry && inlineImages.length === 0) {
      return NextResponse.json(
        { error: "No valid telemetry or image keyframes provided." },
        { status: 400 }
      );
    }

    const transcript =
      typeof body.transcript === "string" ? body.transcript : undefined;
    const topicOrRole =
      typeof body.topicOrRole === "string" ? body.topicOrRole : undefined;
    const durationSeconds =
      typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds)
        ? body.durationSeconds
        : rawTelemetry?.durationSeconds;
    const wpm =
      typeof body.wpm === "number" && Number.isFinite(body.wpm)
        ? body.wpm
        : undefined;
    const fillerCount =
      typeof body.fillerCount === "number" && Number.isFinite(body.fillerCount)
        ? body.fillerCount
        : undefined;
    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId.trim() : null;

    const engineUsed: VisualTrackingEngine =
      rawTelemetry?.engine === "mediapipe" && inlineImages.length > 0
        ? "hybrid-vision"
        : rawTelemetry?.engine === "mediapipe"
        ? "mediapipe"
        : "keyframes-only";

    let analysis: NonverbalAnalysisResult;

    if (isGeminiConfigured()) {
      try {
        const prompt = buildNonverbalAnalysisPrompt({
          module: targetModule,
          topicOrRole,
          transcript,
          durationSeconds,
          wpm,
          fillerCount,
          telemetry: rawTelemetry,
          keyframeTimestamps,
        });

        const rawResponse = await generateGeminiText({
          system: PRESENZ_NONVERBAL_BRAIN_SYSTEM_PROMPT,
          messages: [
            {
              role: "user",
              content: prompt,
              ...(inlineImages.length > 0 ? { inlineData: inlineImages } : {}),
            },
          ],
          jsonMode: true,
          responseSchema: NONVERBAL_RESPONSE_SCHEMA,
          temperature: 0.35,
          maxTokens: 1600,
          timeoutMs: 28000,
        });

        const parsed = parseGeminiJson<Record<string, unknown>>(rawResponse);
        analysis = sanitizeNonverbalResult(parsed, rawTelemetry, engineUsed);
      } catch (aiErr) {
        console.warn(
          "[presenz/visual/analyze] Gemini failed — returning deterministic fallback:",
          aiErr
        );
        analysis = buildDeterministicNonverbalFallback(
          targetModule,
          rawTelemetry,
          transcript,
          keyframeTimestamps
        );
      }
    } else {
      analysis = buildDeterministicNonverbalFallback(
        targetModule,
        rawTelemetry,
        transcript,
        keyframeTimestamps
      );
    }

    // Persist into presenz_sessions when sessionId is a valid UUID owned by userId
    let persisted = false;
    if (sessionId && UUID_REGEX.test(sessionId)) {
      try {
        const updateRes = await pool.query(
          `UPDATE presenz_sessions
           SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('nonverbalAnalysis', $1::jsonb),
               subscores = COALESCE(subscores, '{}'::jsonb) || jsonb_build_object('nonverbal', $2::numeric),
               last_activity_at = now()
           WHERE id = $3 AND clerk_user_id = $4`,
          [JSON.stringify(analysis), analysis.overallScore, sessionId, userId]
        );
        persisted = (updateRes.rowCount ?? 0) > 0;
      } catch (dbErr) {
        console.warn(
          "[presenz/visual/analyze] Session DB persistence error (non-fatal):",
          dbErr
        );
      }
    }

    await logUserActivity({
      userId,
      module: mapDbModuleToActivityModule(targetModule),
      service: "visual_analysis",
      action: "analyzed",
      title: topicOrRole?.trim() || "Visual Presence Check",
      score: analysis.overallScore,
      durationSeconds:
        typeof durationSeconds === "number" && Number.isFinite(durationSeconds)
          ? Math.max(0, Math.round(durationSeconds))
          : null,
      metadata: {
        ...(sessionId ? { sessionId } : {}),
        engine: engineUsed,
      },
    });

    return NextResponse.json({
      analysis,
      persisted,
    });
  } catch (err) {
    console.error("[presenz/visual/analyze] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to complete visual analysis right now." },
      { status: 500 }
    );
  }
}
