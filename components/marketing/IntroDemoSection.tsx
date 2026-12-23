"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mic,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Target,
  Video,
  Volume2,
} from "lucide-react";

type DemoPhase =
  | "idle"
  | "requesting"
  | "ready"
  | "countdown"
  | "recording"
  | "analyzing"
  | "result";

type CaptureMode = "video_audio" | "audio_only";

interface KeyframeCapture {
  timestampSeconds: number;
  base64: string;
  mimeType: string;
}

interface IntroDemoResult {
  mode: CaptureMode;
  framesAnalyzed: number;
  remainingToday: number | null;
  durationSeconds: number;
  transcript: string;
  wordCount: number;
  wpm: number;
  pacingVerdict: "too_slow" | "ideal" | "too_fast";
  fillerCount: number;
  fillerBreakdown: Record<string, number>;
  overallScore: number;
  readinessBand:
    | "Room Ready"
    | "Strong Foundation"
    | "Developing Presence"
    | "Needs Polish";
  scores: {
    vocalClarity: number;
    messageImpact: number;
    presenceAndEyeContact: number | null;
    framingAndPosture: number | null;
  };
  headline: string;
  executiveSummary: string;
  strengths: string[];
  improvements: string[];
  rewrittenHook: string;
  isSample?: boolean;
}

interface DemoErrorState {
  message: string;
  rateLimited?: boolean;
  suggestAudioOnly?: boolean;
  suggestSample?: boolean;
}

const PROMPT_TEXT =
  "Introduce yourself in 30 seconds — your name, what you do, and one strength that sets you apart";

const MAX_RECORDING_SECONDS = 30;
const MIN_RECORDING_SECONDS = 3;
const KEYFRAME_MILESTONES_SEC = [2, 7, 13, 19, 25];
const MAX_KEYFRAMES = 5;

const ANALYZING_STEPS = [
  "Transcribing your spoken delivery...",
  "Measuring pacing, vocal clarity & filler words...",
  "Evaluating presence, framing & first impression...",
];

const SAMPLE_RESULT: IntroDemoResult = {
  mode: "video_audio",
  framesAnalyzed: 5,
  remainingToday: 3,
  durationSeconds: 24,
  transcript:
    "Hi, I'm Jordan Rivera, a senior product operations lead focused on scaling customer onboarding across B2B SaaS teams. Over the past four years I've cut enterprise ramp time by thirty-eight percent by uniting engineering, sales, and customer success around one clear playbook. What sets me apart is staying calm in messy, high-stakes launches and turning ambiguity into execution everyone trusts.",
  wordCount: 62,
  wpm: 155,
  pacingVerdict: "ideal",
  fillerCount: 0,
  fillerBreakdown: {},
  overallScore: 86,
  readinessBand: "Room Ready",
  scores: {
    vocalClarity: 89,
    messageImpact: 85,
    presenceAndEyeContact: 84,
    framingAndPosture: 86,
  },
  headline: "Sharp authority, zero filler, and crisp executive framing.",
  executiveSummary:
    "You open cleanly with your name, role, and a concrete 38% impact metric that immediately earns credibility in the room. Adding a brief half-second pause right before your closing differentiator will make your final line land with even stronger conviction.",
  strengths: [
    'Anchored credibility fast by quantifying "cut enterprise ramp time by thirty-eight percent" within the first 15 seconds.',
    "Ideal conversational tempo at 155 WPM with zero filler words and clear vocal articulation.",
    "Centered head-and-shoulders framing with steady lens-level eye contact across all 5 sampled frames.",
  ],
  improvements: [
    "Pause for half a beat before stating what sets you apart so the differentiator stands out instead of blending into the metric.",
    "Soften your shoulders slightly on the opening sentence to project warmth alongside executive rigor.",
  ],
  rewrittenHook:
    "I'm Jordan Rivera — I turn high-stakes SaaS launches into repeatable playbooks, cutting enterprise onboarding time by 38%.",
  isSample: true,
};

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.min(MAX_RECORDING_SECONDS, Math.floor(totalSeconds)));
  const secs = String(clamped).padStart(2, "0");
  return `00:${secs}`;
}

function pickSupportedAudioMime(): string | undefined {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return undefined;
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function pickSupportedVideoMime(): string | undefined {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return undefined;
  }
  const candidates = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4",
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

function getScoreTone(score: number): {
  text: string;
  bar: string;
  badge: string;
} {
  if (score >= 85) {
    return {
      text: "text-cleared",
      bar: "bg-cleared",
      badge: "bg-cleared/15 text-cleared border-cleared/30",
    };
  }
  if (score >= 70) {
    return {
      text: "text-signal",
      bar: "bg-signal",
      badge: "bg-signal/15 text-signal border-signal/35",
    };
  }
  if (score >= 55) {
    return {
      text: "text-alert",
      bar: "bg-alert",
      badge: "bg-alert/15 text-alert border-alert/30",
    };
  }
  return {
    text: "text-flag",
    bar: "bg-flag",
    badge: "bg-flag/15 text-flag border-flag/30",
  };
}

export function IntroDemoSection() {
  const [phase, setPhase] = useState<DemoPhase>("idle");
  const [captureMode, setCaptureMode] = useState<CaptureMode>("video_audio");
  const [showSelfView, setShowSelfView] = useState<boolean>(true);
  const [countdownValue, setCountdownValue] = useState<number>(3);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [analyzingStepIdx, setAnalyzingStepIdx] = useState<number>(0);
  const [result, setResult] = useState<IntroDemoResult | null>(null);
  const [errorState, setErrorState] = useState<DemoErrorState | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState<boolean>(false);
  const [replayUrl, setReplayUrl] = useState<string | null>(null);
  const [replayKind, setReplayKind] = useState<"video" | "audio" | null>(null);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [honeypot, setHoneypot] = useState<string>("");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const localRecorderRef = useRef<MediaRecorder | null>(null);
  const audioRecorderRef = useRef<MediaRecorder | null>(null);
  const localChunksRef = useRef<Blob[]>([]);
  const audioChunksRef = useRef<Blob[]>([]);
  const keyframesRef = useRef<KeyframeCapture[]>([]);
  const capturedMilestonesRef = useRef<Set<number>>(new Set());
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const analyzingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const isStoppingRef = useRef<boolean>(false);
  const replayUrlRef = useRef<string | null>(null);

  const revokeReplayUrl = useCallback(() => {
    if (replayUrlRef.current) {
      URL.revokeObjectURL(replayUrlRef.current);
      replayUrlRef.current = null;
    }
    setReplayUrl(null);
    setReplayKind(null);
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const clearTimers = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (analyzingIntervalRef.current) {
      clearInterval(analyzingIntervalRef.current);
      analyzingIntervalRef.current = null;
    }
  }, []);

  const stopAllMediaTracks = useCallback(() => {
    stopAudioMeter();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [stopAudioMeter]);

  // Attach live MediaStream to <video> whenever video preview is mounted
  useEffect(() => {
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (
      videoEl &&
      stream &&
      captureMode === "video_audio" &&
      (phase === "ready" || phase === "countdown" || phase === "recording")
    ) {
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      videoEl.play().catch(() => {});
    }
  }, [phase, captureMode]);

  // Cycle analyzing step copy while awaiting Gemini response
  useEffect(() => {
    if (phase !== "analyzing") {
      if (analyzingIntervalRef.current) {
        clearInterval(analyzingIntervalRef.current);
        analyzingIntervalRef.current = null;
      }
      return;
    }
    setAnalyzingStepIdx(0);
    analyzingIntervalRef.current = setInterval(() => {
      setAnalyzingStepIdx((prev) => (prev + 1) % ANALYZING_STEPS.length);
    }, 2200);
    return () => {
      if (analyzingIntervalRef.current) {
        clearInterval(analyzingIntervalRef.current);
        analyzingIntervalRef.current = null;
      }
    };
  }, [phase]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimers();
      stopAllMediaTracks();
      if (replayUrlRef.current) {
        URL.revokeObjectURL(replayUrlRef.current);
        replayUrlRef.current = null;
      }
    };
  }, [clearTimers, stopAllMediaTracks]);

  const startAudioMeter = useCallback(
    (stream: MediaStream) => {
      stopAudioMeter();
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);
        audioContextRef.current = ctx;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!audioContextRef.current) return;
          analyser.getByteTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const normalized = (dataArray[i] - 128) / 128;
            sumSq += normalized * normalized;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          const scaled = Math.min(100, Math.round(rms * 340));
          setMicLevel(scaled);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Non-fatal: meter simply remains idle if AudioContext is blocked
      }
    },
    [stopAudioMeter]
  );

  const captureKeyframe = useCallback((timestampSec: number) => {
    if (keyframesRef.current.length >= MAX_KEYFRAMES) return;
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) return;

    let canvas = canvasRef.current;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvasRef.current = canvas;
    }

    const targetWidth = 480;
    const aspect =
      videoEl.videoHeight > 0 && videoEl.videoWidth > 0
        ? videoEl.videoHeight / videoEl.videoWidth
        : 9 / 16;
    const targetHeight = Math.max(180, Math.round(targetWidth * aspect));

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(videoEl, 0, 0, targetWidth, targetHeight);
    try {
      const dataUrl = canvas.toDataURL("image/jpeg", 0.62);
      const commaIdx = dataUrl.indexOf(",");
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      if (base64.length > 500) {
        keyframesRef.current.push({
          timestampSeconds: Math.round(timestampSec * 10) / 10,
          base64,
          mimeType: "image/jpeg",
        });
      }
    } catch {
      // ignore canvas capture failure
    }
  }, []);

  const handleEnableDevices = useCallback(
    async (mode: CaptureMode) => {
      setErrorState(null);
      setResult(null);
      setTranscriptOpen(false);
      revokeReplayUrl();
      stopAllMediaTracks();
      clearTimers();

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setErrorState({
          message:
            "Your browser doesn't support live microphone/camera capture here. Try a modern Chrome, Safari, Edge, or Firefox browser — or preview a sample rating below.",
          suggestSample: true,
        });
        setPhase("idle");
        return;
      }

      if (typeof MediaRecorder === "undefined") {
        setErrorState({
          message:
            "Live audio recording isn't supported in this browser. Preview a sample rating below to see how Presenz scores your intro.",
          suggestSample: true,
        });
        setPhase("idle");
        return;
      }

      setCaptureMode(mode);
      setPhase("requesting");

      try {
        const constraints: MediaStreamConstraints =
          mode === "video_audio"
            ? {
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
                video: {
                  facingMode: "user",
                  width: { ideal: 640 },
                  height: { ideal: 360 },
                },
              }
            : {
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
                video: false,
              };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        startAudioMeter(stream);
        setElapsedSeconds(0);
        setPhase("ready");
      } catch (err: unknown) {
        stopAllMediaTracks();
        const errName = err instanceof Error ? err.name : "";

        if (
          errName === "NotAllowedError" ||
          errName === "PermissionDeniedError"
        ) {
          setErrorState({
            message:
              mode === "video_audio"
                ? "Camera or microphone permission was denied. Allow access in your browser address bar, switch to Audio-Only Mode, or preview a sample rating."
                : "Microphone permission was denied. Allow mic access in your browser settings or preview a sample rating below.",
            suggestAudioOnly: mode === "video_audio",
            suggestSample: true,
          });
        } else if (
          errName === "NotFoundError" ||
          errName === "DevicesNotFoundError" ||
          errName === "OverconstrainedError"
        ) {
          setErrorState({
            message:
              mode === "video_audio"
                ? "No camera was detected on this device. You can still test your delivery with Audio-Only Mode or view a sample rating."
                : "No microphone was detected on this device. Connect a mic or preview a sample rating below.",
            suggestAudioOnly: mode === "video_audio",
            suggestSample: true,
          });
        } else {
          setErrorState({
            message:
              "We couldn't start your camera or microphone (it may be in use by another app). Try Audio-Only Mode or preview a sample rating.",
            suggestAudioOnly: mode === "video_audio",
            suggestSample: true,
          });
        }
        setPhase("idle");
      }
    },
    [clearTimers, revokeReplayUrl, startAudioMeter, stopAllMediaTracks]
  );

  const handleCancelSetup = useCallback(() => {
    clearTimers();
    stopAllMediaTracks();
    setElapsedSeconds(0);
    setPhase("idle");
  }, [clearTimers, stopAllMediaTracks]);

  const submitRecording = useCallback(
    async (
      audioBlob: Blob,
      localBlob: Blob | null,
      durationSec: number,
      mode: CaptureMode,
      keyframes: KeyframeCapture[]
    ) => {
      setPhase("analyzing");
      setErrorState(null);

      // Prepare browser-local replay URL immediately (never uploaded)
      if (localBlob && localBlob.size > 0) {
        const url = URL.createObjectURL(localBlob);
        replayUrlRef.current = url;
        setReplayUrl(url);
        setReplayKind(mode === "video_audio" ? "video" : "audio");
      }

      try {
        const audioBase64 = await blobToBase64(audioBlob);
        const audioMimeType = audioBlob.type || "audio/webm";

        const res = await fetch("/api/demo/intro-rate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            durationSeconds: Math.max(
              MIN_RECORDING_SECONDS,
              Math.min(MAX_RECORDING_SECONDS + 2, durationSec)
            ),
            audioBase64,
            audioMimeType,
            keyframes: mode === "video_audio" ? keyframes : [],
            website: honeypot,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as Record<
          string,
          unknown
        >;

        if (res.status === 429) {
          setRemainingToday(0);
          revokeReplayUrl();
          setErrorState({
            message:
              typeof data.error === "string"
                ? data.error
                : "You've used your 3 free demo checks for today. Create a free beta account for unlimited sessions!",
            rateLimited: true,
            suggestSample: true,
          });
          setPhase("idle");
          return;
        }

        if (res.status === 422) {
          revokeReplayUrl();
          setErrorState({
            message:
              typeof data.error === "string"
                ? data.error
                : "We couldn't hear a clear spoken introduction. Check your microphone and speak clearly for 10–30 seconds.",
            suggestSample: true,
          });
          setPhase("idle");
          return;
        }

        if (!res.ok) {
          revokeReplayUrl();
          setErrorState({
            message:
              typeof data.error === "string"
                ? data.error
                : "We couldn't complete your rating right now. Please try again.",
            suggestSample: true,
          });
          setPhase("idle");
          return;
        }

        const typedResult = data as unknown as IntroDemoResult;
        if (typeof typedResult.remainingToday === "number") {
          setRemainingToday(typedResult.remainingToday);
        }
        setResult({ ...typedResult, isSample: false });
        setTranscriptOpen(false);
        setPhase("result");
      } catch {
        revokeReplayUrl();
        setErrorState({
          message:
            "Network error while sending your intro for rating. Check your connection and try again.",
          suggestSample: true,
        });
        setPhase("idle");
      }
    },
    [honeypot, revokeReplayUrl]
  );

  const stopRecordingAndRate = useCallback(() => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    clearTimers();

    const actualDuration = Math.max(
      MIN_RECORDING_SECONDS,
      Math.round(((Date.now() - recordStartMsRef.current) / 1000) * 10) / 10
    );

    // Guarantee at least 2 keyframes on shorter video clips before stopping stream
    if (
      captureMode === "video_audio" &&
      keyframesRef.current.length < 2
    ) {
      captureKeyframe(actualDuration);
    }

    const capturedFrames = [...keyframesRef.current];
    const audioRec = audioRecorderRef.current;
    const localRec = localRecorderRef.current;

    const waitForStop = (rec: MediaRecorder | null): Promise<void> =>
      new Promise((resolve) => {
        if (!rec || rec.state === "inactive") {
          resolve();
          return;
        }
        const safety = setTimeout(resolve, 1500);
        rec.onstop = () => {
          clearTimeout(safety);
          resolve();
        };
        try {
          rec.stop();
        } catch {
          clearTimeout(safety);
          resolve();
        }
      });

    Promise.all([waitForStop(audioRec), waitForStop(localRec)]).then(() => {
      const audioType =
        audioRec?.mimeType || audioChunksRef.current[0]?.type || "audio/webm";
      const audioBlob = new Blob(audioChunksRef.current, { type: audioType });

      let localBlob: Blob | null = null;
      if (captureMode === "video_audio" && localChunksRef.current.length > 0) {
        const localType =
          localRec?.mimeType || localChunksRef.current[0]?.type || "video/webm";
        localBlob = new Blob(localChunksRef.current, { type: localType });
      } else {
        localBlob = audioBlob;
      }

      // Immediately release camera + mic hardware tracks
      stopAllMediaTracks();
      audioRecorderRef.current = null;
      localRecorderRef.current = null;
      isStoppingRef.current = false;

      if (audioBlob.size <= 500) {
        setErrorState({
          message:
            "We didn't capture enough audio. Make sure your microphone isn't muted and speak for at least 3 seconds.",
          suggestSample: true,
        });
        setPhase("idle");
        return;
      }

      void submitRecording(
        audioBlob,
        localBlob,
        actualDuration,
        captureMode,
        capturedFrames
      );
    });
  }, [
    captureKeyframe,
    captureMode,
    clearTimers,
    stopAllMediaTracks,
    submitRecording,
  ]);

  const beginActualRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) {
      setErrorState({
        message: "Media stream ended unexpectedly. Please enable your mic/camera again.",
      });
      setPhase("idle");
      return;
    }

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      stopAllMediaTracks();
      setErrorState({
        message: "No active microphone track found. Please reconnect your mic and try again.",
        suggestSample: true,
      });
      setPhase("idle");
      return;
    }

    localChunksRef.current = [];
    audioChunksRef.current = [];
    keyframesRef.current = [];
    capturedMilestonesRef.current = new Set();
    isStoppingRef.current = false;

    try {
      // 1. Lightweight audio-only recorder (~48 kbps) for API evaluation
      const audioOnlyStream = new MediaStream(audioTracks);
      const audioMime = pickSupportedAudioMime();
      const audioOptions: MediaRecorderOptions = {
        audioBitsPerSecond: 48000,
        ...(audioMime ? { mimeType: audioMime } : {}),
      };
      const audioRec = new MediaRecorder(audioOnlyStream, audioOptions);
      audioRec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };
      audioRecorderRef.current = audioRec;

      // 2. Local video+audio replay recorder (video stays strictly in browser)
      if (captureMode === "video_audio") {
        const videoMime = pickSupportedVideoMime();
        const videoOptions: MediaRecorderOptions = {
          videoBitsPerSecond: 600000,
          audioBitsPerSecond: 48000,
          ...(videoMime ? { mimeType: videoMime } : {}),
        };
        const localRec = new MediaRecorder(stream, videoOptions);
        localRec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            localChunksRef.current.push(ev.data);
          }
        };
        localRecorderRef.current = localRec;
        localRec.start(500);
      } else {
        localRecorderRef.current = null;
      }

      audioRec.start(500);
    } catch {
      stopAllMediaTracks();
      setErrorState({
        message:
          "Your browser couldn't start recording with this device configuration. Try Audio-Only Mode or view the sample rating.",
        suggestAudioOnly: captureMode === "video_audio",
        suggestSample: true,
      });
      setPhase("idle");
      return;
    }

    recordStartMsRef.current = Date.now();
    setElapsedSeconds(0);
    setPhase("recording");

    timerIntervalRef.current = setInterval(() => {
      const elapsed = (Date.now() - recordStartMsRef.current) / 1000;
      setElapsedSeconds(Math.min(MAX_RECORDING_SECONDS, elapsed));

      // Capture compressed JPEG keyframes at target milestones (~2s, 7s, 13s, 19s, 25s)
      if (captureMode === "video_audio") {
        for (const milestone of KEYFRAME_MILESTONES_SEC) {
          if (
            elapsed >= milestone &&
            !capturedMilestonesRef.current.has(milestone)
          ) {
            capturedMilestonesRef.current.add(milestone);
            captureKeyframe(elapsed);
          }
        }
      }

      if (elapsed >= MAX_RECORDING_SECONDS) {
        stopRecordingAndRate();
      }
    }, 200);
  }, [
    captureKeyframe,
    captureMode,
    stopAllMediaTracks,
    stopRecordingAndRate,
  ]);

  const handleStartCountdown = useCallback(() => {
    clearTimers();
    setCountdownValue(3);
    setPhase("countdown");

    let next = 3;
    countdownIntervalRef.current = setInterval(() => {
      next -= 1;
      if (next <= 0) {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        beginActualRecording();
      } else {
        setCountdownValue(next);
      }
    }, 850);
  }, [beginActualRecording, clearTimers]);

  const handlePreviewSample = useCallback(() => {
    clearTimers();
    stopAllMediaTracks();
    revokeReplayUrl();
    setErrorState(null);
    setResult(SAMPLE_RESULT);
    setTranscriptOpen(false);
    setPhase("result");
  }, [clearTimers, revokeReplayUrl, stopAllMediaTracks]);

  const handleRecordAnother = useCallback(() => {
    clearTimers();
    stopAllMediaTracks();
    revokeReplayUrl();
    setResult(null);
    setErrorState(null);
    setElapsedSeconds(0);
    setTranscriptOpen(false);
    setPhase("idle");
  }, [clearTimers, revokeReplayUrl, stopAllMediaTracks]);

  const progressPct = Math.min(
    100,
    Math.round((elapsedSeconds / MAX_RECORDING_SECONDS) * 100)
  );
  const canStopNow = elapsedSeconds >= MIN_RECORDING_SECONDS;

  const overallTone = result ? getScoreTone(result.overallScore) : null;

  return (
    <section
      id="try-demo"
      className="relative py-24 border-t border-edge/10 scroll-mt-24"
    >
      {/* Subtle studio ambient glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(26,110,255,0.14)_0%,transparent_65%)] pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 bg-chamber/90 border border-signal/30 rounded-full px-4 py-1.5 mb-5">
            <span className="w-2 h-2 rounded-full bg-signal animate-pulse" />
            <span className="text-xs font-semibold text-signal uppercase tracking-widest">
              Live 30-Second Intro Check
            </span>
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-clean tracking-tight mb-4">
            See how you land in 30 seconds
          </h2>
          <p className="text-edge text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            Record a quick self-introduction right here — no account needed.
            Presenz rates your vocal clarity, presence, framing, and message
            impact in seconds.
          </p>
        </div>

        {/* Hidden honeypot input */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="demo-website-field">Website</label>
          <input
            id="demo-website-field"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        {/* Studio Card Shell */}
        <div className="bg-chamber/85 border border-edge/15 rounded-3xl p-5 sm:p-8 lg:p-10 shadow-2xl shadow-obsidian/60 backdrop-blur-sm">
          {/* ─── IDLE / REQUESTING ────────────────────────────────────────── */}
          {(phase === "idle" || phase === "requesting") && (
            <div>
              {/* Prompt Card */}
              <div className="bg-obsidian/80 border border-signal/30 rounded-2xl p-5 sm:p-7 mb-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <span className="text-xs font-semibold text-signal uppercase tracking-widest">
                    Your 30-Second Prompt
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cleared bg-cleared/10 border border-cleared/25 rounded-full px-3 py-1">
                    <ShieldCheck size={14} aria-hidden="true" />
                    Video stays in your browser — never uploaded or stored
                  </span>
                </div>
                <p className="text-xl sm:text-2xl font-bold text-clean leading-snug">
                  &ldquo;{PROMPT_TEXT}&rdquo;
                </p>
              </div>

              {/* Inline Error Alert */}
              {errorState && (
                <div
                  role="alert"
                  className="mb-6 rounded-2xl border border-alert/35 bg-alert/10 p-4 sm:p-5 text-sm text-clean"
                >
                  <div className="flex items-start gap-3">
                    <AlertCircle
                      size={18}
                      className="text-alert shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium leading-relaxed">
                        {errorState.message}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        {errorState.rateLimited && (
                          <Link
                            href="/sign-up"
                            className="inline-flex items-center gap-1.5 bg-signal hover:bg-depth text-white font-semibold text-xs px-4 py-2 rounded-full transition-colors"
                          >
                            Create Free Beta Account
                            <ArrowRight size={14} aria-hidden="true" />
                          </Link>
                        )}
                        {errorState.suggestAudioOnly && !errorState.rateLimited && (
                          <button
                            type="button"
                            onClick={() => void handleEnableDevices("audio_only")}
                            className="inline-flex items-center gap-1.5 bg-obsidian hover:bg-obsidian/80 border border-edge/25 text-clean font-semibold text-xs px-4 py-2 rounded-full transition-colors"
                          >
                            <Mic size={14} className="text-signal" aria-hidden="true" />
                            Switch to Audio-Only Mode
                          </button>
                        )}
                        {errorState.suggestSample && (
                          <button
                            type="button"
                            onClick={handlePreviewSample}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-signal hover:text-clean transition-colors"
                          >
                            <Sparkles size={14} aria-hidden="true" />
                            Preview Sample Rating
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Primary Action Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4">
                <button
                  type="button"
                  disabled={phase === "requesting"}
                  onClick={() => void handleEnableDevices("video_audio")}
                  className="inline-flex items-center justify-center gap-2.5 bg-signal hover:bg-depth disabled:opacity-60 text-white font-semibold text-base px-7 py-4 rounded-full transition-all duration-200 hover:shadow-lg hover:shadow-signal/25"
                >
                  <Video size={18} aria-hidden="true" />
                  {phase === "requesting" && captureMode === "video_audio"
                    ? "Requesting Camera & Mic..."
                    : "Enable Camera & Mic"}
                </button>

                <button
                  type="button"
                  disabled={phase === "requesting"}
                  onClick={() => void handleEnableDevices("audio_only")}
                  className="inline-flex items-center justify-center gap-2.5 bg-obsidian/80 hover:bg-obsidian border border-edge/20 hover:border-signal/50 disabled:opacity-60 text-clean font-semibold text-base px-7 py-4 rounded-full transition-all duration-200"
                >
                  <Mic size={18} className="text-signal" aria-hidden="true" />
                  {phase === "requesting" && captureMode === "audio_only"
                    ? "Requesting Microphone..."
                    : "Audio-Only Mode"}
                </button>
              </div>

              {/* Sample Preview Link */}
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={handlePreviewSample}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-edge hover:text-clean underline underline-offset-4 decoration-edge/30 hover:decoration-signal transition-colors"
                >
                  <Sparkles size={15} className="text-signal" aria-hidden="true" />
                  No mic or camera handy? Preview Sample Rating
                </button>
              </div>

              {/* Quick Trust & Capability Strip */}
              <div className="mt-8 pt-6 border-t border-edge/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-obsidian border border-edge/15 flex items-center justify-center shrink-0">
                    <Clock size={16} className="text-signal" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-clean">
                      15–30 Second Clip
                    </p>
                    <p className="text-xs text-edge/70">
                      Instant rating, zero sign-up
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-obsidian border border-edge/15 flex items-center justify-center shrink-0">
                    <Target size={16} className="text-signal" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-clean">
                      4-Dimension Score
                    </p>
                    <p className="text-xs text-edge/70">
                      Voice, message, presence &amp; framing
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-obsidian border border-edge/15 flex items-center justify-center shrink-0">
                    <Lock size={16} className="text-cleared" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-clean">
                      Ephemeral &amp; Private
                    </p>
                    <p className="text-xs text-edge/70">
                      {remainingToday !== null
                        ? `${remainingToday} free demo${remainingToday === 1 ? "" : "s"} left today`
                        : "3 free checks/day · Nothing stored"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ─── READY / COUNTDOWN / RECORDING ────────────────────────────── */}
          {(phase === "ready" ||
            phase === "countdown" ||
            phase === "recording") && (
            <div className="space-y-5">
              {/* Top Prompt Banner — Positioned near camera lens for natural eye contact */}
              <div className="bg-obsidian/90 border border-signal/35 rounded-2xl px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start sm:items-center gap-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-signal bg-signal/15 border border-signal/30 rounded-md px-2 py-0.5 shrink-0 mt-0.5 sm:mt-0">
                    Prompt
                  </span>
                  <p className="text-sm sm:text-base font-medium text-clean leading-snug">
                    {PROMPT_TEXT}
                  </p>
                </div>
                {phase === "recording" && (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-flag bg-flag/15 border border-flag/30 rounded-full px-2.5 py-1">
                      <span className="w-2 h-2 rounded-full bg-flag animate-pulse" />
                      REC
                    </span>
                    <span className="font-mono text-sm font-semibold text-clean tabular-nums">
                      {formatClock(elapsedSeconds)} / 00:{MAX_RECORDING_SECONDS}
                    </span>
                  </div>
                )}
              </div>

              {/* Video or Audio Studio Viewport */}
              {captureMode === "video_audio" ? (
                <div className="relative aspect-video w-full max-w-3xl mx-auto rounded-2xl overflow-hidden bg-obsidian border border-edge/20">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-200 ${
                      phase === "recording" && !showSelfView
                        ? "opacity-0 pointer-events-none"
                        : "opacity-100"
                    }`}
                  />

                  {/* Subtle Framing Guide / Crosshair (when visible) */}
                  {(phase !== "recording" || showSelfView) && (
                    <div className="pointer-events-none absolute inset-0">
                      {/* Corner brackets */}
                      <div className="absolute top-4 left-4 w-7 h-7 border-t-2 border-l-2 border-signal/60 rounded-tl-md" />
                      <div className="absolute top-4 right-4 w-7 h-7 border-t-2 border-r-2 border-signal/60 rounded-tr-md" />
                      <div className="absolute bottom-4 left-4 w-7 h-7 border-b-2 border-l-2 border-signal/60 rounded-bl-md" />
                      <div className="absolute bottom-4 right-4 w-7 h-7 border-b-2 border-r-2 border-signal/60 rounded-br-md" />
                      {/* Eye-line horizontal guide */}
                      <div className="absolute top-1/3 left-1/4 right-1/4 h-px border-t border-dashed border-clean/25" />
                      {/* Center crosshair */}
                      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5">
                        <div className="absolute inset-x-0 top-1/2 h-px bg-signal/60" />
                        <div className="absolute inset-y-0 left-1/2 w-px bg-signal/60" />
                      </div>
                    </div>
                  )}

                  {/* Self-view hidden overlay during recording */}
                  {phase === "recording" && !showSelfView && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-obsidian/95 text-center p-6">
                      <div className="w-14 h-14 rounded-full bg-signal/15 border border-signal/35 flex items-center justify-center mb-4">
                        <Camera size={24} className="text-signal" aria-hidden="true" />
                      </div>
                      <p className="text-clean font-semibold text-base mb-1">
                        Camera active · Self-view hidden
                      </p>
                      <p className="text-edge/70 text-xs max-w-xs">
                        Look directly at your camera lens and speak naturally.
                      </p>
                    </div>
                  )}

                  {/* 3-2-1 Countdown Overlay */}
                  {phase === "countdown" && (
                    <div className="absolute inset-0 bg-obsidian/70 backdrop-blur-xs flex flex-col items-center justify-center">
                      <span className="text-7xl sm:text-8xl font-black text-signal tabular-nums">
                        {countdownValue}
                      </span>
                      <p className="mt-3 text-sm font-medium text-clean">
                        Look at the camera lens...
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                /* Audio-Only Studio Panel */
                <div className="relative w-full max-w-2xl mx-auto rounded-2xl bg-obsidian border border-edge/20 p-8 sm:p-10 text-center">
                  {phase === "countdown" ? (
                    <div>
                      <span className="text-7xl font-black text-signal tabular-nums">
                        {countdownValue}
                      </span>
                      <p className="mt-3 text-sm font-medium text-clean">
                        Take a breath — starting in {countdownValue}...
                      </p>
                    </div>
                  ) : (
                    <div>
                      <div className="w-16 h-16 mx-auto rounded-full bg-signal/15 border border-signal/35 flex items-center justify-center mb-4">
                        <Mic size={28} className="text-signal" aria-hidden="true" />
                      </div>
                      <p className="text-clean font-bold text-lg mb-1">
                        {phase === "recording"
                          ? "Listening to your introduction..."
                          : "Audio-Only Studio Ready"}
                      </p>
                      <p className="text-edge/75 text-xs sm:text-sm">
                        {phase === "recording"
                          ? "Speak clearly and naturally — aim for 15 to 30 seconds."
                          : "Speak a few words to verify your microphone level below."}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Recording Progress Bar */}
              {phase === "recording" && (
                <div className="max-w-3xl mx-auto">
                  <div className="h-2 w-full rounded-full bg-obsidian overflow-hidden border border-edge/10">
                    <div
                      className="h-full bg-gradient-to-r from-signal to-cleared transition-all duration-200"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Live Mic Level Meter & Self-View Toggle */}
              <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-obsidian/60 border border-edge/10 rounded-2xl px-4 py-3">
                <div className="flex items-center gap-3 flex-1">
                  <Volume2
                    size={16}
                    className={micLevel > 8 ? "text-cleared" : "text-edge/60"}
                    aria-hidden="true"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[11px] text-edge/75 mb-1">
                      <span>Microphone level</span>
                      <span>
                        {micLevel > 12 ? "Signal detected" : "Speak to test mic"}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-chamber overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-75 ${
                          micLevel > 75
                            ? "bg-alert"
                            : micLevel > 10
                            ? "bg-cleared"
                            : "bg-signal/50"
                        }`}
                        style={{ width: `${Math.max(4, micLevel)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {captureMode === "video_audio" && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showSelfView}
                    onClick={() => setShowSelfView((prev) => !prev)}
                    className="inline-flex items-center justify-center sm:justify-start gap-2 text-xs font-medium text-edge hover:text-clean bg-chamber/80 border border-edge/15 rounded-full px-3.5 py-2 transition-colors shrink-0"
                  >
                    {showSelfView ? (
                      <Eye size={14} className="text-signal" aria-hidden="true" />
                    ) : (
                      <EyeOff size={14} className="text-edge/60" aria-hidden="true" />
                    )}
                    <span>
                      Show self-view while recording:{" "}
                      <strong className="text-clean">
                        {showSelfView ? "ON" : "OFF"}
                      </strong>
                    </span>
                  </button>
                )}
              </div>

              {/* Studio Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                {phase === "ready" && (
                  <>
                    <button
                      type="button"
                      onClick={handleStartCountdown}
                      className="inline-flex items-center justify-center gap-2 bg-signal hover:bg-depth text-white font-semibold text-base px-8 py-4 rounded-full transition-all duration-200 hover:shadow-lg hover:shadow-signal/25 w-full sm:w-auto"
                    >
                      <Video size={18} aria-hidden="true" />
                      Start 30s Introduction
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelSetup}
                      className="inline-flex items-center justify-center gap-2 bg-obsidian/80 hover:bg-obsidian border border-edge/20 text-edge hover:text-clean font-medium text-sm px-6 py-3.5 rounded-full transition-colors w-full sm:w-auto"
                    >
                      Cancel
                    </button>
                  </>
                )}

                {phase === "countdown" && (
                  <button
                    type="button"
                    onClick={handleCancelSetup}
                    className="inline-flex items-center justify-center gap-2 bg-obsidian/80 hover:bg-obsidian border border-edge/20 text-edge hover:text-clean font-medium text-sm px-6 py-3 rounded-full transition-colors"
                  >
                    Cancel
                  </button>
                )}

                {phase === "recording" && (
                  <div className="flex flex-col items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={!canStopNow}
                      onClick={stopRecordingAndRate}
                      className="inline-flex items-center justify-center gap-2.5 bg-signal hover:bg-depth disabled:bg-chamber disabled:text-edge/50 disabled:border disabled:border-edge/15 text-white font-semibold text-base px-8 py-4 rounded-full transition-all duration-200 w-full sm:w-auto"
                    >
                      <Square size={16} className="fill-current" aria-hidden="true" />
                      Stop &amp; Rate My Intro
                    </button>
                    {!canStopNow && (
                      <p className="text-xs text-edge/70">
                        Speak at least 3 seconds...
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── ANALYZING ────────────────────────────────────────────────── */}
          {phase === "analyzing" && (
            <div className="py-12 sm:py-16 text-center max-w-lg mx-auto">
              <div className="w-16 h-16 mx-auto mb-6 rounded-full border-2 border-signal/25 border-t-signal animate-spin" />
              <h3 className="text-xl sm:text-2xl font-bold text-clean mb-3">
                Analyzing your voice, pacing, framing &amp; first impression...
              </h3>
              <p className="text-sm text-signal font-medium mb-6">
                {ANALYZING_STEPS[analyzingStepIdx]}
              </p>
              <div className="flex items-center justify-center gap-2">
                {ANALYZING_STEPS.map((step, i) => (
                  <span
                    key={step}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      i === analyzingStepIdx
                        ? "w-10 bg-signal"
                        : "w-3 bg-edge/20"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ─── RESULT ───────────────────────────────────────────────────── */}
          {phase === "result" && result && overallTone && (
            <div className="space-y-6">
              {/* Sample Preview Banner */}
              {result.isSample && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-alert/35 bg-alert/10 px-4 sm:px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <Sparkles
                      size={16}
                      className="text-alert shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs sm:text-sm font-semibold text-clean">
                      SAMPLE PREVIEW — Record yours above for your real score
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRecordAnother}
                    className="inline-flex items-center justify-center gap-1.5 bg-signal hover:bg-depth text-white font-semibold text-xs px-4 py-2 rounded-full transition-colors shrink-0"
                  >
                    Record My Real Intro
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Overall Score Hero Card */}
              <div className="bg-obsidian/85 border border-edge/15 rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center gap-6">
                <div className="flex items-center gap-5 shrink-0">
                  <div className="w-24 h-24 rounded-2xl bg-chamber border border-edge/20 flex flex-col items-center justify-center">
                    <span
                      className={`text-4xl font-black tabular-nums leading-none ${overallTone.text}`}
                    >
                      {result.overallScore}
                    </span>
                    <span className="text-[11px] font-medium text-edge/60 mt-1">
                      / 100
                    </span>
                  </div>
                  <div className="md:hidden">
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${overallTone.badge}`}
                    >
                      {result.readinessBand}
                    </span>
                    <p className="text-xs text-edge/70 mt-2">
                      {result.mode === "video_audio"
                        ? `Video + Audio · ${result.framesAnalyzed} frames`
                        : "Audio-Only Mode"}
                    </p>
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="hidden md:flex flex-wrap items-center gap-2.5 mb-2.5">
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${overallTone.badge}`}
                    >
                      {result.readinessBand}
                    </span>
                    <span className="text-xs text-edge/70 bg-chamber border border-edge/15 rounded-full px-3 py-1">
                      {result.mode === "video_audio"
                        ? `Video + Audio · ${result.framesAnalyzed} frames analyzed`
                        : "Audio-Only Mode"}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-clean leading-snug mb-2">
                    {result.headline}
                  </h3>
                  <p className="text-sm sm:text-base text-edge leading-relaxed">
                    {result.executiveSummary}
                  </p>
                </div>
              </div>

              {/* 4 Subscore Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  {
                    label: "Vocal Clarity & Pacing",
                    score: result.scores.vocalClarity,
                  },
                  {
                    label: "Message Impact",
                    score: result.scores.messageImpact,
                  },
                  {
                    label: "Presence & Eye Contact",
                    score: result.scores.presenceAndEyeContact,
                  },
                  {
                    label: "Framing & Posture",
                    score: result.scores.framingAndPosture,
                  },
                ].map((item) => {
                  const tone =
                    item.score !== null ? getScoreTone(item.score) : null;
                  return (
                    <div
                      key={item.label}
                      className="bg-obsidian/70 border border-edge/15 rounded-2xl p-4"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-xs font-semibold text-edge">
                          {item.label}
                        </span>
                        {item.score !== null && tone ? (
                          <span
                            className={`text-sm font-black tabular-nums ${tone.text}`}
                          >
                            {item.score}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-edge/50">
                            —
                          </span>
                        )}
                      </div>
                      {item.score !== null && tone ? (
                        <div className="h-2 w-full rounded-full bg-chamber overflow-hidden">
                          <div
                            className={`h-full rounded-full ${tone.bar}`}
                            style={{ width: `${item.score}%` }}
                          />
                        </div>
                      ) : (
                        <p className="text-xs text-edge/55">
                          Not scored (Audio-Only)
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Vocal Telemetry Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-obsidian/60 border border-edge/10 rounded-2xl p-4">
                  <p className="text-[11px] uppercase tracking-wider text-edge/60 mb-1">
                    Duration
                  </p>
                  <p className="text-xl font-bold text-clean tabular-nums">
                    {result.durationSeconds}s
                  </p>
                </div>

                <div className="bg-obsidian/60 border border-edge/10 rounded-2xl p-4">
                  <p className="text-[11px] uppercase tracking-wider text-edge/60 mb-1">
                    Words Spoken
                  </p>
                  <p className="text-xl font-bold text-clean tabular-nums">
                    {result.wordCount}
                  </p>
                </div>

                <div className="bg-obsidian/60 border border-edge/10 rounded-2xl p-4">
                  <p className="text-[11px] uppercase tracking-wider text-edge/60 mb-1">
                    Speaking Pace
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xl font-bold text-clean tabular-nums">
                      {result.wpm} WPM
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        result.pacingVerdict === "ideal"
                          ? "bg-cleared/15 text-cleared"
                          : "bg-alert/15 text-alert"
                      }`}
                    >
                      {result.pacingVerdict === "ideal"
                        ? "Ideal (110–175)"
                        : result.pacingVerdict === "too_slow"
                        ? "Slow (<110)"
                        : "Fast (>175)"}
                    </span>
                  </div>
                </div>

                <div className="bg-obsidian/60 border border-edge/10 rounded-2xl p-4">
                  <p className="text-[11px] uppercase tracking-wider text-edge/60 mb-1">
                    Filler Words
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-xl font-bold tabular-nums ${
                        result.fillerCount === 0 ? "text-cleared" : "text-alert"
                      }`}
                    >
                      {result.fillerCount}
                    </span>
                    {result.fillerCount === 0 ? (
                      <span className="text-[11px] font-medium text-cleared/90">
                        Clean delivery
                      </span>
                    ) : (
                      Object.entries(result.fillerBreakdown).map(([word, count]) => (
                        <span
                          key={word}
                          className="text-[11px] font-medium bg-alert/15 text-alert border border-alert/25 rounded-full px-2 py-0.5"
                        >
                          {word} &times;{count}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Coaching Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-obsidian/70 border border-cleared/25 rounded-2xl p-5">
                  <h4 className="text-sm font-bold text-clean uppercase tracking-wider mb-3.5 flex items-center gap-2">
                    <CheckCircle2
                      size={16}
                      className="text-cleared"
                      aria-hidden="true"
                    />
                    What Landed Well
                  </h4>
                  <ul className="space-y-2.5">
                    {result.strengths.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-sm text-edge leading-relaxed"
                      >
                        <CheckCircle2
                          size={15}
                          className="text-cleared shrink-0 mt-1"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-obsidian/70 border border-alert/25 rounded-2xl p-5">
                  <h4 className="text-sm font-bold text-clean uppercase tracking-wider mb-3.5 flex items-center gap-2">
                    <Target
                      size={16}
                      className="text-alert"
                      aria-hidden="true"
                    />
                    Fix Before Your Next Room
                  </h4>
                  <ul className="space-y-2.5">
                    {result.improvements.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-sm text-edge leading-relaxed"
                      >
                        <Target
                          size={15}
                          className="text-signal shrink-0 mt-1"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Upgraded Opening Hook */}
              <div className="bg-signal/10 border border-signal/30 rounded-2xl p-5 sm:p-6">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles
                    size={16}
                    className="text-signal"
                    aria-hidden="true"
                  />
                  <h4 className="text-xs font-bold uppercase tracking-widest text-signal">
                    Upgraded Opening Hook
                  </h4>
                </div>
                <p className="text-base sm:text-lg font-semibold text-clean leading-relaxed">
                  &ldquo;{result.rewrittenHook}&rdquo;
                </p>
              </div>

              {/* Expandable Verbatim Transcript */}
              <div className="bg-obsidian/60 border border-edge/15 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  aria-expanded={transcriptOpen}
                  onClick={() => setTranscriptOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-obsidian/80 transition-colors"
                >
                  <span className="text-sm font-semibold text-clean">
                    Verbatim Transcript ({result.wordCount} words)
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={`text-edge transition-transform duration-200 ${
                      transcriptOpen ? "rotate-180 text-signal" : ""
                    }`}
                  />
                </button>
                {transcriptOpen && (
                  <div className="px-5 pb-5 pt-1 text-sm text-edge leading-relaxed border-t border-edge/10">
                    {result.transcript}
                  </div>
                )}
              </div>

              {/* Local Replay Player (Browser-only Blob URL) */}
              {!result.isSample && replayUrl && replayKind && (
                <div className="bg-obsidian/70 border border-edge/15 rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h4 className="text-sm font-semibold text-clean">
                      Review Your Take
                    </h4>
                    <span className="inline-flex items-center gap-1.5 text-xs text-cleared">
                      <Lock size={13} aria-hidden="true" />
                      Local browser playback — never uploaded or stored
                    </span>
                  </div>
                  {replayKind === "video" ? (
                    <video
                      src={replayUrl}
                      controls
                      playsInline
                      className="w-full max-w-xl mx-auto rounded-xl bg-obsidian border border-edge/15"
                    />
                  ) : (
                    <audio src={replayUrl} controls className="w-full" />
                  )}
                </div>
              )}

              {/* Bottom CTA Row */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-edge/10">
                <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleRecordAnother}
                    className="inline-flex items-center justify-center gap-2 bg-obsidian/80 hover:bg-obsidian border border-edge/20 hover:border-signal/50 text-clean font-semibold text-sm px-6 py-3.5 rounded-full transition-colors w-full sm:w-auto"
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    Record Another Intro
                  </button>
                  {!result.isSample && result.remainingToday !== null && (
                    <span className="text-xs text-edge/70">
                      {result.remainingToday > 0
                        ? `${result.remainingToday} free demo${result.remainingToday === 1 ? "" : "s"} remaining today`
                        : "Daily free demo limit reached"}
                    </span>
                  )}
                </div>

                <Link
                  href="/sign-up"
                  className="group inline-flex items-center justify-center gap-2 bg-signal hover:bg-depth text-white font-semibold text-sm sm:text-base px-7 py-3.5 rounded-full transition-all duration-200 hover:shadow-lg hover:shadow-signal/25 w-full sm:w-auto"
                >
                  Unlock Full Free Beta
                  <ArrowRight
                    size={17}
                    aria-hidden="true"
                    className="group-hover:translate-x-1 transition-transform"
                  />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
