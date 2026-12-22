# Presenz — Architectural Decision Log (SIOP)

---

## DEC-001: Opt-In Hybrid Visual Body-Language Analysis, Zero-PiP UX, Device-Local Compressed Playback & Multi-Domain Nonverbal Brain
- **Date:** 2026-12-22
- **Status:** Approved by Founder
- **Task Weight:** Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
Presenz currently provides audio/transcript analysis across Recruitment (`landit`), Development (`orate`), and Learning (`c3st`), while marketing copy promises eye-contact and nonverbal presence coaching. Users need an opt-in way to have their webcam or mobile phone camera monitor body language during practice, receive honest positive/negative nonverbal ratings grounded in authoritative frameworks, and replay their recordings without feeling self-conscious during practice or creating runaway multi-user cloud video storage costs.

### Verified Evidence
- `lib/gemini.ts` already supports multimodal `inlineData` on `gemini-2.5-flash`.
- `components/sessions/useMicInput.ts` is audio-only; no video/CV libraries existed in `package.json`.
- `presenz_sessions` (`lib/db/schema.ts`) already exposes `metadata` and `subscores` JSONB columns for non-breaking persistence of nonverbal reports.
- Open/evidence-based nonverbal science (SHRM/NACE HR standards, TED/Toastmasters public speaking, FBI/Joe Navarro pacifying clusters + Paul Ekman FACS + Open Science critiques, consultative sales/Chris Voss paraverbal tonality) establishes that valid assessment uses **baselines and multi-cue clusters** (never pseudoscientific single "deception tells").

### Alternatives Evaluated
1. **Option 1 — Keyframe-only Gemini Vision:** Simplest client footprint, but lacks continuous quantitative eye-contact % and timestamped gaze-drop metrics.
2. **Option 2 — Hybrid On-Device MediaPipe (Face + Pose Landmarker) + Gemini 2.5 Flash Vision (Selected):** Provides exact client-side quantitative metrics (eye contact %, posture alignment, FACS-mapped blendshapes, hand/pacifying clusters) at ~3 fps plus multimodal Gemini coaching, with automatic fallback to keyframe-only if WebGL/WASM is unavailable.
3. **Storage Option S1 (Cloud S3 Presigned URLs) vs. Option S2 (Device-Local IndexedDB Compressed Storage — Selected):** Founder selected device-local compressed IndexedDB storage (`480p @ 15fps`, `350 kbps` video + `48 kbps` audio ≈ ~3 MB/min, rolling LRU cap) for \$0 cloud video storage cost and maximum privacy, while persisting structured nonverbal scores and coaching reports in PostgreSQL.

### Locked Decisions
1. **Hybrid Vision Engine:** `@mediapipe/tasks-vision` (Face Landmarker + Pose Landmarker at ~3 fps) + compressed timestamped JPEG keyframes → `POST /api/visual/analyze` (`gemini-2.5-flash`).
2. **Zero Self-View During Practice (No PiP):** No live camera preview is displayed while speaking or answering questions; only a calm monitoring status badge appears. An optional **"Quick Framing Check"** modal is available on the setup/briefing screen and auto-closes immediately when recording begins.
3. **Device-Local Compressed Playback:** Client-side `MediaRecorder` compression (`~350 kbps` video + `48 kbps` audio) stored in IndexedDB (`presenz-recordings-db`) with LRU quota management, Download, Delete, and clickable cue timestamps that seek directly to that moment in playback.
4. **All 3 Modules + Session History:** Enabled across Recruitment, Development, Learning, and `/dashboard/sessions/[sessionId]`.
5. **Upgraded Presenz Brain (`lib/nonverbal-brain.ts`):** Synthesizes SHRM/NACE HR interview rubrics, TED/Toastmasters delivery mastery, behavioral baseline/pacifying cluster analysis + FACS facial coding (open-science guardrail, zero lie-detection pseudoscience), and consultative sales/negotiation paraverbal authority.
