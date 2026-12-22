// ─────────────────────────────────────────────────────────────────────────────
// useSpeechSession.ts — Echo / JDV Labs Sim Team
//
// Speech Session State Machine — for Development (speech coaching module)
// Owns: Universal mic lifecycle (via useMicInput: Web Speech API + MediaRecorder
//       Gemini STT fallback), editable transcript state, WPM calc, analysis
//
// State machine transitions:
//
//   idle ──────────────────────► ready       (setupComplete called)
//   ready | paused | error ────► recording   (startRecording called)
//   recording ─────────────────► paused      (stopRecording called mid-session)
//   ready | paused | recording | error ─► analyzing (submitForAnalysis called)
//   analyzing ─────────────────► results     (API response received)
//   analyzing | any ───────────► error       (recoverable — never bricks session)
//   error ─────────────────────► ready|paused (clearError / setTranscript / startRecording)
//   any ───────────────────────► idle        (reset called)
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { useMicInput } from "./useMicInput";

// ─── Types ────────────────────────────────────────────────────────────────────

export type SpeechSessionState =
  | "idle"       // Setup screen — no config yet
  | "ready"      // Setup complete, ready to record
  | "recording"  // Mic active, speech being captured
  | "paused"     // Recording paused (transcript preserved)
  | "analyzing"  // Submitted to API, awaiting analysis
  | "results"    // Analysis complete — show results
  | "error";     // Recoverable error state

export interface SpeechConfig {
  topic?: string;
  targetDurationSeconds?: number;
  targetWPM?: number;
  mode?: string;                          // drill type ID (e.g. "Investor Pitch", "Custom")
  targetAudience?: string;                // required by API
  intakeContext?: Record<string, unknown>; // optional, passed to AI coach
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
  transcript: string;           // Accumulated / editable final transcript
  interimTranscript: string;    // Real-time partial transcript (Web Speech mode)
  wordCount: number;
  estimatedWPM: number;
  durationSeconds: number;
  isRecording: boolean;
  isTranscribing: boolean;
  isSupported: boolean;
  results: SpeechAnalysisResult | null;
  error: string | null;
  // ── Actions ───────────────────────────────────────────────────────────────
  setupComplete: () => void;
  startRecording: () => void;
  stopRecording: () => void;
  setTranscript: (text: string) => void;
  clearError: () => void;
  submitForAnalysis: (config: SpeechConfig) => Promise<void>;
  reset: () => void;
}

// ─── Internal State ───────────────────────────────────────────────────────────

interface SpeechSessionInternalState {
  sessionState: SpeechSessionState;
  transcript: string;
  durationSeconds: number;
  results: SpeechAnalysisResult | null;
  error: string | null;
}

type SpeechAction =
  | { type: "SETUP_COMPLETE" }
  | { type: "RECORDING_STARTED" }
  | { type: "RECORDING_STOPPED" }
  | { type: "TRANSCRIPT_UPDATE"; final: string }
  | { type: "SET_TRANSCRIPT"; text: string }
  | { type: "CLEAR_ERROR" }
  | { type: "TICK" }
  | { type: "SUBMIT_ANALYSIS"; transcript: string }
  | { type: "ANALYSIS_COMPLETE"; results: SpeechAnalysisResult }
  | { type: "SET_ERROR"; error: string }
  | { type: "RESET" };

const initialState: SpeechSessionInternalState = {
  sessionState: "idle",
  transcript: "",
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
      if (
        state.sessionState !== "ready" &&
        state.sessionState !== "paused" &&
        state.sessionState !== "error"
      ) {
        return state;
      }
      return { ...state, sessionState: "recording", error: null };

    case "RECORDING_STOPPED":
      if (state.sessionState !== "recording") return state;
      return { ...state, sessionState: "paused" };

    case "TRANSCRIPT_UPDATE":
      return {
        ...state,
        transcript: action.final,
      };

    case "SET_TRANSCRIPT":
      return {
        ...state,
        transcript: action.text,
        error: null,
        sessionState:
          state.sessionState === "error"
            ? state.durationSeconds > 0
              ? "paused"
              : "ready"
            : state.sessionState,
      };

    case "CLEAR_ERROR":
      return {
        ...state,
        error: null,
        sessionState:
          state.sessionState === "error"
            ? state.durationSeconds > 0
              ? "paused"
              : "ready"
            : state.sessionState,
      };

    case "TICK":
      if (state.sessionState !== "recording") return state;
      return { ...state, durationSeconds: state.durationSeconds + 1 };

    case "SUBMIT_ANALYSIS":
      if (
        state.sessionState !== "ready" &&
        state.sessionState !== "paused" &&
        state.sessionState !== "recording" &&
        state.sessionState !== "error"
      ) {
        return state;
      }
      return {
        ...state,
        sessionState: "analyzing",
        transcript: action.transcript,
        error: null,
      };

    case "ANALYSIS_COMPLETE":
      return {
        ...state,
        sessionState: "results",
        results: action.results,
        error: null,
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

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useSpeechSession(): UseSpeechSession {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Timer interval ref
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Accumulated / manually edited transcript ref (always current across async calls)
  const accumulatedTranscriptRef = useRef<string>("");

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

  // ── Universal mic hook (Web Speech API + automatic MediaRecorder Gemini STT fallback) ──
  const mic = useMicInput({
    onTranscriptChange: (nextTranscript: string) => {
      accumulatedTranscriptRef.current = nextTranscript;
      dispatch({ type: "TRANSCRIPT_UPDATE", final: nextTranscript });
    },
    onError: (message: string) => {
      stopTimer();
      dispatch({ type: "SET_ERROR", error: message });
    },
    lang: "en-US",
  });

  // Sync recording lifecycle between useMicInput and reducer state + timer
  useEffect(() => {
    if (mic.isRecording) {
      if (stateRef.current.sessionState !== "recording") {
        dispatch({ type: "RECORDING_STARTED" });
      }
      startTimer();
    } else if (stateRef.current.sessionState === "recording") {
      stopTimer();
      dispatch({ type: "RECORDING_STOPPED" });
    }
  }, [mic.isRecording, startTimer, stopTimer]);

  // Cleanup timer on unmount (useMicInput cleans up its own mic streams/recognition)
  useEffect(() => {
    return () => {
      stopTimer();
    };
  }, [stopTimer]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const setupComplete = useCallback(() => {
    dispatch({ type: "SETUP_COMPLETE" });
  }, []);

  const clearError = useCallback(() => {
    dispatch({ type: "CLEAR_ERROR" });
  }, []);

  const setTranscript = useCallback(
    (text: string) => {
      accumulatedTranscriptRef.current = text;
      mic.syncTranscript(text);
      dispatch({ type: "SET_TRANSCRIPT", text });
    },
    [mic]
  );

  const startRecording = useCallback(() => {
    const current = stateRef.current;
    if (
      current.sessionState !== "ready" &&
      current.sessionState !== "paused" &&
      current.sessionState !== "error"
    ) {
      return;
    }

    if (!mic.isSupported) {
      dispatch({
        type: "SET_ERROR",
        error: "Voice input is not supported in this browser. Please type or paste your speech below.",
      });
      return;
    }

    // Recover cleanly from any previous error and keep manually typed text in sync
    if (current.sessionState === "error") {
      dispatch({ type: "CLEAR_ERROR" });
    }
    mic.syncTranscript(accumulatedTranscriptRef.current);
    mic.startListening();
  }, [mic]);

  const stopRecording = useCallback(() => {
    const current = stateRef.current;
    if (current.sessionState !== "recording" && !mic.isRecording) return;

    mic.stopListening();
    stopTimer();
    dispatch({ type: "RECORDING_STOPPED" });
  }, [mic, stopTimer]);

  const submitForAnalysis = useCallback(
    async (config: SpeechConfig) => {
      const current = stateRef.current;
      if (
        current.sessionState !== "ready" &&
        current.sessionState !== "paused" &&
        current.sessionState !== "recording" &&
        current.sessionState !== "error"
      ) {
        return;
      }

      if (mic.isTranscribing) return;

      const liveInterim =
        current.sessionState === "recording" || mic.isRecording
          ? mic.interimTranscript.trim()
          : "";

      // Stop mic if still active
      if (current.sessionState === "recording" || mic.isRecording) {
        mic.stopListening();
        stopTimer();
      }

      const finalTranscript = [accumulatedTranscriptRef.current.trim(), liveInterim]
        .filter(Boolean)
        .join(" ")
        .trim();

      if (finalTranscript.length < 20) {
        dispatch({
          type: "SET_ERROR",
          error:
            "Please speak or type at least a few sentences (20+ characters) before analyzing.",
        });
        return;
      }

      accumulatedTranscriptRef.current = finalTranscript;
      mic.syncTranscript(finalTranscript);
      dispatch({ type: "SUBMIT_ANALYSIS", transcript: finalTranscript });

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
            duration: current.durationSeconds > 0 ? current.durationSeconds : null,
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
    },
    [mic, stopTimer]
  );

  const reset = useCallback(() => {
    mic.stopListening();
    mic.clearTranscript();
    stopTimer();
    accumulatedTranscriptRef.current = "";
    dispatch({ type: "RESET" });
  }, [mic, stopTimer]);

  // ── Derived values ─────────────────────────────────────────────────────────
  const interimTranscript =
    state.sessionState === "recording" || mic.isRecording ? mic.interimTranscript : "";
  const wordCount = countWords(state.transcript);
  const estimatedWPM = calcWPM(wordCount, state.durationSeconds);

  // ── Exposed interface ──────────────────────────────────────────────────────
  return {
    state: state.sessionState,
    transcript: state.transcript,
    interimTranscript,
    wordCount,
    estimatedWPM,
    durationSeconds: state.durationSeconds,
    isRecording: state.sessionState === "recording" || mic.isRecording,
    isTranscribing: mic.isTranscribing,
    isSupported: mic.isSupported,
    results: state.results,
    error: state.error,
    setupComplete,
    startRecording,
    stopRecording,
    setTranscript,
    clearError,
    submitForAnalysis,
    reset,
  };
}
