import librosa
import soundfile as sf
import numpy as np
import os

MASTER = "/root/.openclaw/workspace/JDV_Labs/BGE/Voices/gisclerc_master_template.wav"
VOICES_DIR = "/root/.openclaw/workspace/JDV_Labs/VoiceEngine/voices/"
os.makedirs(VOICES_DIR, exist_ok=True)

# Character definitions: (pitch_semitones, speed_factor)
# speed_factor > 1.0 = faster speech, < 1.0 = slower speech
CHARACTERS = {
    "gisclerc": (0, 1.0),
    "declan":   (-2, 0.95),
    "coach":    (-3, 0.90),
    "charlotte":(7,  1.05),
    "narrator": (-1, 0.85),
    "vera":     (5,  1.0),
    "sterling": (-4, 0.88),
    "echo":     (1,  1.1),
    "jerry":    (-1, 1.05),
    "marco":    (0,  1.02),
    "ravi":     (2,  1.08),
    "grove":    (-1, 0.95),
}

def derive_voice(audio, sr, pitch_semitones, speed_factor):
    """Apply pitch shift and time stretch to audio."""
    # Pitch shift first (preserves duration)
    if pitch_semitones != 0:
        audio = librosa.effects.pitch_shift(audio, sr=sr, n_steps=float(pitch_semitones))
    # Time stretch: rate > 1 = faster, rate < 1 = slower
    if speed_factor != 1.0:
        audio = librosa.effects.time_stretch(audio, rate=speed_factor)
    # Normalize to prevent clipping
    max_val = np.max(np.abs(audio))
    if max_val > 0:
        audio = audio / max_val * 0.9
    return audio

print(f"Loading master template: {MASTER}")
audio, sr = librosa.load(MASTER, sr=22050, mono=True)
print(f"Loaded: {len(audio)/sr:.1f}s @ {sr}Hz")

for name, (pitch, speed) in CHARACTERS.items():
    print(f"Deriving {name} (pitch={pitch:+d}, speed={speed})...")
    derived = derive_voice(audio.copy(), sr, pitch, speed)
    out_path = os.path.join(VOICES_DIR, f"{name}.wav")
    sf.write(out_path, derived, sr)
    size = os.path.getsize(out_path)
    print(f"  -> {out_path} ({size/1024/1024:.2f}MB)")

print("\nAll voices derived successfully.")
print(f"Output directory: {VOICES_DIR}")
