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

---

## DEC-003: Super-Admin Executive Console (3-Tab Analytics, User Progress & Messages) + Service-Level Activity Telemetry
- **Date:** 2026-12-29
- **Status:** Approved by Founder (Option A Locked)
- **Task Weight:** Standard / Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
`/dashboard/admin` previously only surfaced the Contact Messages inbox, leaving the founder without visibility into platform-wide adoption, daily sign-up and practice velocity, individual user timelines, or which Recruitment, Development, and Learning services users actually accessed. Additionally, `getAdminAccess` allowed `enterprise_admin` profiles to access platform-wide `/dashboard/admin` and `/api/admin/*` endpoints, which would expose cross-tenant user data once analytics were added.

### Verified Evidence
- Existing Neon PostgreSQL tables (`user`, `presenz_user_profiles`, `presenz_sessions`, `presenz_resume_analyses`, `presenz_speech_metrics`, `presenz_readiness_history`, `presenz_module_preferences`, `presenz_contact_messages`) already hold rich historical session, resume, speech, readiness, and messaging records.
- Stateless AI utility endpoints (`cover-letter`, `salary-research`, and standalone `visual/analyze`) did not previously persist lightweight usage events, leaving blind spots in service adoption reporting.
- `lib/admin.ts` already defines `isAdminEmail(email)` (`gmorisset@jdvlabs.tech` + `ADMIN_EMAILS`) and an idempotent table bootstrap pattern (`ensureContactTables`).

### Alternatives Evaluated
1. **Option A — 3-Tab Super-Admin Executive Console + Lightweight `presenz_user_activity` Event Table + Historical Synthesis (Selected):** Upgrade `/dashboard/admin` into 3 tabs (`Overview & Analytics`, `Users & Progress`, `Messages`), introduce a non-blocking, privacy-safe `presenz_user_activity` table for service-level actions (no noisy clickstream tracking, no raw resumes/audio/secrets), synthesize & deduplicate against existing Neon tables retroactively, render zero-bloat pure SVG charts, and lock `/dashboard/admin` + `/api/admin/*` strictly to Platform Super Admins (`isAdminEmail`).
2. **Option B — Third-Party Analytics SDK (PostHog / Mixpanel) + Separate Admin Micro-App:** Introduces external vendor lock-in, third-party PII egress, client-side ad-blocker blind spots, and higher integration complexity without retroactive historical Neon synthesis.

### Locked Decisions
1. **Strict Platform Super Admin Isolation:** `getAdminAccess(userId, email)` in `lib/admin.ts` strictly enforces `isAdminEmail(email)` (`gmorisset@jdvlabs.tech` + `ADMIN_EMAILS`). External `enterprise_admin` accounts cannot access `/dashboard/admin` or `/api/admin/*`.
2. **Service-Level Activity Log (`lib/activity.ts`):** Idempotently provisions `presenz_user_activity` and exposes a non-blocking `logUserActivity()` helper wrapped in `try/catch` (never breaks user requests, caps titles to 160 chars, strips sensitive payloads) wired into Cover Letter, Salary Research, Resume Analysis, Mock Interview (start/complete), Speech Drill, Learning Simulation, Visual Analysis, and Module Preferences, with account-deletion cleanup in `DELETE /api/user/account`.
3. **Retroactive Deduplicated Analytics APIs:** `GET /api/admin/analytics?range=7d|30d|all` and `GET /api/admin/users/[userId]` synthesize historical Neon records alongside `presenz_user_activity` with deterministic session/timestamp deduplication so no service action is double-counted.
4. **Flagship 3-Tab Admin Console UI:** `Overview & Analytics` (range switcher, 5 KPI cards, pure SVG stacked daily timeline, service adoption breakdown, clickable recent activity), `Users & Progress` (search/filter/sort, RFC-4180 CSV export, responsive roster, individual slide-over drawer with pure SVG score progression chart and filterable chronological timeline), and `Messages` (embedded `AdminMessagesClient` with synced live unread count).

---

## DEC-004: Pre-Session Evaluation Transparency Cards & Public Methodology Section (BGE Option B — "Coach in Your Corner")
- **Date:** 2026-12-30
- **Status:** Approved by Founder (BGE Option B Locked)
- **Task Weight:** Standard / Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
Following EF Ventures advisor feedback (Ric), Presenz needed to eliminate "black-box AI scoring" friction by surfacing *what* is measured, *where* the benchmarks come from, and *how* evaluation adapts to each user **before** they press Record—both inside all three training launch flows (`Recruitment`, `Development`, `Learning`) and publicly on `/how-it-works`.

### Verified Evidence
- Presenz's production 3-layer evaluation engine deterministically computes pacing (`110–175 WPM`, ideal `130–160 WPM`), two-tier filler disfluencies (strict `um/uh/like` tics vs. contextual markers flagged at `3+` uses), and optional on-device MediaPipe camera telemetry benchmarked against each speaker's opening 5-second baseline.
- Each module maps to verified frameworks: SHRM/NACE + STAR/Problem-Solving/Decision (`Recruitment`), TED/Toastmasters/David JP Phillips/Vanessa Van Edwards (`Development`), and Chris Voss tactical composure + Joe Navarro & Paul Ekman FACS multi-signal clusters with `S/A/B/C/D` debrief (`Learning`), calibrated to saved user intake context.
- BGE Stage 1 Option B ("Coach in Your Corner") copy (`B1`–`B4`) passed MM independent code-truth verification at 100% factual alignment with zero unverified compliance claims and zero legacy codenames.

### Alternatives Evaluated
1. **Option A — "Executive Authority":** Formal, analytical, enterprise-first tone; maximizes procurement authority but can increase pre-recording friction for students and early-career speakers.
2. **Option B — "Coach in Your Corner" (Selected):** Warm, action-oriented Sage-led voice grounded by empirical proof points and exact formulas; dissolves pre-record anxiety while preserving full institutional and recruiter credibility.

### Locked Decisions
1. **Reusable Pre-Session Component (`components/evaluation/EvaluationPreviewCard.tsx`):** Chamber-styled card with module-specific accent styling (`#1A6EFF` Signal for Recruitment, `#C8C8C8`/`#F5F5F0` Silver/Clean for Development, `#22C55E` Cleared for Learning), scannable metric pills, verbatim Option B2/B3/B4 copy, and a collapsed-by-default accessible disclosure (`aria-expanded`) revealing Option B1 pillars, the **Your Baseline, Your Privacy** trust box, and a link to `/how-it-works#evaluation-methodology`.
2. **Pre-Session Launch Mounts Only:** Mounted on Recruitment setup (`app/dashboard/landit/interview/page.tsx`), Development setup (`app/dashboard/orate/session/page.tsx` when `phase === "setup"`), and Learning scenario selection (`app/dashboard/learning/page.tsx`), never interrupting active recording or turn screens.
3. **Public Transparency Anchor (`app/how-it-works/page.tsx#evaluation-methodology`):** Dedicated public section between the 5-step walkthrough and bottom CTA presenting Option B1 pillars, the 3-module breakdown (`B2`–`B4`), and the prominent **Your Baseline, Your Privacy** Open-Science Fairness & On-Device MediaPipe callout linking to `/security`.

---

## DEC-005: Presenz Resonance™ v3 Zero-Gemini Serverless GPU Voice Engine (Modal + Chatterbox + 4 BGE Master WAVs)
- **Date:** 2026-12-30
- **Status:** Approved by Founder (Option A3 — Keep All Existing Module Triggers Unchanged)
- **Task Weight:** Standard / Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
Presenz's previous voice stack relied on a locally hosted Kokoro ONNX daemon (`localhost:3004`), which was unavailable in Vercel serverless production deployments—forcing production sessions onto browser Web Speech fallback voices. Presenz needed a scalable, studio-grade, scale-to-zero production voice engine with authentic BGE-owned vocal identities across Recruitment, Development, and Learning, zero third-party per-character TTS lock-in, and zero Gemini runtime dependency for speech generation.

### Verified Evidence
- BGE mastered 4 studio-quality `.wav` voice reference files in `services/resonance/masters/` (`bge_female_warm.wav`, `bge_female_exec.wav`, `bge_male_warm.wav`, `bge_male_exec.wav`).
- `app/api/resonance/speak/route.ts`, `app/api/resonance/characters/route.ts`, and `lib/resonance-client.ts` already centralize all Presenz TTS routing and fallback behavior, allowing a seamless v3 engine upgrade without modifying any existing Recruitment, Development, or Learning session trigger components.
- Modal 1.0 Serverless GPU (`NVIDIA L4`, `scaledown_window=180`) with persistent HuggingFace weight caching (`modal.Volume`) supports zero-shot voice cloning via MIT open-weight Chatterbox (`ChatterboxTurboTTS` with automatic `ChatterboxTTS` fallback) while scaling to zero during idle periods.

### Alternatives Evaluated
1. **Option A — Resonance™ v3 on Modal Serverless GPU (Chatterbox Turbo / ChatterboxTTS + 4 BGE Master WAVs, Zero Gemini Runtime) (Selected):** Full BGE vocal ownership via zero-shot voice cloning from local mastered WAVs, scale-to-zero L4 GPU pricing, persistent HuggingFace model cache volume, automated GitHub Actions deployment, and zero third-party TTS or Gemini runtime coupling.
2. **Option B — Hosted Commercial TTS / Gemini Audio Generation APIs:** Ongoing per-character/token API spend, external voice ownership constraints, and added runtime vendor coupling for every coaching playback.

### Locked Decisions
1. **Serverless GPU Engine (`services/resonance/modal_app.py`):** Modal 1.0 app (`presenz-resonance-v3`) on NVIDIA L4 (`scaledown_window=180`, `timeout=300`) with persistent `presenz-resonance-hf-cache` volume, `presenz-resonance-secrets` (`JDV_SERVICE_KEY` validated via `hmac.compare_digest`), `ChatterboxTurboTTS` → `ChatterboxTTS` fallback, Markdown sanitization, sentence-aware chunking (<= 420 chars, `0.16s` gap, `0.90` peak normalization, 16-bit PCM WAV), and CUDA-safe inference locking.
2. **BGE 4-Master Mapping:** `vera`/`charlotte` → `bge_female_warm.wav`; `sloane`/`patricia` → `bge_female_exec.wav`; `grove`/`marco`/`coach`/`ravi` → `bge_male_warm.wav`; `narrator`/`declan`/`jerry`/`sterling`/`echo`/`gisclerc` → `bge_male_exec.wav`.
3. **CI/CD Automation (`.github/workflows/deploy-resonance.yml`):** Automated deployment on `workflow_dispatch` and `main` pushes touching `services/resonance/**` or the workflow file, reading all credentials strictly from GitHub Actions secrets (`MODAL_TOKEN_ID`, `MODAL_TOKEN_SECRET`, `JDV_SERVICE_KEY`).
4. **Presenz API & Client Upgrade (`app/api/resonance/speak/route.ts`, `app/api/resonance/characters/route.ts`, `lib/resonance-client.ts`):** `maxDuration = 60`, `55s` cold-start timeout, Markdown speech cleaning, forwarded `X-Resonance-Version`/`X-Voice-Master`/`X-Engine-Variant` headers, `engineType: 'resonance-v3-bge-cloning'`, bounded 30-entry in-memory Blob replay cache, and upgraded quality-tiered Web Speech offline fallback (`0.95`–`1.03` pitch). All existing module trigger components remain unchanged per founder sign-off (A3).

---

## DEC-006: Role-Adaptive Learning Scenario Generator Reusing Presenz Core Infrastructure
- **Date:** 2026-12-31
- **Status:** Approved by Founder (Option A Locked)
- **Task Weight:** Standard / Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
During founder testing of the Learning module, selecting a non-tech entry-level profile (`Security Officer`, `Beginner` pressure) still dropped the user into a hardcoded corporate software-engineering scenario (`David Ortiz — Engineering Manager` conflict resolution at `Advanced` difficulty). The root cause was threefold: (1) `SCENARIO_PERSONAS` in `app/api/c3st/session/route.ts` hardcoded tech-centric characters, briefings, and system prompts that overrode saved intake preferences; (2) `app/dashboard/learning/page.tsx` duplicated intake hydration with incomplete goal mapping (`5` of `7` goals) and no inline way to edit or recalibrate a user's training profile; and (3) `app/api/user/module-preferences/route.ts` silently swallowed PostgreSQL errors instead of logging or auto-provisioning `presenz_module_preferences`.

### Verified Evidence
- `hooks/useModuleIntake.ts`, `components/intake/IntakeModal.tsx`, `components/intake/C3STIntakeForm.tsx`, `lib/gemini.ts` (`generateGeminiText` + `responseSchema` + `parseGeminiJson`), `lib/intake-context.ts`, and `presenz_sessions.metadata` JSONB already provide the full intake, structured-generation, and session-persistence primitives needed without introducing new tables or parallel pipelines.
- `app/api/c3st/session/route.ts` already queries `presenz_sessions.metadata` on every `respond` turn and seeds missing scenario slugs via `resolveOrSeedScenarioUuid`.
- `app/api/resonance/characters/route.ts` already exposes `ttsConfigured` alongside BGE male/female voice IDs (`vera`, `charlotte`, `grove`, `declan`, `jerry`, `ravi`, `echo`).

### Alternatives Evaluated
1. **Option A — Role-Adaptive Scenario Generator Reusing Presenz Core Infrastructure (Selected):** Dynamically adapt all 5 Learning archetypes AND add a `"custom"` Custom Role Scenario generator via schema-constrained Gemini generation + deterministic role-aware fallback, preview the tailored scenario on the Briefing screen before `start`, persist the resolved persona inside `presenz_sessions.metadata` so every `respond` turn and resume stays locked to the user's Role/Industry/Pressure, calibrate scoring and debrief rubrics via a shared `getPressureCalibration()` helper, and expose an inline Active Training Profile Bar + Edit modal on `/dashboard/learning`.
2. **Option B — Static Expanded Scenario Library (20–30 Hardcoded Role Templates):** High authoring overhead, still fails on long-tail roles/custom industries (e.g., Security Officer, Hospitality, Trades), and cannot adapt cleanly to user-typed custom focus prompts.

### Locked Decisions
1. **Expanded Intake & Reliable DB Persistence (`components/intake/C3STIntakeForm.tsx`, `app/api/user/module-preferences/route.ts`):** Add Security & Public Safety, Hospitality & Retail, Government / Public Sector, Trades & Logistics, and Nonprofit / Community industries; preserve custom `"Other"` industry values on re-edit; log DB errors clearly and auto-provision `presenz_module_preferences` on `42P01` before retrying upsert.
2. **Single-Source Pressure Calibration (`lib/intake-context.ts`):** Export `PRESSURE_LABELS`, `normalizePressureLevel()`, and `getPressureCalibration()` so scenario generation, per-turn scoring, and final debrief share one calibrated contract for `beginner`, `intermediate`, `advanced`, and `expert`.
3. **Preview-Then-Start Adaptive Engine (`app/api/c3st/session/route.ts`):** Add `action: "preview"` and support `scenarioId === "custom"` plus all 5 archetypes with strict anti-tech-bleed guardrails and a deterministic role-aware fallback; persist the resolved scenario inside `presenz_sessions.metadata` at `start` (reusing preview payload to avoid double Gemini latency); lock every `respond` turn and resume to the persisted persona; inject pressure calibration into both `SCORING_PROMPT` and `DEBRIEF_PROMPT`; seed `"custom"` cleanly in `presenz_scenarios` on completion.
4. **Learning Hub & Session UX (`app/dashboard/learning/page.tsx`, `app/dashboard/learning/session/[scenarioId]/page.tsx`):** Replace duplicate intake state with `useModuleIntake("c3st")` + `IntakeModal`; add an Active Training Profile Bar with instant pressure switching and Edit Profile modal; map all 7 intake goals; pin the Cleared Green `#22C55E` Custom Role Scenario card with optional focus prompt; show tailored briefings with Regenerate support before entering simulation; route Resonance™ voices by `characterGender` and verify `data.ttsConfigured === true`.

---

## DEC-007A: Complete Purge of Legacy Module Codenames (`LandIt` → `Recruitment`, `Orate` → `Development`, `C3ST` → `Learning`)
- **Date:** 2026-12-31
- **Status:** Approved by Founder (Sprint 1 — Full 9-Gate Protocol)
- **Task Weight:** Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
While user-facing copy and dashboard URLs had already transitioned to **Recruitment**, **Development**, and **Learning**, the internal codebase—including API routes (`/api/landit/*`, `/api/orate/*`, `/api/c3st/*`), intake components, hooks, types, `localStorage` keys, Drizzle schema columns/enum values (`session_module`), SQL queries, redirect configs, and log prefixes—still retained legacy codenames across 60+ active source files. Under BGE Brand Governance (Zero Legacy Bleed), leaving legacy codenames in active source, API endpoints, and database schemas creates ongoing maintenance drag and brand-bleed risk.

### Verified Evidence
- Full repository sweep identified 63 active source files and 11 legacy file/folder paths (`app/api/landit/*`, `app/api/orate/*`, `app/api/c3st/*`, `components/intake/*IntakeForm.tsx`) plus obsolete `scripts/migrate-sprint1.js`.
- Historical migration inspection revealed legacy PostgreSQL `CHECK` constraints referencing `'landit'`, `'orate'`, and `'c3st'` in addition to `session_module` enum values, 22 score/report/preference columns, array defaults (`active_modules`, `modules_enabled`), and row data (`presenz_sessions.session_type`, `presenz_module_preferences.module`, `presenz_readiness_history.module`).

### Alternatives Evaluated
1. **Option A — Complete Atomic Purge Across Code + Idempotent Neon SQL Migration (`scripts/migrate-module-names.mjs`) (Selected):** Rename every active API route, component, hook, type, DB column/enum, `localStorage` key, icon, and config entry to canonical `recruitment` / `development` / `learning` names (zero legacy hits across active source) paired with an atomic, idempotent PostgreSQL migration script executed at deploy time after MM verification.
2. **Option B — Dual-Alias Compatibility Layer:** Keep legacy routes/columns/enums alive alongside canonical names. Rejected because it perpetuates legacy brand bleed in active code and increases long-term maintenance complexity.

### Locked Decisions
1. **File & API Route Renames:** Renamed all 8 legacy API routes (`/api/recruitment/*`, `/api/development/analyze`, `/api/learning/session`) and 3 intake form components (`RecruitmentIntakeForm.tsx`, `DevelopmentIntakeForm.tsx`, `LearningIntakeForm.tsx`), removed empty legacy directories (`app/api/landit`, `app/api/orate`, `app/api/c3st`), removed obsolete `scripts/migrate-sprint1.js`, and cleared legacy redirects from `next.config.mjs`.
2. **Zero Legacy Bleed in Active Code:** Updated all active files in `app/`, `components/`, `hooks/`, `lib/`, `next.config.mjs`, and `services/` to canonical `recruitment` / `development` / `learning` identifiers, DB columns, `localStorage` keys (`presenz_intake_*`), and icons (`IconRecruitment`, `IconDevelopment`, `IconLearning`) without corrupting English words containing `"orate"`. Immutable archives (`supabase/migrations/`, `lib/db/migrations/meta/`, `docs/`, historical `DECISIONS.md` entries) remain untouched.
3. **Atomic Idempotent Neon Migration (`scripts/migrate-module-names.mjs`):** Single-transaction migration script with `--dry-run` support that idempotently renames `session_module` enum values, migrates legacy `CHECK` constraints, renames all 22 columns across `presenz_user_profiles`, `presenz_org_reports`, and `presenz_module_preferences`, updates array defaults, and migrates all existing row values. Held unexecuted until Coordinator deploy time following MM independent verification.

---

## DEC-007: Unified Cross-Module Profile Sync Across Recruitment, Development, and Learning
- **Date:** 2026-12-31
- **Status:** Approved by Founder (Sprint 2 — Full 9-Gate Protocol)
- **Task Weight:** Standard / Heavy (Full 9-Gate Verification Protocol)

### Context & Problem
Each Presenz module (`recruitment`, `development`, `learning`) previously stored and fetched its own isolated row in `presenz_module_preferences`. A user who entered their Industry, Target Role, and Career Level in Recruitment still hit a blank blocking intake modal when navigating to Learning, had to re-enter the same baseline context across modules, and received Development vocal coaching without awareness of their saved Industry, Role, or Career Level. Furthermore, `RecruitmentIntakeForm.tsx` and `/dashboard/recruitment/interview` only exposed 11–14 industries compared to Learning's 19 industries.

### Verified Evidence
- `presenz_module_preferences` already stores all three module rows keyed by `(user_profile_id, module)` (`max 3 rows` per user), enabling single-query cross-module synthesis without any schema changes.
- `lib/intake-context.ts`, `hooks/useModuleIntake.ts`, and `app/api/user/module-preferences/route.ts` centralize intake context hydration and prompt building across all three modules.
- `components/sessions/useSpeechSession.ts` already forwards `speechConfig.intakeContext` to `POST /api/development/analyze`, where `buildDevelopmentContext()` builds the Gemini system-prompt prefix.

### Alternatives Evaluated
1. **Option A — Cross-Module Sync & Bidirectional Mapping Layer on Existing `presenz_module_preferences` (Selected):** Unify the 19-industry list (`PRESENZ_INDUSTRIES`) and bidirectional level mappers (`experienceToPressureLevel`, `pressureLevelToExperience`, `experienceToDevelopmentDefaults`) in `lib/intake-context.ts`, synthesize `sharedProfile` + `prefill` across all user rows on `GET /api/user/module-preferences`, non-destructively propagate shared fields on `POST`, skip the blocking Learning intake modal when synced `industry + pressure_level` are already ready, and render consistent Active Profile Bars across Recruitment, Development, and Learning.
2. **Option B — New Global Profile Table + Schema Migration:** Adds a fourth preference table and extra migration risk without solving module-specific override semantics (`intake_completed_at` preservation).

### Locked Decisions
1. **Shared Vocabulary & Bidirectional Mappers (`lib/intake-context.ts`):** Export `PRESENZ_INDUSTRIES` (19 industries), `EXPERIENCE_LABELS`, `SharedProfile`, `experienceToPressureLevel()`, `pressureLevelToExperience()`, and `experienceToDevelopmentDefaults()`. Extend `DevelopmentIntakeData` and `buildDevelopmentContext()` to inject `shared_industry`, `shared_role`, `shared_experience`, and `shared_pressure_level`.
2. **Non-Destructive Cross-Module API Sync (`app/api/user/module-preferences/route.ts`):** `GET` loads all module rows for the user and returns `{ preferences, sharedProfile, prefill }` with `synced_from` tracking. `POST` upserts the target row and propagates shared fields into sibling rows (`recruitment` <-> `learning`) without overwriting already-completed sibling overrides (`intake_completed_at IS NOT NULL`), returning updated `sharedProfile` and `prefill`.
3. **Zero-Friction Hook & Modal Policy (`hooks/useModuleIntake.ts`):** Expose `sharedProfile` and `syncedFrom`; auto-skip the blocking Learning intake modal when synced `learning_industry` and `learning_pressure_level` are already present; pre-fill Recruitment and Development modals once with crisp synced banners; invalidate sibling `localStorage` caches on shared-field saves and dispatch enriched `presenz:intake-saved` events.
4. **Consistent Cross-Module UI & AI Coaching Integration:** Upgrade `RecruitmentIntakeForm.tsx`, `DevelopmentIntakeForm.tsx`, and `LearningIntakeForm.tsx` with unified industries, `"Other"` custom prefill, accessibility `htmlFor`/`id`, and synced banners; add `ModuleProfileBar.tsx` on `/dashboard/recruitment` and `/dashboard/development` plus a `"Synced from Recruitment"` badge on `/dashboard/learning`; hydrate `prefill || preferences` across `/dashboard/recruitment/interview`, `/dashboard/development/session`, `/dashboard/learning/session/[scenarioId]`, and `/api/development/analyze`.
