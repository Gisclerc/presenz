// ─────────────────────────────────────────────────────────────────────────────
// components/sessions/CameraOptInControl.tsx
//
// Strictly OPT-IN camera toggle (OFF by default) + optional "Quick Framing Check"
// modal shown ONLY on setup/briefing screens.
//
// Guarantees:
//  - Zero camera requests while toggle is OFF.
//  - Quick Framing Check preview stream stops immediately on modal close or
//    when session starts (forceClose).
//  - Exports <CameraMonitoringBadge /> for active sessions (ZERO PiP / self-view).
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  ShieldCheck,
  X,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

export interface CameraOptInControlProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  /** Force-closes Quick Framing Check modal immediately when session starts */
  forceCloseModal?: boolean;
  /** Optional accent color override (defaults to Signal #1A6EFF) */
  accentHex?: string;
}

export default function CameraOptInControl({
  enabled,
  onChange,
  forceCloseModal = false,
  accentHex = "#1A6EFF",
}: CameraOptInControlProps) {
  const [framingOpen, setFramingOpen] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewReady, setPreviewReady] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewStreamRef = useRef<MediaStream | null>(null);

  const stopPreviewStream = useCallback(() => {
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {}
    }
    if (previewStreamRef.current) {
      previewStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      previewStreamRef.current = null;
    }
    setPreviewReady(false);
  }, []);

  const closeModal = useCallback(() => {
    stopPreviewStream();
    setFramingOpen(false);
    setPreviewError(null);
  }, [stopPreviewStream]);

  // Immediately close modal and stop preview stream if session begins or toggle turns OFF
  useEffect(() => {
    if (forceCloseModal || !enabled) {
      stopPreviewStream();
      setFramingOpen(false);
      setPreviewError(null);
    }
  }, [forceCloseModal, enabled, stopPreviewStream]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPreviewStream();
    };
  }, [stopPreviewStream]);

  // Start temporary framing preview ONLY when modal is open
  useEffect(() => {
    if (!framingOpen) return;

    let cancelled = false;
    setPreviewError(null);
    setPreviewReady(false);

    const startPreview = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setPreviewError("Camera preview is not supported in this browser.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 360 },
            frameRate: { ideal: 15, max: 20 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        previewStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          if (!cancelled) setPreviewReady(true);
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setPreviewError(
            "Camera permission denied. Allow camera access in your browser bar to check framing."
          );
        } else if (name === "NotFoundError") {
          setPreviewError("No camera detected on this device.");
        } else {
          setPreviewError("Could not start camera preview. Check device permissions.");
        }
      }
    };

    void startPreview();

    return () => {
      cancelled = true;
      stopPreviewStream();
    };
  }, [framingOpen, stopPreviewStream]);

  return (
    <div className="rounded-2xl border border-edge/15 bg-chamber/70 p-4 sm:p-5 space-y-3">
      {/* Main Opt-in Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
              enabled
                ? "bg-signal/15 border-signal/40 text-signal"
                : "bg-obsidian/60 border-edge/15 text-edge/60"
            }`}
            style={
              enabled
                ? {
                    backgroundColor: `${accentHex}1F`,
                    borderColor: `${accentHex}55`,
                    color: accentHex,
                  }
                : undefined
            }
          >
            {enabled ? <Camera size={18} /> : <CameraOff size={18} />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-clean text-sm font-bold leading-snug">
                Visual Body-Language Analysis
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-edge/20 text-edge/70 bg-obsidian/60">
                Optional
              </span>
            </div>
            <p className="text-edge/75 text-xs leading-relaxed mt-1">
              Measures eye-line anchoring, posture, facial composure, and Power Zone gestures.
              Self-view stays hidden while you speak so you never feel self-conscious.
            </p>
          </div>
        </div>

        {/* Accessible 44px-tall switch button */}
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Enable optional visual body-language analysis"
          onClick={() => onChange(!enabled)}
          className="shrink-0 min-h-[44px] min-w-[56px] flex items-center justify-center focus:outline-none"
        >
          <span
            className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${
              enabled
                ? "bg-signal border-signal"
                : "bg-obsidian border-edge/25"
            }`}
            style={
              enabled
                ? { backgroundColor: accentHex, borderColor: accentHex }
                : undefined
            }
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-clean shadow transition-transform ${
                enabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Privacy + Quick Framing Check bar when opted IN */}
      {enabled && (
        <div className="pt-3 border-t border-edge/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-edge/70">
            <span className="inline-flex items-center gap-1.5">
              <EyeOff size={12} className="text-cleared shrink-0" />
              Zero live self-view during practice
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-signal shrink-0" />
              Replay stored locally on your device (~3 MB/min)
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFramingOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-signal/35 bg-signal/10 hover:bg-signal/20 text-clean text-xs font-semibold transition-colors shrink-0"
          >
            <Eye size={14} className="text-signal" />
            Quick Framing Check
          </button>
        </div>
      )}

      {/* Quick Framing Check Modal (setup/briefing screen ONLY) */}
      {framingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Framing Check"
          className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-edge/20 bg-chamber overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-edge/10">
              <div>
                <h3 className="text-clean text-sm font-bold">Quick Framing Check</h3>
                <p className="text-edge/60 text-xs mt-0.5">
                  Auto-closes the moment your session begins
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close framing check"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-edge/60 hover:text-clean hover:bg-white/5 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Video preview container with framing guide */}
              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-obsidian border border-edge/15 flex items-center justify-center">
                {previewError ? (
                  <div className="p-4 text-center space-y-2">
                    <AlertCircle size={22} className="text-flag mx-auto" />
                    <p className="text-edge/80 text-xs leading-relaxed">
                      {previewError}
                    </p>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                    {/* Subtle head & shoulders alignment guide */}
                    {previewReady && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <div className="w-24 h-28 rounded-full border border-dashed border-signal/60 -mt-3" />
                        <div className="w-44 h-12 rounded-t-full border-t border-x border-dashed border-signal/40 mt-1" />
                      </div>
                    )}
                    {!previewReady && (
                      <span className="absolute text-edge/60 text-xs font-mono">
                        Starting camera preview…
                      </span>
                    )}
                  </>
                )}
              </div>

              {/* Framing checklist */}
              <div className="space-y-1.5 text-xs text-edge/80">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-cleared shrink-0" />
                  <span>Camera at eye level with head &amp; shoulders centered</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-cleared shrink-0" />
                  <span>Face evenly lit from the front (avoid bright backlight)</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-cleared shrink-0" />
                  <span>Upper chest visible so Power Zone gestures register</span>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-signal hover:bg-depth text-white font-bold text-sm transition-colors"
              >
                Looks Good — Hide Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Active-Session Zero-PiP Status Badge
// ─────────────────────────────────────────────────────────────────────────────

export function CameraMonitoringBadge({
  active,
  engineStatus,
  compact = false,
}: {
  active: boolean;
  engineStatus?: string;
  compact?: boolean;
}) {
  if (!active) return null;

  const isLoading = engineStatus === "loading";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2 rounded-full border border-cleared/30 bg-cleared/10 text-cleared ${
        compact ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs"
      } font-medium max-w-full`}
    >
      <span className="w-2 h-2 rounded-full bg-cleared animate-pulse shrink-0" />
      <EyeOff size={12} className="shrink-0 opacity-80" />
      <span className="truncate">
        {isLoading
          ? "Camera Monitoring Initializing · Self-view hidden"
          : "Camera Monitoring Active · Self-view hidden"}
      </span>
    </div>
  );
}
