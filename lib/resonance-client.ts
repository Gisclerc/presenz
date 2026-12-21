"use client";

/**
 * Resonance™ Client Helper — Presenz
 * Calls /api/resonance/speak using BGE's official voice assignments and
 * falls back gracefully to character-calibrated Web Speech synthesis if the
 * VoiceEngine host is unreachable (e.g. serverless deployment without VOICE_ENGINE_URL).
 */

import type { ResonanceVoiceId } from "@/services/resonance/characters";

interface FallbackVoiceProfile {
  gender: "male" | "female";
  rate: number;
  pitch: number;
}

const FALLBACK_VOICE_PROFILES: Record<ResonanceVoiceId, FallbackVoiceProfile> = {
  narrator:  { gender: "male",   rate: 0.96, pitch: 0.95 }, // Measured, neutral objective delivery
  grove:     { gender: "male",   rate: 1.00, pitch: 0.96 }, // Rigorous, neutral-precise interviewer
  jerry:     { gender: "male",   rate: 1.08, pitch: 0.94 }, // Executive edge, slight impatience
  marco:     { gender: "male",   rate: 1.03, pitch: 1.02 }, // Warm insider, slightly upbeat
  vera:      { gender: "female", rate: 0.98, pitch: 1.04 }, // Warm coach female, encouraging
  coach:     { gender: "male",   rate: 0.92, pitch: 0.88 }, // Motivational deep, slower pace
  sterling:  { gender: "male",   rate: 0.88, pitch: 0.84 }, // Epic gravitas, slow & powerful
  ravi:      { gender: "male",   rate: 1.08, pitch: 1.00 }, // Peer negotiator, faster casual
  declan:    { gender: "male",   rate: 0.92, pitch: 0.86 }, // Deep authoritative male, measured
  echo:      { gender: "male",   rate: 1.10, pitch: 0.98 }, // Pressure challenger, faster pace
  charlotte: { gender: "female", rate: 1.00, pitch: 1.05 }, // Natural American female, expressive
};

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
  "tom",
  "male",
];

function pickBrowserVoice(gender: "male" | "female"): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = enVoices.length > 0 ? enVoices : voices;
  const hints = gender === "female" ? FEMALE_NAME_HINTS : MALE_NAME_HINTS;

  const matched = pool.find((v) => {
    const name = v.name.toLowerCase();
    return hints.some((hint) => name.includes(hint));
  });

  return matched ?? pool[0] ?? null;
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
    const profile =
      FALLBACK_VOICE_PROFILES[voiceId] ?? FALLBACK_VOICE_PROFILES.narrator;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = Math.min(2.0, Math.max(0.5, profile.rate * speed));
    utterance.pitch = profile.pitch;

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
  const trimmed = text.trim();
  if (!trimmed) {
    onEnd?.();
    return;
  }

  stopResonancePlayback(audioRef);
  onStart?.();

  const serverTtsAvailable = await isServerTtsConfigured();
  if (!serverTtsAvailable) {
    speakWithBrowserFallback(trimmed, voiceId, speed, onEnd);
    return;
  }

  try {
    const res = await fetch("/api/resonance/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: trimmed, voice_id: voiceId, speed }),
    });

    if (res.status === 204) {
      cachedTtsConfigured = false;
      speakWithBrowserFallback(trimmed, voiceId, speed, onEnd);
      return;
    }

    if (!res.ok) throw new Error(`TTS failed: ${res.status}`);

    const blob = await res.blob();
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
  } catch {
    speakWithBrowserFallback(trimmed, voiceId, speed, onEnd);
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
