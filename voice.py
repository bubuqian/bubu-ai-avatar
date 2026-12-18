"""Use the existing offline VoxCPM2 runtime, with optional, separate style guidance."""
import base64
import json
import os
import re
from pathlib import Path
import sys
import time

root, reference, text_file, output = map(Path, sys.argv[1:5])
batch = sys.argv[-1] == "--batch"
if batch:
    import threading

    sys.argv.pop()
    # The parent grants one more line only after saving the current asset.
    # Listen even during CUDA work: a closed pipe means the job owner died
    # (including when only the Windows launcher was terminated).
    advance = threading.Semaphore(0)

    def listen():
        try:
            while os.read(sys.stdin.fileno(), 1) == b"+":
                advance.release()
        finally:
            os._exit(1)

    threading.Thread(target=listen, daemon=True).start()
    lines = json.loads(text_file.read_text(encoding="utf-8"))
    if not isinstance(lines, list) or not lines or not all(
        isinstance(row["id"], str) and row["id"].isascii() and row["id"].isdigit()
        and isinstance(row["text"], str) and row["text"].strip() for row in lines
    ):
        raise SystemExit("Invalid VoxCPM2 batch")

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
if batch:
    # A warm encoder can return different features. Reuse only the original reference.
    torch.manual_seed(seed)
    reference_cache = voice.tts_model.build_prompt_cache(reference_wav_path=str(reference))
torch.cuda.synchronize()
load_seconds = time.perf_counter() - started


def synthesize(text, destination, reused=False):
    torch.manual_seed(seed)
    text = text.strip()
    model_text = f"({instruction}){text}" if instruction else text
    print("AVATAR_VOICE_PHASE:synth", flush=True)
    before = time.perf_counter()
    if batch:
        # Mirror VoxCPM.generate with normalization and denoising off.
        wav, _, _ = voice.tts_model.generate_with_prompt_cache(
            target_text=re.sub(r"\s+", " ", model_text), prompt_cache=reference_cache,
            min_len=2, max_len=4096, inference_timesteps=steps, cfg_value=cfg_value,
            retry_badcase=True, retry_badcase_max_times=3, retry_badcase_ratio_threshold=6.0,
        )
        wave = wav.squeeze(0).cpu().numpy()
    else:
        wave = voice.generate(text=model_text, reference_wav_path=str(reference), cfg_value=cfg_value,
                              inference_timesteps=steps, denoise=False, normalize=False)
    torch.cuda.synchronize()
    elapsed = time.perf_counter() - before
    peak = float(np.max(np.abs(wave)))
    if not np.isfinite(wave).all() or peak < .006:
        raise SystemExit("Empty or invalid VoxCPM2 audio")
    if peak > .87:
        wave = wave * (.87 / peak)
    sample_rate = int(voice.tts_model.sample_rate)
    print("AVATAR_VOICE_PHASE:save", flush=True)
    with destination.open("xb") as stream:
        sf.write(stream, wave, sample_rate, format="WAV", subtype="PCM_16")
    return dict(load_seconds=0 if reused else load_seconds, synth_seconds=elapsed, seconds=len(wave)/sample_rate,
                seed=seed, cfg_value=cfg_value, inference_timesteps=steps, style_instruction=instruction)


if batch:
    for i, row in enumerate(lines):
        if i:
            advance.acquire()
        report = synthesize(row["text"], output / f"voice-{row['id']}.wav", reused=i > 0)
        report["model_reused"] = i > 0
        print("AVATAR_VOICE_RESULT:" + json.dumps(dict(scene=row["id"], report=report)), flush=True)
else:
    print(json.dumps(synthesize(text_file.read_text(encoding="utf-8"), output)))
