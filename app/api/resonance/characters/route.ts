// app/api/resonance/characters/route.ts
// Returns the Resonance™ character manifest for Presenz clients.
// Public endpoint — no auth required (character list is not sensitive).

import { NextResponse } from 'next/server';
import { RESONANCE_CHARACTERS, getCharactersByModule } from '@/services/resonance/characters';

export async function GET() {
  return NextResponse.json({
    engine: 'resonance',
    version: '2.2.0',
    characters: RESONANCE_CHARACTERS,
    byModule: {
      recruitment: getCharactersByModule('recruitment'),
      development: getCharactersByModule('development'),
      learning:    getCharactersByModule('learning'),
    },
  });
}
