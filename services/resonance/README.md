# Resonance™ Voice Engine — Presenz

Resonance™ is Presenz's proprietary voice coaching engine. It powers the AI voice characters across all three Presenz workforce modules: Recruitment, Development, and Learning.

## Voice Characters by Module

### Recruitment
- **Narrator** — measured, authoritative interview coach
- **Marco** — warm, encouraging insider
- **Jerry** — sharp executive edge

### Development
- **Coach** — motivational, energetic speaking coach
- **Vera** — warm, empathetic female coach
- **Grove** — rigorous, exacting presentation evaluator

### Learning
- **Declan** — deep, authoritative scenario coach
- **Charlotte** — precise female scenario coach
- **Sterling** — epic gravitas for high-stakes moments
- **Echo** — pressure challenger
- **Ravi** — peer negotiator

## API

### POST `/api/resonance/speak`
Synthesize speech as a WAV audio stream.

**Auth:** Required (Presenz session)

**Body:**
```json
{
  "text": "Welcome to your interview coaching session.",
  "voice_id": "declan",
  "speed": 1.0
}
```

**Response:** `audio/wav` binary stream

**Headers returned:**
- `X-Voice-Id` — confirmed voice character used
- `X-Resonance-Version` — engine version

---

### GET `/api/resonance/characters`
Returns the full character manifest, organized by module.

**Auth:** Not required

**Response:**
```json
{
  "engine": "resonance",
  "version": "2.2.0",
  "characters": { ... },
  "byModule": {
    "recruitment": [...],
    "development": [...],
    "learning": [...]
  }
}
```

## Architecture

```
Presenz Next.js App
  └── app/api/resonance/speak/route.ts   ← Auth + validation
        └── spawn(python3 resonance.py --text ... --voice ... --output stdout)
              └── services/resonance/resonance.py
                    └── Kokoro ONNX (lazy load on first request)
```

- **Lazy loading:** Kokoro model loads on first request, not at startup.
- **Auto-unload:** After 10 minutes of inactivity, model unloads from RAM.
- **Zero idle RAM:** No persistent process — only runs when a voice request comes in.
- **Python environment:** Uses `/JDV_Labs/VoiceEngine/venv/` (kokoro_onnx, librosa, soundfile).

## Model Files

Large model files are symlinked from the shared VoiceEngine directory to avoid duplication:

| File | Source | Size |
|------|--------|------|
| `kokoro-v1.0.onnx` | `VoiceEngine/kokoro-v1.0.onnx` | 311 MB |
| `voices-v1.0.bin`  | `VoiceEngine/voices-v1.0.bin`  | 27 MB  |
| `voices/`          | `VoiceEngine/voices/`          | ~12 WAVs |

## Development

Run Resonance™ standalone (CLI mode for testing):
```bash
cd /root/.openclaw/workspace/JDV_Labs/Presenz/website/services/resonance
/root/.openclaw/workspace/JDV_Labs/VoiceEngine/venv/bin/python3 resonance.py \
  --text "Welcome to your Presenz coaching session." \
  --voice declan \
  --speed 1.0 \
  --output /tmp/test_declan.wav
```

Run as FastAPI server (legacy standalone mode):
```bash
python3 resonance.py --server
```

## Notes

- `gisclerc` is the internal reference character (raw master) — not exposed via the Presenz API
- Characters are fixed at engine level; prompt tuning happens in the Presenz AI layer
- Speed multiplier stacks with each character's built-in speed profile
