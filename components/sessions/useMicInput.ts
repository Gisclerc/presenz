// ─────────────────────────────────────────────────────────────────────────────
// useMicInput.ts — Universal Mic-to-Text Hook for Presenz
//
// Primary:  Browser Web Speech API (instant streaming text where supported)
// Fallback: Standard MediaRecorder → POST /api/recruitment/transcribe (Google Gemini)
//           Automatically activates when Web Speech API is unavailable OR fails
//           with 'network' / 'service-not-allowed' (e.g. Brave, Edge, Firefox,
//           Safari, or privacy-restricted Chromium networks).
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UseMicInput {
  isRecording: boolean;
  isTranscribing: boolean;
  mode: "speech" | "recorder";
  transcript: string;         // Accumulated final transcript
  interimTranscript: string;  // Live partial (Web Speech mode)
  isSupported: boolean;
  startListening: () => void;
  stopListening: () => void;
  clearTranscript: () => void;
  syncTranscript: (text: string) => void;
}

export interface UseMicInputOptions {
  /** Called whenever final transcript updates — use to sync to a text input */
  onTranscriptChange?: (transcript: string) => void;
  /** Called when mic errors (non-fatal errors like no-speech are swallowed) */
  onError?: (error: string) => void;
  /** Language for recognition. Defaults to 'en-US' */
  lang?: string;
}

// ─── Module-level memory: if Web Speech API fails with 'network' once in this
//     browser session, skip straight to MediaRecorder on future taps. ─────────
let webSpeechNetworkBlocked = false;

// ─── Browser capability checks (client-only) ──────────────────────────────────

function isMobileOrTablet(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return /Android|iPhone|iPad|iPod|Mobi|Mobile/i.test(ua) || isTouchMac;
}

function isWebSpeechAvailable(): boolean {
  if (typeof window === "undefined") return false;
  // On mobile/tablet (iOS Safari, Chrome iOS, Android Chrome), prefer MediaRecorder
  // directly inside the user tap gesture: avoids iOS WebKit gesture expiration,
  // iOS continuous-mode failures, and Android Chrome duplicate-phrase/beep bugs.
  if (isMobileOrTablet()) return false;

  const win = window as Window & {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  const hasAPI = !!(win.SpeechRecognition || win.webkitSpeechRecognition);
  if (!hasAPI) return false;

  // Brave browser blocks Google's Web Speech endpoint and always throws 'network'
  const isBrave = !!(navigator as Navigator & { brave?: unknown }).brave;
  if (isBrave) return false;

  return true;
}

function isMediaRecorderAvailable(): boolean {
  if (typeof window === "undefined") return false;
  return !!(
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

function describeMediaError(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Microphone permission denied. Allow microphone access in your browser address bar and try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone detected. Connect a microphone and try again.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Microphone is busy in another app. Close other apps using the mic and try again.";
  }
  return "Could not access your microphone. Check browser permissions and try again.";
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useMicInput(options: UseMicInputOptions = {}): UseMicInput {
  const { onTranscriptChange, onError, lang = "en-US" } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [mode, setMode] = useState<"speech" | "recorder">("speech");
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  // SSR-safe support detection — populated in useEffect to prevent hydration mismatch
  const [isSupported, setIsSupported] = useState(false);

  // Web Speech refs
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const stoppedIntentionallyRef = useRef(false);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // MediaRecorder fallback refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recorderMaxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeModeRef = useRef<"speech" | "recorder">("speech");
  const isRecordingRef = useRef(false);
  const isMountedRef = useRef(true);

  // Accumulated final text across restarts / typed edits
  const accumulatedRef = useRef<string>("");

  // Stable refs for callbacks
  const onTranscriptChangeRef = useRef(onTranscriptChange);
  onTranscriptChangeRef.current = onTranscriptChange;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    isMountedRef.current = true;
    setIsSupported(isWebSpeechAvailable() || isMediaRecorderAvailable());
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const clearRecorderMaxTimer = useCallback(() => {
    if (recorderMaxTimerRef.current !== null) {
      clearTimeout(recorderMaxTimerRef.current);
      recorderMaxTimerRef.current = null;
    }
  }, []);

  const releaseMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const appendFinalText = useCallback((chunk: string) => {
    const cleaned = chunk.trim();
    if (!cleaned) return;
    const prev = accumulatedRef.current;
    accumulatedRef.current = prev ? `${prev.trimEnd()} ${cleaned}` : cleaned;
    if (isMountedRef.current) {
      setTranscript(accumulatedRef.current);
    }
    onTranscriptChangeRef.current?.(accumulatedRef.current);
  }, []);

  // ── MediaRecorder fallback path (universal cross-browser + Gemini STT) ────
  const transcribeRecordedBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      if (blob.size < 400) {
        onErrorRef.current?.("Recording was too short. Hold/speak a bit longer and try again.");
        return;
      }

      if (isMountedRef.current) setIsTranscribing(true);
      try {
        const ext = mimeType.includes("mp4")
          ? "mp4"
          : mimeType.includes("ogg")
          ? "ogg"
          : "webm";
        const formData = new FormData();
        formData.append("audio", blob, `interview-answer.${ext}`);

        const res = await fetch("/api/recruitment/transcribe", {
          method: "POST",
          body: formData,
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.error || "Transcription failed. Please try again.");
        }

        if (typeof data.transcript === "string" && data.transcript.trim()) {
          appendFinalText(data.transcript);
        } else {
          onErrorRef.current?.(
            "No speech detected. Check that the right microphone is selected and try again."
          );
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not transcribe audio. Please try again or type your answer.";
        onErrorRef.current?.(msg);
      } finally {
        if (isMountedRef.current) setIsTranscribing(false);
      }
    },
    [appendFinalText]
  );

  const startMediaRecorder = useCallback(async () => {
    if (!isMediaRecorderAvailable()) {
      onErrorRef.current?.(
        "Voice recording is not supported in this browser. Please type your answer below."
      );
      return;
    }

    try {
      // Request clean mobile/desktop voice constraints, falling back to plain { audio: true }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = pickAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onerror = () => {
        clearRecorderMaxTimer();
        releaseMediaStream();
        mediaRecorderRef.current = null;
        isRecordingRef.current = false;
        if (isMountedRef.current) setIsRecording(false);
        onErrorRef.current?.("Microphone recording failed. Please try again.");
      };

      recorder.onstop = () => {
        clearRecorderMaxTimer();
        const resolvedMime = recorder.mimeType || mimeType || "audio/webm";
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        releaseMediaStream();

        isRecordingRef.current = false;
        if (isMountedRef.current) setIsRecording(false);

        if (chunks.length > 0 && isMountedRef.current) {
          const blob = new Blob(chunks, { type: resolvedMime });
          void transcribeRecordedBlob(blob, resolvedMime);
        }
      };

      mediaRecorderRef.current = recorder;
      activeModeRef.current = "recorder";
      isRecordingRef.current = true;
      setMode("recorder");
      setIsRecording(true);
      setInterimTranscript("");

      // On iOS Safari / MP4 containers, calling start() without a timeslice avoids
      // fragmented MP4 chunks that can fail decoding; use 1s slices for WebM/Ogg.
      const isMp4 = (recorder.mimeType || mimeType).includes("mp4");
      if (isMp4 || isMobileOrTablet()) {
        recorder.start();
      } else {
        recorder.start(1000);
      }

      // Auto-stop after 4 minutes to keep payload well below 4MB upload limit
      clearRecorderMaxTimer();
      recorderMaxTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      }, 4 * 60 * 1000);
    } catch (err: unknown) {
      releaseMediaStream();
      isRecordingRef.current = false;
      if (isMountedRef.current) setIsRecording(false);
      onErrorRef.current?.(describeMediaError(err));
    }
  }, [clearRecorderMaxTimer, releaseMediaStream, transcribeRecordedBlob]);

  // ── Web Speech watchdog ────────────────────────────────────────────────────
  const resetWatchdog = useCallback(() => {
    clearWatchdog();
    watchdogRef.current = setTimeout(() => {
      stoppedIntentionallyRef.current = true;
      try {
        recognitionRef.current?.stop();
      } catch {}
      recognitionRef.current = null;
      isRecordingRef.current = false;
      if (isMountedRef.current) {
        setIsRecording(false);
        setInterimTranscript("");
      }
      watchdogRef.current = null;
      onErrorRef.current?.("Microphone paused due to silence — tap to continue speaking.");
    }, 30000);
  }, [clearWatchdog]);

  // ── Cleanup on unmount ─────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      clearWatchdog();
      clearRecorderMaxTimer();
      stoppedIntentionallyRef.current = true;
      try {
        recognitionRef.current?.stop();
      } catch {}
      recognitionRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        // Prevent transcription callback after unmount
        mediaRecorderRef.current.onstop = null;
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      mediaRecorderRef.current = null;
      releaseMediaStream();
    };
  }, [clearWatchdog, clearRecorderMaxTimer, releaseMediaStream]);

  // ── Create Web Speech recognition instance ─────────────────────────────────
  const createRecognition = useCallback((): SpeechRecognition | null => {
    if (!isWebSpeechAvailable()) return null;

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

    recognition.onresult = (event: SpeechRecognitionEvent) => {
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
        appendFinalText(newFinal);
      }

      if (isMountedRef.current) {
        setInterimTranscript(interim);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      // 'no-speech' and 'aborted' are non-fatal
      if (event.error === "no-speech" || event.error === "aborted") return;

      clearWatchdog();
      // CRITICAL: prevent onend from infinite-restarting a failed recognition instance
      stoppedIntentionallyRef.current = true;
      try {
        recognition.abort();
      } catch {}
      recognitionRef.current = null;

      // Seamless automatic fallback to MediaRecorder + Gemini transcription on network/service blocks
      if (
        (event.error === "network" || event.error === "service-not-allowed") &&
        isMediaRecorderAvailable()
      ) {
        webSpeechNetworkBlocked = true;
        if (isMountedRef.current) setInterimTranscript("");
        void startMediaRecorder();
        return;
      }

      isRecordingRef.current = false;
      if (isMountedRef.current) {
        setIsRecording(false);
        setInterimTranscript("");
      }

      let message: string;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        message =
          "Microphone access denied. Allow microphone access in your browser address bar and try again.";
      } else if (event.error === "audio-capture") {
        message = "No microphone detected. Check your microphone connection and try again.";
      } else if (event.error === "network") {
        message =
          "Browser speech service is blocked on this network. Please try typing your answer or allow microphone recording.";
      } else {
        message = `Microphone error: ${event.error}`;
      }
      onErrorRef.current?.(message);
    };

    recognition.onend = () => {
      if (isMountedRef.current) setInterimTranscript("");
      if (!stoppedIntentionallyRef.current && recognitionRef.current === recognition) {
        try {
          recognition.start();
        } catch {
          stoppedIntentionallyRef.current = true;
          recognitionRef.current = null;
          isRecordingRef.current = false;
          if (isMountedRef.current) setIsRecording(false);
        }
      }
    };

    return recognition;
  }, [lang, resetWatchdog, appendFinalText, clearWatchdog, startMediaRecorder]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const startListening = useCallback(() => {
    if (isRecordingRef.current || isTranscribing) return;

    const canUseWebSpeech = isWebSpeechAvailable() && !webSpeechNetworkBlocked;
    const canUseRecorder = isMediaRecorderAvailable();

    if (!canUseWebSpeech && !canUseRecorder) {
      onErrorRef.current?.(
        "Voice input is not supported in this browser. Please type your answer below."
      );
      return;
    }

    // Use MediaRecorder directly when Web Speech isn't available or already failed with 'network'
    if (!canUseWebSpeech) {
      void startMediaRecorder();
      return;
    }

    stoppedIntentionallyRef.current = false;
    activeModeRef.current = "speech";
    setMode("speech");

    // Always start with a fresh SpeechRecognition instance to avoid InvalidStateError
    const recognition = createRecognition();
    if (!recognition) {
      if (canUseRecorder) {
        void startMediaRecorder();
      } else {
        onErrorRef.current?.("Speech recognition is not supported in this browser.");
      }
      return;
    }
    recognitionRef.current = recognition;

    try {
      recognition.start();
      isRecordingRef.current = true;
      setIsRecording(true);
      resetWatchdog();
    } catch {
      recognitionRef.current = null;
      stoppedIntentionallyRef.current = true;
      if (canUseRecorder) {
        void startMediaRecorder();
      } else {
        onErrorRef.current?.("Failed to start microphone. Check browser permissions.");
      }
    }
  }, [isTranscribing, createRecognition, resetWatchdog, startMediaRecorder]);

  const stopListening = useCallback(() => {
    if (!isRecordingRef.current) return;

    if (activeModeRef.current === "recorder") {
      clearRecorderMaxTimer();
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop(); // triggers onstop -> transcribeRecordedBlob
        } catch {
          releaseMediaStream();
          mediaRecorderRef.current = null;
          isRecordingRef.current = false;
          setIsRecording(false);
        }
      } else {
        releaseMediaStream();
        isRecordingRef.current = false;
        setIsRecording(false);
      }
      return;
    }

    clearWatchdog();
    stoppedIntentionallyRef.current = true;
    try {
      recognitionRef.current?.stop();
    } catch {}
    recognitionRef.current = null;
    isRecordingRef.current = false;
    setIsRecording(false);
    setInterimTranscript("");
  }, [clearWatchdog, clearRecorderMaxTimer, releaseMediaStream]);

  const clearTranscript = useCallback(() => {
    accumulatedRef.current = "";
    setTranscript("");
    setInterimTranscript("");
    onTranscriptChangeRef.current?.("");
  }, []);

  const syncTranscript = useCallback((text: string) => {
    accumulatedRef.current = text;
    setTranscript(text);
  }, []);

  return {
    isRecording,
    isTranscribing,
    mode,
    transcript,
    interimTranscript,
    isSupported,
    startListening,
    stopListening,
    clearTranscript,
    syncTranscript,
  };
}
