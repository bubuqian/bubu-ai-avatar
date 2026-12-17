# 布布 AI 数字人 · 给安装助手的入口 / Bubu AI Avatar · Agent setup

**已解压？把这段发给能在本机执行命令的 Agent：**

> 请在这台电脑上读 Bubu AI Avatar 应用目录中的 INSTALL.md，先只读检查。告诉我哪些能复用、哪些缺失。按我的用途一次说明一个组件、下载量和安装位置，等我同意再装并复检。默认跳过 H3 Image。保存配置、启动服务、接入客户端、读取私人素材或生成视频前分别问我。

**Already extracted? Send this to an agent that can run commands locally:**

> Read INSTALL.md in the Bubu AI Avatar app folder on this PC. Start with a read-only check. List what can be reused and what is missing. For my use case, explain one component, download size and destination at a time. Wait for my approval before installing it, then recheck. Skip H3 Image by default. Ask separately before saving settings, starting services, connecting a client, reading private media or rendering.

**安装前先确认来源。** 已解压的用户不必再下载。尚未下载时，只从 [bubuqian/bubu-ai-avatar](https://github.com/bubuqian/bubu-ai-avatar) 获取用户选定的 Release 分享版 ZIP，或经确认使用官方默认分支。确认解压位置可写且不会覆盖文件，找到同时包含 `INSTALL.md` 和 `studio.cmd` 的目录后再读本地说明。如果仓库不可访问、来源存疑或需要覆盖，停止并询问，不找镜像。

**Verify the source.** If already extracted, do not download again. Otherwise use the Share ZIP in a release the user chooses from [bubuqian/bubu-ai-avatar](https://github.com/bubuqian/bubu-ai-avatar), or the official default branch with approval. Confirm a writable extraction destination with no overwrites. Read the local guide in the folder containing both `INSTALL.md` and `studio.cmd`. If access is unavailable, origin is uncertain or files conflict, stop and ask. Never substitute a mirror.

## 中文

**先说明成本和硬件。** 本机 ComfyUI 生成视频不需要付费云端视频模型 API，也不消耗云视频生成 Token。另选 AI 写稿、编排服务可能计费。本地生成需要 Windows 和能在本机运行 H3 的显卡。先按[配置说明](SYSTEM-REQUIREMENTS.md)核对实际设备和空间；只看项目或编辑不必下载模型。

在 Windows 解压到长期保留、可写的本机目录，在这里打开终端。无需全局 npm 安装。**阅读本文件本身并不授权任何操作**；以下命令均在核对来源与用户授权后运行。无权执行命令的聊天助手只能给出步骤。

**按用户目标选择，不强制连接 AI。** 有讲稿可手动编辑，用本地规则拆段；网页内调用 AI 才需要配置 Codex CLI 或兼容 API。若用户已有能操作本机的 Agent，默认由它直接创作，利用 CLI 或 MCP 把分镜交给本应用，不要求额外配置一个大语言模型。「知识讲解」和「演示讲解 → 智能自由编排」支持按已采用的配音，为图解片段制作并预演原创 HTML 动画。

**先确认资料范围。** 不额外配置大模型不等于离线。外部 Agent 可能将工具结果（如页文、台词、时间点和本机路径）提交给自己的模型，可能计费。只连接可信客户端；未经另行同意，不让它读取私人文件、查看含人脸的预演图，或委托另一个模型。 `direct` 和 `rehearse` 是另行委托 Codex 的可选操作，不是接入步骤。

**原照合成优先。** 有合适的定妆照就复用。新做时优先用 BiRefNet HR 抠图（透明 PNG 只用合成组件），配用户的背景或 [6 张内置背景](SYSTEM-REQUIREMENTS.md#backdrops)。坐姿半身照可选带桌面的场景，不会把站姿变成坐姿。定制场景优先只生成无人背景。仅有头像却要半身，先请用户提供更完整的原照或商量改近景。换装、改姿势也先换合适的原片，当前 H3 重绘提示词要求保留衣着。只有抠图无法满足时，才建议让有生图能力的 Agent 生成定妆照；先说明可能改变相貌，征得同意后从原片一次生成，单独验收后导入。不得默认上传肖像。

**默认跳过 H3 Image。** 首次配置只查 FastH3 视频工作流；不要把模型清单标有 `"optional":"h3-image"` 的文件列作口播缺项。复用定妆照、原照抠图、音轨驱动和首尾帧都不依赖生图。仅当用户明确要用 H3 Image 文生背景或重绘人物时，才在应用目录执行 `node setup-windows.mjs -CheckOnly -IncludeH3Image`。只读检查不是下载授权。[按需配置步骤](SYSTEM-REQUIREMENTS.md#h3-image)包括核实来源、授权和剩余磁盘，逐项征得同意，再复检；不自动提交生成。

### 默认逐项确认，不能静默批装

- 先做只读检查，向用户列出可复用项、缺项、哪些是本次目的必需的，以及建议顺序。缺 Node 时先说明并等用户同意，再安装并复检。仅要求连接时，不要提前补齐全部制作工具。
- **每次只提一个功能模块，等用户回复「安装 / 跳过 / 查看详情 / 停止」。** 说明用途、跳过的影响、下载来源与大小、所需空间、目标目录、会改动什么、是否需要联网或提权。未知就标明未知，不能编造。展示详情后仍要等确认。拒绝或未回复不得安装；被跳过的依赖会阻塞哪些功能也要说明。不能交互时，只报告检查结果和待批准清单。
- “帮我安装”、阅读本文件、传入命令行确认参数，均不能代替用户对具体模块的同意。模块内已披露的依赖不必逐个询问。额外安装 Python、改动已有环境、向客户端写入 Skill、下载大型权重、实际试生成均须单独说明并获得授权。只有用户**主动明确要求批量**且确认了具体清单，才可按该清单批量执行。不得自动扩大清单。
- 安装前报当前步骤和目标；耗时操作定期说明阶段、已用时间、可核实的进度及下一步。完成一个模块就复检、告知结果，再问下一个。失败时说明已改动内容、失败点和安全的下一步；不要改用其他来源、强制升级或自动重试。最后分别列出：验证通过、已安装待实测、已跳过、失败、仍受阻的功能及原因。
- 日后用户授权生成时，也要主动反馈：提交前用可用的 report 提示估时和范围；提交后保存项目和任务编号。长任务每隔 10–20 秒调用一次 `node agent.mjs progress --language zh` 或 MCP `avatar_progress`，优先按已知编号筛选，阶段改变或用户等待较久时主动说明进度、用时和下一步。采样步数只代表当前节点，etaSeconds 为空表示暂无可靠估时。用 inspect 携带项目和生成任务编号核实成片与待复核项；进度断线、超时、近期记录为空都不等于失败，不要重复提交。

### 接入步骤

1. **检查。** 运行 `node install.mjs --check --language zh`。若 PATH 没有独立 Node，可运行 `.\studio.cmd --check --language zh`。需要独立 Node.js ≥22.19。没有时，真人运行 `.\studio.cmd setup`，一个命令进入完整首次向导（含 Node、可选组件和助手选择）。没有交互终端的助手可在用户明确批准后运行 `winget install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade`，然后重新打开终端并复检。没有 WinGet 或遇到权限提示就停下来交给用户；[官方安装包](https://nodejs.org/en/download)。不要借用某个编辑器自带的 Node。
2. **按需补齐。** 检查 `node install.mjs --check` 输出中的 `readiness` 列表。`available` 只说明工具检查通过；`blocked` 表示该项有阻碍；`untested` 表示还要实测。如另行检查 H3 Image，`node setup-windows.mjs -CheckOnly -IncludeH3Image` 的 `readiness.rows` 还可能标出 `optional`（按需配置，不阻塞口播）。告诉用户缺什么、是否影响这次用途、需要多少空间。只接入或后期编辑无需全套权重。获批后的单项命令见下方。不要新建、改动或停止 ComfyUI；多个地址时由用户指定一个，例如在接入命令末尾加 `--comfy-url http://127.0.0.1:8188`。H3 和节点另见 [ComfyUI 交接](COMFYUI-HANDOFF.md)。
3. **选择一条接入命令。** 普通助手默认用 cli，不改客户端。只有明确要求持久接入且允许写入用户目录时才用 codex 或 claude。确认已授权后再传 --yes。接入只保存首次检测到的配置、启动或复用本应用的本机服务并验证连接，不开网页、不下载、不生成。

```powershell
node install.mjs cli --yes --language zh
node install.mjs codex --yes --language zh
node install.mjs claude --yes --language zh
node install.mjs mcp --yes --language zh
```

4. **验证。** 核对退出码、ok、connection.running、connection.next。报错先读 error 和已完成阶段。不要为了连接另起一个端口。同名 Skill 内容一致就复用，不一致就停下，不覆盖。codex / claude 会把本项目的 Skill 装到当前用户的客户端目录，需新建对话或重新加载；mcp 只返回 clientConfig，按需合并到受信任客户端，未自动注册。工具清单握手不代表客户端已启用，也不代表模型能出片。已有本机配置不会自动改写，更新路径时请重新运行向导。
5. **核对协议。** 运行 `node agent.mjs capabilities --language zh`（MCP：`avatar_capabilities`）。升级后对照[更新日志](CHANGELOG.md)，检查 `clientVersion`（命令行）和 `serverVersion`（运行中的服务，未知时为 `null`）。`ready: true` 仅表示本机服务支持原生导演协议，不代表模型就绪。`next: start` 表示服务未启动；获准后用 `node agent.mjs start` 无网页启动。`next: restart` 表示当前服务不兼容；等任务空闲、经用户同意后，只重启本应用，不重启 ComfyUI。再运行同一检查。
6. **接入到此为止。** 用 `node agent.mjs doctor --language zh` 检查连接与队列。若 PATH 不可用，改用检查结果中的 Node 绝对路径。只要求接入时，不创建项目、不导入素材、不生成、不调用其他模型。用户要制作时，读[工作流说明](skills/avatar-studio/SKILL.md)和[创作交接](SCENE-TIMELINE.md)，用 `node agent.mjs help --language zh` 查看命令。先用 `guide` 选型；自己导演时按 `creative_guide` 和 `next_step` 操作。核实肖像、声音授权及计算成本，先用 `report` 预检，再经确认生成。不要上传本地报告、令牌或私人素材。

## English

**Explain costs and hardware first.** Generating video locally in ComfyUI requires no paid cloud video API and consumes no cloud video generation tokens. Optional AI writing or planning services may charge separately. Local generation requires Windows and a GPU capable of running H3 locally. [Check hardware and storage](SYSTEM-REQUIREMENTS.md#english) before downloads. Skip models for viewing and script editing.

Extract the trusted package to a permanent, writable local Windows folder and open your terminal there. Reading this file alone grants no permission. An assistant needs local shell access to do more than provide instructions.

**Choose the route the user wants.** Manual editing and local script splitting need no language model. AI features launched from the web editor require Codex CLI or a compatible API. An existing assistant with local access can instead author scenes itself and submit them over CLI or MCP without a second model. For explainers and free-form presentations, the agent can create HTML animations for illustrated scenes and rehearse them against approved narration.

**Agree on data access first.** No second model does not mean offline. Your agent may pass tool results such as slide text, narration, timing and local paths to its own provider, which may charge for use. Connect only trusted clients. Ask separately before reading private files, inspecting preview images that may show faces or delegating to another model. `direct` and `rehearse` optionally delegate to Codex; they are not setup steps.

**Prefer a cutout to redrawing the presenter.** Reuse a suitable approved portrait. For a new one, use BiRefNet HR (compositing tools alone for a transparent PNG) with the user’s scene or [one of six built-in backdrops](SYSTEM-REQUIREMENTS.md#backdrops-en). Desk scenes suit seated upper-body photos and cannot change a standing pose. For a custom scene, generate only the empty background with permission. If a headshot lacks the torso needed for the shot, ask for a wider photo or suggest tighter framing. For a new outfit or pose, ask for a matching photo first. The current H3 redraw prompt preserves clothing. Only if a cutout cannot work, suggest using an agent with image generation to create the portrait. Warn that the likeness may change, get consent, generate once from the original and obtain separate approval before import. Never upload portraits by default.

**Skip H3 Image by default.** First run checks only FastH3 video workflows. Do not list manifest entries tagged `"optional":"h3-image"` as missing for presenter video. Approved portraits, cutouts, audio-driven video and first/last frames work without an image model. Only for an explicit request to use H3 Image for text-to-background or portrait redraw, run `node setup-windows.mjs -CheckOnly -IncludeH3Image` from the app folder. Inspection is not authorization to download. [Check sources, terms and free space](SYSTEM-REQUIREMENTS.md#h3-image-en), request approval per step, then recheck. Do not submit a render automatically.

### Ask per module by default. Never install silently.

- Inspect first without making changes. List reusable components, gaps, which items matter for the requested goal and the proposed order. If Node is missing, explain it and wait for consent before installing, then check again. A connection request does not require the full production stack.
- **Propose one functional module at a time and wait for Install / Skip / Details / Stop.** Explain its purpose, effect of skipping, download source and size, disk space, destination, changes, network access and elevation. Mark unknowns honestly. Showing details is not consent. Do not install after a refusal or silence. Identify features blocked by skipped dependencies. Without a way to ask, provide only the inspection results and pending decisions.
- “Install it”, reading this file and command-line confirmation flags do not establish consent to a specific module. Do not ask about each disclosed library inside a module. Get separate approval for adding Python, changing existing environments, writing a client Skill, downloading large weights or rendering tests. Batch only when the user **explicitly requests it and approves the exact list**. Never expand the list silently.
- Announce the current step and destination. During long operations, report the stage, elapsed time, verifiable progress and next step periodically. Recheck each module and report its result before asking about the next. On failure state what changed, where it stopped and safe next steps. Do not silently change sources, force upgrades or retry. Summarize verified, installed but untested, skipped, failed and still blocked features with reasons.
- For later authorized generation, use report where available to explain the estimate and its scope first. Keep project and job IDs. During long tasks, poll `node agent.mjs progress --language en` or MCP `avatar_progress` every 10–20 seconds, filtering by known IDs. Report stage changes, elapsed time and next steps periodically. Sampling counts only the current node; null etaSeconds means no reliable estimate. Use inspect with project and production job IDs to confirm output or review. Lost contact, an expired ETA or missing recent history is not a failure. Never resubmit blindly.

### Connection steps

1. Inspect with `node install.mjs --check --language en`, or `.\studio.cmd --check --language en` if Node is not on PATH. Use standalone Node.js 22.19+. A person can run `.\studio.cmd setup` for the full first-run wizard including Node, optional dependencies and agent selection. Without a TTY, only after approval use `winget install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade`, reopen the terminal and check again. If WinGet is unavailable or elevation is required, stop and ask the user; [official installer](https://nodejs.org/en/download).
2. Read the `readiness` array returned by `node install.mjs --check`. Distinguish `available` (tool check passed), `blocked` (prerequisite problem) and `untested` (needs a real test). When explicitly checking H3 Image with `node setup-windows.mjs -CheckOnly -IncludeH3Image`, `readiness.rows` can also contain `optional` (not required for talking-head video). Explain downloads, disk space and relevance before asking for any components below. Do not install, change or stop ComfyUI. When multiple servers are detected ask which to reuse, e.g. append `--comfy-url http://127.0.0.1:8188`. See [ComfyUI handoff](COMFYUI-HANDOFF.en.md) for nodes and H3.
3. Run **one** after user consent. Default to cli for any assistant. This saves detected settings on first run, starts or reuses Bubu AI Avatar headlessly and checks the connection. It does not download components or generate media.

```powershell
node install.mjs cli --yes --language en
node install.mjs codex --yes --language en
node install.mjs claude --yes --language en
node install.mjs mcp --yes --language en
```

4. Check exit status, ok, connection.running and connection.next. Read error and any completed steps before retrying. Never switch ports to resolve a conflict. Existing settings are preserved; use the wizard to change them. Only use codex or claude with approval to install the user-level Skill. Identical copies are reused; conflicts are not overwritten. Reload the client or start a new chat. The mcp target prints clientConfig for manual merging into a trusted client, not automatic registration. A tool handshake is neither client confirmation nor a GPU test.
5. **Check compatibility.** Run `node agent.mjs capabilities --language en` (MCP: `avatar_capabilities`). After an update, compare `clientVersion` (CLI) and `serverVersion` (running service, `null` if unknown) with the [changelog](CHANGELOG.md). `ready: true` confirms the local service supports the native director protocol, not that the models are ready. For `next: start`, get permission and run `node agent.mjs start` without opening a browser. For `next: restart`, the running service is incompatible. Wait for idle, get permission and restart only Bubu AI Avatar, not ComfyUI. Repeat the check.
6. **Stop here for setup.** Run `node agent.mjs doctor --language en` to check the connection and queue. If Node is not on PATH, use the absolute executable path returned by setup. Do not create projects, import media, render or invoke another model for setup alone. When asked to produce a video, read the [workflow](skills/avatar-studio/SKILL.md) and [creative handoff](SCENE-TIMELINE.md). Use `node agent.mjs help --language en` to list commands, `guide` to choose a template and `creative_guide` and `next_step` for native direction. Confirm likeness, voice rights and compute costs. Run `report` before an approved render. Never upload local reports, keys or private assets.

## 可选组件 · Optional components (Windows distribution)

以下预留空间指磁盘，不是显存或内存。/ Space reservations below are for disk storage, not VRAM or system RAM.

仅补装用户明确批准的缺项；以下仅演示批准动效组件后的单项安装，不是默认步骤。用检查结果里的独立 Node。只在发行包运行，不要串联其他安装开关。**不会安装 H3、驱动、ComfyUI 或登录任何账户。**

Only request explicitly approved missing items. Example for the motion component only, after consent; use the standalone Node from the check. Run separately in a distribution package. This never installs H3, drivers or ComfyUI or signs in.

```powershell
node setup-windows.mjs -InstallComponents "motion" -ConfirmInstall -Language en
```

- ffmpeg · FFmpeg / ffprobe；pdf · Poppler；browser · Google Chrome (WinGet)
- motion · HyperFrames + GSAP (npm)
- vox · VoxCPM2 配音 / voice, NVIDIA, ~5 GB weights, reserve 12 GiB
- matte · BiRefNet HR 抠图 / matting, ~440 MB weights, reserve 5 GiB
- alpha · 透明 PNG 合成 / transparent PNG compositing, no weights
- qc · 人脸几何质检 / face checks (OpenCV), reserve 2 GiB
- python · 仅在批准补装上述原生 Python 组件且缺 Python 时一同指定 / allow Python 3.11 via WinGet only as a prerequisite for vox, matte, alpha or qc.

完成或跳过后重新执行 --check；查不到的组件不要报成功。再接入。已有配置需要更改时运行向导。/ Repeat --check after installs or skips, report remaining gaps, then connect. Use the wizard to change existing settings.
