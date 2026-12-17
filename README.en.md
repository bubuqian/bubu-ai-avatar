# Bubu AI Avatar · Local AI avatar video generator

[中文](README.md) · [Agent setup](INSTALL.md) · [Manual setup](FIRST-RUN.en.md) · [System requirements](SYSTEM-REQUIREMENTS.md) · [User guide](START.md) · [v1.0.0-rc.8](CHANGELOG.md)

Turn a script, slide deck or idea into a video with your face and voice. **Generate avatar footage on your Windows PC without paying for a cloud video API or video credits.**

## Setup

**Recommended: copy this message to an AI agent that can run commands on your PC.**

```text
Help me install Bubu AI Avatar on Windows. Use only this repository:
https://github.com/bubuqian/bubu-ai-avatar
Verify the owner, project name and your access. Prefer the official Windows
Share release, or use the default branch ZIP. Stop if the repo is unavailable.
Check the source and paths. Extract into a new writable folder; never overwrite.
Read INSTALL.md at the app root. Check first without changes. Reuse existing
components and ComfyUI. Skip H3 Image by default. For each missing component,
explain its purpose, source, size, location and impact. Ask before installing
each one, then recheck. Ask before saving settings, connecting clients or
starting the app. Do not read personal media or render videos.
```

**Already extracted?** Point your agent at the app folder: “Read INSTALL.md here. Start with read-only checks, skip H3 Image, and ask before each install, configuration step or launch. Do not read personal media or render videos.”

**Manual setup:** Choose **Code → Download ZIP** and extract the archive. Run `Setup-Bubu-AI-Avatar.bat`, then `Start-Bubu-AI-Avatar.bat`. To try the editor, skip the models and open **Projects → Guided sample**.

![Presenter composition exported from Bubu AI Avatar](docs/presenter-en.jpg)

*Still rehearsal frame exported by the app with a fictional presenter. It shows the layout, not a frame of H3-generated motion.*

**Looking for a self-hosted HeyGen alternative?** Edit the sample script and scenes without any model downloads. Generating a presenter requires local ComfyUI, FastH3 and a compatible GPU. Optional AI services or agents may use the internet and charge separately. See the [noncommercial license](LICENSE) and the [separate terms and territory restrictions for models](LICENSE-AUDIT.md).

## What are you starting with?

| Your material | Choose | What you can do |
| --- | --- | --- |
| A topic, notes or a script | **Explainer video** | Give AI Director a target duration. Review its script and storyboard, then mix a presenter, callouts and full-screen graphics. Already have a script? Split it locally. |
| PPTX, PDF, HTML or a public webpage | **Presentation explainer** | Pick from six modes: slides first, presenter first, equal split, stacked portrait, AI layout selection or a new visual story based on your material. |
| A finished script | **Script to presenter video** | Keep the wording and split it locally without an LLM. Choose landscape or portrait, audition takes and adjust gestures. |
| Existing footage or a test shot | **Manual editor** | Arrange dialogue, audio, gestures and visuals for each segment. Reuse approved presenter footage when it fits. |

## What do I need to make a video?

| Goal | Requirements | Model files |
| --- | --- | ---: |
| Edit scripts and browse templates | Windows x64, standalone Node.js **22.19+**, modern browser | None |
| Assemble and export | FFmpeg and ffprobe. HTML motion also needs Edge or Chrome, HyperFrames and GSAP. Setup can install the [motion tools](vendor/motion/THIRD-PARTY.md) via npm. | None |
| Animate a presenter from your own portrait and recording | Local ComfyUI, FastH3 OmniRef INT8, compatible nodes, encoder and both video and audio VAEs | 43.71 GB |
| Read a new script in your voice | Optional VoxCPM2 and compatible NVIDIA CUDA hardware. Local ComfyUI must be running and idle for a queue check. | +4.96 GB |
| Cut a person out of a photo | Optional BiRefNet HR. Skip it with a finished portrait. A transparent PNG needs just the compositing tools. | +0.44 GB |
| Generate a backdrop from text or redraw a portrait | Optional H3 Image, skipped by default | +68.54 GB |

**Video, voice and matting total about 49.12 GB.** This is disk space for model files from scratch, not VRAM or the app download. Reuse existing files. Allow extra space for runtimes, caches and projects. Some components go under `%LOCALAPPDATA%\AvatarStudio`, usually on the system drive. [Storage breakdown](SYSTEM-REQUIREMENTS.md#model-files)

**GPU and RAM:** Consider NVIDIA RTX 40 or 50 series GPUs. Some quantized workflows can offload to system RAM with 12–16 GB of dedicated VRAM. This does **not guarantee the default workflow will run**. 24 GB or more gives extra headroom. Do not count shared GPU memory as dedicated VRAM. [Hardware checks](SYSTEM-REQUIREMENTS.md#english)

**Connect one local ComfyUI instance.** The app does not install, launch or stop it. Model weights are not included.

1. Start your existing installation or choose [Comfy Desktop](https://docs.comfy.org/installation/desktop/install) or [Windows Portable](https://docs.comfy.org/installation/comfyui_portable_windows). Review the [model terms and territories](LICENSE-AUDIT.md), then follow the [ComfyUI guide](COMFYUI-HANDOFF.en.md) and [model manifest](model-manifest.json) for missing components.
2. Run setup again. It checks local ports `8188` and `8000`. For another port, enter the actual local URL. Save, then run **Compatibility check** in the app. A successful API check does not guarantee a successful render.
3. **Only if you need image generation**, open **Studio status → [Set up H3 Image](SYSTEM-REQUIREMENTS.md#h3-image-en)**. Review the checklist or copy instructions for your agent. Replacing a background, reusing a portrait and using it for first and last frames do not require H3 Image.

## First video

Open the local app (default `http://127.0.0.1:8193/`) and choose **Projects → Guided sample → Create editable sample**. The first segment features a presenter, the second adds a visual and the third is a full-screen graphic. The sample includes no recordings or real identities.

1. **Prepare the presenter.** Use only authorized portraits and voices. The reference portrait sets the person, background and framing. Reuse one or select **Create from a source photo → Keep the original photo, replace the background**. Pick a backdrop, composite and review it. For desk shots, use a seated, waist-up photo. A cutout cannot add missing hands.
2. **Edit and listen.** Supply a recording that matches the script or use 6–10 seconds of clear solo speech from an audio file or selfie video as a voice reference. Generate, audition and select a take. The reference sets the voice, not the words. The selected track sets the duration: 2–14.8 seconds per presenter segment.
3. **Generate selected segment.** Check lip sync, hands, captions and graphics under **Takes**. Motion rehearsals use a still portrait and cannot verify lip sync.
4. **Finish the video.** Prepare each segment’s audio, then run **Check inputs & estimate**. Review which takes will be reused or regenerated before **Render and join full video**. Follow **Operations** for progress. Early jobs may lack estimates. Check before submitting again.

**Revise a scene, not the entire video.** Compare voice and video takes. If the script, audio and performance still match the approved footage, use **Recompose this segment** to update captions, layout or motion. Save versions, branch a project or [create a series](START.md#english) to reuse the look next time.

## Change the setting without redrawing the person

Combine a photo cutout with your own scene or [six built-in backdrops](SYSTEM-REQUIREMENTS.md#backdrops-en): a study, tech studio, newsroom, office desk, reading desk or creator desk with a boom mic. No H3 Image required.

![Creating a portrait from a source photo with built-in backdrops and desk setups](docs/backdrops-en.png)

Choose **Create from a source photo → Keep the original photo, replace the background → Built-in scenes**. The creator desk places the mic near the estimated mouth position when composing the portrait. Check that it leaves the mouth visible. No H3 Image needed.

## Present your slides

Choose a mode when creating a **Presentation explainer** and preview **Framed PPT**. Import your deck, review the pages and set a target duration. With in-app AI connected, select **Plan presentation**, check the script and citations, then apply the plan to your segments. Changing modes requires a new project.

PPTX and PDF import as static pages. If formatting shifts or you use Keynote, export to PDF and import with Poppler. HTML presentations are rebuilt from static text. Clicks, scripts and animations are not preserved. For your own animations see [segment media](SCENE-TIMELINE.md).

![Creating a presentation: choose the layout mode, visual theme and Framed PPT preview](docs/create-en.png)

## Choose a look for your explainer

**Time the visuals to the narration.** Use a theme for graphics alone or carry it across presenter frames, split screens, captions and transitions. Themes work in explainers and all six presentation modes. Slides come from the imported pages, so the video model never redraws their text. [Add video or self-contained HTML animation](SCENE-TIMELINE.md) to supported segments.

![Six visual treatments of the same topic](docs/themes-en.jpg)

Six examples from the [22 built-in themes](VISUAL-TEMPLATES.md#english). When creating a presentation, switch between **Style sample** and **Framed PPT** to compare the layouts first.

## Let your agent direct a scene

**Choose manual editing, in-app AI or your own agent.** With a script, edit manually. For in-app writing and planning, connect Codex CLI or a compatible API in Settings. Already have an agent that can use tools on this PC? Use **Connect my agent**, `Connect-Agent.bat` or [CLI / MCP](FIRST-RUN.en.md#agent). No browser UI, second LLM connection or third-party Skills required.

**For creative work**, choose **Explainer video** or **Presentation explainer → AI creative director**. Your agent can study template code or create HTML animation timed to approved narration. The app previews, renders and composites it. [Setup and permissions](INSTALL.md#english) · [Popcorn animation source](examples/popcorn-overlay.html)

> Make a one-minute explainer about why the large popcorn at the movies looks like a deal. Use fictional prices and Folio’s magazine collage style. Show a small for ¥12 and a large for ¥20 on ticket stubs. When the narration mentions the medium, slide in a ¥19 ticket and circle the ¥1 difference. Show me the script and storyboard before generating anything.

## Will this use GPU memory when I’m done?

**Model files on disk do not reserve VRAM on their own.** Leave ComfyUI off when editing text. Rendering can use substantial GPU, VRAM and system memory, so avoid running a game or another export at the same time. ComfyUI [may keep models in memory](https://docs.comfy.org/development/comfyui-server/startup-flags) after a job finishes. An empty queue does not mean VRAM is free.

1. Save all tabs, stop previews and wait for downloads to finish. Check **Operations** and the entire ComfyUI queue, including other projects. Wait for active and pending jobs to finish.
2. Click the **ComfyUI** status at the top → **Studio status → Stop Studio**. Closing a tab or clicking **Close panel** does not stop the service. Stopping Studio leaves ComfyUI running.
3. To free resources for another application, check nobody else needs ComfyUI and exit it separately. Quit the desktop application or press `Ctrl+C` in the specific terminal running your manual or portable backend. Wait for shutdown. Check dedicated GPU memory in Task Manager → Performance → GPU. Start ComfyUI again when needed.

![Stop Studio in the lower right of the status panel](docs/exit-en.png)

## Privacy and usage

- Single-user, local use only. Do not expose the ports. Projects and media default to `local-data`; ComfyUI may retain separate input and output files. Never publish personal project folders, settings, credentials or raw setup reports.
- Local generation does not mean every feature is offline. Your chosen AI provider or agent may receive scripts, slide text or other material. Visual review is off by default. [Data and network use](PRIVACY.md)
- Use authorized media, disclose AI-generated content and check the [separate model and territory terms](LICENSE-AUDIT.md) before downloading. This project is independent of HeyGen.

## License

The project's own code and documentation are credited to [bubuqian](https://github.com/bubuqian) and licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE). The license permits noncommercial use and modification and allows redistribution of the original or modified software under its terms. Noncommercial use is not limited to personal use. When redistributing, provide the license text or its official URL and retain the `Required Notice:` statement in [NOTICE](NOTICE). The project is provided as is, with no commitment to support it or merge contributions.

Third-party components, model weights, and assets are not covered by the project's license. They are subject to their own terms; see the [license audit](LICENSE-AUDIT.md), including the separate terms for H3 and H3 Image.
