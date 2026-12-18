# Bubu AI Avatar · First run on Windows

[中文说明](FIRST-RUN.md) · [ComfyUI handoff](COMFYUI-HANDOFF.en.md)

## Recommended: ask your agent to set up the app

Send this to a trusted agent that can install apps on this PC:

> Install the skills/avatar-studio Skill from https://github.com/bubuqian/bubu-ai-avatar and follow it to connect this PC. Reuse my setup and ask before making changes.

Already installed? Give your agent the original app folder instead of downloading again. If it cannot act on this PC, follow [manual setup](#manual-setup).

1. **Check first.** The agent looks for existing tools to reuse. You don’t need to install a second assistant.
2. **Choose what to change.** Your agent asks separately before saving settings, starting the local app or remembering its folder. For downloads, review the purpose, source, size, destination and impact first. Optional items can be skipped.
3. **Check the result.** Your agent will tell you whether it connected and how to resolve any blocker. Connection alone doesn't verify a video render. Check production tools as needed for your first project.

## Make your first video

**Ask the connected agent:**

> Use Bubu AI Avatar to help me make a presenter video.

Stay in this chat. For a new video, the agent asks for a clear, front-facing, waist-up photo or a saved presenter if you haven't supplied one, then checks the topic and duration. For explainers or presentations, let it choose a style, ask to see the full gallery or describe your own look. Usually you review the portrait and plan together, then hear the complete narration and decide whether to render.

**Prefer the editor?** Double-click **Start-Bubu-AI-Avatar.bat** in the app folder. In the browser, select **Projects → New project** and choose a format.

To use your own face and voice, prepare a clear front-facing, waist-up photo and **4–15 seconds** of you speaking alone in a selfie video or audio recording (ideally 6–10 seconds without music). In the editor, use **Voice reference → Choose a recording** to extract a sample from video. An existing presenter can be reused. Confirm rights, review the portrait and listen to the voice before making a 5–10 second test clip.

**If your agent cannot install a Skill directly:** import the entire `skills/avatar-studio` folder or `Bubu-AI-Avatar-Skill.zip` (if provided) using your client's import feature. Don't copy just `SKILL.md` or upload the app ZIP as a Skill. See [installation instructions](INSTALL.md#english).

## Choose what you need

**Generate avatar footage on your PC without a paid cloud video API or cloud video generation tokens.** Optional AI services for writing and planning may charge separately.

**For local generation:** Windows and a GPU capable of running H3 locally. Opening projects and editing scripts do not require the video model. [GPU guidance, storage and test steps](SYSTEM-REQUIREMENTS.md#english).

**Pick a starting point. Move between these options in the same project.**

- **Bring your own agent.** We recommend the bundled Skill and the app’s CLI. Your current agent can direct the project without registering MCP. For explainers and free-form presentations, it can also create HTML animations for illustrated scenes. Rehearse them locally against the approved narration, then review before rendering. No second language model needs to be configured in the app.
- **Edit by hand.** With a script, start a talking-head video or explainer. Local rules split the script; edit lines, gestures and graphics or add your own media on the timeline. No language model needed.
- **Use AI in the browser.** To storyboard a topic or plan a talk from selected slides, connect Codex CLI or a compatible API in Settings. Review the draft before applying it. Local rules alone do not call those services.

## Manual setup

If you don't have the app folder, download the Windows Share package from the [official releases](https://github.com/bubuqian/bubu-ai-avatar/releases) or, if unavailable, the [main ZIP](https://github.com/bubuqian/bubu-ai-avatar/archive/refs/heads/main.zip) (current source snapshot). Verify the source and archive, then extract into a new, permanent writable folder without overwriting an installation.

Prefer the terminal? Run `.\studio.cmd setup` in the extracted folder to open the same wizard.

This portable folder contains the app, but not the HyperFrames installer, projects, source portraits, voice references, finished videos, credentials, or model weights. It does not need a connection to the original computer. Installing missing dependencies for the first time requires internet access.

1. Extract the folder to a writable location you intend to keep, such as `D:\Apps\AvatarStudio`. To connect an existing ComfyUI, start it first. To try the editor only, leave the ComfyUI address blank if prompted.
2. Double-click **Setup-Bubu-AI-Avatar.bat** and choose **1 中文 / 2 English** first. Setup checks for Node.js 22.19 or newer, then asks about missing components one at a time. The default is not to install each optional component. Save the local configuration when prompted. Third-party installers such as WinGet and npm may still display their own language.
3. [Use your own agent](#agent) or double-click **Start-Bubu-AI-Avatar.bat** for the web interface (default `http://127.0.0.1:8193/`). The app uses the saved setup language on first visit. The header lets you switch later without changing your project, narration language or prompts.
4. If the video models or nodes are missing, see [Connect ComfyUI](COMFYUI-HANDOFF.en.md). The wizard writes `Setup-Report.json` and `COMFYUI-TO-CODEX.md` to `local-data/setup/`. Review them yourself or with an authorized local agent. Despite the filename, Codex is not required. Check-only mode writes neither file. Before rendering a full video, try a 5–10 second clip with approved inputs.

## What setup handles

- Installed tools are reused. If needed, you can opt in to Node.js LTS or FFmpeg through WinGet. Motion setup is optional: on a fresh install it downloads HyperFrames 0.10.4, GSAP 3.13.0, and other locked dependencies from the official npm registry and checks them against the lockfile. It does not install or register any third-party Codex Skills. Rendering uses local Edge or Chrome and FFmpeg and must be tested separately after installation.
- **Recommended at first setup: Poppler** for PDF pages and text. The wizard reuses verified tools and asks separately before installing through WinGet. Skipping is fine for presenter videos and basic PPTX. Ask your agent about a converter only if legacy PPT or a complex layout needs one. If face positioning uses the quality-check environment, no second OpenCV installation is needed. If only silhouette placement is available, check the mic and desk in the preview.
- On supported Windows x64 machines, you can opt in to native VoxCPM2 voice synthesis (~5 GB of weights), BiRefNet HR matting (~440 MB), transparent PNG compositing without a matting model, and OpenCV face checks. Python 3.11 can be installed for the current user. VoxCPM2 needs a compatible NVIDIA GPU; BiRefNet can run on CPU. Setup checks downloads without overwriting conflicting files, and does not replace GPU drivers or the existing ComfyUI environment. On ARM64, set up compatible native Python components manually.
- Setup checks an existing local ComfyUI (common ports: 8188 and 8000) without starting, modifying, or installing it. To generate video, configure the FastH3 checkpoint, video encoder and video/audio VAEs separately. The installer does not look inside WSL or depend on how ComfyUI was installed. To use AI planning in the web interface, connect Codex CLI or a compatible API.
- Projects, uploads and finished videos default to the app’s `local-data` folder. Motion tools, managed Python environments and voice or matting models installed by the wizard default to `%LOCALAPPDATA%\AvatarStudio`, usually on the system drive. Check free space in both locations. ComfyUI keeps its own output directory. Do not copy `avatar-studio.local.json` or `avatar-node.path` to a different computer.

**How do I prepare a reference portrait?** Reuse an approved portrait or cut out the presenter with BiRefNet HR. A transparent PNG only needs compositing tools. Add your own scene or [one of six built-in backdrops](SYSTEM-REQUIREMENTS.md#backdrops-en) without starting ComfyUI. Photo cutouts and transparent PNGs get automatic edge blending when composited with a scene. Reusing a finished portrait skips this step.

**When do I need ComfyUI?** Leave it off to explore the sample, edit scripts or assemble existing media. VoxCPM2 does not need H3 weights, but Studio checks the shared queue, so ComfyUI must be running and idle for speech synthesis. Generating a presenter video requires FastH3 nodes and weights.

**How do I quit?** Closing a tab or terminal does not guarantee that the service has stopped. Save all tabs, stop previews, wait for downloads and make sure neither Studio nor ComfyUI has running or queued jobs. Click the ComfyUI status button in the header → **Studio status → Stop Studio**. This does not stop ComfyUI. To free its RAM and VRAM too, first confirm no other project needs it, then exit ComfyUI separately using its original launcher.

## Agent

**Already loaded the portable Skill?** Use one connection path regardless of client. Agents without a Skill installer can also read the [bundled instructions](skills/avatar-studio/SKILL.md) and use the CLI directly. No MCP required.

The following commands are for the agent. Run them from the verified app folder with standalone Node.js 22.19+:

1. `node install.mjs --check --for portable --language en` inspects without changes. Review the path, service and `actions`. If no actions are pending, proceed to verification.
2. Ask separately before saving settings, starting the service or remembering the folder. Only after approval of all proposed actions, run `node install.mjs portable --yes --language en`. The file `%LOCALAPPDATA%\Bubu-AI-Avatar\app.json` records the app location without modifying your client. If you prefer not to save a location or the installed version lacks `portable`, use the CLI route in [INSTALL.md](INSTALL.md#english).
3. Not working? Check that the agent loaded the entire Skill and the saved location still exists. Start a new chat only if the Skill failed to load. If you moved the app, confirm the new folder and follow the setup guide. Manually reading a file and running the CLI does not prove automatic loading.

**Manual connection (optional).** Double-click **Connect-Agent.bat**. Verify the client and destination before approving writes. If the menu opens:

- **1 · Web:** Show instructions for opening the editor.
- **2 · Codex / 3 · Claude Code:** Install the Skill for that client.
- **4 · Other agents:** Use the bundled instructions and CLI without changing the client.
- **5 · Advanced MCP:** Merge the configuration manually only if needed.
- **6 · WorkBuddy:** Install the Skill for WorkBuddy.
- **7 · Portable Skill:** Remember this app folder without copying the Skill.

Choose 2, 3 or 6 only if you need this app to install the Skill for a specific client. Existing Skills and credentials are left intact. If an older Skill points to a previous folder, verify and back it up before making changes.

**Have your agent check compatibility.** Run `node agent.mjs capabilities --language en`. After an update, compare `clientVersion` (CLI) and `serverVersion` (running service, `null` if unknown) with the [changelog](CHANGELOG.md). `ready: true` confirms the local service supports the native director protocol, not that the models are ready. For `next: start`, get permission and run `node agent.mjs start` without opening a browser. For `next: restart`, the running service is incompatible. If a different copy is running, return to its folder. For an update to the same copy, wait for idle, get permission and restart only Bubu AI Avatar, not ComfyUI. Repeat the check.

**Ask for a plan.** Use `node agent.mjs doctor --language en` to check the connection and queue. Try: “Check Bubu AI Avatar and suggest a template for my materials. Do not generate anything yet.” Follow the [creative handoff](SCENE-TIMELINE.md), check the draft, permissions, narration and rehearsal, then preflight before rendering.

**Agree on data access first.** No second model does not mean offline. Your agent may pass tool results such as slide text, narration, timing and local paths to its own provider, which may charge for use. Connect only trusted clients. Ask separately before reading private files, inspecting preview images that may show faces or delegating to another model. See [Privacy](PRIVACY.md).

**Advanced option: MCP.** Only choose option 5 if you need MCP. Merge the example into a trusted client in the required format, preserving existing services. The installer does not register MCP automatically. `./Connect-Agent.bat --check` performs a local MCP handshake and lists tools. `./Connect-Agent.bat --config` only prints example settings. Neither edits a client nor submits generation. The handshake does not prove client registration or model readiness. Configuration contains local paths; do not post it publicly.

Created by [@bubuqian](https://github.com/bubuqian). To view a separately obtained tutorial, put it in `local-data/author/intro.mp4` with optional English captions in `intro.en.vtt` beside it, then click the author signature in the web header. Neither file is included.

## Verify before rendering

Read the console summary or `local-data/setup/Setup-Readiness.txt`. Focus on features you plan to use. For example, a script does not require PDF tools, and a finished portrait does not require a matting model.

| Status | What it means |
| --- | --- |
| Available `available` | The listed tool passed its check. This does not verify a full render. |
| Blocked `blocked` | A prerequisite is missing or failed. Check the reason for this feature; unrelated features can still work. |
| Untested `untested` | No real task has been verified. Confirm connectivity before testing with approved material. |

For details, see `readiness.rows` in `Setup-Report.json` in the same directory. Setup does not read AI credentials or submit a video render.

- Reference setup tested on the development machine: ComfyUI 0.46.0, T8 1.65.0 and FastH3 OmniRef INT8 (8 steps). These are not mandatory version pins. Check the video files listed in the [backend guide](COMFYUI-HANDOFF.en.md) and `model-manifest.json` before changing a working backend.
- First-run setup checks presenter video, first/last frames and motion reference by default. First/last frames require T8’s `first_frame` and `last_frame` inputs. Both use the same approved portrait by default. `api-verified` confirms node options, not adequate VRAM or a successful render.
- Setup checks managed model integrity and Python imports. Use only trusted external model folders. Keep ComfyUI running and idle for VoxCPM2 previews. Motion checks use a temporary headless session and try another installed browser if needed.
- Project JSON is a recipe without media. Close the app and copy the entire data directory (normally `local-data`) for a backup. Same-machine imports preserve the original project and deck. Resume checks existing jobs first. Recompute is a separate action for confirmed failures only.

## Optional command-line checks

- `./Setup-Bubu-AI-Avatar.bat -CheckOnly -Language en` — inspect only; no configuration, report, project, or GPU job is created.
- `./Setup-Bubu-AI-Avatar.bat -SaveDetected -Language en -ComfyUrl http://127.0.0.1:8188` — save the detected paths, first-visit UI language, and handoff; do not install components.
- `./Setup-Bubu-AI-Avatar.bat -InstallMotion -Language en` — explicitly opt in to installing only the locked motion components from the official npm registry; a fresh install requires internet access. No clip is generated.
- `./Start-Bubu-AI-Avatar.bat --check` — verify the Node.js used by the launcher.

Pass `-NodePath`, `-FFmpegPath`, or `-FFprobePath` to point at already-installed executables. Setup does not change global PATH. Reports contain local paths; redact them before sharing. See [Privacy](PRIVACY.md).
