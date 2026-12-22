// ─────────────────────────────────────────────────────────────────────────────
// lib/visual-metrics.ts — On-Device MediaPipe Face + Pose Landmarker Engine
//
// Runs strictly in the browser via dynamic import of `@mediapipe/tasks-vision`
// so Next.js SSR / webpack builds never crash on WASM imports.
//
// Features:
//  - FaceLandmarker (outputFaceBlendshapes: true) + PoseLandmarker (lite)
//  - GPU -> CPU delegate fallback -> graceful "keyframes-only" degradation
//  - ~3 fps quantitative tracking: eye-contact %, sustained gaze drops (<45%
//    for >=4s), shoulder tilt (|L11.y - R12.y| > 0.055), forward slump,
//    head stability, FACS Duchenne warmth (AU6+AU12), facial tension (AU4/AU1/AU24),
//    Joe Navarro pacifying hand-to-face/neck clusters, Power Zone gesture visibility
//  - Opening 5-second baseline vs. session remainder trajectory
//  - Compressed offscreen-canvas JPEG keyframe capture (max 480px wide, q=0.62,
//    capped at 8 keyframes total)
// ─────────────────────────────────────────────────────────────────────────────

import type {
  BaselineComparison,
  VisualKeyframePayload,
  VisualTelemetryEvent,
  VisualTelemetrySummary,
} from "./nonverbal-brain";

const MEDIAPIPE_WASM_CDN =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";

const FACE_LANDMARKER_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const POSE_LANDMARKER_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

const MAX_KEYFRAMES = 8;
const MAX_KEYFRAME_WIDTH = 480;
const KEYFRAME_QUALITY = 0.62;
const BASELINE_WINDOW_SECONDS = 5;

interface BlendshapeCategory {
  categoryName: string;
  score: number;
}

interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

interface FaceLandmarkerLike {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => {
    faceLandmarks?: LandmarkPoint[][];
    faceBlendshapes?: Array<{ categories?: BlendshapeCategory[] }>;
  };
  close: () => void;
}

interface PoseLandmarkerLike {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => {
    landmarks?: LandmarkPoint[][];
  };
  close: () => void;
}

function getBlendshape(
  map: Map<string, number>,
  name: string
): number {
  return map.get(name) ?? 0;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function distance2D(a: LandmarkPoint, b: LandmarkPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export class VisualMetricsTracker {
  private faceLandmarker: FaceLandmarkerLike | null = null;
  private poseLandmarker: PoseLandmarkerLike | null = null;
  private engine: "mediapipe" | "keyframes-only" = "keyframes-only";
  private initialized = false;
  private initializingPromise: Promise<"mediapipe" | "keyframes-only"> | null = null;

  // Offscreen canvas for compressed keyframe extraction
  private canvas: HTMLCanvasElement | null = null;

  // Rolling accumulators
  private sampleCount = 0;
  private maxElapsedSeconds = 0;
  private lastVideoTimestampMs = -1;

  private eyeContactSum = 0;
  private postureAlignedCount = 0;
  private postureSamples = 0;
  private headStabilitySum = 0;
  private headSamples = 0;
  private facialWarmthSum = 0;
  private facialTensionSum = 0;
  private gestureVisibleCount = 0;
  private gestureSamples = 0;
  private pacifyingClusterCount = 0;

  // Opening 5-second baseline vs. session remainder
  private baselineEyeSum = 0;
  private baselineTensionSum = 0;
  private baselineSamples = 0;
  private remainderEyeSum = 0;
  private remainderTensionSum = 0;
  private remainderSamples = 0;
  private baselineNeckGapSum = 0;
  private baselineNeckGapSamples = 0;

  // Stateful event detectors (throttled to avoid noisy duplicates)
  private prevNose: LandmarkPoint | null = null;
  private eyeDropStartSec: number | null = null;
  private eyeDropLoggedForSpan = false;
  private lastEventTimeByType: Record<string, number> = {};

  private events: VisualTelemetryEvent[] = [];
  private keyframes: VisualKeyframePayload[] = [];

  async init(): Promise<"mediapipe" | "keyframes-only"> {
    if (this.initialized) return this.engine;
    if (this.initializingPromise) return this.initializingPromise;

    this.initializingPromise = this.loadModels();
    const res = await this.initializingPromise;
    this.initializingPromise = null;
    return res;
  }

  private async loadModels(): Promise<"mediapipe" | "keyframes-only"> {
    if (typeof window === "undefined") {
      this.engine = "keyframes-only";
      this.initialized = true;
      return this.engine;
    }

    try {
      const vision = await import("@mediapipe/tasks-vision");
      const { FilesetResolver, FaceLandmarker, PoseLandmarker } = vision;
      const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);

      // Load FaceLandmarker with GPU -> CPU fallback
      try {
        this.faceLandmarker = (await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        })) as unknown as FaceLandmarkerLike;
      } catch {
        this.faceLandmarker = (await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        })) as unknown as FaceLandmarkerLike;
      }

      // Load PoseLandmarker with GPU -> CPU fallback (non-fatal if pose fails)
      try {
        this.poseLandmarker = (await PoseLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: POSE_LANDMARKER_MODEL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
        })) as unknown as PoseLandmarkerLike;
      } catch {
        try {
          this.poseLandmarker = (await PoseLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: POSE_LANDMARKER_MODEL,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
          })) as unknown as PoseLandmarkerLike;
        } catch {
          this.poseLandmarker = null;
        }
      }

      this.engine = this.faceLandmarker ? "mediapipe" : "keyframes-only";
      this.initialized = true;
      return this.engine;
    } catch (err) {
      console.warn(
        "[presenz/visual-metrics] MediaPipe unavailable — falling back to keyframes-only:",
        err
      );
      this.faceLandmarker = null;
      this.poseLandmarker = null;
      this.engine = "keyframes-only";
      this.initialized = true;
      return this.engine;
    }
  }

  getEngine(): "mediapipe" | "keyframes-only" {
    return this.engine;
  }

  resetMetrics(): void {
    this.sampleCount = 0;
    this.maxElapsedSeconds = 0;
    this.eyeContactSum = 0;
    this.postureAlignedCount = 0;
    this.postureSamples = 0;
    this.headStabilitySum = 0;
    this.headSamples = 0;
    this.facialWarmthSum = 0;
    this.facialTensionSum = 0;
    this.gestureVisibleCount = 0;
    this.gestureSamples = 0;
    this.pacifyingClusterCount = 0;
    this.baselineEyeSum = 0;
    this.baselineTensionSum = 0;
    this.baselineSamples = 0;
    this.remainderEyeSum = 0;
    this.remainderTensionSum = 0;
    this.remainderSamples = 0;
    this.baselineNeckGapSum = 0;
    this.baselineNeckGapSamples = 0;
    this.prevNose = null;
    this.eyeDropStartSec = null;
    this.eyeDropLoggedForSpan = false;
    this.lastEventTimeByType = {};
    this.events = [];
    this.keyframes = [];
  }

  private pushEvent(event: VisualTelemetryEvent, minCooldownSec = 7): void {
    const lastSec = this.lastEventTimeByType[event.type];
    if (
      typeof lastSec === "number" &&
      event.timestampSeconds - lastSec < minCooldownSec
    ) {
      return;
    }
    if (this.events.length >= 28) return;
    this.lastEventTimeByType[event.type] = event.timestampSeconds;
    this.events.push(event);
  }

  processVideoFrame(
    video: HTMLVideoElement,
    elapsedSeconds: number,
    clipIndex = 0
  ): void {
    if (
      typeof window === "undefined" ||
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return;
    }

    const safeElapsed = Math.max(0, elapsedSeconds);
    if (safeElapsed > this.maxElapsedSeconds) {
      this.maxElapsedSeconds = safeElapsed;
    }

    if (this.engine !== "mediapipe" || !this.faceLandmarker) {
      return;
    }

    // MediaPipe VIDEO mode requires strictly monotonically increasing timestamps
    const nowMs = Math.max(
      Math.round(performance.now()),
      this.lastVideoTimestampMs + 1
    );
    this.lastVideoTimestampMs = nowMs;

    let frameEyeContact = 70;
    let frameTension = 20;
    let frameWarmth = 20;

    try {
      const faceResult = this.faceLandmarker.detectForVideo(video, nowMs);
      const faceLandmarks = faceResult.faceLandmarks?.[0];
      const blendCategories = faceResult.faceBlendshapes?.[0]?.categories;

      if (faceLandmarks && faceLandmarks.length > 10) {
        const bMap = new Map<string, number>();
        if (blendCategories) {
          for (const cat of blendCategories) {
            bMap.set(cat.categoryName, cat.score);
          }
        }

        // 1. Eye contact proxy from gaze deviation blendshapes + face yaw centering
        const gazeOut =
          (getBlendshape(bMap, "eyeLookOutLeft") +
            getBlendshape(bMap, "eyeLookOutRight")) /
          2;
        const gazeIn =
          (getBlendshape(bMap, "eyeLookInLeft") +
            getBlendshape(bMap, "eyeLookInRight")) /
          2;
        const gazeDown =
          (getBlendshape(bMap, "eyeLookDownLeft") +
            getBlendshape(bMap, "eyeLookDownRight")) /
          2;
        const gazeUp =
          (getBlendshape(bMap, "eyeLookUpLeft") +
            getBlendshape(bMap, "eyeLookUpRight")) /
          2;

        const maxGazeDeviation = Math.max(gazeOut, gazeIn, gazeDown * 1.05, gazeUp * 0.9);
        const noseTip = faceLandmarks[1] ?? faceLandmarks[0];
        const centerOffset = Math.abs(noseTip.x - 0.5);
        const rawEyeScore = 100 - maxGazeDeviation * 125 - Math.max(0, centerOffset - 0.16) * 140;
        frameEyeContact = clampPct(rawEyeScore);

        // Track sustained eye-contact drops (< 45% for >= 4 seconds)
        if (frameEyeContact < 45) {
          if (this.eyeDropStartSec === null) {
            this.eyeDropStartSec = safeElapsed;
            this.eyeDropLoggedForSpan = false;
          } else if (
            !this.eyeDropLoggedForSpan &&
            safeElapsed - this.eyeDropStartSec >= 4
          ) {
            this.eyeDropLoggedForSpan = true;
            this.pushEvent(
              {
                timestampSeconds: Math.round(this.eyeDropStartSec),
                type: "eye_contact_drop",
                durationSeconds: Math.round(safeElapsed - this.eyeDropStartSec),
                intensity: 100 - frameEyeContact,
                detail: `Camera-lens eye contact dropped below 45% for ${Math.round(
                  safeElapsed - this.eyeDropStartSec
                )}s (gaze drifted off-lens).`,
                clipIndex,
              },
              8
            );
          }
        } else {
          this.eyeDropStartSec = null;
          this.eyeDropLoggedForSpan = false;
        }

        // 2. Head stability (frame-to-frame nose displacement)
        if (this.prevNose) {
          const disp = distance2D(this.prevNose, noseTip);
          const stability = clampPct(100 - Math.max(0, disp - 0.008) * 1400);
          this.headStabilitySum += stability;
          this.headSamples += 1;
          if (disp > 0.055 && safeElapsed > 3) {
            this.pushEvent(
              {
                timestampSeconds: Math.round(safeElapsed),
                type: "head_instability",
                intensity: Math.round(disp * 100),
                detail: "Rapid head sway or abrupt framing shift detected while speaking.",
                clipIndex,
              },
              10
            );
          }
        }
        this.prevNose = noseTip;

        // 3. FACS Duchenne warmth (AU6 cheekSquint + AU12 mouthSmile)
        const smile =
          (getBlendshape(bMap, "mouthSmileLeft") +
            getBlendshape(bMap, "mouthSmileRight")) /
          2;
        const cheekSquint =
          (getBlendshape(bMap, "cheekSquintLeft") +
            getBlendshape(bMap, "cheekSquintRight")) /
          2;
        const duchenne = Math.min(1, smile * 0.65 + cheekSquint * 0.55);
        frameWarmth = clampPct(duchenne * 100);
        if (smile > 0.42 && cheekSquint > 0.22 && safeElapsed > 2) {
          this.pushEvent(
            {
              timestampSeconds: Math.round(safeElapsed),
              type: "warmth_duchenne",
              intensity: frameWarmth,
              detail:
                "Genuine Duchenne warmth detected (AU6 cheek squint paired with AU12 smile), signaling approachable confidence.",
              clipIndex,
            },
            14
          );
        }

        // 4. FACS Facial tension cluster (AU4 browDown + AU1 browInnerUp + AU24 mouthPress)
        const browDown =
          (getBlendshape(bMap, "browDownLeft") +
            getBlendshape(bMap, "browDownRight")) /
          2;
        const browInnerUp = getBlendshape(bMap, "browInnerUp");
        const mouthPress =
          (getBlendshape(bMap, "mouthPressLeft") +
            getBlendshape(bMap, "mouthPressRight")) /
          2;
        const rawTension =
          browDown * 52 + browInnerUp * 28 + mouthPress * 48;
        frameTension = clampPct(rawTension * 1.45);

        if (
          (browDown > 0.38 && mouthPress > 0.25) ||
          frameTension >= 64
        ) {
          this.pushEvent(
            {
              timestampSeconds: Math.round(safeElapsed),
              type: "tension_cluster",
              intensity: frameTension,
              detail:
                "Multi-cue facial tension cluster detected (AU4 brow furrow paired with AU24 lip compression).",
              clipIndex,
            },
            10
          );
        }

        this.sampleCount += 1;
        this.eyeContactSum += frameEyeContact;
        this.facialWarmthSum += frameWarmth;
        this.facialTensionSum += frameTension;

        if (safeElapsed <= BASELINE_WINDOW_SECONDS) {
          this.baselineEyeSum += frameEyeContact;
          this.baselineTensionSum += frameTension;
          this.baselineSamples += 1;
        } else {
          this.remainderEyeSum += frameEyeContact;
          this.remainderTensionSum += frameTension;
          this.remainderSamples += 1;
        }
      }
    } catch {
      // ignore transient frame decoding errors
    }

    // Pose Landmarker: shoulder alignment, forward slump, Power Zone gestures, pacifying clusters
    if (this.poseLandmarker) {
      try {
        const poseResult = this.poseLandmarker.detectForVideo(video, nowMs);
        const lm = poseResult.landmarks?.[0];
        if (lm && lm.length >= 17) {
          const nose = lm[0];
          const leftEar = lm[7];
          const rightEar = lm[8];
          const leftShoulder = lm[11];
          const rightShoulder = lm[12];
          const leftWrist = lm[15];
          const rightWrist = lm[16];

          const shouldersVisible =
            (leftShoulder.visibility ?? 1) > 0.35 &&
            (rightShoulder.visibility ?? 1) > 0.35;

          if (shouldersVisible) {
            this.postureSamples += 1;
            const shoulderTilt = Math.abs(leftShoulder.y - rightShoulder.y);
            const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;
            const neckGap = shoulderMidY - nose.y;

            if (safeElapsed <= BASELINE_WINDOW_SECONDS && neckGap > 0.05) {
              this.baselineNeckGapSum += neckGap;
              this.baselineNeckGapSamples += 1;
            }

            const baselineNeckGap =
              this.baselineNeckGapSamples > 0
                ? this.baselineNeckGapSum / this.baselineNeckGapSamples
                : neckGap;

            const isSlumping =
              baselineNeckGap > 0.08 && neckGap < baselineNeckGap * 0.78;
            const isTilted = shoulderTilt > 0.055;

            if (!isTilted && !isSlumping) {
              this.postureAlignedCount += 1;
              if (safeElapsed > 4 && shoulderTilt < 0.028) {
                this.pushEvent(
                  {
                    timestampSeconds: Math.round(safeElapsed),
                    type: "open_posture",
                    detail:
                      "Level, square shoulders with open ventral alignment projecting grounded authority.",
                    clipIndex,
                  },
                  18
                );
              }
            } else if (isTilted) {
              this.pushEvent(
                {
                  timestampSeconds: Math.round(safeElapsed),
                  type: "shoulder_tilt",
                  intensity: Math.round(shoulderTilt * 1000),
                  detail: `Noticeable shoulder tilt detected (${Math.round(
                    shoulderTilt * 100
                  )}% vertical offset)—re-center both shoulders square to the lens.`,
                  clipIndex,
                },
                10
              );
            } else if (isSlumping) {
              this.pushEvent(
                {
                  timestampSeconds: Math.round(safeElapsed),
                  type: "forward_slump",
                  detail:
                    "Forward postural slump / chest compression relative to your opening baseline.",
                  clipIndex,
                },
                12
              );
            }
          }

          // Hand visibility in Power Zone (waist-to-shoulders) + pacifying proximity cluster
          this.gestureSamples += 1;
          const wrists = [leftWrist, rightWrist].filter(
            (w) => (w.visibility ?? 0) > 0.4 && w.x > 0.03 && w.x < 0.97 && w.y > 0.05 && w.y < 0.96
          );

          const inPowerZone = wrists.some(
            (w) => w.y > nose.y + 0.08 && w.y < 0.94
          );
          if (inPowerZone) {
            this.gestureVisibleCount += 1;
          }

          const nearFaceOrNeck = wrists.some((w) => {
            const dNose = distance2D(w, nose);
            const dLEar = distance2D(w, leftEar);
            const dREar = distance2D(w, rightEar);
            const neckPoint: LandmarkPoint = {
              x: (leftShoulder.x + rightShoulder.x) / 2,
              y: nose.y + (leftShoulder.y - nose.y) * 0.65,
            };
            const dNeck = distance2D(w, neckPoint);
            return Math.min(dNose, dLEar, dREar, dNeck) < 0.14;
          });

          if (nearFaceOrNeck && (frameTension >= 30 || safeElapsed > 3)) {
            const lastPacify = this.lastEventTimeByType["pacifying_cluster"];
            if (typeof lastPacify !== "number" || safeElapsed - lastPacify >= 9) {
              this.pacifyingClusterCount += 1;
              this.pushEvent(
                {
                  timestampSeconds: Math.round(safeElapsed),
                  type: "pacifying_cluster",
                  intensity: frameTension,
                  detail:
                    "Self-soothing / pacifying gesture cluster (hand near face, jaw, or neck)—signals elevated cognitive load or stress.",
                  clipIndex,
                },
                9
              );
            }
          }
        }
      } catch {
        // ignore transient pose errors
      }
    }
  }

  captureKeyframe(
    video: HTMLVideoElement,
    timestampSeconds: number,
    clipIndex = 0,
    clipLabel?: string
  ): boolean {
    if (
      typeof window === "undefined" ||
      this.keyframes.length >= MAX_KEYFRAMES ||
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return false;
    }

    try {
      if (!this.canvas) {
        this.canvas = document.createElement("canvas");
      }

      const scale = Math.min(1, MAX_KEYFRAME_WIDTH / video.videoWidth);
      const targetW = Math.max(160, Math.round(video.videoWidth * scale));
      const targetH = Math.max(90, Math.round(video.videoHeight * scale));

      this.canvas.width = targetW;
      this.canvas.height = targetH;

      const ctx = this.canvas.getContext("2d");
      if (!ctx) return false;

      ctx.drawImage(video, 0, 0, targetW, targetH);
      const dataUrl = this.canvas.toDataURL("image/jpeg", KEYFRAME_QUALITY);
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;

      if (!base64 || base64.length < 200) return false;

      this.keyframes.push({
        timestampSeconds: Math.max(0, Math.round(timestampSeconds)),
        base64,
        mimeType: "image/jpeg",
        clipIndex,
        ...(clipLabel ? { clipLabel } : {}),
      });
      return true;
    } catch {
      return false;
    }
  }

  getKeyframes(): VisualKeyframePayload[] {
    return [...this.keyframes];
  }

  getSummary(fallbackDurationSeconds = 0): VisualTelemetrySummary {
    const durationSeconds = Math.max(
      Math.round(this.maxElapsedSeconds),
      Math.round(fallbackDurationSeconds)
    );

    const hasSamples = this.sampleCount > 0;
    const eyeContactPct = hasSamples
      ? clampPct(this.eyeContactSum / this.sampleCount)
      : 0;
    const postureAlignmentPct =
      this.postureSamples > 0
        ? clampPct((this.postureAlignedCount / this.postureSamples) * 100)
        : hasSamples
        ? 75
        : 0;
    const headStabilityPct =
      this.headSamples > 0
        ? clampPct(this.headStabilitySum / this.headSamples)
        : hasSamples
        ? 78
        : 0;
    const facialWarmthPct = hasSamples
      ? clampPct(this.facialWarmthSum / this.sampleCount)
      : 0;
    const facialTensionPct = hasSamples
      ? clampPct(this.facialTensionSum / this.sampleCount)
      : 0;
    const gestureVisibilityPct =
      this.gestureSamples > 0
        ? clampPct((this.gestureVisibleCount / this.gestureSamples) * 100)
        : 0;

    const baselineEye =
      this.baselineSamples > 0
        ? clampPct(this.baselineEyeSum / this.baselineSamples)
        : eyeContactPct;
    const remainderEye =
      this.remainderSamples > 0
        ? clampPct(this.remainderEyeSum / this.remainderSamples)
        : eyeContactPct;
    const baselineTension =
      this.baselineSamples > 0
        ? clampPct(this.baselineTensionSum / this.baselineSamples)
        : facialTensionPct;
    const remainderTension =
      this.remainderSamples > 0
        ? clampPct(this.remainderTensionSum / this.remainderSamples)
        : facialTensionPct;

    let trajectory: BaselineComparison["trajectory"] = "steady";
    if (remainderTension - baselineTension >= 10 || baselineEye - remainderEye >= 12) {
      trajectory = "elevated_under_pressure";
    } else if (
      baselineTension - remainderTension >= 8 ||
      remainderEye - baselineEye >= 8
    ) {
      trajectory = "settled";
    }

    return {
      engine: hasSamples ? this.engine : "keyframes-only",
      durationSeconds,
      sampleCount: this.sampleCount,
      eyeContactPct,
      postureAlignmentPct,
      headStabilityPct,
      facialWarmthPct,
      facialTensionPct,
      pacifyingClusterCount: this.pacifyingClusterCount,
      gestureVisibilityPct,
      baselineComparison: {
        baselineEyeContactPct: baselineEye,
        remainderEyeContactPct: remainderEye,
        baselineTensionPct: baselineTension,
        remainderTensionPct: remainderTension,
        trajectory,
      },
      events: [...this.events].sort(
        (a, b) => a.timestampSeconds - b.timestampSeconds
      ),
    };
  }

  dispose(): void {
    try {
      this.faceLandmarker?.close();
    } catch {}
    try {
      this.poseLandmarker?.close();
    } catch {}
    this.faceLandmarker = null;
    this.poseLandmarker = null;
    this.initialized = false;
    this.canvas = null;
  }
}

/**
 * Merges multiple clip-level VisualTelemetrySummary snapshots (e.g., across
 * 5 interview questions or multi-turn Learning responses) into a single
 * session-wide summary while preserving clipIndex on every event.
 */
export function mergeVisualTelemetrySummaries(
  summaries: VisualTelemetrySummary[]
): VisualTelemetrySummary | null {
  if (summaries.length === 0) return null;
  if (summaries.length === 1) return summaries[0];

  const totalSamples = summaries.reduce((s, x) => s + x.sampleCount, 0);
  const totalDuration = summaries.reduce((s, x) => s + x.durationSeconds, 0);
  const weight = (x: VisualTelemetrySummary) =>
    totalSamples > 0 ? x.sampleCount / totalSamples : 1 / summaries.length;

  const eyeContactPct = clampPct(
    summaries.reduce((s, x) => s + x.eyeContactPct * weight(x), 0)
  );
  const postureAlignmentPct = clampPct(
    summaries.reduce((s, x) => s + x.postureAlignmentPct * weight(x), 0)
  );
  const headStabilityPct = clampPct(
    summaries.reduce((s, x) => s + x.headStabilityPct * weight(x), 0)
  );
  const facialWarmthPct = clampPct(
    summaries.reduce((s, x) => s + x.facialWarmthPct * weight(x), 0)
  );
  const facialTensionPct = clampPct(
    summaries.reduce((s, x) => s + x.facialTensionPct * weight(x), 0)
  );
  const gestureVisibilityPct = clampPct(
    summaries.reduce((s, x) => s + x.gestureVisibilityPct * weight(x), 0)
  );
  const pacifyingClusterCount = summaries.reduce(
    (s, x) => s + x.pacifyingClusterCount,
    0
  );

  const first = summaries[0];
  const last = summaries[summaries.length - 1];
  const baselineEye = first.baselineComparison.baselineEyeContactPct;
  const remainderEye = last.baselineComparison.remainderEyeContactPct;
  const baselineTension = first.baselineComparison.baselineTensionPct;
  const remainderTension = last.baselineComparison.remainderTensionPct;

  let trajectory: BaselineComparison["trajectory"] = "steady";
  if (remainderTension - baselineTension >= 10 || baselineEye - remainderEye >= 12) {
    trajectory = "elevated_under_pressure";
  } else if (
    baselineTension - remainderTension >= 8 ||
    remainderEye - baselineEye >= 8
  ) {
    trajectory = "settled";
  }

  const allEvents = summaries
    .flatMap((x) => x.events)
    .slice(0, 28);

  const anyMediaPipe = summaries.some((x) => x.engine === "mediapipe");

  return {
    engine: anyMediaPipe ? "mediapipe" : "keyframes-only",
    durationSeconds: totalDuration,
    sampleCount: totalSamples,
    eyeContactPct,
    postureAlignmentPct,
    headStabilityPct,
    facialWarmthPct,
    facialTensionPct,
    pacifyingClusterCount,
    gestureVisibilityPct,
    baselineComparison: {
      baselineEyeContactPct: baselineEye,
      remainderEyeContactPct: remainderEye,
      baselineTensionPct: baselineTension,
      remainderTensionPct: remainderTension,
      trajectory,
    },
    events: allEvents,
  };
}
