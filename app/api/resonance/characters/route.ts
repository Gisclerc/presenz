// app/api/resonance/characters/route.ts
// Returns the Resonance™ character manifest for Presenz clients.
// Public endpoint — no auth required (character list is not sensitive).

import { NextResponse } from 'next/server';
import {
  RESONANCE_CHARACTERS,
  BGE_VOICE_ASSIGNMENTS,
  getCharactersByModule,
} from '@/services/resonance/characters';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ttsConfigured = Boolean(
    (process.env.VOICE_ENGINE_URL || process.env.RESONANCE_API_URL || '').trim()
  );

  return NextResponse.json({
    engine: 'resonance',
    version: '2.2.0',
    ttsConfigured,
    characters: RESONANCE_CHARACTERS,
    assignments: BGE_VOICE_ASSIGNMENTS,
    byModule: {
      recruitment: getCharactersByModule('recruitment'),
      development: getCharactersByModule('development'),
      learning:    getCharactersByModule('learning'),
    },
  });
}
