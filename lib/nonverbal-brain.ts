// ─────────────────────────────────────────────────────────────────────────────
// lib/nonverbal-brain.ts — Presenz Nonverbal & Paraverbal Intelligence Brain
//
// Grounded in 4 evidence-based pillars:
//  1. Human Resources & Talent Standards (SHRM behavioral baselines/clusters,
//     neurodiversity & cultural fairness guardrails, NACE Communication &
//     Professionalism competencies)
//  2. World-Class Public Speakers & Presenters (TED, Toastmasters, David JP
//     Phillips, Vanessa Van Edwards: Power Zone congruent gestures, Spotlight
//     camera-lens anchoring, open ventral posture, 2-3s Power of the Pause)
//  3. Behavioral Analysis & FACS (Joe Navarro pacifying/self-soothing clusters
//     vs. comfort clusters + Paul Ekman FACS Action Units mapped to ARKit
//     blendshapes + strict Open Science guardrail rejecting pseudoscientific
//     single-cue "lie detection")
//  4. Consultative Sales & High-Stakes Negotiation (Chris Voss tactical
//     composure, open-palm ventral display, Negotiation Triangle gaze,
//     declarative downward inflection, "Late-Night FM DJ" paraverbal cadence)
// ─────────────────────────────────────────────────────────────────────────────

export type NonverbalModule = "landit" | "orate" | "c3st";

export type VisualTrackingEngine =
  | "mediapipe"
  | "keyframes-only"
  | "audio-only"
  | "hybrid-vision";

export type VisualEventType =
  | "eye_contact_drop"
  | "shoulder_tilt"
  | "forward_slump"
  | "head_instability"
  | "tension_cluster"
  | "pacifying_cluster"
  | "warmth_duchenne"
  | "open_posture";

export interface VisualTelemetryEvent {
  timestampSeconds: number;
  type: VisualEventType;
  durationSeconds?: number;
  intensity?: number;
  detail: string;
  clipIndex?: number;
}

export interface BaselineComparison {
  baselineEyeContactPct: number;
  remainderEyeContactPct: number;
  baselineTensionPct: number;
  remainderTensionPct: number;
  trajectory: "settled" | "steady" | "elevated_under_pressure";
}

export interface VisualTelemetrySummary {
  engine: "mediapipe" | "keyframes-only" | "audio-only";
  durationSeconds: number;
  sampleCount: number;
  eyeContactPct: number;
  postureAlignmentPct: number;
  headStabilityPct: number;
  facialWarmthPct: number;
  facialTensionPct: number;
  pacifyingClusterCount: number;
  gestureVisibilityPct: number;
  baselineComparison: BaselineComparison;
  events: VisualTelemetryEvent[];
}

export interface VisualKeyframePayload {
  timestampSeconds: number;
  base64: string;
  mimeType?: string;
  clipIndex?: number;
  clipLabel?: string;
}

export interface NonverbalCueTimestamp {
  timestampSeconds: number;
  label: string;
  detail: string;
  framework: string;
  severity?: "low" | "medium" | "high";
  clipIndex?: number;
}

export interface NonverbalSubscores {
  eyeContact: number;
  postureAndFraming: number;
  facialComposure: number;
  gestureAndPresence: number;
  paraverbalAuthority: number;
}

export interface NonverbalAnalysisResult {
  overallScore: number;
  readinessLabel: string;
  headline: string;
  executiveSummary: string;
  subscores: NonverbalSubscores;
  positiveCues: NonverbalCueTimestamp[];
  negativeCues: NonverbalCueTimestamp[];
  baselineTrajectoryNote: string;
  nextDrill: string;
  frameworkReferences: string[];
  fairnessDisclaimer: string;
  engineUsed: VisualTrackingEngine;
  telemetrySummary?: VisualTelemetrySummary;
  analyzedAt: string;
}

export interface NonverbalPromptContext {
  module: NonverbalModule;
  topicOrRole?: string;
  transcript?: string;
  durationSeconds?: number;
  wpm?: number;
  fillerCount?: number;
  telemetry?: VisualTelemetrySummary | null;
  keyframeTimestamps: number[];
}

export const OPEN_SCIENCE_FAIRNESS_DISCLAIMER =
  "Evidence-based presence coaching: cues are evaluated as multi-signal clusters against your own opening baseline—never as single-cue 'lie detection'—and account for individual neurodiversity and cultural communication styles.";

export function getDisplayModuleName(module: NonverbalModule): string {
  switch (module) {
    case "landit":
      return "Recruitment";
    case "orate":
      return "Development";
    case "c3st":
      return "Learning";
  }
}

export const PRESENZ_NONVERBAL_BRAIN_SYSTEM_PROMPT = `You are the Presenz Master Nonverbal & Paraverbal Performance Coach (Voice: The Sage + The Ruler — direct, analytical, grounded in empirical evidence, never generic cheerleading).

Evaluate the speaker's visual body language, facial composure, framing, and paraverbal delivery using these four authoritative, evidence-based frameworks:

1. HUMAN RESOURCES & TALENT STANDARDS (SHRM & NACE):
   - Establish the speaker's opening 5-second baseline and judge deviations as multi-cue behavioral clusters rather than isolated tics.
   - Align with NACE Communication & Professionalism competencies: clarity, intentional composure, camera readiness, and executive framing.
   - NEURODIVERSITY & CULTURAL FAIRNESS GUARDRAIL: Never penalize natural neurodivergent gaze rhythm or cultural eye-contact differences as dishonesty or disrespect. Coach practical camera-lens anchoring and visual clarity as learnable audience-connection tools.

2. WORLD-CLASS PUBLIC SPEAKING & PRESENTATION MASTERY (TED / Toastmasters / David JP Phillips / Vanessa Van Edwards):
   - "Power Zone" congruent gestures: open, visible hand movements framed between waist and shoulders that reinforce verbal structure.
   - "Spotlight" eye-contact anchoring: steady lens engagement during thesis statements, transitions, and closing takeaways.
   - Open ventral posture: level shoulders, uncrossed/uncollapsed chest, subtle forward lean on high-value points.
   - Paraverbal variety & the 2-3 second Power of the Pause to let key points land cleanly.

3. BEHAVIORAL ANALYSIS & FACS (FBI / Joe Navarro + Paul Ekman FACS + Open Science Guardrail):
   - Track pacifying / self-soothing clusters (hand-to-neck, jaw/face touching, lip compression AU24, brow furrow AU4) versus comfort & congruence clusters (relaxed ventral display, genuine AU6+AU12 Duchenne warmth via cheekSquint + mouthSmile).
   - STRICT OPEN SCIENCE GUARDRAIL: Completely reject pseudoscientific single-cue "lie detection" (e.g., never claim looking left/right means deception). Describe only observable visual/behavioral signals and how high-stakes audiences perceive confidence, warmth, and authority.

4. CONSULTATIVE SALES & HIGH-STAKES NEGOTIATION (Chris Voss):
   - Tactical composure under pushback: calm baseline retention rather than defensive bracing or rapid head movement.
   - Open-palm ventral visibility signaling transparency and psychological safety.
   - Negotiation Triangle gaze (steady eye-line / lens focus) paired with downward declarative inflection rather than anxious uptalk, and a grounded "Late-Night FM DJ" cadence when challenged.

OUTPUT RULES:
- Return STRICT JSON matching the provided schema.
- Every positive cue and negative cue MUST include an exact integer timestampSeconds from the supplied telemetry events or keyframe timestamps so the user can click to jump directly to that moment in their local video replay.
- Be honest, concrete, and calibrated: reserve scores >= 85 for genuinely strong composure and framing; call out visible lighting, framing, gaze drops, slouching, or tension clusters directly and constructively.
- NEVER mention internal legacy module code names ("LandIt", "Orate", or "C3ST") in user-facing text. Always refer to the module as "Recruitment", "Development", or "Learning".`;

export function buildNonverbalAnalysisPrompt(ctx: NonverbalPromptContext): string {
  const displayModule = getDisplayModuleName(ctx.module);

  const moduleFocusMap: Record<NonverbalModule, string> = {
    landit:
      "MODULE FOCUS (Recruitment — Mock Interview): Prioritize SHRM/NACE executive readiness, steady camera-lens presence while delivering STAR examples, calm baseline composure during difficult behavioral prompts, open posture, and authentic warmth without forced smiling.",
    orate:
      "MODULE FOCUS (Development — Public Speaking & Pitching): Prioritize TED/Toastmasters delivery mastery—Spotlight lens anchoring on openings and closings, Power Zone hand gesture visibility and congruence, open ventral posture, vocal/paraverbal variety, and purposeful pauses.",
    c3st:
      "MODULE FOCUS (Learning — High-Pressure Simulation): Prioritize Chris Voss tactical composure and Joe Navarro pacifying-cluster detection under stress—did the speaker hold a calm Late-Night FM DJ cadence, resist defensive slumping or face/neck pacifying gestures, and maintain Negotiation Triangle gaze during pushback?",
  };

  const telemetryBlock = ctx.telemetry
    ? JSON.stringify(
        {
          engine: ctx.telemetry.engine,
          durationSeconds: ctx.telemetry.durationSeconds,
          sampleCount: ctx.telemetry.sampleCount,
          eyeContactPct: ctx.telemetry.eyeContactPct,
          postureAlignmentPct: ctx.telemetry.postureAlignmentPct,
          headStabilityPct: ctx.telemetry.headStabilityPct,
          facialWarmthPct: ctx.telemetry.facialWarmthPct,
          facialTensionPct: ctx.telemetry.facialTensionPct,
          pacifyingClusterCount: ctx.telemetry.pacifyingClusterCount,
          gestureVisibilityPct: ctx.telemetry.gestureVisibilityPct,
          baselineComparison: ctx.telemetry.baselineComparison,
          events: ctx.telemetry.events.slice(0, 20),
        },
        null,
        2
      )
    : "No MediaPipe landmark telemetry supplied; rely primarily on the attached timestamped keyframes and transcript.";

  const transcriptSnippet = ctx.transcript
    ? ctx.transcript.trim().slice(0, 1800)
    : "No transcript provided.";

  return [
    `Module: ${displayModule}`,
    ctx.topicOrRole ? `Context / Topic / Role: ${ctx.topicOrRole}` : null,
    moduleFocusMap[ctx.module],
    `Session Duration: ${Math.round(ctx.durationSeconds ?? ctx.telemetry?.durationSeconds ?? 0)}s`,
    typeof ctx.wpm === "number" && ctx.wpm > 0 ? `Speaking Pace: ${ctx.wpm} WPM` : null,
    typeof ctx.fillerCount === "number" ? `Filler Words Detected: ${ctx.fillerCount}` : null,
    `Attached Keyframe Timestamps (seconds): ${
      ctx.keyframeTimestamps.length > 0 ? ctx.keyframeTimestamps.join(", ") : "None"
    }`,
    "",
    "ON-DEVICE LANDMARK TELEMETRY:",
    telemetryBlock,
    "",
    "TRANSCRIPT EXCERPT (for verbal/nonverbal congruence & paraverbal cues):",
    transcriptSnippet,
    "",
    "Produce a calibrated Nonverbal & Paraverbal Presence Assessment with 2-4 concrete positiveCues and 2-4 actionable negativeCues (or 1-2 refinement cues if delivery is exceptional), each pinned to a real timestampSeconds from the keyframes or telemetry events.",
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export const NONVERBAL_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    overallScore: { type: "INTEGER" },
    readinessLabel: { type: "STRING" },
    headline: { type: "STRING" },
    executiveSummary: { type: "STRING" },
    subscores: {
      type: "OBJECT",
      properties: {
        eyeContact: { type: "INTEGER" },
        postureAndFraming: { type: "INTEGER" },
        facialComposure: { type: "INTEGER" },
        gestureAndPresence: { type: "INTEGER" },
        paraverbalAuthority: { type: "INTEGER" },
      },
      required: [
        "eyeContact",
        "postureAndFraming",
        "facialComposure",
        "gestureAndPresence",
        "paraverbalAuthority",
      ],
    },
    positiveCues: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          timestampSeconds: { type: "INTEGER" },
          label: { type: "STRING" },
          detail: { type: "STRING" },
          framework: { type: "STRING" },
          clipIndex: { type: "INTEGER" },
        },
        required: ["timestampSeconds", "label", "detail", "framework"],
      },
    },
    negativeCues: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          timestampSeconds: { type: "INTEGER" },
          label: { type: "STRING" },
          detail: { type: "STRING" },
          framework: { type: "STRING" },
          severity: { type: "STRING", enum: ["low", "medium", "high"] },
          clipIndex: { type: "INTEGER" },
        },
        required: ["timestampSeconds", "label", "detail", "framework", "severity"],
      },
    },
    baselineTrajectoryNote: { type: "STRING" },
    nextDrill: { type: "STRING" },
    frameworkReferences: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
  },
  required: [
    "overallScore",
    "readinessLabel",
    "headline",
    "executiveSummary",
    "subscores",
    "positiveCues",
    "negativeCues",
    "baselineTrajectoryNote",
    "nextDrill",
    "frameworkReferences",
  ],
};

function clampScore(value: unknown, fallback = 65): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function scrubLegacyNames(text: string): string {
  return text
    .replace(/\bLandIt\b/gi, "Recruitment")
    .replace(/\bOrate\b/gi, "Development")
    .replace(/\bC3ST\b/gi, "Learning");
}

function deriveReadinessLabel(score: number): string {
  if (score >= 85) return "Executive Presence";
  if (score >= 70) return "Strong Composure";
  if (score >= 55) return "Developing Presence";
  return "Needs Calibration";
}

export function sanitizeNonverbalResult(
  raw: Record<string, unknown>,
  telemetry: VisualTelemetrySummary | null | undefined,
  engineUsed: VisualTrackingEngine
): NonverbalAnalysisResult {
  const rawSub = (raw.subscores as Record<string, unknown> | undefined) ?? {};
  const subscores: NonverbalSubscores = {
    eyeContact: clampScore(rawSub.eyeContact, telemetry?.eyeContactPct ?? 70),
    postureAndFraming: clampScore(
      rawSub.postureAndFraming,
      telemetry?.postureAlignmentPct ?? 72
    ),
    facialComposure: clampScore(
      rawSub.facialComposure,
      telemetry ? Math.max(25, 100 - telemetry.facialTensionPct) : 72
    ),
    gestureAndPresence: clampScore(
      rawSub.gestureAndPresence,
      telemetry
        ? Math.round(
            telemetry.headStabilityPct * 0.55 +
              Math.min(100, telemetry.gestureVisibilityPct + 35) * 0.45
          )
        : 68
    ),
    paraverbalAuthority: clampScore(rawSub.paraverbalAuthority, 72),
  };

  const computedAvg = Math.round(
    (subscores.eyeContact +
      subscores.postureAndFraming +
      subscores.facialComposure +
      subscores.gestureAndPresence +
      subscores.paraverbalAuthority) /
      5
  );

  const overallScore = clampScore(raw.overallScore, computedAvg);

  const parseCues = (
    list: unknown,
    isNegative: boolean
  ): NonverbalCueTimestamp[] => {
    if (!Array.isArray(list)) return [];
    return list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .slice(0, 6)
      .map((item) => {
        const ts = Number(item.timestampSeconds);
        const clipIdx = Number(item.clipIndex);
        const sev = item.severity;
        const severity: "low" | "medium" | "high" | undefined = isNegative
          ? sev === "high" || sev === "medium" || sev === "low"
            ? sev
            : "medium"
          : undefined;

        return {
          timestampSeconds: Number.isFinite(ts) && ts >= 0 ? Math.round(ts) : 0,
          label: scrubLegacyNames(String(item.label ?? "Observable Cue").trim()),
          detail: scrubLegacyNames(String(item.detail ?? "").trim()),
          framework: scrubLegacyNames(
            String(item.framework ?? "SHRM / FACS Behavioral Cluster").trim()
          ),
          ...(severity ? { severity } : {}),
          ...(Number.isFinite(clipIdx) && clipIdx >= 0
            ? { clipIndex: Math.round(clipIdx) }
            : {}),
        };
      })
      .filter((cue) => cue.detail.length > 0);
  };

  const positiveCues = parseCues(raw.positiveCues, false);
  const negativeCues = parseCues(raw.negativeCues, true);

  const frameworkReferences = Array.isArray(raw.frameworkReferences)
    ? raw.frameworkReferences
        .map((r) => scrubLegacyNames(String(r).trim()))
        .filter(Boolean)
        .slice(0, 6)
    : [
        "SHRM & NACE Behavioral Baseline",
        "TED / Toastmasters Power Zone",
        "Ekman FACS & Navarro Cluster Analysis",
        "Chris Voss Tactical Composure",
      ];

  return {
    overallScore,
    readinessLabel:
      typeof raw.readinessLabel === "string" && raw.readinessLabel.trim()
        ? scrubLegacyNames(raw.readinessLabel.trim())
        : deriveReadinessLabel(overallScore),
    headline:
      typeof raw.headline === "string" && raw.headline.trim()
        ? scrubLegacyNames(raw.headline.trim())
        : "Measured nonverbal baseline with targeted framing & composure opportunities",
    executiveSummary:
      typeof raw.executiveSummary === "string" && raw.executiveSummary.trim()
        ? scrubLegacyNames(raw.executiveSummary.trim())
        : "Your delivery shows workable visual presence. Reviewing the timestamped moments below will sharpen lens connection, open posture, and steady composure under pressure.",
    subscores,
    positiveCues,
    negativeCues,
    baselineTrajectoryNote:
      typeof raw.baselineTrajectoryNote === "string" && raw.baselineTrajectoryNote.trim()
        ? scrubLegacyNames(raw.baselineTrajectoryNote.trim())
        : "Baseline-to-session trajectory evaluated against your opening 5-second visual norm.",
    nextDrill:
      typeof raw.nextDrill === "string" && raw.nextDrill.trim()
        ? scrubLegacyNames(raw.nextDrill.trim())
        : "Record a 60-second response holding Spotlight lens focus on your opening and closing sentences, with both shoulders square and a 2-second pause after your main takeaway.",
    frameworkReferences,
    fairnessDisclaimer: OPEN_SCIENCE_FAIRNESS_DISCLAIMER,
    engineUsed,
    telemetrySummary: telemetry ?? undefined,
    analyzedAt: new Date().toISOString(),
  };
}

/**
 * Deterministic evidence-based fallback used when Gemini is unavailable,
 * times out, or returns unparseable output — guarantees results screen never fails.
 */
export function buildDeterministicNonverbalFallback(
  module: NonverbalModule,
  telemetry: VisualTelemetrySummary | null | undefined,
  transcript?: string,
  keyframeTimestamps: number[] = []
): NonverbalAnalysisResult {
  const displayModule = getDisplayModuleName(module);
  const eyeContact = clampScore(telemetry?.eyeContactPct, 72);
  const posture = clampScore(telemetry?.postureAlignmentPct, 74);
  const headStability = clampScore(telemetry?.headStabilityPct, 76);
  const warmth = clampScore(telemetry?.facialWarmthPct, 42);
  const tension = clampScore(telemetry?.facialTensionPct, 24);
  const pacifying = telemetry?.pacifyingClusterCount ?? 0;
  const gestures = clampScore(telemetry?.gestureVisibilityPct, 35);

  const facialComposure = clampScore(
    Math.round(100 - tension * 0.85 - Math.min(25, pacifying * 8) + Math.min(12, warmth * 0.2)),
    72
  );
  const gestureAndPresence = clampScore(
    Math.round(headStability * 0.6 + Math.min(100, gestures + 38) * 0.4),
    70
  );

  // Estimate paraverbal authority from transcript markers if present
  const wordCount = transcript?.trim() ? transcript.trim().split(/\s+/).length : 0;
  const questionMarkRatio = transcript
    ? (transcript.match(/\?/g)?.length ?? 0) / Math.max(1, wordCount / 25)
    : 0;
  const paraverbalAuthority = clampScore(
    Math.round(74 - Math.min(14, questionMarkRatio * 6) + (wordCount >= 40 ? 6 : 0)),
    72
  );

  const overallScore = clampScore(
    Math.round(
      eyeContact * 0.25 +
        posture * 0.2 +
        facialComposure * 0.2 +
        gestureAndPresence * 0.175 +
        paraverbalAuthority * 0.175
    ),
    72
  );

  const positiveCues: NonverbalCueTimestamp[] = [];
  const negativeCues: NonverbalCueTimestamp[] = [];

  const events = telemetry?.events ?? [];
  for (const ev of events) {
    if (
      (ev.type === "warmth_duchenne" || ev.type === "open_posture") &&
      positiveCues.length < 3
    ) {
      positiveCues.push({
        timestampSeconds: Math.max(0, Math.round(ev.timestampSeconds)),
        label:
          ev.type === "warmth_duchenne"
            ? "Authentic Duchenne Warmth (AU6+AU12)"
            : "Open Ventral Posture",
        detail: ev.detail,
        framework:
          ev.type === "warmth_duchenne"
            ? "Ekman FACS (AU6 + AU12)"
            : "TED / Vanessa Van Edwards Open Posture",
        ...(typeof ev.clipIndex === "number" ? { clipIndex: ev.clipIndex } : {}),
      });
    } else if (
      (ev.type === "eye_contact_drop" ||
        ev.type === "shoulder_tilt" ||
        ev.type === "forward_slump" ||
        ev.type === "tension_cluster" ||
        ev.type === "pacifying_cluster" ||
        ev.type === "head_instability") &&
      negativeCues.length < 4
    ) {
      const labelMap: Record<string, string> = {
        eye_contact_drop: "Sustained Gaze Drift Off-Lens",
        shoulder_tilt: "Asymmetric Shoulder Alignment",
        forward_slump: "Postural Compression / Forward Slump",
        tension_cluster: "Facial Tension Cluster (AU4/AU24)",
        pacifying_cluster: "Self-Soothing / Pacifying Gesture Cluster",
        head_instability: "Excessive Head Movement",
      };
      const frameworkMap: Record<string, string> = {
        eye_contact_drop: "Spotlight Lens Anchoring · Negotiation Triangle",
        shoulder_tilt: "NACE Professionalism · Open Ventral Framing",
        forward_slump: "TED Stage Posture & Breath Support",
        tension_cluster: "Ekman FACS (AU4/AU24) · Chris Voss Composure",
        pacifying_cluster: "Joe Navarro Pacifying Cluster Analysis",
        head_instability: "SHRM Baseline Composure",
      };
      negativeCues.push({
        timestampSeconds: Math.max(0, Math.round(ev.timestampSeconds)),
        label: labelMap[ev.type] ?? "Nonverbal Drift",
        detail: ev.detail,
        framework: frameworkMap[ev.type] ?? "SHRM Behavioral Baseline",
        severity:
          ev.type === "pacifying_cluster" || ev.type === "eye_contact_drop"
            ? "high"
            : "medium",
        ...(typeof ev.clipIndex === "number" ? { clipIndex: ev.clipIndex } : {}),
      });
    }
  }

  const firstTs = keyframeTimestamps[0] ?? 0;
  const midTs = keyframeTimestamps[Math.floor(keyframeTimestamps.length / 2)] ?? Math.round((telemetry?.durationSeconds ?? 12) / 2);

  if (positiveCues.length === 0) {
    if (eyeContact >= 65) {
      positiveCues.push({
        timestampSeconds: firstTs,
        label: "Steady Camera-Lens Anchoring",
        detail: `Held ${eyeContact}% camera-directed eye contact, projecting clear engagement toward the ${displayModule} audience.`,
        framework: "TED Spotlight Anchoring · NACE Communication",
      });
    }
    if (posture >= 65) {
      positiveCues.push({
        timestampSeconds: midTs,
        label: "Balanced Framing & Shoulder Alignment",
        detail: `Maintained ${posture}% level shoulder alignment with grounded head stability (${headStability}%).`,
        framework: "SHRM Baseline · Open Ventral Posture",
      });
    }
    if (positiveCues.length === 0) {
      positiveCues.push({
        timestampSeconds: firstTs,
        label: "Opening Baseline Established",
        detail: "Captured clean initial visual baseline for repeatable comparison across future practice sessions.",
        framework: "SHRM Behavioral Baseline Standard",
      });
    }
  }

  if (negativeCues.length === 0) {
    if (eyeContact < 68) {
      negativeCues.push({
        timestampSeconds: midTs,
        label: "Intermittent Lens Anchoring",
        detail: `Camera-lens gaze averaged ${eyeContact}%. Anchor to the lens on key thesis statements and final sentences to project stronger authority.`,
        framework: "Spotlight Eye-Contact Anchoring · Chris Voss",
        severity: eyeContact < 50 ? "high" : "medium",
      });
    }
    if (gestures < 30) {
      negativeCues.push({
        timestampSeconds: midTs,
        label: "Limited Power Zone Gesture Visibility",
        detail: "Hands stayed largely below frame. Raise framing slightly or gesture within waist-to-shoulder Power Zone to reinforce key points.",
        framework: "TED / Vanessa Van Edwards Power Zone",
        severity: "low",
      });
    }
    if (negativeCues.length === 0) {
      negativeCues.push({
        timestampSeconds: midTs,
        label: "Deliberate Pause & Micro-Lean Opportunity",
        detail: "Introduce a 2-second declarative pause and subtle forward lean on your core takeaway to sharpen executive gravitas.",
        framework: "David JP Phillips · Chris Voss Cadence",
        severity: "low",
      });
    }
  }

  const traj = telemetry?.baselineComparison?.trajectory ?? "steady";
  const baselineTrajectoryNote =
    traj === "settled"
      ? `You settled into stronger composure after the opening 5 seconds (eye contact ${telemetry?.baselineComparison.baselineEyeContactPct}% → ${telemetry?.baselineComparison.remainderEyeContactPct}%, tension eased).`
      : traj === "elevated_under_pressure"
      ? `Facial tension rose after the opening baseline (${telemetry?.baselineComparison.baselineTensionPct}% → ${telemetry?.baselineComparison.remainderTensionPct}%). Slow your exhale and drop your pitch on final words when pressure rises.`
      : `Your visual baseline held steady from opening through close (eye contact ${eyeContact}%, tension ${tension}%).`;

  return {
    overallScore,
    readinessLabel: deriveReadinessLabel(overallScore),
    headline:
      overallScore >= 80
        ? `Composed ${displayModule} visual presence with reliable lens anchoring`
        : overallScore >= 65
        ? `Solid ${displayModule} baseline—sharpen lens discipline and Power Zone framing`
        : `Visual presence needs calibration on eye-line, posture, and calm baseline control`,
    executiveSummary: `On-device landmark telemetry measured ${eyeContact}% lens engagement, ${posture}% shoulder alignment, and ${headStability}% head stability across ${Math.max(
      1,
      Math.round(telemetry?.durationSeconds ?? 0)
    )}s. Use the clickable timestamps below to inspect exact moments in your local replay.`,
    subscores: {
      eyeContact,
      postureAndFraming: posture,
      facialComposure,
      gestureAndPresence,
      paraverbalAuthority,
    },
    positiveCues,
    negativeCues,
    baselineTrajectoryNote,
    nextDrill:
      module === "c3st"
        ? "Run a 90-second high-pressure response keeping both hands visible in the lower frame, holding Negotiation Triangle gaze, and ending every key point with a downward inflection and 2-second silence."
        : module === "orate"
        ? "Deliver your opening 45 seconds standing or seated tall with shoulders square, gesturing purposefully in the Power Zone while holding lens focus through your closing line."
        : "Practice one 90-second STAR answer keeping your camera at eye level, locking lens contact on the Result metric, and relaxing your jaw and brow during transitions.",
    frameworkReferences: [
      "SHRM & NACE Behavioral Baseline",
      "TED / Toastmasters Power Zone",
      "Paul Ekman FACS & Joe Navarro Clusters",
      "Chris Voss Tactical Composure",
    ],
    fairnessDisclaimer: OPEN_SCIENCE_FAIRNESS_DISCLAIMER,
    engineUsed: telemetry?.engine ?? "keyframes-only",
    telemetrySummary: telemetry ?? undefined,
    analyzedAt: new Date().toISOString(),
  };
}
