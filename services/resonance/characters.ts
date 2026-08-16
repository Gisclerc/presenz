// Resonance™ Voice Characters — Presenz Workforce Modules
// Powering voice coaching across Recruitment, Development, and Learning modules.

export const RESONANCE_CHARACTERS = {
  // ── Recruitment Module ───────────────────────────────────────────────────
  narrator:  { module: 'recruitment', desc: 'Measured, authoritative interview coach',    gender: 'male'   },
  marco:     { module: 'recruitment', desc: 'Warm, encouraging insider coach',            gender: 'male'   },
  jerry:     { module: 'recruitment', desc: 'Sharp executive edge coach',                 gender: 'male'   },

  // ── Development Module ───────────────────────────────────────────────────
  coach:     { module: 'development', desc: 'Motivational, energetic speaking coach',    gender: 'male'   },
  vera:      { module: 'development', desc: 'Warm, empathetic female coach',             gender: 'female' },
  grove:     { module: 'development', desc: 'Rigorous, exacting presentation evaluator', gender: 'male'   },

  // ── Learning Module ──────────────────────────────────────────────────────
  declan:    { module: 'learning',    desc: 'Deep, authoritative scenario coach',        gender: 'male'   },
  charlotte: { module: 'learning',    desc: 'Precise, clear female scenario coach',      gender: 'female' },
  sterling:  { module: 'learning',    desc: 'Epic gravitas for high-stakes moments',     gender: 'male'   },
  echo:      { module: 'learning',    desc: 'Pressure challenger — confrontational edge',gender: 'male'   },
  ravi:      { module: 'learning',    desc: 'Peer negotiator — lateral challenge',       gender: 'male'   },
} as const;

export type ResonanceVoiceId = keyof typeof RESONANCE_CHARACTERS;
export type ResonanceModule  = typeof RESONANCE_CHARACTERS[ResonanceVoiceId]['module'];

/** All 11 Presenz-facing voice IDs as a runtime array. */
export const PRESENZ_VOICE_IDS = Object.keys(RESONANCE_CHARACTERS) as ResonanceVoiceId[];

/** Filter characters by module. */
export function getCharactersByModule(module: ResonanceModule) {
  return Object.entries(RESONANCE_CHARACTERS)
    .filter(([, v]) => v.module === module)
    .map(([id, v]) => ({ id: id as ResonanceVoiceId, ...v }));
}
