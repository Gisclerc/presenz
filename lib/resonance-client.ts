"use client";

/**
 * Resonance™ v3 Client Helper — Presenz
 * Calls /api/resonance/speak (Modal Serverless GPU + BGE mastered voice cloning),
 * caches synthesized WAV blobs in-memory for instant replays, and falls back
 * gracefully to quality-tiered Web Speech synthesis if the VoiceEngine host is
 * unreachable.
 */

import type { ResonanceVoiceId } from "@/services/resonance/characters";

interface FallbackVoiceProfile {
  gender: "male" | "female";
  rate: number;
  pitch: number;
}

const MAX_CACHE_ENTRIES = 30;
const audioBlobCache = new Map<string, Blob>();

// Pitch stays tightly calibrated within 0.95–1.03 to prevent metallic vocoder distortion
const FALLBACK_VOICE_PROFILES: Record<ResonanceVoiceId, FallbackVoiceProfile> = {
  narrator:  { gender: "male",   rate: 0.96, pitch: 0.98 }, // Measured, neutral objective delivery
  grove:     { gender: "male",   rate: 1.00, pitch: 0.97 }, // Rigorous, neutral-precise interviewer
  jerry:     { gender: "male",   rate: 1.06, pitch: 0.96 }, // Executive edge, slight impatience
  marco:     { gender: "male",   rate: 1.02, pitch: 1.01 }, // Warm insider, slightly upbeat
  vera:      { gender: "female", rate: 0.98, pitch: 1.02 }, // Warm coach female, encouraging
  coach:     { gender: "male",   rate: 0.94, pitch: 0.96 }, // Motivational deep, steady pace
  sterling:  { gender: "male",   rate: 0.90, pitch: 0.95 }, // Epic gravitas, slow & powerful
  ravi:      { gender: "male",   rate: 1.06, pitch: 1.00 }, // Peer negotiator, faster casual
  declan:    { gender: "male",   rate: 0.93, pitch: 0.95 }, // Deep authoritative male, measured
  echo:      { gender: "male",   rate: 1.08, pitch: 0.99 }, // Pressure challenger, faster pace
  charlotte: { gender: "female", rate: 1.00, pitch: 1.03 }, // Natural American female, expressive
};

const TIER_1_HINTS = [
  "natural",
  "online",
  "neural",
  "enhanced",
  "premium",
  "google us english",
];

const TIER_2_HINTS = [
  "samantha",
  "ava",
  "allison",
  "daniel",
  "alex",
  "karen",
  "moira",
];

const LEGACY_DESKTOP_HINTS = ["david", "mark", "zira"];

const FEMALE_NAME_HINTS = [
  "samantha",
  "aria",
  "jenny",
  "zira",
  "victoria",
  "karen",
  "moira",
  "susan",
  "allison",
  "ava",
  "emma",
  "sonia",
  "libby",
  "michelle",
  "google us english",
  "female",
];

const MALE_NAME_HINTS = [
  "guy",
  "david",
  "daniel",
  "alex",
  "mark",
  "ryan",
  "andrew",
  "brian",
  "christopher",
  "eric",
  "steffan",
  "roger",
  "tom",
  "male",
];

let cachedBrowserVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;

function getBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];

  const current = window.speechSynthesis.getVoices();
  if (current.length > 0) {
    cachedBrowserVoices = current;
  }

  if (!voicesListenerAttached) {
    voicesListenerAttached = true;
    const handleVoicesChanged = () => {
      const updated = window.speechSynthesis.getVoices();
      if (updated.length > 0) {
        cachedBrowserVoices = updated;
        window.speechSynthesis.removeEventListener(
          "voiceschanged",
          handleVoicesChanged
        );
      }
    };
    window.speechSynthesis.addEventListener(
      "voiceschanged",
      handleVoicesChanged
    );
  }

  return cachedBrowserVoices;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/```[a-zA-Z0-9_-]*\n?/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[-*+•]\s+/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|[^\w])\*(?!\s)(.+?)(?<!\s)\*(?=[^\w]|$)/g, "$1$2")
    .replace(/(^|[^\w])_(?!\s)(.+?)(?<!\s)_(?=[^\w]|$)/g, "$1$2")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/[*`]/g, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\.\s*\./g, ".")
    .trim();
}

function scoreBrowserVoice(
  voice: SpeechSynthesisVoice,
  gender: "male" | "female"
): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();

  const matchesTargetGender = (
    gender === "female" ? FEMALE_NAME_HINTS : MALE_NAME_HINTS
  ).some((hint) => name.includes(hint));

  const matchesOppositeGender = (
    gender === "female" ? MALE_NAME_HINTS : FEMALE_NAME_HINTS
  ).some((hint) => name.includes(hint));

  const isTier1 = TIER_1_HINTS.some((hint) => name.includes(hint));
  const isTier2 = TIER_2_HINTS.some((hint) => name.includes(hint));
  const isLegacy = LEGACY_DESKTOP_HINTS.some((hint) => name.includes(hint));

  let score = 0;

  if (isTier1) {
    score += 60;
  } else if (isTier2) {
    score += 40;
  } else if (isLegacy) {
    score -= 30;
  } else {
    score += 20;
  }

  if (matchesTargetGender) {
    score += 50;
  } else if (matchesOppositeGender) {
    score -= 30;
  }

  if (lang === "en-us") {
    score += 5;
  }

  return score;
}

function pickBrowserVoice(gender: "male" | "female"): SpeechSynthesisVoice | null {
  const voices = getBrowserVoices();
  if (!voices.length) return null;

  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = enVoices.length > 0 ? enVoices : voices;

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const voice of pool) {
    const score = scoreBrowserVoice(voice, gender);
    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice ?? pool[0] ?? null;
}

function getCachedAudioBlob(cacheKey: string): Blob | null {
  const existing = audioBlobCache.get(cacheKey);
  if (!existing) return null;
  // Refresh LRU recency
  audioBlobCache.delete(cacheKey);
  audioBlobCache.set(cacheKey, existing);
  return existing;
}

function setCachedAudioBlob(cacheKey: string, blob: Blob): void {
  if (audioBlobCache.has(cacheKey)) {
    audioBlobCache.delete(cacheKey);
  } else if (audioBlobCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioBlobCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioBlobCache.delete(oldestKey);
    }
  }
  audioBlobCache.set(cacheKey, blob);
}

async function playAudioBlob(
  blob: Blob,
  audioRef: React.MutableRefObject<HTMLAudioElement | null>,
  onEnd?: () => void
): Promise<void> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);

  audio.onended = () => {
    URL.revokeObjectURL(url);
    if (audioRef.current === audio) audioRef.current = null;
    onEnd?.();
  };
  audio.onerror = () => {
    URL.revokeObjectURL(url);
    if (audioRef.current === audio) audioRef.current = null;
    onEnd?.();
  };

  audioRef.current = audio;
  await audio.play();
}

export interface ResonancePlayHandle {
  stop: () => void;
}

let cachedTtsConfigured: boolean | null = null;
let ttsConfigCheckPromise: Promise<boolean> | null = null;

async function isServerTtsConfigured(): Promise<boolean> {
  if (cachedTtsConfigured !== null) return cachedTtsConfigured;
  if (!ttsConfigCheckPromise) {
    ttsConfigCheckPromise = fetch("/api/resonance/characters")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const configured =
          data && typeof data.ttsConfigured === "boolean"
            ? data.ttsConfigured
            : false;
        cachedTtsConfigured = configured;
        return configured;
      })
      .catch(() => {
        cachedTtsConfigured = false;
        return false;
      });
  }
  return ttsConfigCheckPromise;
}

function speakWithBrowserFallback(
  text: string,
  voiceId: ResonanceVoiceId,
  speed: number,
  onEnd?: () => void
): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) {
      onEnd?.();
      return;
    }

    const profile =
      FALLBACK_VOICE_PROFILES[voiceId] ?? FALLBACK_VOICE_PROFILES.narrator;
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = "en-US";
    utterance.rate = Math.min(2.0, Math.max(0.5, profile.rate * speed));
    utterance.pitch = Math.min(1.03, Math.max(0.95, profile.pitch));

    const selectedVoice = pickBrowserVoice(profile.gender);
    if (selectedVoice) utterance.voice = selectedVoice;

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
  } else {
    onEnd?.();
  }
}

export async function speakWithResonanceVoice(options: {
  text: string;
  voiceId: ResonanceVoiceId;
  speed?: number;
  audioRef: React.MutableRefObject<HTMLAudioElement | null>;
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<void> {
  const { text, voiceId, speed = 1.0, audioRef, onStart, onEnd } = options;
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) {
    onEnd?.();
    return;
  }

  stopResonancePlayback(audioRef);
  onStart?.();

  const cacheKey = `${voiceId}:${speed}:${cleaned}`;
  const cachedBlob = getCachedAudioBlob(cacheKey);
  if (cachedBlob) {
    try {
      await playAudioBlob(cachedBlob, audioRef, onEnd);
      return;
    } catch {
      audioBlobCache.delete(cacheKey);
    }
  }

  const serverTtsAvailable = await isServerTtsConfigured();
  if (!serverTtsAvailable) {
    speakWithBrowserFallback(cleaned, voiceId, speed, onEnd);
    return;
  }

  try {
    const res = await fetch("/api/resonance/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleaned, voice_id: voiceId, speed }),
    });

    if (res.status === 204) {
      cachedTtsConfigured = false;
      speakWithBrowserFallback(cleaned, voiceId, speed, onEnd);
      return;
    }

    if (!res.ok) throw new Error(`TTS failed: ${res.status}`);

    const blob = await res.blob();
    setCachedAudioBlob(cacheKey, blob);
    await playAudioBlob(blob, audioRef, onEnd);
  } catch {
    speakWithBrowserFallback(cleaned, voiceId, speed, onEnd);
  }
}

export function stopResonancePlayback(
  audioRef: React.MutableRefObject<HTMLAudioElement | null>
): void {
  if (audioRef.current) {
    audioRef.current.pause();
    audioRef.current = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
