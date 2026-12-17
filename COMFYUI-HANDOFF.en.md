# Bubu AI Avatar · Connect your existing ComfyUI installation

**Generate avatar footage on your PC without a paid cloud video API or cloud video generation tokens.** Optional AI services for writing and planning may charge separately.

**For local generation:** Windows and a GPU capable of running H3 locally. Opening projects and editing scripts do not require the video model. [GPU guidance, storage and test steps](SYSTEM-REQUIREMENTS.md#english).

**Skip H3 Image by default.** Reuse an approved portrait, or combine a cutout with the user's scene or [one of six built-in backdrops](SYSTEM-REQUIREMENTS.md#backdrops-en). Cutouts, audio-driven video and first/last frames do not depend on an image model. Do not flag the three `model-manifest.json` entries marked `"optional":"h3-image"` as missing for video.

**Only upon explicit request for local text-to-background or portrait redraw** run `node setup-windows.mjs -CheckOnly -IncludeH3Image` from the app folder. Offline or unchecked does not prove files are missing. In the existing instance’s default model directory, check the image checkpoint, INT8 encoder and image VAE (~68.54 GB total) against the manifest. Do not replace the NVFP4 video encoder. Follow the [optional setup steps](SYSTEM-REQUIREMENTS.md#h3-image-en), approve missing items individually, then repeat the check. Report the result and let the user initiate generation.

Before a download, report GPU model, dedicated VRAM, available disk space and missing components. Do not change precision or download weights without approval.

[中文交接](COMFYUI-HANDOFF.md)

Goal: connect Bubu AI Avatar for Windows to **one existing general-purpose ComfyUI instance** without changing other projects. Read [the first-run guide](FIRST-RUN.en.md) and the current computer's `local-data/setup/Setup-Report.json` first.

1. Confirm the existing instance's loopback HTTP address, nodes, and actual default model directory. Reuse it. If multiple instances respond, ask which to use. Do not create another instance or service as a precaution.
2. Use `model-manifest.json` to check the FastH3 OmniRef INT8 ConvRot video checkpoint, video encoder and VAEs, plus optional H3 Image, VoxCPM2 and BiRefNet files as needed. Reuse verified files rather than downloading duplicates. Review [the license audit](LICENSE-AUDIT.md) and storage needs before copying or downloading anything. Do not upgrade or replace drivers, Python, PyTorch/CUDA, models, or nodes in the existing installation to make an unchecked guess.
3. The app builds its graphs in `comfy.mjs` using the baseline in `profile.mjs`. Check the actual node classes, inputs, weights, and attention backend. Report a mismatch rather than silently changing precision or a generation preset.
4. You can run `.\Setup-Bubu-AI-Avatar.bat -SaveDetected -Language en -ComfyUrl http://127.0.0.1:8188` with the verified URL and user permission to save detected paths. Reuse a native VoxCPM2 install with `-VoxPython <python.exe> -VoxModel <model-folder>`. For an existing native ComfyUI matting library, specify `-ComfyRoot <code-root> -ComfyModels <model-root> -ComfyPython <python.exe>`. Alternatively, the user can opt in to the standalone native BiRefNet installation during interactive setup. None of those steps starts a second ComfyUI.
5. Use authorized inputs and wait until the shared queue is idle before performing a real test. Check FastH3 voice-driven video, VoxCPM2 and BiRefNet if needed, and a captioned export. Record which checks only confirmed files or API options, and which ran actual generation. Bubu AI Avatar outputs should remain in `local-data`.

Do not copy credentials, private reference media, or machine-specific settings from another computer. Use the user’s Codex CLI or compatible API in the editor, or [connect an external agent](skills/avatar-studio/SKILL.md) without configuring a second model.

## Video workflow checklist

Use the [manifest](model-manifest.json), [submitted graphs](comfy.mjs) and [runtime profile](profile.mjs). You do not need to open a sample graph in the ComfyUI editor. Check the connected instance before downloading files.

| Goal | What to check |
| --- | --- |
| Generate a presenter | `UNETLoader` selects FastH3 OmniRef 8-step INT8. `CLIPLoader` uses `minimax` with the NVFP4 video encoder. `VAELoader` loads the video and audio VAEs separately. |
| Drive speech from the approved track | `MiniMaxH3AudioConditioningT8` supports `Hybrid`, `lock_source`, `drive_audio`, `final_audio` and `first_frame`. |
| Return to the same pose | The same T8 node needs `last_frame`. Both ends use one approved portrait, not a newly generated image or the previous clip’s last frame. |
| Use motion reference | Verify `LoadVideo`, `GetVideoComponents` and T8 input `ref_videos.ref_video_0`. This mode does not force a fixed last frame. |
| Sample the video | Check `MiniMaxH3SigmaShift`, `ModelAttentionBackend` and the `vsa` option on `BlockSparseAttention`. Node discovery is not a GPU test. |
| Optional stills | Check `MiniMaxH3ImageConditioning` and the three image files only on request. |

Open PowerShell in the app folder. Replace this example address with the one already in use. Run a check first:

```powershell
.\Setup-Bubu-AI-Avatar.bat -CheckOnly -Language en -ComfyUrl http://127.0.0.1:8188
```

If the API is offline, check the service and port. If a loader does not list a file, check its name, directory and model-list refresh before suggesting any download.
