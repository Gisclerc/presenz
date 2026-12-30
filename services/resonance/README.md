# Resonance™ v3 Voice Engine — Presenz

Resonance™ v3 is Presenz's proprietary, **zero-Gemini** serverless GPU voice engine. It runs **Chatterbox Turbo / ChatterboxTTS** (MIT open-weight zero-shot voice cloning) on **Modal Serverless GPU (NVIDIA L4)**, cloning directly from BGE's 4 mastered `.wav` reference voices stored in `services/resonance/masters/`.

Resonance™ v3 powers all AI coaching voices across Presenz's three workforce modules — **Recruitment**, **Development**, and **Learning** — with zero third-party TTS vendor lock-in and zero Gemini runtime calls.

---

## Architecture

```
Presenz Client (lib/resonance-client.ts)
  ├── Bounded in-memory Blob cache (30 entries, 0ms instant replay)
  ├── POST /api/resonance/speak (Next.js App Router, maxDuration = 60s)
  │     ├── Better Auth session check + Markdown sanitization + 55s timeout
  │     └── HTTPS + X-JDV-Service-Key (hmac.compare_digest)
  │           └── Modal Serverless GPU (services/resonance/modal_app.py)
  │                 ├── App: presenz-resonance-v3 (NVIDIA L4, scaledown_window=180s)
  │                 ├── Volume: presenz-resonance-hf-cache (/root/.cache/huggingface)
  │                 ├── Engine: ChatterboxTurboTTS -> ChatterboxTTS fallback
  │                 └── 4 BGE Master WAVs (/app/masters/bge_*.wav)
  └── Offline / Unconfigured Fallback: Quality-tiered Web Speech API
```

- **Zero-Gemini TTS Runtime:** All speech synthesis runs on open-weight Chatterbox models hosted on Modal serverless GPU; zero Gemini API calls are made for voice output.
- **Persistent Model Cache:** HuggingFace weights are committed to the `presenz-resonance-hf-cache` Modal Volume on first load to accelerate subsequent cold starts.
- **Scale-to-Zero Cost Control:** GPU containers scale down after `180` seconds of idle time (`scaledown_window=180`) with `timeout=300` seconds and a CUDA-safe inference lock (`_infer_lock`).
- **Sentence-Aware Chunking:** Long passages (> 420 characters) are split cleanly on sentence boundaries, joined with a `0.16s` silence gap, peak-normalized to `0.90`, and encoded as 16-bit PCM WAV.

---

## BGE Master Reference Voices (`services/resonance/masters/`)

| BGE Master WAV | Archetype | Mapped Resonance™ Voices |
|---|---|---|
| `bge_female_warm.wav` | Warm Female Coach | `vera`, `charlotte` |
| `bge_female_exec.wav` | Executive Female Authority | `sloane`, `patricia` |
| `bge_male_warm.wav` | Warm Male Mentor / Peer | `grove`, `marco`, `coach`, `ravi` |
| `bge_male_exec.wav` | Executive Male Authority | `narrator`, `declan`, `jerry`, `sterling`, `echo`, `gisclerc` |

> Note: `gisclerc` is an internal reference voice and is not exposed via Presenz's public client-facing `/api/resonance/speak` allowlist.

---

## API Contracts

### Presenz Next.js Routes

#### `POST /api/resonance/speak`
- **Auth:** Required (Presenz Better Auth session)
- **Body:** `{ "text": "...", "voice_id": "declan", "speed": 1.0 }`
- **Behavior:** Strips Markdown formatting before forwarding to `VOICE_ENGINE_URL` (or `RESONANCE_API_URL`). Returns `204 No Content` with `X-Resonance-Fallback: browser` on Vercel when no engine URL is configured.
- **Response:** `audio/wav` with headers:
  - `X-Voice-Id`
  - `X-Resonance-Version` (defaults to `3.0.0`)
  - `X-Voice-Master` (forwarded from Resonance™ v3)
  - `X-Engine-Variant` (`chatterbox-turbo` or `chatterbox`)
  - `Cache-Control: no-store`

#### `GET /api/resonance/characters`
- **Auth:** Public
- **Response:** Returns `version: "3.0.0"`, `ttsConfigured`, `engineType` (`"resonance-v3-bge-cloning"` or `"browser-fallback"`), `characters`, `assignments`, and `byModule`.

### Modal Service Endpoints (`services/resonance/modal_app.py`)

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /health` | Public | Returns `status`, `engine`, `version` (`3.0.0`), `engine_variant`, `model_loaded`, `masters_loaded`, and `characters`. |
| `GET /api/voice/characters` | `X-JDV-Service-Key` | Returns full character manifest mapped to BGE master WAV filenames. |
| `POST /api/voice/speak` | `X-JDV-Service-Key` | Synthesizes 16-bit PCM WAV (`max 5000 chars`, `0.5 <= speed <= 2.0`). |

---

## Deployment (GitHub Actions + Modal)

Deployment is automated via `.github/workflows/deploy-resonance.yml` on `workflow_dispatch` or pushes to `main` touching `services/resonance/**` or the workflow file itself.

### Required GitHub Actions Secrets
Configure these in **Repository Settings → Secrets and variables → Actions** (never commit secret values to source control):
- `MODAL_TOKEN_ID`
- `MODAL_TOKEN_SECRET`
- `JDV_SERVICE_KEY`

### Required Vercel Environment Variables
Configure these in Vercel Project Settings for Presenz:
- `VOICE_ENGINE_URL` — Deployed Modal ASGI base URL (e.g., `https://<workspace>--presenz-resonance-v3-resonanceengine-web-app.modal.run`)
- `JDV_SERVICE_KEY` — Must match the `presenz-resonance-secrets` Modal secret

### Manual Deploy (Local CLI)
```bash
modal secret create --force presenz-resonance-secrets JDV_SERVICE_KEY="<your-service-key>"
modal deploy services/resonance/modal_app.py
```
