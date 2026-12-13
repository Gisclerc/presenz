// ─────────────────────────────────────────────────────────────────────────────
// useSpeechSession.ts — Echo / JDV Labs Sim Team
// Sprint 3 · 2026-08-01
//
// Speech Session State Machine — for Development (speech coaching module)
// Owns: Web Speech API lifecycle, transcript accumulation, WPM calc, analysis
// Does NOT own: UI rendering (Sable), animations (Grove)
//
// State machine transitions:
//
//   idle ──────────────────────► ready       (setupComplete called)
//   ready ─────────────────────► recording   (startRecording called)
//   recording ─────────────────► paused      (stopRecording called mid-session)
//   paused ────────────────────► recording   (startRecording called again)
//   recording ─────────────────► analyzing   (submitForAnalysis called)
//   paused ────────────────────► analyzing   (submitForAnalysis called)
//   analyzing ─────────────────► results     (API response received)
//   analyzing ─────────────────► error       (API failure)
//   any ───────────────────────► idle        (reset called)
//   any ───────────────────────► error       (unhandled exception)
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export type SpeechSessionState =
  | "idle"       // Setup screen — no config yet
  | "ready"      // Setup complete, ready to record
  | "recording"  // Mic active, speech being captured
  | "paused"     // Recording paused (transcript preserved)
  | "analyzing"  // Submitted to API, awaiting analysis
  | "results"    // Analysis complete — show results
  | "error";     // Something went wrong

export interface SpeechConfig {
  topic?: string;
  targetDurationSeconds?: number;
  targetWPM?: number;
  mode?: string;                          // drill type ID (e.g. "Investor Pitch", "Custom")
  targetAudience?: string;                // required by API
  intakeContext?: Record<string, unknown>; // optional, passed to Claude
}

export interface SpeechAnalysisResult {
  sessionId: string | null;
  overallScore: number;
  clarityScore: number;
  structureScore: number;
  presenceScore: number;
  wpm: number;
  pacingVerdict: "too_slow" | "ideal" | "too_fast";
  fillerCount: number;
  fillerBreakdown: Record<string, number>;
  recommendations: string[];
  whatWentWell: string;
  structureAnalysis?: string;
  pacingNote?: string;
  fillerNote?: string;
  // Preserved for hook consumers
  transcript: string;
  durationSeconds: number;
  wordCount: number;
}

export interface UseSpeechSession {
  // ── State ─────────────────────────────────────────────────────────────────
  state: SpeechSessionState;
  transcript: string;           // Accumulated final transcript
  interimTranscript: string;    // Real-time partial transcript (not committed)
  wordCount: number;
  estimatedWPM: number;
  durationSeconds: number;
  isRecording: boolean;
  isSupported: boolean;
  results: SpeechAnalysisResult | null;
  error: string | null;
  // ── Actions ───────────────────────────────────────────────────────────────
  setupComplete: () => void;
  startRecording: () => void;
  stopRecording: () => void;
  submitForAnalysis: (config: SpeechConfig) => Promise<void>;
  reset: () => void;
}

// ─── Internal State ───────────────────────────────────────────────────────────

interface SpeechSessionInternalState {
  sessionState: SpeechSessionState;
  transcript: string;
  interimTranscript: string;
  durationSeconds: number;
  results: SpeechAnalysisResult | null;
  error: string | null;
}

type SpeechAction =
  | { type: "SETUP_COMPLETE" }
  | { type: "RECORDING_STARTED" }
  | { type: "RECORDING_STOPPED" }
  | { type: "TRANSCRIPT_UPDATE"; final: string; interim: string }
  | { type: "TICK" }
  | { type: "SUBMIT_ANALYSIS" }
  | { type: "ANALYSIS_COMPLETE"; results: SpeechAnalysisResult }
  | { type: "SET_ERROR"; error: string }
  | { type: "RESET" };

const initialState: SpeechSessionInternalState = {
  sessionState: "idle",
  transcript: "",
  interimTranscript: "",
  durationSeconds: 0,
  results: null,
  error: null,
};

// ─── Reducer ──────────────────────────────────────────────────────────────────

function reducer(
  state: SpeechSessionInternalState,
  action: SpeechAction
): SpeechSessionInternalState {
  switch (action.type) {
    case "SETUP_COMPLETE":
      if (state.sessionState !== "idle") return state;
      return { ...state, sessionState: "ready" };

    case "RECORDING_STARTED":
      if (state.sessionState !== "ready" && state.sessionState !== "paused") return state;
      return { ...state, sessionState: "recording", error: null };

    case "RECORDING_STOPPED":
      if (state.sessionState !== "recording") return state;
      return { ...state, sessionState: "paused", interimTranscript: "" };

    case "TRANSCRIPT_UPDATE":
      return {
        ...state,
        transcript: action.final,
        interimTranscript: action.interim,
      };

    case "TICK":
      if (state.sessionState !== "recording") return state;
      return { ...state, durationSeconds: state.durationSeconds + 1 };

    case "SUBMIT_ANALYSIS":
      if (state.sessionState !== "recording" && state.sessionState !== "paused") return state;
      return { ...state, sessionState: "analyzing", interimTranscript: "", error: null };

    case "ANALYSIS_COMPLETE":
      return {
        ...state,
        sessionState: "results",
        results: action.results,
      };

    case "SET_ERROR":
      return { ...state, sessionState: "error", error: action.error };

    case "RESET":
      return { ...initialState };

    default:
      return state;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function calcWPM(wordCount: number, durationSeconds: number): number {
  if (durationSeconds < 1) return 0;
  return Math.round((wordCount / durationSeconds) * 60);
}

// Check browser support (SSR safe) — Sprint 1 port: excludes Safari iOS (continuous mode fails silently)
function checkSpeechSupport(): boolean {
  if (typeof window === "undefined") return false;
  const hasAPI = !!(
    (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
      .SpeechRecognition ||
    (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
      .webkitSpeechRecognition
  );
  if (!hasAPI) return false;
  // Safari iOS: webkitSpeechRecognition exists but continuous=true silently fails.
  // Detect: has webkit flag, no chrome flag, on iOS device.
  const ua = navigator.userAgent;
  const isSafariIOS = /iPad|iPhone|iPod/.test(ua) &&
    !!(window as unknown as { webkit?: unknown }).webkit &&
    !(window as unknown as { chrome?: unknown }).chrome;
  if (isSafariIOS) return false;
  return true;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useSpeechSession(): UseSpeechSession {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Web Speech API ref
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  // Timer interval ref
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Accumulated final transcript across recognition sessions (for pause/resume)
  const accumulatedTranscriptRef = useRef<string>("");
  // 30s watchdog — auto-stops stuck recognition (Sprint 1 port from useMicInput F16)
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Intentional stop flag — prevents onend from auto-restarting after submit/stop
  const stoppedIntentionallyRef = useRef(false);

  const isSupported = checkSpeechSupport();

  // ── Timer management ───────────────────────────────────────────────────────
  const startTimer = useCallback(() => {
    if (timerRef.current) return; // already running
    timerRef.current = setInterval(() => {
      dispatch({ type: "TICK" });
    }, 1000);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // ── Watchdog helpers (Sprint 1 port from useMicInput F16) ─────────────────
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
      watchdogRef.current = null;
      dispatch({ type: "SET_ERROR", error: "Microphone stopped responding — tap to restart" });
      stopTimer();
    }, 30000);
  }, [clearWatchdog, stopTimer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearWatchdog();
      stopTimer();
      stoppedIntentionallyRef.current = true;
      recognitionRef.current?.stop();
    };
  }, [clearWatchdog, stopTimer]);

  // ── Recognition setup ──────────────────────────────────────────────────────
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
    recognition.lang = "en-US";
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      // Reset watchdog on every result — recognition is alive (Sprint 1 port F16)
      resetWatchdog();

      let interimText = "";
      let newFinalText = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          newFinalText += result[0].transcript;
        } else {
          interimText += result[0].transcript;
        }
      }

      if (newFinalText) {
        // Append to accumulated final transcript (preserves across pause/resume)
        const prev = accumulatedTranscriptRef.current;
        accumulatedTranscriptRef.current = prev
          ? prev.trimEnd() + " " + newFinalText.trim()
          : newFinalText.trim();
      }

      dispatch({
        type: "TRANSCRIPT_UPDATE",
        final: accumulatedTranscriptRef.current,
        interim: interimText,
      });
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      // 'no-speech' and 'aborted' are not fatal errors during normal use
      if (event.error === "no-speech" || event.error === "aborted") return;
      // Fatal errors: surface clearly, not swallowed (Sprint 1 port F17)
      const message = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Microphone access denied. Check browser permissions to use voice input."
        : `Microphone error: ${event.error}`;
      clearWatchdog();
      dispatch({ type: "SET_ERROR", error: message });
      stopTimer();
    };

    recognition.onend = () => {
      // Use stoppedIntentionallyRef to avoid restart after submit/stop (Sprint 1 port)
      if (!stoppedIntentionallyRef.current && stateRef.current.sessionState === "recording") {
        try {
          recognition.start();
        } catch {
          // Already restarting or stopped — ignore
          stopTimer();
        }
      }
    };

    return recognition;
  }, [isSupported, stopTimer, resetWatchdog, clearWatchdog]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const setupComplete = useCallback(() => {
    dispatch({ type: "SETUP_COMPLETE" });
  }, []);

  const startRecording = useCallback(() => {
    const current = stateRef.current;
    if (current.sessionState !== "ready" && current.sessionState !== "paused") return;

    if (!isSupported) {
      dispatch({ type: "SET_ERROR", error: "Speech recognition not supported in this browser." });
      return;
    }

    // Create fresh recognition if not pausing/resuming
    if (!recognitionRef.current) {
      recognitionRef.current = createRecognition();
    }

    stoppedIntentionallyRef.current = false; // allow auto-restart on unexpected end

    try {
      recognitionRef.current?.start();
      dispatch({ type: "RECORDING_STARTED" });
      startTimer();
      resetWatchdog(); // Start 30s watchdog (Sprint 1 port F16)
    } catch {
      dispatch({ type: "SET_ERROR", error: "Failed to start microphone. Check browser permissions." });
    }
  }, [isSupported, createRecognition, startTimer, resetWatchdog]);

  const stopRecording = useCallback(() => {
    const current = stateRef.current;
    if (current.sessionState !== "recording") return;

    clearWatchdog(); // Clear watchdog on intentional pause (Sprint 1 port F16)
    stoppedIntentionallyRef.current = true;
    recognitionRef.current?.stop();
    stopTimer();
    dispatch({ type: "RECORDING_STOPPED" });
  }, [stopTimer, clearWatchdog]);

  const submitForAnalysis = useCallback(async (config: SpeechConfig) => {
    const current = stateRef.current;
    if (current.sessionState !== "recording" && current.sessionState !== "paused") return;

    // Stop recognition if still running
    if (current.sessionState === "recording") {
      clearWatchdog(); // Clear watchdog before stopping (Sprint 1 port)
      stoppedIntentionallyRef.current = true;
      recognitionRef.current?.stop();
      stopTimer();
    }

    dispatch({ type: "SUBMIT_ANALYSIS" });

    const finalTranscript = accumulatedTranscriptRef.current;
    const words = countWords(finalTranscript);
    const wpm = calcWPM(words, current.durationSeconds);

    try {
      const response = await fetch("/api/orate/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: finalTranscript,
          drillType: config.mode ?? "Custom",
          topic: config.topic ?? "",
          duration: current.durationSeconds,         // renamed: durationSeconds → duration
          targetAudience: config.targetAudience ?? "General Audience",
          intakeContext: config.intakeContext ?? undefined,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Analysis failed" }));
        throw new Error(err.error ?? `HTTP ${response.status}`);
      }

      const data = await response.json();

      const results: SpeechAnalysisResult = {
        sessionId: data.sessionId ?? null,
        overallScore: data.overallScore ?? 0,
        clarityScore: data.clarityScore ?? 0,
        structureScore: data.structureScore ?? 0,
        presenceScore: data.presenceScore ?? 0,
        wpm: data.wpm ?? wpm,
        pacingVerdict: data.pacingVerdict ?? "ideal",
        fillerCount: data.fillerCount ?? 0,
        fillerBreakdown: data.fillerBreakdown ?? {},
        recommendations: data.recommendations ?? [],
        whatWentWell: data.whatWentWell ?? "",
        structureAnalysis: data.structureAnalysis,
        pacingNote: data.pacingNote,
        fillerNote: data.fillerNote,
        transcript: finalTranscript,
        durationSeconds: current.durationSeconds,
        wordCount: words,
      };

      dispatch({ type: "ANALYSIS_COMPLETE", results });
    } catch (err) {
      dispatch({
        type: "SET_ERROR",
        error: err instanceof Error ? err.message : "Analysis failed",
      });
    }
  }, [stopTimer, clearWatchdog]);

  const reset = useCallback(() => {
    clearWatchdog();
    stoppedIntentionallyRef.current = true;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    stopTimer();
    accumulatedTranscriptRef.current = "";
    dispatch({ type: "RESET" });
  }, [stopTimer, clearWatchdog]);

  // ── Derived values ─────────────────────────────────────────────────────────
  const wordCount = countWords(state.transcript);
  const estimatedWPM = calcWPM(wordCount, state.durationSeconds);

  // ── Exposed interface ──────────────────────────────────────────────────────
  return {
    state: state.sessionState,
    transcript: state.transcript,
    interimTranscript: state.interimTranscript,
    wordCount,
    estimatedWPM,
    durationSeconds: state.durationSeconds,
    isRecording: state.sessionState === "recording",
    isSupported,
    results: state.results,
    error: state.error,
    setupComplete,
    startRecording,
    stopRecording,
    submitForAnalysis,
    reset,
  };
}
