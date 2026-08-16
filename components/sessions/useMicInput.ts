// ─────────────────────────────────────────────────────────────────────────────
// useMicInput.ts — Echo / JDV Labs Sim Team
// Sprint 3 · 2026-08-01
//
// Reusable mic-to-text hook for any input field
// Usage: Recruitment answer input, Orate quick capture, any text area
//
// Deliberately lightweight — no state machine, no timers, no API calls.
// Just: listen → accumulate text → expose to caller.
//
// Wires into:
//   - InterviewSessionActive.tsx (speak your answer instead of typing)
//   - Any future text input that benefits from voice input
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UseMicInput {
  isRecording: boolean;
  transcript: string;         // Accumulated final transcript
  interimTranscript: string;  // Live partial — useful for showing "typing" effect
  isSupported: boolean;
  startListening: () => void;
  stopListening: () => void;
  clearTranscript: () => void;
}

export interface UseMicInputOptions {
  /** Called whenever final transcript updates — use to sync to a text input */
  onTranscriptChange?: (transcript: string) => void;
  /** Called when mic errors (non-fatal errors like no-speech are swallowed) */
  onError?: (error: string) => void;
  /** Language for recognition. Defaults to 'en-US' */
  lang?: string;
}

// ─── Browser support check (SSR safe) ────────────────────────────────────────

function isSpeechSupported(): boolean {
  if (typeof window === "undefined") return false;
  const hasAPI = !!(
    (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
      .SpeechRecognition ||
    (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
      .webkitSpeechRecognition
  );
  if (!hasAPI) return false;
  // Safari on iOS doesn't support continuous mode — detect and exclude it
  // webkit flag present but no chrome flag = Safari (iOS or macOS Safari)
  const ua = navigator.userAgent;
  const isSafariIOS = /iPad|iPhone|iPod/.test(ua) &&
    !!(window as unknown as { webkit?: unknown }).webkit &&
    !(window as unknown as { chrome?: unknown }).chrome;
  if (isSafariIOS) return false; // Hide mic button on Safari iOS — no continuous STT support
  return true;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useMicInput(options: UseMicInputOptions = {}): UseMicInput {
  const { onTranscriptChange, onError, lang = "en-US" } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");

  const isSupported = isSpeechSupported();

  // Recognition instance
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  // Accumulated final text across recognition restarts
  const accumulatedRef = useRef<string>("");
  // Track intentional stop vs unexpected end
  const stoppedIntentionallyRef = useRef(false);

  // Stable refs for callbacks (avoid stale closures)
  const onTranscriptChangeRef = useRef(onTranscriptChange);
  onTranscriptChangeRef.current = onTranscriptChange;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  // Watchdog timer ref — auto-stops stuck recognition after 30s of silence
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const resetWatchdog = useCallback(() => {
    clearWatchdog();
    watchdogRef.current = setTimeout(() => {
      // 30s with no onresult — recognition is stuck
      stoppedIntentionallyRef.current = true;
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setIsRecording(false);
      setInterimTranscript("");
      watchdogRef.current = null;
      onErrorRef.current?.("Microphone stopped responding — tap to restart");
    }, 30000);
  }, [clearWatchdog]);

  // ── Cleanup on unmount ─────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      clearWatchdog();
      stoppedIntentionallyRef.current = true;
      recognitionRef.current?.stop();
    };
  }, [clearWatchdog]);

  // ── Create recognition instance ────────────────────────────────────────────
  const createRecognition = useCallback((): SpeechRecognition | null => {
    if (!isSupported) return null;

    const Win = window as Window & {
      SpeechRecognition?: new () => SpeechRecognition;
      webkitSpeechRecognition?: new () => SpeechRecognition;
    };
    const SpeechRecognitionAPI = Win.SpeechRecognition ?? Win.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) return null;

    const recognition = new SpeechRecognitionAPI();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = lang;
    recognition.maxAlternatives = 1;

    // ── Result handler ──────────────────────────────────────────────────────
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      // Reset watchdog on every result — recognition is alive
      resetWatchdog();

      let newFinal = "";
      let interim = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          newFinal += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }

      if (newFinal) {
        const prev = accumulatedRef.current;
        accumulatedRef.current = prev
          ? prev.trimEnd() + " " + newFinal.trim()
          : newFinal.trim();

        setTranscript(accumulatedRef.current);
        onTranscriptChangeRef.current?.(accumulatedRef.current);
      }

      setInterimTranscript(interim);
    };

    // ── Error handler ───────────────────────────────────────────────────────
    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      // 'no-speech' and 'aborted' are non-fatal — swallow them
      if (event.error === "no-speech" || event.error === "aborted") return;
      // Fatal errors — surface to user clearly (F17)
      const message = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Microphone access denied. Check browser permissions to use voice input."
        : `Microphone error: ${event.error}`;
      clearWatchdog();
      onErrorRef.current?.(message);
      setIsRecording(false);
    };

    // ── End handler — auto-restart for Chrome's ~60s limit ─────────────────
    recognition.onend = () => {
      setInterimTranscript("");
      if (!stoppedIntentionallyRef.current) {
        // Unexpected end — restart to keep continuous recording alive
        try {
          recognition.start();
        } catch {
          // Already restarting or stopped — ignore
          setIsRecording(false);
        }
      }
    };

    return recognition;
  }, [isSupported, lang]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const startListening = useCallback(() => {
    if (!isSupported) {
      onErrorRef.current?.("Speech recognition is not supported in this browser.");
      return;
    }
    if (isRecording) return; // idempotent

    stoppedIntentionallyRef.current = false;

    // Reuse or create recognition instance
    if (!recognitionRef.current) {
      recognitionRef.current = createRecognition();
    }

    try {
      recognitionRef.current?.start();
      setIsRecording(true);
      resetWatchdog(); // Start 30s watchdog — auto-stops stuck recognition (F16)
    } catch {
      onErrorRef.current?.("Failed to start microphone. Check browser permissions.");
    }
  }, [isSupported, isRecording, createRecognition, resetWatchdog]);

  const stopListening = useCallback(() => {
    if (!isRecording) return; // idempotent

    clearWatchdog(); // Clear watchdog on intentional stop (F16)
    stoppedIntentionallyRef.current = true;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsRecording(false);
    setInterimTranscript("");
  }, [isRecording, clearWatchdog]);

  const clearTranscript = useCallback(() => {
    accumulatedRef.current = "";
    setTranscript("");
    setInterimTranscript("");
    onTranscriptChangeRef.current?.("");
  }, []);

  // ── Exposed interface ──────────────────────────────────────────────────────
  return {
    isRecording,
    transcript,
    interimTranscript,
    isSupported,
    startListening,
    stopListening,
    clearTranscript,
  };
}
