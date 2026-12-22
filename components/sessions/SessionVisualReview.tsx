// ─────────────────────────────────────────────────────────────────────────────
// components/sessions/SessionVisualReview.tsx
//
// Synced review container combining <LocalPlaybackPlayer /> (device-local
// IndexedDB clips) and <NonverbalReportCard /> (persisted PostgreSQL nonverbal
// analysis) so clicking any cue timestamp jumps the replay directly to that
// exact second. Used on `/dashboard/sessions/[sessionId]` and module results.
// ─────────────────────────────────────────────────────────────────────────────

"use client";

import { useCallback, useState } from "react";
import type { NonverbalAnalysisResult } from "@/lib/nonverbal-brain";
import LocalPlaybackPlayer, { type SeekRequest } from "./LocalPlaybackPlayer";
import NonverbalReportCard from "./NonverbalReportCard";

export interface SessionVisualReviewProps {
  sessionId: string | null | undefined;
  nonverbalAnalysis?: NonverbalAnalysisResult | null;
  analysisLoading?: boolean;
  refreshKey?: number;
  playbackTitle?: string;
}

export default function SessionVisualReview({
  sessionId,
  nonverbalAnalysis,
  analysisLoading = false,
  refreshKey = 0,
  playbackTitle = "Local Session Replay",
}: SessionVisualReviewProps) {
  const [seekRequest, setSeekRequest] = useState<SeekRequest | null>(null);

  const handleSeekTimestamp = useCallback(
    (seconds: number, clipIndex?: number) => {
      setSeekRequest({
        seconds,
        clipIndex,
        nonce: Date.now() + Math.random(),
      });
    },
    []
  );

  return (
    <div className="space-y-6">
      <LocalPlaybackPlayer
        sessionId={sessionId}
        seekRequest={seekRequest}
        refreshKey={refreshKey}
        title={playbackTitle}
      />

      {(analysisLoading || nonverbalAnalysis) && (
        <NonverbalReportCard
          analysis={nonverbalAnalysis}
          loading={analysisLoading}
          onSeekTimestamp={handleSeekTimestamp}
          hasLocalPlayback={Boolean(sessionId)}
        />
      )}
    </div>
  );
}
