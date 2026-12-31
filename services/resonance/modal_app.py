"""
Resonance™ v3 — Presenz Zero-Gemini Serverless GPU Voice Engine
Runs Chatterbox Turbo / ChatterboxTTS (MIT open-weight zero-shot voice cloning)
on Modal Serverless GPU (NVIDIA L4), cloning directly from BGE's 4 mastered WAV
reference voices stored in /app/masters.
"""

import hmac
import io
import math
import os
import re
import threading
from pathlib import Path
from typing import Optional

import modal

APP_NAME = "presenz-resonance-v3"
RESONANCE_VERSION = "3.0.0"
MAX_TEXT_LENGTH = 5000
MAX_CHUNK_CHARS = 420
SILENCE_GAP_SECONDS = 0.16
TARGET_PEAK = 0.90

REQUIRED_MASTERS = (
    "bge_female_warm.wav",
    "bge_female_exec.wav",
    "bge_male_warm.wav",
    "bge_male_exec.wav",
)

VOICE_MASTER_MAP: dict[str, str] = {
    # Female Warm
    "vera": "/app/masters/bge_female_warm.wav",
    "charlotte": "/app/masters/bge_female_warm.wav",
    # Female Executive
    "sloane": "/app/masters/bge_female_exec.wav",
    "patricia": "/app/masters/bge_female_exec.wav",
    # Male Warm
    "grove": "/app/masters/bge_male_warm.wav",
    "marco": "/app/masters/bge_male_warm.wav",
    "coach": "/app/masters/bge_male_warm.wav",
    "ravi": "/app/masters/bge_male_warm.wav",
    # Male Executive
    "narrator": "/app/masters/bge_male_exec.wav",
    "declan": "/app/masters/bge_male_exec.wav",
    "jerry": "/app/masters/bge_male_exec.wav",
    "sterling": "/app/masters/bge_male_exec.wav",
    "echo": "/app/masters/bge_male_exec.wav",
    "gisclerc": "/app/masters/bge_male_exec.wav",
}

CHARACTER_DESCRIPTIONS: dict[str, str] = {
    "vera": "Warm coach female, encouraging primary coach",
    "charlotte": "Natural American female, expressive storytelling coach",
    "sloane": "Executive female strategist, crisp leadership presence",
    "patricia": "Senior executive female mentor, poised institutional authority",
    "grove": "Rigorous interviewer, neutral and precise",
    "marco": "Warm insider, upbeat coaching partner",
    "coach": "Motivational deep voice, steady drill cadence",
    "ravi": "Peer negotiator, agile conversational cadence",
    "narrator": "Measured objective narrator and debrief voice",
    "declan": "Deep authoritative male, executive investor cadence",
    "jerry": "Sharp executive edge, high-pressure interviewer",
    "sterling": "Commanding gravitas for flagship introductions",
    "echo": "High-tempo pressure challenger for crisis drills",
    "gisclerc": "Internal executive reference voice",
}

app = modal.App(APP_NAME)

hf_cache = modal.Volume.from_name(
    "presenz-resonance-hf-cache",
    create_if_missing=True,
)

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg", "libsndfile1")
    .uv_pip_install(
        "chatterbox-tts==0.1.7",
        "fastapi[standard]==0.124.4",
        "peft==0.18.0",
        "setuptools==81.0.0",
        "soundfile",
        "numpy",
    )
    .add_local_dir(Path(__file__).parent / "masters", remote_path="/app/masters")
)

with image.imports():
    import numpy as np
    import soundfile as sf
    import torch
    from fastapi import FastAPI, Header, HTTPException
    from fastapi.responses import Response
    from pydantic import BaseModel

    class SpeakRequest(BaseModel):
        text: str
        voice_id: str = "narrator"
        speed: float = 1.0


def strip_markdown_for_tts(raw: str) -> str:
    """Remove Markdown formatting so synthesized speech reads naturally."""
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    # Remove fenced code block delimiters while keeping inner text readable
    text = re.sub(r"```[a-zA-Z0-9_-]*\n?", " ", text)
    # Convert markdown images and links to readable labels
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    # Strip headings, blockquotes, and bullet prefixes per line
    text = re.sub(r"(?m)^\s*#{1,6}\s+", "", text)
    text = re.sub(r"(?m)^\s*>\s?", "", text)
    text = re.sub(r"(?m)^\s*[-*+•]\s+", "", text)
    # Strip inline code backticks
    text = re.sub(r"`([^`]+)`", r"\1", text)
    # Strip bold, italic, and strikethrough markers
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"__(.+?)__", r"\1", text)
    text = re.sub(r"(?<!\w)\*(?!\s)(.+?)(?<!\s)\*(?!\w)", r"\1", text)
    text = re.sub(r"(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)", r"\1", text)
    text = re.sub(r"~~(.+?)~~", r"\1", text)
    # Remove any stray markdown formatting tokens
    text = text.replace("**", "").replace("__", "").replace("`", "")
    text = re.sub(r"(?<!\w)\*(?!\w)", "", text)
    # Turn paragraph breaks into sentence pauses if missing punctuation
    text = re.sub(r"\n{2,}", ". ", text)
    text = re.sub(r"\n+", " ", text)
    # Collapse repeated whitespace and tidy stray double periods
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"\.\s*\.", ".", text)
    return text


def _split_oversized_sentence(sentence: str, max_chars: int) -> list[str]:
    """Split a single sentence > max_chars on clause or word boundaries."""
    clauses = re.split(r"(?<=[,;:])\s+|\s+—\s+", sentence)
    parts: list[str] = []
    current = ""

    for clause in clauses:
        clause = clause.strip()
        if not clause:
            continue
        if len(clause) > max_chars:
            if current:
                parts.append(current)
                current = ""
            words = clause.split(" ")
            buf = ""
            for word in words:
                candidate = f"{buf} {word}".strip() if buf else word
                if len(candidate) <= max_chars:
                    buf = candidate
                else:
                    if buf:
                        parts.append(buf)
                    buf = word
            if buf:
                parts.append(buf)
            continue

        candidate = f"{current} {clause}".strip() if current else clause
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                parts.append(current)
            current = clause

    if current:
        parts.append(current)
    return parts


def chunk_text_for_tts(text: str, max_chars: int = MAX_CHUNK_CHARS) -> list[str]:
    """Split text cleanly on sentence boundaries, keeping chunks <= max_chars."""
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    sentences = re.split(r"(?<=[.!?])\s+", cleaned)
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence:
            continue
        if len(sentence) > max_chars:
            if current:
                chunks.append(current)
                current = ""
            chunks.extend(_split_oversized_sentence(sentence, max_chars))
            continue

        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                chunks.append(current)
            current = sentence

    if current:
        chunks.append(current)
    return chunks


def _verify_service_key(provided_key: Optional[str]) -> None:
    expected_key = os.environ.get("JDV_SERVICE_KEY", "")
    if not expected_key:
        raise HTTPException(
            status_code=500,
            detail="JDV_SERVICE_KEY not configured on server",
        )
    if not provided_key or not hmac.compare_digest(provided_key, expected_key):
        raise HTTPException(
            status_code=401,
            detail="Unauthorized: valid X-JDV-Service-Key header required",
        )


@app.cls(
    image=image,
    gpu=["T4", "L4", "A10G"],
    timeout=300,
    scaledown_window=180,
    volumes={"/root/.cache/huggingface": hf_cache},
    secrets=[modal.Secret.from_name("presenz-resonance-secrets")],
)
class ResonanceEngine:
    @modal.enter()
    def load_model(self) -> None:
        self._infer_lock = threading.Lock()
        self.model = None
        self.engine_variant = ""
        self.masters_loaded: list[str] = []

        # Verify all 4 BGE mastered WAV reference voices are mounted
        masters_dir = Path("/app/masters")
        missing: list[str] = []
        for filename in REQUIRED_MASTERS:
            master_file = masters_dir / filename
            if not master_file.is_file() or master_file.stat().st_size == 0:
                missing.append(filename)
            else:
                self.masters_loaded.append(filename)

        if missing:
            raise FileNotFoundError(
                f"Missing required BGE master WAV files in /app/masters: {', '.join(missing)}"
            )

        # Load ChatterboxTurboTTS via public snapshot_download (no HF_TOKEN required);
        # fall back cleanly to ChatterboxTTS if Turbo load fails
        try:
            from chatterbox.tts_turbo import ChatterboxTurboTTS
            from huggingface_hub import snapshot_download

            print(
                "[Resonance™ v3] Downloading/loading ResembleAI/chatterbox-turbo on CUDA...",
                flush=True,
            )
            ckpt_dir = snapshot_download(
                repo_id="ResembleAI/chatterbox-turbo",
                token=os.getenv("HF_TOKEN") or False,
                allow_patterns=["*.safetensors", "*.json", "*.txt", "*.pt", "*.model"],
            )
            self.model = ChatterboxTurboTTS.from_local(ckpt_dir, device="cuda")
            self.engine_variant = "chatterbox-turbo"
        except Exception as turbo_err:
            print(
                f"[Resonance™ v3] ChatterboxTurboTTS load failed ({type(turbo_err).__name__}: {turbo_err}); "
                "falling back to ChatterboxTTS...",
                flush=True,
            )
            from chatterbox.tts import ChatterboxTTS

            self.model = ChatterboxTTS.from_pretrained(device="cuda")
            self.engine_variant = "chatterbox"

        print(
            f"[Resonance™ v3] Model ready: variant={self.engine_variant}, sr={self.model.sr}",
            flush=True,
        )

        # Persist downloaded HuggingFace weights in the Modal Volume
        try:
            hf_cache.commit()
            print("[Resonance™ v3] Committed HuggingFace cache volume.", flush=True)
        except Exception as commit_err:
            print(
                f"[Resonance™ v3] Warning: hf_cache.commit() skipped ({commit_err})",
                flush=True,
            )

    def _synthesize_wav(self, cleaned_text: str, master_path: str) -> bytes:
        chunks = chunk_text_for_tts(cleaned_text, MAX_CHUNK_CHARS)
        if not chunks:
            raise ValueError("No speakable text after sanitization")

        sr = int(self.model.sr)
        silence_gap = np.zeros(int(sr * SILENCE_GAP_SECONDS), dtype=np.float32)
        segments: list[np.ndarray] = []

        with self._infer_lock:
            with torch.inference_mode():
                for idx, chunk in enumerate(chunks):
                    wav_tensor = self.model.generate(
                        chunk,
                        audio_prompt_path=master_path,
                    )
                    arr = (
                        wav_tensor.detach()
                        .squeeze()
                        .cpu()
                        .numpy()
                        .astype(np.float32)
                    )
                    if arr.ndim > 1:
                        arr = arr.mean(axis=0).astype(np.float32)
                    segments.append(arr)
                    if idx < len(chunks) - 1:
                        segments.append(silence_gap)

        audio = np.concatenate(segments) if len(segments) > 1 else segments[0]

        # Peak-normalize to 0.90
        peak = float(np.max(np.abs(audio))) if audio.size > 0 else 0.0
        if peak > 0.0:
            audio = (audio / peak) * TARGET_PEAK
        audio = np.clip(audio, -1.0, 1.0)

        buf = io.BytesIO()
        sf.write(buf, audio, sr, format="WAV", subtype="PCM_16")
        buf.seek(0)
        return buf.read()

    @modal.asgi_app()
    def web_app(self):
        api = FastAPI(
            title="Presenz | Resonance™ v3 Voice Engine",
            version=RESONANCE_VERSION,
        )

        @api.get("/health")
        def health():
            return {
                "status": "ok",
                "engine": "resonance",
                "version": RESONANCE_VERSION,
                "engine_variant": self.engine_variant,
                "model_loaded": self.model is not None,
                "masters_loaded": self.masters_loaded,
                "characters": list(VOICE_MASTER_MAP.keys()),
            }

        @api.get("/api/voice/characters")
        def list_characters(
            x_jdv_service_key: Optional[str] = Header(default=None),
        ):
            _verify_service_key(x_jdv_service_key)
            return {
                "engine": "resonance",
                "version": RESONANCE_VERSION,
                "engine_variant": self.engine_variant,
                "characters": {
                    voice_id: {
                        "master": Path(master_path).name,
                        "description": CHARACTER_DESCRIPTIONS.get(voice_id, ""),
                    }
                    for voice_id, master_path in VOICE_MASTER_MAP.items()
                },
            }

        @api.post("/api/voice/speak")
        def speak(
            req: SpeakRequest,
            x_jdv_service_key: Optional[str] = Header(default=None),
        ):
            _verify_service_key(x_jdv_service_key)

            if not req.text or not req.text.strip():
                raise HTTPException(status_code=400, detail="Text is required")
            if len(req.text) > MAX_TEXT_LENGTH:
                raise HTTPException(
                    status_code=400,
                    detail=f"Text too long (max {MAX_TEXT_LENGTH} chars)",
                )

            voice_id = req.voice_id.strip().lower()
            if voice_id not in VOICE_MASTER_MAP:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unknown voice_id '{req.voice_id}'. Available: {list(VOICE_MASTER_MAP.keys())}",
                )

            if (
                math.isnan(req.speed)
                or math.isinf(req.speed)
                or req.speed < 0.5
                or req.speed > 2.0
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Speed must be a number between 0.5 and 2.0",
                )

            cleaned_text = strip_markdown_for_tts(req.text)
            if not cleaned_text:
                raise HTTPException(
                    status_code=400,
                    detail="Text contains no speakable content after sanitization",
                )

            master_path = VOICE_MASTER_MAP[voice_id]
            master_name = Path(master_path).name

            try:
                wav_bytes = self._synthesize_wav(cleaned_text, master_path)
            except Exception as err:
                print(
                    f"[Resonance™ v3] Synthesis error for voice={voice_id}: {err}",
                    flush=True,
                )
                raise HTTPException(
                    status_code=500,
                    detail="Voice synthesis failed",
                )

            return Response(
                content=wav_bytes,
                media_type="audio/wav",
                headers={
                    "X-Voice-Id": voice_id,
                    "X-Voice-Master": master_name,
                    "X-Engine-Variant": self.engine_variant,
                    "X-Resonance-Version": RESONANCE_VERSION,
                    "Cache-Control": "no-store",
                },
            )

        return api
