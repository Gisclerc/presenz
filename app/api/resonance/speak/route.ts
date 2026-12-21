// app/api/resonance/speak/route.ts
// Resonance™ Voice Engine — Presenz internal API
// Wave 2: HTTP proxy to live VoiceEngine FastAPI at localhost:3004
// Replaces Python CLI spawn — VoiceEngine is always running, zero cold start

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// All 11 Presenz-facing voice characters (gisclerc is internal/reference only)
const PRESENZ_VOICES = [
  'declan', 'coach', 'charlotte', 'sterling', 'echo',
  'vera', 'jerry', 'marco', 'ravi', 'grove', 'narrator',
] as const;

type PresenzVoiceId = typeof PRESENZ_VOICES[number];

export async function POST(req: NextRequest) {
  // Auth check — only authenticated Presenz users can call this
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { text?: string; voice_id?: string; speed?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { text, voice_id = 'narrator', speed = 1.0 } = body;

  if (!text || text.trim().length === 0) {
    return NextResponse.json({ error: 'Text is required' }, { status: 400 });
  }

  if (text.length > 5000) {
    return NextResponse.json({ error: 'Text too long (max 5000 chars)' }, { status: 400 });
  }

  if (!PRESENZ_VOICES.includes(voice_id as PresenzVoiceId)) {
    return NextResponse.json(
      { error: `Unknown voice. Available: ${PRESENZ_VOICES.join(', ')}` },
      { status: 400 }
    );
  }

  const speedNum = typeof speed === 'number' ? speed : parseFloat(String(speed));
  if (isNaN(speedNum) || speedNum < 0.5 || speedNum > 2.0) {
    return NextResponse.json(
      { error: 'Speed must be a number between 0.5 and 2.0' },
      { status: 400 }
    );
  }

  const configuredUrl = (
    process.env.VOICE_ENGINE_URL ||
    process.env.RESONANCE_API_URL ||
    ''
  ).trim();

  if (!configuredUrl && process.env.VERCEL === '1') {
    return new NextResponse(null, {
      status: 204,
      headers: {
        'X-Resonance-Fallback': 'browser',
        'Cache-Control': 'no-store',
      },
    });
  }

  const voiceEngineUrl = (configuredUrl || 'http://localhost:3004').replace(/\/+$/, '');

  // Proxy request to VoiceEngine FastAPI — 30s timeout for TTS generation
  try {
    const response = await fetch(`${voiceEngineUrl}/api/voice/speak`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-JDV-Service-Key': process.env.JDV_SERVICE_KEY || '',
      },
      body: JSON.stringify({ text, voice_id, speed: speedNum }),
      signal: AbortSignal.timeout(30000), // 30s timeout
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error(`[Resonance™] VoiceEngine error: ${response.status}`, errText);
      return NextResponse.json(
        { error: `Voice generation failed (VoiceEngine ${response.status})` },
        { status: 502 }
      );
    }

    const audioBuffer = await response.arrayBuffer();

    if (audioBuffer.byteLength === 0) {
      console.error('[Resonance™] VoiceEngine returned empty audio buffer');
      return NextResponse.json(
        { error: 'Voice generation produced no output' },
        { status: 500 }
      );
    }

    return new NextResponse(audioBuffer, {
      headers: {
        'Content-Type': 'audio/wav',
        'X-Voice-Id': voice_id,
        'X-Resonance-Version': '2.2.0',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    if (isTimeout) {
      console.error('[Resonance™] VoiceEngine request timed out after 30s');
      return NextResponse.json(
        { error: 'Resonance™ request timed out' },
        { status: 504 }
      );
    }
    console.error('[Resonance™] Failed to reach VoiceEngine:', err);
    return NextResponse.json(
      { error: 'Resonance™ engine unavailable' },
      { status: 503 }
    );
  }
}
