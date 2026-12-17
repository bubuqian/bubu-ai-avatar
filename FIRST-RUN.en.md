# Bubu AI Avatar · First run on Windows

[中文说明](FIRST-RUN.md) · [ComfyUI handoff](COMFYUI-HANDOFF.en.md)

## Recommended: ask your agent to set up the app

[Agent instructions](INSTALL.md#english) · Use a trusted agent that can read files and run commands on this Windows PC. A chat-only assistant can explain the steps but cannot install anything.

**Not downloaded yet?** Send both instructions below. If already extracted, use only the second.

> Get the app from https://github.com/bubuqian/bubu-ai-avatar. Prefer a Share ZIP from an official release I approve; ask before using the default branch if no release is suitable. Extract it into a new writable folder I confirm. Find the directory containing both INSTALL.md and studio.cmd. Stop if access fails, the source is unexpected or a file would be overwritten. Do not use mirrors.

> Read INSTALL.md in the Bubu AI Avatar app folder on this PC. Start with a read-only check. List what can be reused and what is missing. For my use case, explain one component, download size and destination at a time. Wait for my approval before installing it, then recheck. Skip H3 Image by default. Ask separately before saving settings, starting services, connecting a client, reading private media or rendering.

After setup, ask the agent to confirm what works and what still needs a test. You can work directly through the agent or open the editor with **Start-Bubu-AI-Avatar.bat**. If setup succeeded, skip the manual installer.

## Choose what you need

**Generate avatar footage on your PC without a paid cloud video API or cloud video generation tokens.** Optional AI services for writing and planning may charge separately.

**For local generation:** Windows and a GPU capable of running H3 locally. Opening projects and editing scripts do not require the video model. [GPU guidance, storage and test steps](SYSTEM-REQUIREMENTS.md#english).

**Pick a starting point. Move between these options in the same project.**

- **Bring your own agent.** An assistant with local shell or MCP access can direct the project. For explainers and free-form presentations, it can also create HTML animations for illustrated scenes. Rehearse them locally against the approved narration, then review before rendering. No second language model needs to be configured in the app.
- **Edit by hand.** With a script, start a talking-head video or explainer. Local rules split the script; edit lines, gestures and graphics or add your own media on the timeline. No language model needed.
- **Use AI in the browser.** To storyboard a topic or plan a talk from selected slides, connect Codex CLI or a compatible API in Settings. Review the draft before applying it. Local rules alone do not call those services.

## Manual setup

Prefer the terminal? Run `.\studio.cmd setup` in the extracted folder to open the same wizard.

This portable folder contains the app, but not the HyperFrames installer, projects, source portraits, voice references, finished videos, credentials, or model weights. It does not need a connection to the original computer. Installing missing dependencies for the first time requires internet access.

1. Extract the folder to a writable location you intend to keep, such as `D:\Apps\AvatarStudio`. To connect an existing ComfyUI, start it first. To try the editor only, leave the ComfyUI address blank if prompted.
2. Double-click **Setup-Bubu-AI-Avatar.bat** and choose **1 中文 / 2 English** first. Setup checks for Node.js 22.19 or newer, then asks about missing components one at a time. The default is not to install each optional component. Save the local configuration when prompted. Third-party installers such as WinGet and npm may still display their own language.
3. [Use your own agent](#agent) or double-click **Start-Bubu-AI-Avatar.bat** for the web interface (default `http://127.0.0.1:8193/`). The app uses the saved setup language on first visit. The header lets you switch later without changing your project, narration language or prompts.
4. If the video models or nodes are missing, see [Connect ComfyUI](COMFYUI-HANDOFF.en.md). The wizard writes `Setup-Report.json` and `COMFYUI-TO-CODEX.md` to `local-data/setup/`. Review them yourself or with an authorized local agent. Despite the filename, Codex is not required. Check-only mode writes neither file. Before rendering a full video, try a 5–10 second clip with approved inputs.

## What setup handles

- Installed tools are reused. If needed, you can opt in to Node.js LTS, FFmpeg, or Poppler through WinGet. Motion setup is optional: on a fresh install it downloads HyperFrames 0.10.4, GSAP 3.13.0, and other locked dependencies from the official npm registry and checks them against the lockfile. It does not install or register any third-party Codex Skills. Rendering uses local Edge or Chrome and FFmpeg and must be tested separately after installation.
- On supported Windows x64 machines, you can opt in to native VoxCPM2 voice synthesis (~5 GB of weights), BiRefNet HR matting (~440 MB), transparent PNG compositing without a matting model, and OpenCV face checks. Python 3.11 can be installed for the current user. VoxCPM2 needs a compatible NVIDIA GPU; BiRefNet can run on CPU. Setup checks downloads without overwriting conflicting files, and does not replace GPU drivers or the existing ComfyUI environment. On ARM64, set up compatible native Python components manually.
- Setup checks an existing local ComfyUI (common ports: 8188 and 8000) without starting, modifying, or installing it. To generate video, configure the FastH3 checkpoint, video encoder and video/audio VAEs separately. The installer does not look inside WSL or depend on how ComfyUI was installed. To use AI planning in the web interface, connect Codex CLI or a compatible API.
- Projects, uploads and finished videos default to the app’s `local-data` folder. Motion tools, managed Python environments and voice or matting models installed by the wizard default to `%LOCALAPPDATA%\AvatarStudio`, usually on the system drive. Check free space in both locations. ComfyUI keeps its own output directory. Do not copy `avatar-studio.local.json` or `avatar-node.path` to a different computer.

**Skip H3 Image even for a first portrait.** Reuse an approved portrait or cut out the presenter with BiRefNet HR. A transparent PNG only needs compositing tools. Add your own scene or [one of six built-in backdrops](SYSTEM-REQUIREMENTS.md#backdrops-en) without starting ComfyUI.

**Need local image generation later?** Setup skips H3 Image by default, without downloading it or reporting it as missing. Under **Create from a source photo**, choose **Generate a background** or **Redraw presenter and background with H3**, then click **[Set up H3 Image](SYSTEM-REQUIREMENTS.md#h3-image-en)**. You can also open it from **Studio status**. Use the manual checklist or copy the instructions to your local agent. Check for existing files first and approve each missing item. Rechecking never starts generation automatically.

**Prefer to skip it?** If the image workflow is unavailable, open setup from the portrait editor and click **Skip setup and change the background**. This switches modes only. Keep the person in the original photo, choose a background and click **Composite reference draft**.

**When do I need ComfyUI?** Leave it off to explore the sample, edit scripts or assemble existing media. VoxCPM2 does not need H3 weights, but Studio checks the shared queue, so ComfyUI must be running and idle for speech synthesis. Generating video or images with H3 requires the corresponding nodes and weights.

**How do I quit?** Closing a tab or terminal does not guarantee that the service has stopped. Save all tabs, stop previews, wait for downloads and make sure neither Studio nor ComfyUI has running or queued jobs. Click the ComfyUI status button in the header → **Studio status → Stop Studio**. This does not stop ComfyUI. To free its RAM and VRAM too, first confirm no other project needs it, then exit ComfyUI separately using its original launcher.

## Agent

**Connect a client after setup (optional).**

Created by [@bubuqian](https://github.com/bubuqian). Press Enter at the end of setup to skip connecting. Double-click **Connect-Agent.bat** to revisit this choice. No web interface or third-party Skill is required.

1. **Codex / Claude Code:** Select your client, review the destination and answer yes to create `skills/avatar-studio` in your client’s user profile. Only the instructions and metadata are copied. Existing Skills are not overwritten; credentials and settings are not changed. Reopen the client or start a new conversation. If you move the app, back up and move the previously installed Skill folder before reconnecting.
2. **Other agents:** Select CLI / MCP. Copy the PowerShell command, or merge the displayed stdio example according to your client’s configuration format. Do not overwrite existing services. Setup does not register MCP automatically. Only connect trusted agents. They may access projects, import media and run jobs. Check how your client handles conversations, files and external model calls.
3. **Check compatibility.** Run `node agent.mjs capabilities --language en` (MCP: `avatar_capabilities`). After an update, compare `clientVersion` (CLI) and `serverVersion` (running service, `null` if unknown) with the [changelog](CHANGELOG.md). `ready: true` confirms the local service supports the native director protocol, not that the models are ready. For `next: start`, get permission and run `node agent.mjs start` without opening a browser. For `next: restart`, the running service is incompatible. Wait for idle, get permission and restart only Bubu AI Avatar, not ComfyUI. Repeat the check.
4. **Ask for a plan.** Use `node agent.mjs doctor --language en` to check the connection and queue. Try: “Check Bubu AI Avatar and suggest a template for my materials. Do not generate anything yet.” Follow the [creative handoff](SCENE-TIMELINE.md), check the draft, permissions, narration and rehearsal, then preflight before rendering.

**Agree on data access first.** No second model does not mean offline. Your agent may pass tool results such as slide text, narration, timing and local paths to its own provider, which may charge for use. Connect only trusted clients. Ask separately before reading private files, inspecting preview images that may show faces or delegating to another model. See [Privacy](PRIVACY.md).

For a read-only connection check, `./Connect-Agent.bat --check` performs a local MCP handshake and lists tools. `./Connect-Agent.bat --config` only prints example settings. Neither edits a client nor submits generation. The handshake does not prove client registration or model readiness. Configuration contains local paths; do not post it publicly. To view a separately obtained tutorial, put it in `local-data/author/intro.mp4` with optional English captions in `intro.en.vtt` beside it, then click the author signature in the web header. Neither file is included.

## Verify before rendering

Read the console summary or `local-data/setup/Setup-Readiness.txt`. Focus on features you plan to use. For example, a script does not require PDF tools, and a finished portrait does not require a matting model.

| Status | What it means |
| --- | --- |
| Available `available` | The listed tool passed its check. This does not verify a full render. |
| Blocked `blocked` | A prerequisite is missing or failed. Check the reason for this feature; unrelated features can still work. |
| Untested `untested` | No real task has been verified. Confirm connectivity before testing with approved material. |
| Optional setup `optional` | An explicitly checked H3 Image feature is not ready. Skip it for talking-head video. |

For details, see `readiness.rows` in `Setup-Report.json` in the same directory. Setup does not read AI credentials or submit a video render.

- Reference setup tested on the development machine: ComfyUI 0.46.0, T8 1.65.0, FastH3 OmniRef INT8 (8 steps), and optional H3 Image BF16. These are not mandatory version pins. Check the [backend guide](COMFYUI-HANDOFF.en.md) and `model-manifest.json` before changing a working backend.
- First-run setup checks presenter video, first/last frames and motion reference by default. First/last frames require T8’s `first_frame` and `last_frame` inputs. Both use the same approved portrait by default, **without an image model**. `api-verified` confirms node options, not adequate VRAM or a successful render.
- Setup checks managed model integrity and Python imports. Use only trusted external model folders. Keep ComfyUI running and idle for VoxCPM2 previews. Motion checks use a temporary headless session and try another installed browser if needed.
- Project JSON is a recipe without media. Close the app and copy the entire data directory (normally `local-data`) for a backup. Same-machine imports preserve the original project and deck. Resume checks existing jobs first. Recompute is a separate action for confirmed failures only.

## Optional command-line checks

- `./Setup-Bubu-AI-Avatar.bat -CheckOnly -Language en` — inspect only; no configuration, report, project, or GPU job is created.
- `node setup-windows.mjs -CheckOnly -IncludeH3Image` — additionally check portrait redraw, redraw with a scene, and empty background generation. No installation or render.
- `./Setup-Bubu-AI-Avatar.bat -SaveDetected -Language en -ComfyUrl http://127.0.0.1:8188` — save the detected paths, first-visit UI language, and handoff; do not install components.
- `./Setup-Bubu-AI-Avatar.bat -InstallMotion -Language en` — explicitly opt in to installing only the locked motion components from the official npm registry; a fresh install requires internet access. No clip is generated.
- `./Start-Bubu-AI-Avatar.bat --check` — verify the Node.js used by the launcher.

Pass `-NodePath`, `-FFmpegPath`, or `-FFprobePath` to point at already-installed executables. Setup does not change global PATH. Reports contain local paths; redact them before sharing. See [Privacy](PRIVACY.md).
