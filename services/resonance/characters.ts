// Resonance™ Voice Characters — Presenz Workforce Modules
// Authoritative casting per BGE spec: Resonance_Voice_Assignments_2026-08-02.md
// Powering voice coaching across Recruitment (LandIt), Development (Orate), and Learning (C3ST).

export const RESONANCE_CHARACTERS = {
  // ── Recruitment Module (LandIt) ──────────────────────────────────────────
  narrator:  { module: 'recruitment', desc: 'Measured audiobook pace, neutral objective feedback delivery', gender: 'male'   },
  grove:     { module: 'recruitment', desc: 'Rigorous interviewer, neutral precise',                        gender: 'male'   },
  jerry:     { module: 'recruitment', desc: 'Executive edge, sharp high-pressure interviewer / manager',    gender: 'male'   },
  marco:     { module: 'recruitment', desc: 'Warm insider, slightly upbeat coaching partner',               gender: 'male'   },

  // ── Development Module (Orate) ───────────────────────────────────────────
  vera:      { module: 'development', desc: 'Warm coach female, encouraging primary coach',                 gender: 'female' },
  coach:     { module: 'development', desc: 'Motivational deep, slower pace for drills & pushes',           gender: 'male'   },
  sterling:  { module: 'development', desc: 'Epic gravitas, slow and powerful (Public Speaking intro)',     gender: 'male'   },

  // ── Learning Module (C3ST Simulations) ───────────────────────────────────
  ravi:      { module: 'learning',    desc: 'Peer negotiator, faster casual cadence',                       gender: 'male'   },
  declan:    { module: 'learning',    desc: 'Deep authoritative male, measured cadence (Investor / Exec)',  gender: 'male'   },
  echo:      { module: 'learning',    desc: 'Pressure challenger, slightly faster (Crisis Stakeholder)',    gender: 'male'   },
  charlotte: { module: 'learning',    desc: 'Female, natural American, emotional range (Storytelling)',     gender: 'female' },
} as const;

export type ResonanceVoiceId = keyof typeof RESONANCE_CHARACTERS;
export type ResonanceModule  = typeof RESONANCE_CHARACTERS[ResonanceVoiceId]['module'];

/**
 * BGE Master Voice Assignments (Resonance_Voice_Assignments_2026-08-02.md)
 * Single source of truth for all Presenz modules.
 */
export const BGE_VOICE_ASSIGNMENTS = {
  // Presenz Module Intro Narration
  intros: {
    interviewPrep:     'narrator'  as ResonanceVoiceId,
    publicSpeaking:    'sterling'  as ResonanceVoiceId,
    negotiation:       'marco'     as ResonanceVoiceId,
    executivePresence: 'declan'    as ResonanceVoiceId,
    storytelling:      'charlotte' as ResonanceVoiceId,
  },
  // Recruitment (LandIt)
  landit: {
    interviewCoach:          'vera'     as ResonanceVoiceId,
    mockInterviewerStandard: 'grove'    as ResonanceVoiceId,
    mockInterviewerHardMode: 'jerry'    as ResonanceVoiceId,
    feedbackDelivery:        'narrator' as ResonanceVoiceId,
  },
  // Development (Orate)
  orate: {
    primaryCoach:      'vera'  as ResonanceVoiceId,
    drillMotivational: 'coach' as ResonanceVoiceId,
  },
  // Learning (C3ST Simulations) — no two scenarios share a voice
  learning: {
    negotiation:        'ravi'   as ResonanceVoiceId,
    'manager-conflict': 'jerry'  as ResonanceVoiceId,
    'college-interview':'grove'  as ResonanceVoiceId,
    'hostile-pitch':    'declan' as ResonanceVoiceId,
    'crisis-comm':      'echo'   as ResonanceVoiceId,
  },
} as const;

/** All 11 Presenz-facing voice IDs as a runtime array (gisclerc is internal-only). */
export const PRESENZ_VOICE_IDS = Object.keys(RESONANCE_CHARACTERS) as ResonanceVoiceId[];

/** Filter characters by module. */
export function getCharactersByModule(module: ResonanceModule) {
  return Object.entries(RESONANCE_CHARACTERS)
    .filter(([, v]) => v.module === module)
    .map(([id, v]) => ({ id: id as ResonanceVoiceId, ...v }));
}
