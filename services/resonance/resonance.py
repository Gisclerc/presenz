"""
Resonance™ Voice Engine — Presenz
Proprietary voice coaching engine powering all Presenz workforce modules.

Supports two modes:
  1. FastAPI server mode (legacy, for standalone use)
  2. CLI mode: python resonance.py --text "..." --voice declan --speed 1.0 --output stdout

The Kokoro ONNX model loads lazily on first request and unloads after 10 minutes of inactivity.
"""

from fastapi import FastAPI, HTTPException, Request, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
from collections import defaultdict
import io
import os
import time
import threading
import numpy as np

app = FastAPI(title="Presenz | Resonance™ Voice Engine", version="2.2.0")

# ─── Authentication & Rate Limiting ──────────────────────────────────────────
JDV_SERVICE_KEY = os.environ.get("JDV_SERVICE_KEY", "")

_rate_limit: dict = defaultdict(list)
RATE_LIMIT_MAX = 100
RATE_LIMIT_WINDOW = 3600  # 1 hour in seconds

def check_rate_limit(ip: str):
    now = time.time()
    window_start = now - RATE_LIMIT_WINDOW
    _rate_limit[ip] = [t for t in _rate_limit[ip] if t > window_start]
    if len(_rate_limit[ip]) >= RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded: max {RATE_LIMIT_MAX} requests/hour per IP"
        )
    _rate_limit[ip].append(now)

def verify_service_key(key: Optional[str]):
    if not JDV_SERVICE_KEY:
        raise HTTPException(status_code=500, detail="JDV_SERVICE_KEY not configured on server")
    if key != JDV_SERVICE_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized: valid X-JDV-Service-Key header required")

# ─── Lazy Loading with 10-Minute Inactivity Auto-Unload ──────────────────────
_kokoro = None
_kokoro_lock = threading.Lock()
_last_used: float = 0.0
INACTIVITY_TIMEOUT = 600  # 10 minutes in seconds

def _unload_if_idle():
    """Background thread: unload model after INACTIVITY_TIMEOUT of no requests."""
    global _kokoro, _last_used
    while True:
        time.sleep(60)  # Check every minute
        with _kokoro_lock:
            if _kokoro is not None and (time.time() - _last_used) > INACTIVITY_TIMEOUT:
                _kokoro = None
                print("[Resonance™] Model unloaded after 10 minutes of inactivity.", flush=True)

# Start background unload watcher (daemon so it doesn't block shutdown)
_unload_thread = threading.Thread(target=_unload_if_idle, daemon=True)
_unload_thread.start()

def get_kokoro():
    """Lazy-load Kokoro model on first request; return cached instance thereafter."""
    global _kokoro, _last_used
    with _kokoro_lock:
        if _kokoro is None:
            from kokoro_onnx import Kokoro
            model_dir = os.path.dirname(os.path.abspath(__file__))
            print("[Resonance™] Loading Kokoro ONNX model...", flush=True)
            _kokoro = Kokoro(
                os.path.join(model_dir, "kokoro-v1.0.onnx"),
                os.path.join(model_dir, "voices-v1.0.bin")
            )
            print("[Resonance™] Model loaded.", flush=True)
        _last_used = time.time()
        return _kokoro

# ── Resonance™ 12-Character Suite ────────────────────────────────────────────
# Each character maps to a Kokoro base voice + pitch/speed transform
# pitch_semitones: negative = deeper, positive = higher
# speed_factor: < 1.0 = slower, > 1.0 = faster (applied post-TTS)
CHARACTER_PROFILES = {
    "gisclerc":  {"kokoro": "am_michael", "pitch": 0,  "speed": 1.0,  "desc": "Raw master | internal reference"},
    "declan":    {"kokoro": "bm_george",  "pitch": 0,   "speed": 0.95, "desc": "Deep authoritative male | Presenz/Learning"},
    "coach":     {"kokoro": "am_fenrir",  "pitch": 0,   "speed": 0.92, "desc": "Motivational deep | SpeakFit/Development"},
    "charlotte": {"kokoro": "af_nova",    "pitch": 0,   "speed": 1.0 , "desc": "Female | Presenz/Learning"},
    "narrator":  {"kokoro": "am_adam",    "pitch": -1,  "speed": 0.85, "desc": "Measured audiobook | Recruitment"},
    "vera":      {"kokoro": "af_nova",    "pitch": 0,   "speed": 1.0,  "desc": "Warm coach female | Development"},
    "sterling":  {"kokoro": "bm_george",  "pitch": 0,   "speed": 0.88, "desc": "Epic gravitas | Presenz intro"},
    "echo":      {"kokoro": "am_echo",    "pitch": 1,   "speed": 1.1,  "desc": "Pressure challenger | Learning"},
    "jerry":     {"kokoro": "am_eric",    "pitch": -1,  "speed": 1.05, "desc": "Executive edge | Learning/Recruitment"},
    "marco":     {"kokoro": "am_liam",    "pitch": 0,   "speed": 1.02, "desc": "Warm insider | Recruitment"},
    "ravi":      {"kokoro": "am_puck",    "pitch": 0,   "speed": 1.08, "desc": "Peer negotiator | Learning"},
    "grove":     {"kokoro": "am_echo",    "pitch": 0,   "speed": 0.95, "desc": "Rigorous interviewer | SpeakFit/Recruitment"},
}

# Legacy aliases
LEGACY_VOICE_MAP = {
    "default": "gisclerc",
    "nova":    "vera",
}

class SpeakRequest(BaseModel):
    text: str
    voice_id: str = "declan"
    speed: float = 1.0  # Additional speed multiplier (stacks with character profile)

# NOTE: No @app.on_event("startup") pre-warm — model loads lazily on first request

@app.get("/health")
def health():
    """Public health check — no auth required."""
    return {
        "status": "ok",
        "engine": "resonance",
        "version": "2.2.0",
        "model_loaded": _kokoro is not None,
        "characters": list(CHARACTER_PROFILES.keys()),
        "auth": "required",
    }

@app.get("/api/voice/characters")
def list_characters(request: Request, x_jdv_service_key: Optional[str] = Header(None)):
    """List all available Resonance™ characters. Requires X-JDV-Service-Key."""
    verify_service_key(x_jdv_service_key)
    check_rate_limit(request.client.host)
    return {
        name: {"description": profile["desc"], "pitch_semitones": profile["pitch"], "speed": profile["speed"]}
        for name, profile in CHARACTER_PROFILES.items()
    }

@app.post("/api/voice/speak")
async def speak(req: SpeakRequest, request: Request, x_jdv_service_key: Optional[str] = Header(None)):
    verify_service_key(x_jdv_service_key)
    check_rate_limit(request.client.host)
    if not req.text or len(req.text.strip()) == 0:
        raise HTTPException(status_code=400, detail="Text is required")
    if len(req.text) > 5000:
        raise HTTPException(status_code=400, detail="Text too long (max 5000 chars)")

    # Resolve legacy aliases
    voice_id = LEGACY_VOICE_MAP.get(req.voice_id, req.voice_id)

    if voice_id not in CHARACTER_PROFILES:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown voice_id '{voice_id}'. Available: {list(CHARACTER_PROFILES.keys())}"
        )

    try:
        audio_bytes = generate_speech(req.text, voice_id, req.speed)
        return StreamingResponse(
            io.BytesIO(audio_bytes),
            media_type="audio/wav",
            headers={
                "X-Voice-Id": voice_id,
                "X-Character": CHARACTER_PROFILES[voice_id]["desc"],
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

def apply_pitch_shift(audio: np.ndarray, sr: int, semitones: float) -> np.ndarray:
    """Apply pitch shift preserving duration."""
    if semitones == 0:
        return audio
    import librosa
    return librosa.effects.pitch_shift(audio, sr=sr, n_steps=float(semitones))

def apply_speed(audio: np.ndarray, speed_factor: float) -> np.ndarray:
    """Apply time-stretch for speed adjustment."""
    if speed_factor == 1.0:
        return audio
    import librosa
    return librosa.effects.time_stretch(audio, rate=speed_factor)

def normalize_audio(audio: np.ndarray, target_peak: float = 0.9) -> np.ndarray:
    """Normalize audio to target peak amplitude."""
    max_val = np.max(np.abs(audio))
    if max_val > 0:
        audio = audio / max_val * target_peak
    return audio

def generate_speech(text: str, voice_id: str, extra_speed: float = 1.0) -> bytes:
    import soundfile as sf

    profile = CHARACTER_PROFILES[voice_id]
    kokoro_voice = profile["kokoro"]
    pitch_semitones = profile["pitch"]
    char_speed = profile["speed"]

    # Generate with Kokoro at character's base speed
    effective_speed = char_speed * extra_speed

    kokoro = get_kokoro()
    samples, sample_rate = kokoro.create(
        text,
        voice=kokoro_voice,
        speed=effective_speed,
        lang="en-us"
    )

    # Apply pitch shift post-generation for character differentiation
    if pitch_semitones != 0:
        samples = apply_pitch_shift(samples, sample_rate, pitch_semitones)

    # Normalize
    samples = normalize_audio(samples)

    buf = io.BytesIO()
    sf.write(buf, samples, sample_rate, format="WAV")
    buf.seek(0)
    return buf.read()


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Resonance™ Voice Engine — CLI mode")
    parser.add_argument("--text",   required=True,           help="Text to synthesize")
    parser.add_argument("--voice",  default="declan",        help="Voice character ID")
    parser.add_argument("--speed",  type=float, default=1.0, help="Speed multiplier")
    parser.add_argument("--output", default="stdout",        help="Output: stdout or a file path")
    parser.add_argument("--server", action="store_true",     help="Run as FastAPI server instead")
    args = parser.parse_args()

    if args.server:
        import uvicorn
        uvicorn.run(app, host="0.0.0.0", port=3004)
        sys.exit(0)

    # CLI mode — resolve aliases
    voice_id = LEGACY_VOICE_MAP.get(args.voice, args.voice)
    if voice_id not in CHARACTER_PROFILES:
        print(
            f"[Resonance™] Unknown voice '{voice_id}'. Available: {list(CHARACTER_PROFILES.keys())}",
            file=sys.stderr
        )
        sys.exit(1)

    if not args.text or len(args.text.strip()) == 0:
        print("[Resonance™] Error: --text is required and cannot be empty.", file=sys.stderr)
        sys.exit(1)

    if len(args.text) > 5000:
        print("[Resonance™] Error: text too long (max 5000 chars).", file=sys.stderr)
        sys.exit(1)

    audio_bytes = generate_speech(args.text, voice_id, args.speed)

    if args.output == "stdout":
        sys.stdout.buffer.write(audio_bytes)
        sys.stdout.buffer.flush()
    else:
        with open(args.output, "wb") as f:
            f.write(audio_bytes)
        print(f"[Resonance™] Written to {args.output}", file=sys.stderr)
