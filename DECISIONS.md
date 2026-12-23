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

---

## DEC-002: Zero-Login Homepage "Introduce Yourself" 30-Second Video & Audio Demo (`/#try-demo`)
- **Date:** 2026-12-23
- **Status:** Approved by Founder (Option A Locked)
- **Task Weight:** Standard / Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
First-time visitors on the Presenz homepage need an immediate, zero-login way to experience Presenz's live vocal and visual presence coaching before signing up. A public interactive demo must deliver real multimodal AI ratings in seconds while enforcing strict visitor privacy (zero raw video uploads or server retention), staying comfortably inside Vercel's request size limits, preventing unauthenticated API abuse, and working reliably across desktop and mobile browsers—including visitors without cameras or microphones.

### Verified Evidence
- `lib/gemini.ts` already supports single-pass multimodal `inlineData` (audio + JPEG keyframes) on `gemini-2.5-flash` with JSON output parsing (`parseGeminiJson`).
- `proxy.ts` passes `/api/*` directly to route handlers, enabling a dedicated public endpoint (`POST /api/demo/intro-rate`) with self-contained origin, honeypot, and database rate-limit enforcement.
- `app/api/landit/transcribe/route.ts` establishes cross-browser audio MIME normalization (`video/mp4`, `audio/x-m4a`, `audio/m4a` -> `audio/mp4`; `video/webm` -> `audio/webm`) needed for Safari, iOS, Android, and desktop Chrome/Edge/Firefox.
- `app/api/orate/analyze/route.ts` establishes deterministic server-side speech telemetry (`wordCount`, `wpm`, `pacingVerdict`, strict and contextual filler detection).

### Alternatives Evaluated
1. **Option A — Ephemeral 5 JPEG Keyframes + Compressed Audio Single-Pass Gemini 2.5 Flash Rating (Selected):** Capture local video+audio in the browser strictly for local-only playback (`URL.createObjectURL`, revoked on reset/unmount), record a separate lightweight `48 kbps` audio-only stream (~150–400 KB), sample up to 5 compressed JPEG keyframes (`480px` width, `q=0.62`, <= 900 KB total base64), and evaluate everything in one Gemini 2.5 Flash call alongside deterministic server-side vocal telemetry. Zero raw video leaves the browser; zero audio, frames, or transcripts are persisted on the server.
2. **Option B — Full Raw Video Upload & Server/Cloud Processing:** Higher upload latency, >4.5 MB serverless payload risk, cloud media storage/TTL complexity, and heightened privacy friction for unauthenticated homepage visitors.

### Locked Decisions
1. **Homepage Integration:** Mount `<IntroDemoSection />` (`id="try-demo"`) on `/` between `<HowItWorksSection />` and `<HomeFaqSection />`, linked directly from a secondary hero CTA (`Try 30-Sec Intro Demo`).
2. **Ephemeral Single-Pass Multimodal API (`POST /api/demo/intro-rate`):** Accepts 3–35s compressed audio (<= 2.2 MB decoded) and optional 0–5 JPEG keyframes (<= 900 KB base64 total); returns verbatim transcript, deterministic speech metrics, 4-dimension scores (marking visual dimensions `null` in audio-only mode), actionable coaching, and a rewritten opening hook.
3. **Zero Raw Video Upload & Zero Retention:** Raw video never leaves the visitor's browser; replay uses a local Blob URL only. Server never stores audio, images, or transcripts.
4. **Anti-Abuse Controls:** Origin allowlist (`presenz.tech`, `www.presenz.tech`, `*.vercel.app`, `localhost`), silent honeypot (`website`), and Neon Postgres IP rate limit (`presenz_demo_rate_limits`) using salted SHA-256 hashed IPs capped at 3 successful demos per 24 hours (invalid `400` and silent `422` requests do not burn quota).
5. **Graceful Hardware & Permission Fallbacks:** First-class `Audio-Only Mode` and a clearly badged `Preview Sample Rating` mode ensure visitors with denied permissions or no webcam/mic can immediately inspect the full Presenz coaching experience.
