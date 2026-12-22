// ─────────────────────────────────────────────────────────────────────────────
// components/sessions/NonverbalReportCard.tsx
//
// Displays structured Nonverbal & Paraverbal Presence Coaching from Presenz's
// 4-pillar brain (SHRM/NACE · TED/Toastmasters · FACS/Navarro · Chris Voss).
//
// Every positive & negative cue renders a clickable JetBrains Mono timestamp
// button that seeks <LocalPlaybackPlayer /> directly to that second.
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import {
  Eye,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Target,
  ShieldCheck,
  Play,
  Activity,
} from "lucide-react";
import type { NonverbalAnalysisResult } from "@/lib/nonverbal-brain";
import { formatTimestamp } from "@/lib/local-recordings";

export interface NonverbalReportCardProps {
  analysis: NonverbalAnalysisResult | null | undefined;
  loading?: boolean;
  onSeekTimestamp?: (seconds: number, clipIndex?: number) => void;
  hasLocalPlayback?: boolean;
}

function scoreColorClass(score: number): string {
  if (score >= 80) return "text-cleared";
  if (score >= 60) return "text-alert";
  return "text-flag";
}

function scoreBarClass(score: number): string {
  if (score >= 80) return "bg-cleared";
  if (score >= 60) return "bg-alert";
  return "bg-flag";
}

function engineDisplayLabel(engine: string): string {
  switch (engine) {
    case "hybrid-vision":
      return "Hybrid Landmarks + Vision";
    case "mediapipe":
      return "On-Device Landmarks";
    case "keyframes-only":
      return "Vision Keyframes";
    default:
      return "Visual Presence";
  }
}

export default function NonverbalReportCard({
  analysis,
  loading = false,
  onSeekTimestamp,
  hasLocalPlayback = true,
}: NonverbalReportCardProps) {
  if (loading && !analysis) {
    return (
      <section aria-label="Nonverbal Presence Analysis">
        <div className="rounded-2xl border border-signal/25 bg-chamber/65 overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-signal via-depth to-signal/30" />
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center shrink-0">
                <Sparkles size={16} className="text-signal animate-pulse" />
              </div>
              <div>
                <p className="text-signal text-xs font-black uppercase tracking-widest">
                  Analyzing Nonverbal &amp; Visual Presence
                </p>
                <p className="text-edge/65 text-xs mt-0.5">
                  Evaluating eye-line anchoring, posture, FACS facial clusters, and baseline composure…
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 animate-pulse">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-xl bg-obsidian/50 border border-edge/10"
                />
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!analysis) return null;

  const subscoreItems = [
    { label: "Eye Contact", value: analysis.subscores.eyeContact },
    { label: "Posture & Frame", value: analysis.subscores.postureAndFraming },
    { label: "Facial Composure", value: analysis.subscores.facialComposure },
    { label: "Gestures & Zone", value: analysis.subscores.gestureAndPresence },
    { label: "Paraverbal Tone", value: analysis.subscores.paraverbalAuthority },
  ];

  return (
    <section aria-label="Nonverbal Presence Analysis" className="space-y-3">
      <div className="rounded-2xl border border-signal/25 bg-chamber/65 overflow-hidden shadow-xl">
        {/* Top Signal Accent Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-signal via-depth to-signal/30" />

        <div className="p-5 sm:p-6 space-y-6">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-signal text-[11px] font-black uppercase tracking-widest">
                  <Eye size={13} />
                  Nonverbal &amp; Body-Language Intelligence
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-obsidian/70 border border-edge/15 text-edge/70">
                  {engineDisplayLabel(analysis.engineUsed)}
                </span>
              </div>

              <h3 className="text-clean text-lg sm:text-xl font-black leading-snug tracking-tight">
                {analysis.headline}
              </h3>

              <p className="text-edge/85 text-sm leading-relaxed">
                {analysis.executiveSummary}
              </p>
            </div>

            {/* Overall Score Pill */}
            <div className="shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-2 rounded-xl bg-obsidian/70 border border-edge/15 px-4 py-3">
              <div className="flex items-baseline gap-1">
                <span
                  className={`text-3xl font-black font-mono tabular-nums ${scoreColorClass(
                    analysis.overallScore
                  )}`}
                >
                  {analysis.overallScore}
                </span>
                <span className="text-edge/45 text-xs font-mono">/100</span>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-signal/15 text-signal border border-signal/30">
                {analysis.readinessLabel}
              </span>
            </div>
          </div>

          {/* 5-Pillar Nonverbal Subscores */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {subscoreItems.map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-obsidian/65 border border-edge/10 p-3 flex flex-col gap-2 min-w-0"
              >
                <span className="text-edge/60 text-[10px] font-semibold uppercase tracking-wider truncate">
                  {item.label}
                </span>
                <div className="flex items-baseline gap-1">
                  <span
                    className={`text-xl font-black font-mono tabular-nums ${scoreColorClass(
                      item.value
                    )}`}
                  >
                    {item.value}
                  </span>
                  <span className="text-edge/35 text-[10px] font-mono">/100</span>
                </div>
                <div className="h-1 w-full rounded-full bg-edge/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${scoreBarClass(item.value)}`}
                    style={{ width: `${Math.min(100, Math.max(0, item.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Baseline Trajectory Note */}
          {analysis.baselineTrajectoryNote && (
            <div className="rounded-xl border border-edge/12 bg-obsidian/55 px-4 py-3 flex items-start gap-3">
              <Activity size={15} className="text-signal shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-edge/55 text-[10px] font-bold uppercase tracking-widest mb-0.5">
                  Opening 5s Baseline Trajectory
                </span>
                <p className="text-edge/85 text-xs sm:text-sm leading-relaxed">
                  {analysis.baselineTrajectoryNote}
                </p>
              </div>
            </div>
          )}

          {/* Positive vs. Negative Timestamped Cues */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* POSITIVE CUES */}
            <div className="rounded-xl border border-cleared/20 bg-cleared/5 p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-cleared/15">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-cleared shrink-0" />
                  <h4 className="text-cleared text-xs font-black uppercase tracking-widest">
                    Positive Nonverbal Cues
                  </h4>
                </div>
                <span className="font-mono text-[11px] font-bold text-cleared/80 tabular-nums">
                  {analysis.positiveCues.length}
                </span>
              </div>

              {analysis.positiveCues.length > 0 ? (
                <ul className="space-y-3">
                  {analysis.positiveCues.map((cue, idx) => (
                    <li
                      key={`pos-${idx}-${cue.timestampSeconds}`}
                      className="rounded-xl bg-obsidian/70 border border-cleared/15 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-clean text-sm font-bold leading-snug">
                          {cue.label}
                        </span>
                        {onSeekTimestamp ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSeekTimestamp(cue.timestampSeconds, cue.clipIndex)
                            }
                            title={
                              hasLocalPlayback
                                ? `Jump replay to ${formatTimestamp(cue.timestampSeconds)}`
                                : `Observed at ${formatTimestamp(cue.timestampSeconds)}`
                            }
                            className="shrink-0 inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-cleared/15 hover:bg-cleared/25 border border-cleared/30 text-cleared font-mono text-[11px] font-bold transition-colors"
                          >
                            <Play size={10} className="fill-current" />
                            {formatTimestamp(cue.timestampSeconds)}
                          </button>
                        ) : (
                          <span className="shrink-0 font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-cleared/15 text-cleared border border-cleared/25">
                            {formatTimestamp(cue.timestampSeconds)}
                          </span>
                        )}
                      </div>
                      <p className="text-edge/80 text-xs leading-relaxed">
                        {cue.detail}
                      </p>
                      <span className="inline-block font-mono text-[10px] text-edge/55 uppercase tracking-wider">
                        {cue.framework}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-edge/50 text-xs italic">
                  No positive visual cues logged for this clip.
                </p>
              )}
            </div>

            {/* NEGATIVE / IMPROVEMENT CUES */}
            <div className="rounded-xl border border-alert/20 bg-alert/5 p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-alert/15">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={15} className="text-alert shrink-0" />
                  <h4 className="text-alert text-xs font-black uppercase tracking-widest">
                    Corrections &amp; Priority Cues
                  </h4>
                </div>
                <span className="font-mono text-[11px] font-bold text-alert/80 tabular-nums">
                  {analysis.negativeCues.length}
                </span>
              </div>

              {analysis.negativeCues.length > 0 ? (
                <ul className="space-y-3">
                  {analysis.negativeCues.map((cue, idx) => {
                    const isHigh = cue.severity === "high";
                    return (
                      <li
                        key={`neg-${idx}-${cue.timestampSeconds}`}
                        className={`rounded-xl bg-obsidian/70 border p-3.5 space-y-2 ${
                          isHigh ? "border-flag/25" : "border-alert/15"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <span className="text-clean text-sm font-bold leading-snug block">
                              {cue.label}
                            </span>
                            {isHigh && (
                              <span className="inline-block font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-flag/15 text-flag border border-flag/30 font-bold">
                                High Priority
                              </span>
                            )}
                          </div>
                          {onSeekTimestamp ? (
                            <button
                              type="button"
                              onClick={() =>
                                onSeekTimestamp(cue.timestampSeconds, cue.clipIndex)
                              }
                              title={
                                hasLocalPlayback
                                  ? `Jump replay to ${formatTimestamp(cue.timestampSeconds)}`
                                  : `Observed at ${formatTimestamp(cue.timestampSeconds)}`
                              }
                              className={`shrink-0 inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg border font-mono text-[11px] font-bold transition-colors ${
                                isHigh
                                  ? "bg-flag/15 hover:bg-flag/25 border-flag/35 text-flag"
                                  : "bg-alert/15 hover:bg-alert/25 border-alert/35 text-alert"
                              }`}
                            >
                              <Play size={10} className="fill-current" />
                              {formatTimestamp(cue.timestampSeconds)}
                            </button>
                          ) : (
                            <span
                              className={`shrink-0 font-mono text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                                isHigh
                                  ? "bg-flag/15 text-flag border-flag/30"
                                  : "bg-alert/15 text-alert border-alert/30"
                              }`}
                            >
                              {formatTimestamp(cue.timestampSeconds)}
                            </span>
                          )}
                        </div>
                        <p className="text-edge/80 text-xs leading-relaxed">
                          {cue.detail}
                        </p>
                        <span className="inline-block font-mono text-[10px] text-edge/55 uppercase tracking-wider">
                          {cue.framework}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-edge/50 text-xs italic">
                  No major nonverbal distractions detected.
                </p>
              )}
            </div>
          </div>

          {/* Next Drill Callout */}
          {analysis.nextDrill && (
            <div className="rounded-xl border border-signal/25 bg-obsidian/70 p-4 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-signal/15 border border-signal/25 flex items-center justify-center shrink-0 mt-0.5">
                <Target size={15} className="text-signal" />
              </div>
              <div className="space-y-1 min-w-0">
                <span className="block text-signal text-[11px] font-black uppercase tracking-widest">
                  Recommended Physical &amp; Paraverbal Drill
                </span>
                <p className="text-clean/90 text-sm leading-relaxed">
                  {analysis.nextDrill}
                </p>
              </div>
            </div>
          )}

          {/* Open Science & Neurodiversity/Cultural Fairness Footer */}
          <div className="pt-2 border-t border-edge/10 flex items-start gap-2 text-[11px] text-edge/55 leading-relaxed">
            <ShieldCheck size={14} className="text-signal/80 shrink-0 mt-0.5" />
            <p>{analysis.fairnessDisclaimer}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
