// ─────────────────────────────────────────────────────────────────────────────
// hooks/useVisualPresence.ts — Opt-In Zero-PiP Visual Presence & Local Recorder
//
// Core Guarantees:
//  1. Strictly OPT-IN (cameraOptIn defaults to false; zero camera request if OFF).
//  2. ZERO live self-view / ZERO PiP while recording — video stream is attached
//     only to a detached offscreen HTMLVideoElement ref, never visible DOM.
//  3. Compressed MediaRecorder capture:
//       - Camera ON:  640x360 @ 15fps, 350 kbps video + 48 kbps audio (~3 MB/min)
//       - Camera OFF: optional 48 kbps audio-only (~0.3 MB/min), never requests video
//  4. Audio-lock safety: falls back to video-only stream if mic is locked by STT.
//  5. Hybrid on-device MediaPipe Face+Pose tracking (~3 fps) + compressed JPEG
//     keyframes (max 8 total) with automatic graceful degradation to keyframes-only.
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  NonverbalModule,
  VisualKeyframePayload,
  VisualTelemetrySummary,
} from "@/lib/nonverbal-brain";
import {
  VisualMetricsTracker,
  mergeVisualTelemetrySummaries,
} from "@/lib/visual-metrics";
import { saveLocalRecording } from "@/lib/local-recordings";

export type VisualEngineStatus =
  | "idle"
  | "loading"
  | "mediapipe"
  | "keyframes-only"
  | "audio-only"
  | "error";

export interface StoppedClipResult {
  blob: Blob | null;
  mimeType: string;
  mediaType: "video" | "audio";
  durationSeconds: number;
  telemetry: VisualTelemetrySummary | null;
  keyframes: VisualKeyframePayload[];
  clipIndex: number;
  clipLabel: string;
  savedRecordingId: string | null;
}

export interface UseVisualPresenceOptions {
  cameraOptIn: boolean;
  module: NonverbalModule;
  /** Optional audio-only local playback capture when camera is OFF (default true) */
  recordAudioWhenCameraOff?: boolean;
  /** Called immediately when monitoring starts to guarantee framing modal closes */
  onForceCloseFramingCheck?: () => void;
}

export interface UseVisualPresence {
  isMonitoring: boolean;
  engineStatus: VisualEngineStatus;
  cameraError: string | null;
  cameraSupported: boolean;
  clearCameraError: () => void;
  startMonitoring: (opts?: { clipIndex?: number; clipLabel?: string }) => Promise<void>;
  stopMonitoring: (opts?: {
    sessionId?: string | null;
    clipIndex?: number;
    clipLabel?: string;
    skipSave?: boolean;
  }) => Promise<StoppedClipResult | null>;
  getAccumulatedPayload: () => {
    telemetry: VisualTelemetrySummary | null;
    keyframes: VisualKeyframePayload[];
    hasVisualData: boolean;
  };
  resetAccumulated: () => void;
  cleanup: () => void;
}

function pickVideoMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

function pickAudioOnlyMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

function describeCameraError(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission denied. Audio coaching will continue without visual analysis.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera detected on this device. Audio coaching will continue normally.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Camera is currently busy in another app. Close other video apps to enable visual analysis.";
  }
  return "Could not access camera. Audio coaching will continue normally.";
}

function sampleKeyframesCap(
  frames: VisualKeyframePayload[],
  maxFrames = 8
): VisualKeyframePayload[] {
  if (frames.length <= maxFrames) return frames;
  const result: VisualKeyframePayload[] = [];
  const step = (frames.length - 1) / (maxFrames - 1);
  for (let i = 0; i < maxFrames; i++) {
    result.push(frames[Math.round(i * step)]);
  }
  return result;
}

export function useVisualPresence(
  options: UseVisualPresenceOptions
): UseVisualPresence {
  const {
    cameraOptIn,
    module,
    recordAudioWhenCameraOff = true,
    onForceCloseFramingCheck,
  } = options;

  const [isMonitoring, setIsMonitoring] = useState(false);
  const [engineStatus, setEngineStatus] = useState<VisualEngineStatus>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraSupported, setCameraSupported] = useState(false);

  const isMountedRef = useRef(true);
  const isMonitoringRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const offscreenVideoRef = useRef<HTMLVideoElement | null>(null);
  const trackerRef = useRef<VisualMetricsTracker | null>(null);
  const trackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const keyframeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const initialKeyframeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clipStartedAtRef = useRef<number>(0);
  const clipIndexRef = useRef<number>(0);
  const clipLabelRef = useRef<string>("Session Recording");
  const activeMediaTypeRef = useRef<"video" | "audio">("audio");
  const activeMimeTypeRef = useRef<string>("audio/webm");

  // Accumulated across multi-question / multi-turn clips
  const accumulatedSummariesRef = useRef<VisualTelemetrySummary[]>([]);
  const accumulatedKeyframesRef = useRef<VisualKeyframePayload[]>([]);

  const onForceCloseRef = useRef(onForceCloseFramingCheck);
  onForceCloseRef.current = onForceCloseFramingCheck;

  useEffect(() => {
    isMountedRef.current = true;
    const supported =
      typeof window !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";
    setCameraSupported(supported);

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const clearTimers = useCallback(() => {
    if (trackIntervalRef.current) {
      clearInterval(trackIntervalRef.current);
      trackIntervalRef.current = null;
    }
    if (keyframeIntervalRef.current) {
      clearInterval(keyframeIntervalRef.current);
      keyframeIntervalRef.current = null;
    }
    if (initialKeyframeTimerRef.current) {
      clearTimeout(initialKeyframeTimerRef.current);
      initialKeyframeTimerRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    if (offscreenVideoRef.current) {
      try {
        offscreenVideoRef.current.pause();
        offscreenVideoRef.current.srcObject = null;
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  }, []);

  const cleanup = useCallback(() => {
    clearTimers();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch {}
    }
    recorderRef.current = null;
    chunksRef.current = [];
    releaseStream();
    if (trackerRef.current) {
      trackerRef.current.dispose();
      trackerRef.current = null;
    }
    isMonitoringRef.current = false;
    if (isMountedRef.current) {
      setIsMonitoring(false);
      setEngineStatus("idle");
    }
  }, [clearTimers, releaseStream]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  const clearCameraError = useCallback(() => {
    setCameraError(null);
  }, []);

  const resetAccumulated = useCallback(() => {
    accumulatedSummariesRef.current = [];
    accumulatedKeyframesRef.current = [];
    trackerRef.current?.resetMetrics();
  }, []);

  const startMonitoring = useCallback(
    async (opts?: { clipIndex?: number; clipLabel?: string }) => {
      if (isMonitoringRef.current) return;
      if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        return;
      }

      // Immediately guarantee Quick Framing Check modal is closed (ZERO PiP during recording)
      onForceCloseRef.current?.();
      setCameraError(null);

      const clipIndex = opts?.clipIndex ?? 0;
      const clipLabel = opts?.clipLabel ?? "Session Recording";
      clipIndexRef.current = clipIndex;
      clipLabelRef.current = clipLabel;
      clipStartedAtRef.current = Date.now();
      chunksRef.current = [];

      // ── PATH A: Camera OFF (strictly opt-in; never touches camera!) ───────
      if (!cameraOptIn) {
        if (!recordAudioWhenCameraOff || typeof MediaRecorder === "undefined") {
          return;
        }
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          if (!isMountedRef.current) {
            audioStream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = audioStream;
          activeMediaTypeRef.current = "audio";
          const mimeType = pickAudioOnlyMimeType();
          const recorderOpts: MediaRecorderOptions = {
            audioBitsPerSecond: 48_000,
            ...(mimeType ? { mimeType } : {}),
          };
          const recorder = new MediaRecorder(audioStream, recorderOpts);
          activeMimeTypeRef.current = recorder.mimeType || mimeType || "audio/webm";
          recorder.ondataavailable = (e: BlobEvent) => {
            if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
          };
          recorder.start(1000);
          recorderRef.current = recorder;
          isMonitoringRef.current = true;
          if (isMountedRef.current) {
            setIsMonitoring(true);
            setEngineStatus("audio-only");
          }
        } catch {
          // Silently skip audio-only local recording if mic is exclusively locked by STT
          releaseStream();
        }
        return;
      }

      // ── PATH B: Camera ON (compressed 480p@15fps + MediaPipe + keyframes) ─
      if (isMountedRef.current) {
        setEngineStatus("loading");
      }

      const videoConstraints: MediaTrackConstraints = {
        facingMode: "user",
        width: { ideal: 640, max: 854 },
        height: { ideal: 360, max: 480 },
        frameRate: { ideal: 15, max: 20 },
      };

      let stream: MediaStream | null = null;
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          // Audio-lock safety fallback: capture video-only so STT mic never conflicts
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
        }
      } catch (err) {
        if (isMountedRef.current) {
          setCameraError(describeCameraError(err));
          setEngineStatus("error");
        }
        return;
      }

      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      activeMediaTypeRef.current = "video";

      // Attach stream strictly to a detached offscreen <video> element (ZERO visible PiP)
      let hiddenVideo = offscreenVideoRef.current;
      if (!hiddenVideo) {
        hiddenVideo = document.createElement("video");
        hiddenVideo.muted = true;
        hiddenVideo.playsInline = true;
        hiddenVideo.width = 640;
        hiddenVideo.height = 360;
        offscreenVideoRef.current = hiddenVideo;
      }
      hiddenVideo.srcObject = stream;
      try {
        await hiddenVideo.play();
      } catch {
        // play() may resolve slightly later once metadata loads
      }

      // Start compressed MediaRecorder (350 kbps video + 48 kbps audio ≈ ~3 MB/min)
      if (typeof MediaRecorder !== "undefined") {
        try {
          const mimeType = pickVideoMimeType();
          const recorderOpts: MediaRecorderOptions = {
            videoBitsPerSecond: 350_000,
            audioBitsPerSecond: 48_000,
            ...(mimeType ? { mimeType } : {}),
          };
          const recorder = new MediaRecorder(stream, recorderOpts);
          activeMimeTypeRef.current = recorder.mimeType || mimeType || "video/webm";
          recorder.ondataavailable = (e: BlobEvent) => {
            if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
          };
          recorder.start(1000);
          recorderRef.current = recorder;
        } catch (recErr) {
          console.warn("[presenz/visual] Video MediaRecorder init fallback:", recErr);
        }
      }

      isMonitoringRef.current = true;
      if (isMountedRef.current) {
        setIsMonitoring(true);
      }

      // Initialize MediaPipe tracker (with graceful keyframes-only degradation)
      if (!trackerRef.current) {
        trackerRef.current = new VisualMetricsTracker();
      } else {
        trackerRef.current.resetMetrics();
      }

      const tracker = trackerRef.current;
      const resolvedEngine = await tracker.init();

      if (!isMountedRef.current || !isMonitoringRef.current) {
        return;
      }

      setEngineStatus(resolvedEngine);

      // Start ~3 fps landmark loop
      clearTimers();
      trackIntervalRef.current = setInterval(() => {
        if (!isMonitoringRef.current || !offscreenVideoRef.current || !trackerRef.current) {
          return;
        }
        const elapsed = (Date.now() - clipStartedAtRef.current) / 1000;
        trackerRef.current.processVideoFrame(
          offscreenVideoRef.current,
          elapsed,
          clipIndexRef.current
        );
      }, 330);

      // Capture opening baseline keyframe at ~2s
      initialKeyframeTimerRef.current = setTimeout(() => {
        if (!isMonitoringRef.current || !offscreenVideoRef.current || !trackerRef.current) {
          return;
        }
        const elapsed = (Date.now() - clipStartedAtRef.current) / 1000;
        trackerRef.current.captureKeyframe(
          offscreenVideoRef.current,
          elapsed,
          clipIndexRef.current,
          clipLabelRef.current
        );
      }, 2000);

      // Capture periodic compressed keyframes every 7 seconds (tracker caps at 8 per clip)
      keyframeIntervalRef.current = setInterval(() => {
        if (!isMonitoringRef.current || !offscreenVideoRef.current || !trackerRef.current) {
          return;
        }
        const elapsed = (Date.now() - clipStartedAtRef.current) / 1000;
        trackerRef.current.captureKeyframe(
          offscreenVideoRef.current,
          elapsed,
          clipIndexRef.current,
          clipLabelRef.current
        );
      }, 7000);
    },
    [cameraOptIn, recordAudioWhenCameraOff, clearTimers, releaseStream]
  );

  const stopMonitoring = useCallback(
    async (opts?: {
      sessionId?: string | null;
      clipIndex?: number;
      clipLabel?: string;
      skipSave?: boolean;
    }): Promise<StoppedClipResult | null> => {
      if (!isMonitoringRef.current) return null;

      clearTimers();
      isMonitoringRef.current = false;

      const durationSeconds = Math.max(
        1,
        Math.round((Date.now() - clipStartedAtRef.current) / 1000)
      );
      const clipIndex = opts?.clipIndex ?? clipIndexRef.current;
      const clipLabel = opts?.clipLabel ?? clipLabelRef.current;
      const mediaType = activeMediaTypeRef.current;
      const mimeType = activeMimeTypeRef.current;

      // Capture one closing keyframe if video is active and we have few frames
      if (
        mediaType === "video" &&
        offscreenVideoRef.current &&
        trackerRef.current &&
        trackerRef.current.getKeyframes().length < 2
      ) {
        trackerRef.current.captureKeyframe(
          offscreenVideoRef.current,
          durationSeconds,
          clipIndex,
          clipLabel
        );
      }

      // Stop MediaRecorder and flush final chunks
      let recordedBlob: Blob | null = null;
      const recorder = recorderRef.current;
      recorderRef.current = null;

      if (recorder && recorder.state !== "inactive") {
        recordedBlob = await new Promise<Blob | null>((resolve) => {
          const timeout = setTimeout(() => {
            const blob =
              chunksRef.current.length > 0
                ? new Blob(chunksRef.current, { type: mimeType })
                : null;
            resolve(blob);
          }, 1500);

          recorder.onstop = () => {
            clearTimeout(timeout);
            const resolvedMime = recorder.mimeType || mimeType;
            const blob =
              chunksRef.current.length > 0
                ? new Blob(chunksRef.current, { type: resolvedMime })
                : null;
            resolve(blob);
          };

          try {
            recorder.stop();
          } catch {
            clearTimeout(timeout);
            resolve(null);
          }
        });
      } else if (chunksRef.current.length > 0) {
        recordedBlob = new Blob(chunksRef.current, { type: mimeType });
      }
      chunksRef.current = [];

      // Collect telemetry & keyframes before releasing stream
      let telemetry: VisualTelemetrySummary | null = null;
      let keyframes: VisualKeyframePayload[] = [];
      if (mediaType === "video" && trackerRef.current) {
        telemetry = trackerRef.current.getSummary(durationSeconds);
        keyframes = trackerRef.current.getKeyframes();
        accumulatedSummariesRef.current.push(telemetry);
        accumulatedKeyframesRef.current.push(...keyframes);
        trackerRef.current.resetMetrics();
      }

      releaseStream();

      if (isMountedRef.current) {
        setIsMonitoring(false);
        setEngineStatus("idle");
      }

      let savedRecordingId: string | null = null;
      if (
        !opts?.skipSave &&
        opts?.sessionId &&
        recordedBlob &&
        recordedBlob.size > 512
      ) {
        const saved = await saveLocalRecording({
          sessionId: opts.sessionId,
          module,
          clipIndex,
          clipLabel,
          mediaType,
          mimeType: recordedBlob.type || mimeType,
          durationSeconds,
          blob: recordedBlob,
        });
        savedRecordingId = saved?.id ?? null;
      }

      return {
        blob: recordedBlob,
        mimeType: recordedBlob?.type || mimeType,
        mediaType,
        durationSeconds,
        telemetry,
        keyframes,
        clipIndex,
        clipLabel,
        savedRecordingId,
      };
    },
    [clearTimers, module, releaseStream]
  );

  const getAccumulatedPayload = useCallback(() => {
    const merged = mergeVisualTelemetrySummaries(accumulatedSummariesRef.current);
    const keyframes = sampleKeyframesCap(accumulatedKeyframesRef.current, 8);
    return {
      telemetry: merged,
      keyframes,
      hasVisualData: Boolean(merged || keyframes.length > 0),
    };
  }, []);

  return {
    isMonitoring,
    engineStatus,
    cameraError,
    cameraSupported,
    clearCameraError,
    startMonitoring,
    stopMonitoring,
    getAccumulatedPayload,
    resetAccumulated,
    cleanup,
  };
}
