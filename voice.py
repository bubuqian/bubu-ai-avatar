"""Use the existing offline VoxCPM2 runtime, with optional, separate style guidance."""
import base64
import json
import os
from pathlib import Path
import sys
import time

root, reference, text_file, output = map(Path, sys.argv[1:5])
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
runtime = Path(os.environ.get("AVATAR_VOX_RUNTIME", root / "apps/VoxCPM2/runtime_2_0_3"))
model = Path(os.environ.get("AVATAR_VOX_MODEL", root / "models/VoxCPM2"))
if not (model / "model.safetensors").is_file():
    raise SystemExit(f"VoxCPM2 weights are missing: {model}")
from native_integrity import check_managed_model

check_managed_model("vox", model)
if runtime.is_dir():
    sys.path.insert(0, str(runtime))
import numpy as np
import soundfile as sf
import torch
from voxcpm import VoxCPM

if not torch.cuda.is_available():
    raise SystemExit("VoxCPM2 requires the validated CUDA runtime on this machine")
seed = int(sys.argv[5]) if len(sys.argv) > 5 else 22112657
cfg_value = float(sys.argv[6]) if len(sys.argv) > 6 else 2.0
steps = int(sys.argv[7]) if len(sys.argv) > 7 else 10
instruction = base64.b64decode(sys.argv[8], validate=True).decode("utf-8") if len(sys.argv) > 8 else ""
if not 0 <= seed <= 0xFFFFFFFF or not 1.0 <= cfg_value <= 3.0 or not 4 <= steps <= 30:
    raise SystemExit("Invalid VoxCPM2 generation settings")
if len(instruction) > 120 or any(c in "()（）\r\n" for c in instruction):
    raise SystemExit("Invalid VoxCPM2 style instruction")
print("AVATAR_VOICE_PHASE:load", flush=True)
started = time.perf_counter()
voice = VoxCPM(str(model), enable_denoiser=False, optimize=False, device="cuda")
torch.cuda.synchronize()
loaded = time.perf_counter()
torch.manual_seed(seed)
text = text_file.read_text(encoding="utf-8").strip()
model_text = f"({instruction}){text}" if instruction else text
print("AVATAR_VOICE_PHASE:synth", flush=True)
wave = voice.generate(text=model_text, reference_wav_path=str(reference), cfg_value=cfg_value,
                      inference_timesteps=steps, denoise=False, normalize=False)
torch.cuda.synchronize()
elapsed = time.perf_counter() - loaded
peak = float(np.max(np.abs(wave)))
if not np.isfinite(wave).all() or peak < .006:
    raise SystemExit("Empty or invalid VoxCPM2 audio")
if peak > .87:
    wave = wave * (.87 / peak)
sample_rate = int(voice.tts_model.sample_rate)
print("AVATAR_VOICE_PHASE:save", flush=True)
with output.open("xb") as stream:
    sf.write(stream, wave, sample_rate, format="WAV", subtype="PCM_16")
print(json.dumps(dict(load_seconds=loaded-started, synth_seconds=elapsed, seconds=len(wave)/sample_rate,
                      seed=seed, cfg_value=cfg_value, inference_timesteps=steps, style_instruction=instruction)))
