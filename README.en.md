# Bubu AI Avatar · Local AI avatar video generator

[中文](README.md) · [Agent setup](INSTALL.md#english) · [Manual setup](FIRST-RUN.en.md#manual-setup) · [System requirements](SYSTEM-REQUIREMENTS.md#english) · [User guide](START.md#english) · [v1.0.0](CHANGELOG.md)

[Download for Windows](https://github.com/bubuqian/bubu-ai-avatar/releases/latest/download/Bubu-AI-Avatar-Share-Windows-Bilingual.zip) · [Agent Skill only](https://github.com/bubuqian/bubu-ai-avatar/releases/latest/download/Bubu-AI-Avatar-Skill.zip)

Turn a script, slide deck or idea into a video with your face and voice. **Generate avatar footage on your Windows PC without paying for a cloud video API or video credits.**

## Setup

**Recommended: send one request to a trusted agent that runs local commands and can install Skills from GitHub.**

```text
Install the skills/avatar-studio Skill from https://github.com/bubuqian/bubu-ai-avatar and follow it to connect this PC. Reuse my setup and ask before making changes.
```

The [Skill](skills/avatar-studio/SKILL.md) guides setup and calls the local app. It checks for an existing installation before proposing downloads. Installing the Skill alone does not install the app or models.

**Already have the app, or no GitHub support?** Import the entire `skills/avatar-studio` folder, or `Bubu-AI-Avatar-Skill.zip` if offered with a release. In WorkBuddy, use local import if direct installation isn’t available.

**No local shell access?** Stop and follow [manual setup](FIRST-RUN.en.md#manual-setup). Reuse your existing folder. For a first install, get the [official Windows Share release](https://github.com/bubuqian/bubu-ai-avatar/releases), or the [main ZIP](https://github.com/bubuqian/bubu-ai-avatar/archive/refs/heads/main.zip) if no release is available. Viewing the page doesn’t download the app. Extract a verified ZIP to a new folder. Don’t use mirrors or create an empty install folder.

**Already using the Windows app?** In **Settings → App updates**, choose silent updates or manual checks only. By default, the app checks GitHub daily for stable releases and asks before installing at startup. Desktop and agent launches share the setting and never interrupt production. [Manual upgrades and rollback](START.md#same-pc-upgrades-and-rollback)

### Make your first video

**With your agent.** Say this in the same chat:

```text
Use Bubu AI Avatar to help me make a presenter video.
```

For a new video, your agent first asks for a presenter photo or a saved presenter if you haven't provided one. Then it checks the topic, duration and aspect ratio. To use your own face and voice, have a clear front-facing upper-body photo and a **4–15 second** selfie video or audio recording of just you speaking (6–10 seconds is ideal). No need to extract the audio or write a script first. Point the agent to the local files when asked.

**Follow along in Live studio.** Review the portrait, listen to narration, track progress and watch the finished video on one page with the same header and footer as the main studio. The Skill asks your agent to show the local page in its built-in browser first, then use the system browser only if it can’t show the page there. To avoid pop-ups, say “Just send me the local link.” Closing the page won’t stop submitted jobs.

For explainers and presentations, describe a style, let your agent suggest one, or preview all 22 templates in Live studio. Click **Choose** to send your preference without starting a render. You can also give your agent a number from the gallery ([1](docs/gallery-en-1.jpg) / [2](docs/gallery-en-2.jpg)). Review the portrait and plan first, then listen to the narration before deciding whether to render.

**On your own.** Double-click `Start-Bubu-AI-Avatar.bat` in the app folder, then choose **Projects → New project**. Presenter videos support **16:9 widescreen, 4:3 landscape and 9:16 portrait**. To explore first, open **Guided sample**.

External agents don't need Codex CLI or MCP registration. In-app AI is optional under Settings. Connecting does not verify rendering. Approve any missing components before installation.

**Manual setup:** After extraction, run `Setup-Bubu-AI-Avatar.bat`. To remember this folder for a portable Skill, choose **7** in `Connect-Agent.bat`. To install a client-specific copy instead, use the corresponding fallback (WorkBuddy: **6**). To try the editor without models, run `Start-Bubu-AI-Avatar.bat` and open **Projects → Guided sample**.

![Presenter composition exported from Bubu AI Avatar](docs/presenter-en.jpg)

*Still rehearsal frame exported by the app with a fictional presenter. It shows the layout, not a frame of H3-generated motion.*

**Looking for a self-hosted HeyGen alternative?** Edit the sample script and scenes without any model downloads. Generating a presenter requires local ComfyUI, FastH3 and a compatible GPU. Optional AI services or agents may use the internet and charge separately. See the [noncommercial license](LICENSE) and the [separate terms and territory restrictions for models](LICENSE-AUDIT.md).

## What are you starting with?

**Frame first, then choose how to explain.** Start with a front-facing waist-up photo. Preview the delivery crop and adjust size and position. In Explainers and Studio presentations, mix 22 styles, 14 diagram and card formats, original Agent animation and your own footage shot by shot. [Explore diagrams and styles](VISUAL-TEMPLATES.md#english)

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

**Video, voice and matting total about 49.12 GB.** This is disk space for model files from scratch, not VRAM or the app download. Reuse existing files. Allow extra space for runtimes, caches and projects. Some components go under `%LOCALAPPDATA%\AvatarStudio`, usually on the system drive. [Storage breakdown](SYSTEM-REQUIREMENTS.md#model-files)

**GPU and RAM:** Consider NVIDIA RTX 40 or 50 series GPUs. Some quantized workflows can offload to system RAM with 12–16 GB of dedicated VRAM. This does **not guarantee the default workflow will run**. 24 GB or more gives extra headroom. Do not count shared GPU memory as dedicated VRAM. [Hardware checks](SYSTEM-REQUIREMENTS.md#english)

**Connect one local ComfyUI instance.** The app does not install, launch or stop it. Model weights are not included.

1. Start your existing installation or choose [Comfy Desktop](https://docs.comfy.org/installation/desktop/install) or [Windows Portable](https://docs.comfy.org/installation/comfyui_portable_windows). Review the [model terms and territories](LICENSE-AUDIT.md), then follow the [ComfyUI guide](COMFYUI-HANDOFF.en.md) and [model manifest](model-manifest.json) for missing components.
2. Run setup again. It checks local ports `8188` and `8000`. For another port, enter the actual local URL. Save, then run **Compatibility check** in the app. A successful API check does not guarantee a successful render.

## First video

New presenter-only projects default to **16:9 widescreen**. You can also choose 4:3 landscape or 9:16 portrait. Set the ratio first so the new portrait is composed for the intended frame. Existing projects keep their framing. Audition before shortening a script; the recorded length is what counts.

Open the local app (default `http://127.0.0.1:8193/`) and choose **Projects → Guided sample → Create editable sample**. The first segment features a presenter, the second adds a visual and the third is a full-screen graphic. The sample includes no recordings or real identities.

1. **Prepare the presenter.** Use only authorized portraits and voices. The reference portrait sets the person, background and framing. Reuse one or select **Create from a source photo → Keep the original photo, replace the background**. Pick a backdrop, composite and review it. For desk shots, use a seated, waist-up photo. A cutout cannot add missing hands.
2. **Edit and listen.** Supply a recording that matches the script or use 6–10 seconds of clear solo speech from an audio file or selfie video as a voice reference. Generate, audition and select a take. The reference sets the voice, not the words. The selected track sets the duration: 2–14.8 seconds per presenter segment.
3. **Generate selected segment.** Check lip sync, hands, captions and graphics under **Takes**. Motion rehearsals use a still portrait and cannot verify lip sync.
4. **Finish the video.** Prepare each segment’s audio, then run **Check inputs & estimate**. Review which takes will be reused or regenerated before **Render and join full video**. Follow **Operations** for progress. Early jobs may lack estimates. Check before submitting again.

**Revise a scene, not the entire video.** Compare voice and video takes. If the script, audio and performance still match the approved footage, use **Recompose this segment** to update captions, layout or motion. Save versions, branch a project or [create a series](START.md#english) to reuse the look next time.

## Change the setting without redrawing the person

Combine a photo cutout with your own scene or [six built-in backdrops](SYSTEM-REQUIREMENTS.md#backdrops-en): a study, tech studio, newsroom, office desk, reading desk or creator desk with a boom mic.

When you combine a photo cutout or transparent PNG with a built-in or uploaded scene, the app automatically removes color fringes, gently softens the outline and blends a little ambient light into the edges. This step doesn’t redraw the face or require extra software or models. Green screens and flat colors skip this step. Importing a finished portrait or reusing an approved one won’t reprocess its edges. To apply blending, make a new composite from the original and approve it before rendering.

![Creating a portrait from a source photo with built-in backdrops and desk setups](docs/backdrops-en.png)

Choose **Create from a source photo → Keep the original photo, replace the background → Built-in scenes**. The creator desk places the mic near the estimated mouth position when composing the portrait. Check that it leaves the mouth visible.

**Advanced: generate a scene or redraw the presenter.** To do this locally, open **Create from a source photo**, choose **Generate a background** or **Redraw presenter and background with H3**, then click **[Set up H3 Image](SYSTEM-REQUIREMENTS.md#h3-image-en)**. A full set of model files takes about 68.54 GB. Reuse existing files.

## Present your slides

Choose a mode when creating a **Presentation explainer** and preview **Framed PPT**. Import your deck, review the pages and set a target duration. With in-app AI connected, select **Plan presentation**, check the script and citations, then apply the plan to your segments. Changing modes requires a new project.

PPTX and PDF import as static pages. If formatting shifts or you use Keynote, export to PDF and import with Poppler. HTML presentations are rebuilt from static text. Clicks, scripts and animations are not preserved. For your own animations see [segment media](SCENE-TIMELINE.md).

![Creating a presentation: choose the layout mode, visual theme and Framed PPT preview](docs/create-en.png)

## Choose a look for your explainer

**Time the visuals to the narration.** Use a theme for graphics alone or carry it across presenter frames, split screens, captions and transitions. Themes work in explainers and all six presentation modes. Slides come from the imported pages, so the video model never redraws their text. [Add video or self-contained HTML animation](SCENE-TIMELINE.md) to supported segments.

![Six visual treatments of the same topic](docs/themes-en.jpg)

Six examples from the [22 built-in themes](VISUAL-TEMPLATES.md#english). When creating a presentation, switch between **Style sample** and **Framed PPT** to compare the layouts first.

## Let your agent direct a scene

**Choose manual editing, in-app AI or your own agent.** Edit a script manually, or connect Codex CLI or a compatible API in Settings for in-app writing and planning. Your own agent can use the [Skill and CLI](FIRST-RUN.en.md#agent) directly. Already connected? Skip setup. For manual connection, use **Connect my agent** or `Connect-Agent.bat`. MCP is an advanced option.

**Before rendering.** Your agent can check JPEG photo dimensions. If you need a particular duration or a diagram or animation in a specific scene, ask your agent to include those requirements at both preflight and submission. The app checks frame-aligned narration length and visual types before starting the render.

**For creative work**, choose **Explainer video** or **Presentation explainer → AI creative director**. Your agent can study template code or create HTML animation timed to approved narration. The app previews, renders and composites it. [Setup and permissions](INSTALL.md#english) · [Popcorn animation source](examples/popcorn-overlay.html)

**Need a revision?** Name the scene and describe the change in the same chat. For caption or graphic edits, keep the approved presenter footage, preview and recompose.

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
