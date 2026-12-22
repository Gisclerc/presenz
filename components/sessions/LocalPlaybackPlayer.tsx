// ─────────────────────────────────────────────────────────────────────────────
// components/sessions/LocalPlaybackPlayer.tsx
//
// Device-local compressed video/audio playback player backed by IndexedDB
// (`presenz-recordings-db`). Supports:
//  - Multi-clip selection (e.g., Q1/Q2/... or Turn 1/2/...)
//  - Programmatic seekTo({ seconds, clipIndex }) from clickable nonverbal cue pills
//  - 1-click Download
//  - Inline-confirmed Delete (ZERO window.confirm / window.alert)
//  - Device storage quota indicator (count / 20 · MB / 150 MB)
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  Trash2,
  Video,
  Volume2,
  HardDrive,
  Check,
  X,
  Play,
} from "lucide-react";
import {
  deleteLocalRecording,
  formatBytes,
  formatTimestamp,
  getRecordingsBySession,
  getStorageStats,
  triggerRecordingDownload,
  type LocalRecordingRecord,
} from "@/lib/local-recordings";

export interface SeekRequest {
  seconds: number;
  clipIndex?: number;
  nonce: number;
}

export interface LocalPlaybackPlayerProps {
  sessionId: string | null | undefined;
  /** Optional external seek trigger from clickable nonverbal cue timestamps */
  seekRequest?: SeekRequest | null;
  /** Increment to force reload from IndexedDB after a newly saved clip */
  refreshKey?: number;
  /** Optional section heading override */
  title?: string;
}

export default function LocalPlaybackPlayer({
  sessionId,
  seekRequest,
  refreshKey = 0,
  title = "Local Session Replay",
}: LocalPlaybackPlayerProps) {
  const [recordings, setRecordings] = useState<LocalRecordingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [storageStats, setStorageStats] = useState<{
    count: number;
    totalBytes: number;
    maxCount: number;
    maxBytes: number;
  } | null>(null);

  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const pendingSeekSecRef = useRef<number | null>(null);

  const loadRecordings = useCallback(async () => {
    if (!sessionId) {
      setRecordings([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [clips, stats] = await Promise.all([
        getRecordingsBySession(sessionId),
        getStorageStats(),
      ]);
      setRecordings(clips);
      setStorageStats(stats);
      setActiveIndex((prev) => (prev >= clips.length ? 0 : prev));
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadRecordings();
  }, [loadRecordings, refreshKey]);

  const activeClip = recordings[activeIndex] ?? null;

  // Manage Blob object URL cleanly
  useEffect(() => {
    if (!activeClip?.blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(activeClip.blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [activeClip]);

  // Apply seek once metadata is ready if switching clips
  const applyPendingSeek = useCallback(() => {
    if (pendingSeekSecRef.current === null || !mediaRef.current) return;
    const targetSec = Math.max(0, pendingSeekSecRef.current);
    pendingSeekSecRef.current = null;
    try {
      const dur = mediaRef.current.duration;
      mediaRef.current.currentTime =
        Number.isFinite(dur) && dur > 0 ? Math.min(targetSec, Math.max(0, dur - 0.25)) : targetSec;
      void mediaRef.current.play().catch(() => {});
    } catch {}
  }, []);

  // Respond to external clickable timestamp seeks
  useEffect(() => {
    if (!seekRequest || recordings.length === 0) return;

    let targetIdx = activeIndex;
    if (typeof seekRequest.clipIndex === "number") {
      const found = recordings.findIndex((r) => r.clipIndex === seekRequest.clipIndex);
      if (found !== -1) {
        targetIdx = found;
      } else if (seekRequest.clipIndex >= 0 && seekRequest.clipIndex < recordings.length) {
        targetIdx = seekRequest.clipIndex;
      }
    }

    if (targetIdx !== activeIndex) {
      pendingSeekSecRef.current = seekRequest.seconds;
      setActiveIndex(targetIdx);
      return;
    }

    if (mediaRef.current) {
      try {
        const dur = mediaRef.current.duration;
        mediaRef.current.currentTime =
          Number.isFinite(dur) && dur > 0
            ? Math.min(seekRequest.seconds, Math.max(0, dur - 0.25))
            : Math.max(0, seekRequest.seconds);
        void mediaRef.current.play().catch(() => {});
        mediaRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch {}
    }
  }, [seekRequest, recordings, activeIndex]);

  const handleConfirmDelete = async (id: string) => {
    setDeleting(true);
    try {
      await deleteLocalRecording(id);
      setConfirmDeleteId(null);
      await loadRecordings();
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return null;
  }

  if (recordings.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Local Session Replay"
      className="rounded-2xl border border-edge/15 bg-chamber/65 overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-edge/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-signal/15 border border-signal/30 flex items-center justify-center shrink-0 text-signal">
            {activeClip?.mediaType === "video" ? (
              <Video size={15} />
            ) : (
              <Volume2 size={15} />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-clean text-sm font-bold truncate">{title}</h3>
            <p className="text-edge/60 text-xs">
              Stored privately on this device ·{" "}
              <span className="font-mono">
                {activeClip ? formatBytes(activeClip.sizeBytes) : ""}
              </span>
              {activeClip && activeClip.durationSeconds > 0 && (
                <>
                  {" · "}
                  <span className="font-mono">
                    {formatTimestamp(activeClip.durationSeconds)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Action buttons: Download + Inline-confirmed Delete */}
        {activeClip && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => triggerRecordingDownload(activeClip)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-edge/20 bg-obsidian/60 hover:border-signal/50 text-clean text-xs font-semibold transition-colors"
            >
              <Download size={14} className="text-signal" />
              Download
            </button>

            {confirmDeleteId === activeClip.id ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-flag/40 bg-flag/10 px-2.5 py-1">
                <span className="text-flag text-xs font-semibold px-1">Delete clip?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => handleConfirmDelete(activeClip.id)}
                  className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-flag text-white text-xs font-bold hover:bg-flag/90 transition-colors disabled:opacity-50"
                >
                  <Check size={12} />
                  Confirm
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteId(null)}
                  aria-label="Cancel delete"
                  className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg border border-edge/20 text-edge hover:text-clean transition-colors"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeClip.id)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-flag/30 bg-flag/5 hover:bg-flag/15 text-flag text-xs font-semibold transition-colors"
              >
                <Trash2 size={14} />
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      {/* Multi-clip selector pills (e.g., Q1, Q2, ... or Turn 1, Turn 2) */}
      {recordings.length > 1 && (
        <div className="px-5 pt-4 flex flex-wrap gap-2">
          {recordings.map((clip, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={clip.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setActiveIndex(idx);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                  isSelected
                    ? "bg-signal/15 border-signal text-clean"
                    : "bg-obsidian/50 border-edge/15 text-edge/70 hover:text-clean hover:border-edge/30"
                }`}
              >
                <Play size={11} className={isSelected ? "text-signal" : "text-edge/50"} />
                <span>{clip.clipLabel}</span>
                <span className="font-mono text-[10px] opacity-70">
                  {formatTimestamp(clip.durationSeconds)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Media surface */}
      <div className="p-5 space-y-3">
        {activeClip && objectUrl && (
          activeClip.mediaType === "video" ? (
            <div className="rounded-xl overflow-hidden bg-obsidian border border-edge/15">
              <video
                ref={(el) => {
                  mediaRef.current = el;
                }}
                key={activeClip.id}
                src={objectUrl}
                controls
                playsInline
                onLoadedMetadata={applyPendingSeek}
                className="w-full max-h-[380px] bg-obsidian"
              />
            </div>
          ) : (
            <div className="rounded-xl bg-obsidian border border-edge/15 p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-edge/70">
                <span className="font-semibold text-clean">{activeClip.clipLabel}</span>
                <span className="font-mono">Audio-only recording</span>
              </div>
              <audio
                ref={(el) => {
                  mediaRef.current = el;
                }}
                key={activeClip.id}
                src={objectUrl}
                controls
                onLoadedMetadata={applyPendingSeek}
                className="w-full"
              />
            </div>
          )
        )}

        {/* Local storage footer */}
        {storageStats && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-edge/55 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive size={12} className="text-edge/50 shrink-0" />
              On-device cache:{" "}
              <span className="font-mono text-edge/80">
                {storageStats.count}/{storageStats.maxCount} clips
              </span>{" "}
              ·{" "}
              <span className="font-mono text-edge/80">
                {formatBytes(storageStats.totalBytes)} /{" "}
                {formatBytes(storageStats.maxBytes)}
              </span>
            </span>
            <span>Click any cue timestamp below to jump directly to that second.</span>
          </div>
        )}
      </div>
    </section>
  );
}
