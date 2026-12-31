// ─────────────────────────────────────────────────────────────────────────────
// /api/recruitment/transcribe/route.ts — Universal Speech-to-Text via Google Gemini
// Fallback & cross-browser transcription endpoint when Web Speech API is
// unavailable or fails with network / service-not-allowed errors.
// ─────────────────────────────────────────────────────────────────────────────

export const maxDuration = 60;

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { generateGeminiText, isGeminiConfigured } from "@/lib/gemini";

const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4MB (safe under Vercel 4.5MB limit)

function normalizeAudioMimeType(rawType: string, filename: string): string {
  const base = rawType.split(";")[0].trim().toLowerCase();
  // Mobile browsers (especially iOS Safari / Android) sometimes label audio-only
  // MediaRecorder blobs as video/mp4, video/webm, audio/x-m4a, or audio/m4a.
  if (base === "video/mp4" || base === "audio/x-m4a" || base === "audio/m4a") {
    return "audio/mp4";
  }
  if (base === "video/webm") {
    return "audio/webm";
  }
  if (base === "audio/x-wav") {
    return "audio/wav";
  }
  if (
    base === "audio/webm" ||
    base === "audio/mp4" ||
    base === "audio/mpeg" ||
    base === "audio/mp3" ||
    base === "audio/ogg" ||
    base === "audio/wav" ||
    base === "audio/flac" ||
    base === "audio/aac"
  ) {
    return base;
  }

  const lowerName = filename.toLowerCase();
  if (lowerName.endsWith(".mp4") || lowerName.endsWith(".m4a")) return "audio/mp4";
  if (lowerName.endsWith(".ogg") || lowerName.endsWith(".oga")) return "audio/ogg";
  if (lowerName.endsWith(".wav")) return "audio/wav";
  if (lowerName.endsWith(".mp3")) return "audio/mpeg";
  return "audio/webm";
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "AI transcription service not configured" },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const audio = formData.get("audio") as File | null;
    if (!audio) {
      return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
    }

    if (audio.size === 0) {
      return NextResponse.json({ transcript: "", empty: true });
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Recording is too long (max 4MB). Try recording in shorter segments." },
        { status: 400 }
      );
    }

    const arrayBuffer = await audio.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = normalizeAudioMimeType(audio.type || "", audio.name || "recording.webm");

    let transcript = "";
    try {
      const raw = await generateGeminiText({
        system:
          "You are a strict literal speech-to-text transcriber. " +
          "Transcribe ONLY actual human words clearly spoken in the audio. " +
          "NEVER invent, guess, complete, or hallucinate text. " +
          "Output ONLY the verbatim transcript with natural punctuation, or output exactly [SILENCE] if the audio is silent, quiet noise, or has no clear human speech.",
        messages: [
          {
            role: "user",
            content:
              "Listen to the attached audio. If you hear clear human speech, transcribe it verbatim. If there is no speech, output [SILENCE].",
            inlineData: [
              {
                mimeType,
                data: buffer.toString("base64"),
              },
            ],
          },
        ],
        maxTokens: 1024,
        temperature: 0,
        timeoutMs: 30000,
      });

      const cleaned = raw.trim();
      transcript =
        !cleaned || cleaned === "[SILENCE]" || /^\[silence\]$/i.test(cleaned)
          ? ""
          : cleaned;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return NextResponse.json(
          { error: "Transcription timed out. Please try a shorter recording." },
          { status: 504 }
        );
      }
      throw err;
    }

    return NextResponse.json({ transcript, empty: transcript.length === 0 });
  } catch (err) {
    console.error("[Transcribe API] Error:", err);
    return NextResponse.json(
      { error: "Could not transcribe audio. Please try again or type your answer." },
      { status: 500 }
    );
  }
}
