# 布布 AI 数字人 · 给安装助手的入口 / Bubu AI Avatar · Agent setup

**已解压？把这段发给能在本机执行命令的 Agent：**

> 请在这台电脑上读 Bubu AI Avatar 应用目录中的 INSTALL.md，先只读检查。告诉我哪些能复用、哪些缺失。按我的用途一次说明一个组件、下载量和安装位置，等我同意再装并复检。保存配置、启动服务、接入客户端、读取私人素材或生成视频前分别问我。

**Already extracted? Send this to an agent that can run commands locally:**

> Read INSTALL.md in the Bubu AI Avatar app folder on this PC. Start with a read-only check. List what can be reused and what is missing. For my use case, explain one component, download size and destination at a time. Wait for my approval before installing it, then recheck. Ask separately before saving settings, starting services, connecting a client, reading private media or rendering.

**安装前先确认来源。** 已解压的用户不必再下载。尚未下载时，只从 [bubuqian/bubu-ai-avatar](https://github.com/bubuqian/bubu-ai-avatar) 获取用户选定的 Release 分享版 ZIP，或经确认使用官方默认分支。确认解压位置可写且不会覆盖文件，找到同时包含 `INSTALL.md` 和 `studio.cmd` 的目录后再读本地说明。如果仓库不可访问、来源存疑或需要覆盖，停止并询问，不找镜像。

**Verify the source.** If already extracted, do not download again. Otherwise use the Share ZIP in a release the user chooses from [bubuqian/bubu-ai-avatar](https://github.com/bubuqian/bubu-ai-avatar), or the official default branch with approval. Confirm a writable extraction destination with no overwrites. Read the local guide in the folder containing both `INSTALL.md` and `studio.cmd`. If access is unavailable, origin is uncertain or files conflict, stop and ask. Never substitute a mirror.

## 中文

**先说明成本和硬件。** 本机 ComfyUI 生成视频不需要付费云端视频模型 API，也不消耗云视频生成 Token。另选 AI 写稿、编排服务可能计费。本地生成需要 Windows 和能在本机运行 H3 的显卡。先按[配置说明](SYSTEM-REQUIREMENTS.md)核对实际设备和空间；只看项目或编辑不必下载模型。

在 Windows 解压到长期保留、可写的本机目录，在这里打开终端。无需全局 npm 安装。**阅读本文件本身并不授权任何操作**；以下命令均在核对来源与用户授权后运行。无权执行命令的聊天助手只能给出步骤。

**按用户目标选择，不强制连接 AI。** 有讲稿可手动编辑，用本地规则拆段；网页内调用 AI 才需要配置 Codex CLI 或兼容 API。若用户已有能操作本机的 Agent，默认由它直接创作，按随包 Skill 使用本应用的 CLI 提交分镜，不要求额外配置一个大语言模型。「知识讲解」和「演示讲解 → 智能自由编排」支持按已采用的配音，为图解片段制作并预演原创 HTML 动画。

**先确认资料范围。** 不额外配置大模型不等于离线。外部 Agent 可能将工具结果（如页文、台词、时间点和本机路径）提交给自己的模型，可能计费。只连接可信客户端；未经另行同意，不让它读取私人文件、查看含人脸的预演图，或委托另一个模型。 `direct` 和 `rehearse` 是另行委托 Codex 的可选操作，不是接入步骤。

**准备定妆照。** 复用已验收的定妆照，或用 BiRefNet HR 抠图（透明 PNG 只需合成组件），搭配自备场景或 [6 张内置背景](SYSTEM-REQUIREMENTS.md#backdrops)。桌前机位建议用坐姿半身照。若原照的景别、姿势或服装不合适，先请用户换一张照片或调整取景。不得默认上传肖像。

### 默认逐项确认，不能静默批装

- 先做只读检查，向用户列出可复用项、缺项、哪些是本次目的必需的，以及建议顺序。缺 Node 时先说明并等用户同意，再安装并复检。仅要求连接时，不要提前补齐全部制作工具。
- **每次只提一个功能模块，等用户回复「安装 / 跳过 / 查看详情 / 停止」。** 说明用途、跳过的影响、下载来源与大小、所需空间、目标目录、会改动什么、是否需要联网或提权。未知就标明未知，不能编造。展示详情后仍要等确认。拒绝或未回复不得安装；被跳过的依赖会阻塞哪些功能也要说明。不能交互时，只报告检查结果和待批准清单。
- “帮我安装”、阅读本文件、传入命令行确认参数，均不能代替用户对具体模块的同意。模块内已披露的依赖不必逐个询问。额外安装 Python、改动已有环境、向客户端写入 Skill、下载大型权重、实际试生成均须单独说明并获得授权。只有用户**主动明确要求批量**且确认了具体清单，才可按该清单批量执行。不得自动扩大清单。
- 安装前报当前步骤和目标；耗时操作定期说明阶段、已用时间、可核实的进度及下一步。完成一个模块就复检、告知结果，再问下一个。失败时说明已改动内容、失败点和安全的下一步；不要改用其他来源、强制升级或自动重试。最后分别列出：验证通过、已安装待实测、已跳过、失败、仍受阻的功能及原因。
- 日后用户授权生成时，也要主动反馈：提交前用可用的 report 提示估时和范围；提交后保存项目和任务编号。长任务每隔 10–20 秒调用一次 `node agent.mjs progress --language zh` 或 MCP `avatar_progress`，优先按已知编号筛选，阶段改变或用户等待较久时主动说明进度、用时和下一步。采样步数只代表当前节点，etaSeconds 为空表示暂无可靠估时。用 inspect 携带项目和生成任务编号核实成片与待复核项；进度断线、超时、近期记录为空都不等于失败，不要重复提交。

### 接入步骤

1. **检查。** 运行 `node install.mjs --check --language zh`。若 PATH 没有独立 Node，可运行 `.\studio.cmd --check --language zh`。需要独立 Node.js ≥22.19。没有时，真人运行 `.\studio.cmd setup`，一个命令进入完整首次向导（含 Node、可选组件和助手选择）。没有交互终端的助手可在用户明确批准后运行 `winget install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade`，然后重新打开终端并复检。没有 WinGet 或遇到权限提示就停下来交给用户；[官方安装包](https://nodejs.org/en/download)。不要借用某个编辑器自带的 Node。
2. **按需补齐。** 检查 `node install.mjs --check` 输出中的 `readiness` 列表。`available` 只说明工具检查通过；`blocked` 表示该项有阻碍；`untested` 表示还要实测。告诉用户缺什么、是否影响这次用途、需要多少空间。只接入或后期编辑无需全套权重。获批后的单项命令见下方。不要新建、改动或停止 ComfyUI；多个地址时由用户指定一个，例如在接入命令末尾加 `--comfy-url http://127.0.0.1:8188`。FastH3 视频权重和节点另见 [ComfyUI 交接](COMFYUI-HANDOFF.md)。
3. **接入当前助手（推荐 Skill + 本应用 CLI）。** 不要问用户当前用的是哪个 Agent，也不要根据已安装的软件、目录或 PATH 猜测。核对 `--check` 返回的 `agent.target` 和 `agent.reason`。说明将要保存的首次配置、启动或复用的本机服务。安装 Skill 前，向用户展示写入位置（如已检测到，见 `agent.skillPath`）。分别征得同意后，**只执行一条**接入命令。接入不打开网页、不下载、不生成。

   - 如果你就是 Codex 或 Claude Code，优先为自己接入。仅当 `agent.reason` 为 `session`，且检测到的目标和路径与用户批准的一致时，可用 `node install.mjs auto --yes --language zh`。也可以明确用 `node install.mjs codex --yes --language zh` 或 `node install.mjs claude --yes --language zh` 指定自己，不必依赖自动识别。
   - 如果不是这两个客户端、不支持持久安装 Skill、无法确认当前助手、路径无效或用户不同意写入 Skill，用 `node install.mjs cli --yes --language zh`（仍需同意保存和启动），直接读[随包 Skill](skills/avatar-studio/SKILL.md)，不改客户端。没有唯一的会话标记时，`auto` 也只会选 CLI。不要写入其他助手的目录。
   - **高级选项：** 仅在用户要求 MCP 时使用 `node install.mjs mcp --yes --language zh`。它检查本机 MCP、返回 `clientConfig` 示例，不自动注册。另经同意后按受信任客户端的格式合并，不覆盖既有配置。普通接入不需要 MCP。

4. **验证。** 核对退出码、`ok`、`target`、`connection.running` 和 `connection.next`，有安装 Skill 时再核对 `skill`。同名同内容会复用，冲突则停止、不覆盖。提醒用户重新加载或新建对话，之后可直接说「用 Bubu AI Avatar 做一期数字人视频」。本机工具自检通过不代表客户端已加载 Skill 或模型能出片。报错先读 `error` 和已完成阶段；不要另起端口。已有配置不会自动改写，更新路径时请重新运行向导。
5. **核对协议。** 运行 `node agent.mjs capabilities --language zh`（MCP：`avatar_capabilities`）。升级后对照[更新日志](CHANGELOG.md)，检查 `clientVersion`（命令行）和 `serverVersion`（运行中的服务，未知时为 `null`）。`ready: true` 仅表示本机服务支持原生导演协议，不代表模型就绪。`next: start` 表示服务未启动；获准后用 `node agent.mjs start` 无网页启动。`next: restart` 表示当前服务不兼容；等任务空闲、经用户同意后，只重启本应用，不重启 ComfyUI。再运行同一检查。
6. **接入到此为止。** 用 `node agent.mjs doctor --language zh` 检查连接与队列。若 PATH 不可用，改用检查结果中的 Node 绝对路径。只要求接入时，不创建项目、不导入素材、不生成、不调用其他模型。用户要制作时，读[工作流说明](skills/avatar-studio/SKILL.md)和[创作交接](SCENE-TIMELINE.md)，用 `node agent.mjs help --language zh` 查看命令。先用 `guide` 选型；自己导演时按 `creative_guide` 和 `next_step` 操作。核实肖像、声音授权及计算成本，先用 `report` 预检，再经确认生成。不要上传本地报告、令牌或私人素材。

## English

**Explain costs and hardware first.** Generating video locally in ComfyUI requires no paid cloud video API and consumes no cloud video generation tokens. Optional AI writing or planning services may charge separately. Local generation requires Windows and a GPU capable of running H3 locally. [Check hardware and storage](SYSTEM-REQUIREMENTS.md#english) before downloads. Skip models for viewing and script editing.

Extract the trusted package to a permanent, writable local Windows folder and open your terminal there. Reading this file alone grants no permission. An assistant needs local shell access to do more than provide instructions.

**Choose the route the user wants.** Manual editing and local script splitting need no language model. AI features launched from the web editor require Codex CLI or a compatible API. An existing assistant with local access can instead author scenes itself and follow the bundled Skill to submit them through the app’s CLI without a second model. For explainers and free-form presentations, the agent can create HTML animations for illustrated scenes and rehearse them against approved narration.

**Agree on data access first.** No second model does not mean offline. Your agent may pass tool results such as slide text, narration, timing and local paths to its own provider, which may charge for use. Connect only trusted clients. Ask separately before reading private files, inspecting preview images that may show faces or delegating to another model. `direct` and `rehearse` optionally delegate to Codex; they are not setup steps.

**Prepare a reference portrait.** Reuse an approved portrait or use BiRefNet HR to cut out the presenter (a transparent PNG needs only compositing tools). Add the user’s scene or [one of six built-in backdrops](SYSTEM-REQUIREMENTS.md#backdrops-en). A seated, waist-up photo works best for desk scenes. If the framing, pose or outfit doesn’t fit, ask for another photo or suggest a different framing. Never upload portraits by default.

### Ask per module by default. Never install silently.

- Inspect first without making changes. List reusable components, gaps, which items matter for the requested goal and the proposed order. If Node is missing, explain it and wait for consent before installing, then check again. A connection request does not require the full production stack.
- **Propose one functional module at a time and wait for Install / Skip / Details / Stop.** Explain its purpose, effect of skipping, download source and size, disk space, destination, changes, network access and elevation. Mark unknowns honestly. Showing details is not consent. Do not install after a refusal or silence. Identify features blocked by skipped dependencies. Without a way to ask, provide only the inspection results and pending decisions.
- “Install it”, reading this file and command-line confirmation flags do not establish consent to a specific module. Do not ask about each disclosed library inside a module. Get separate approval for adding Python, changing existing environments, writing a client Skill, downloading large weights or rendering tests. Batch only when the user **explicitly requests it and approves the exact list**. Never expand the list silently.
- Announce the current step and destination. During long operations, report the stage, elapsed time, verifiable progress and next step periodically. Recheck each module and report its result before asking about the next. On failure state what changed, where it stopped and safe next steps. Do not silently change sources, force upgrades or retry. Summarize verified, installed but untested, skipped, failed and still blocked features with reasons.
- For later authorized generation, use report where available to explain the estimate and its scope first. Keep project and job IDs. During long tasks, poll `node agent.mjs progress --language en` or MCP `avatar_progress` every 10–20 seconds, filtering by known IDs. Report stage changes, elapsed time and next steps periodically. Sampling counts only the current node; null etaSeconds means no reliable estimate. Use inspect with project and production job IDs to confirm output or review. Lost contact, an expired ETA or missing recent history is not a failure. Never resubmit blindly.

### Connection steps

1. Inspect with `node install.mjs --check --language en`, or `.\studio.cmd --check --language en` if Node is not on PATH. Use standalone Node.js 22.19+. A person can run `.\studio.cmd setup` for the full first-run wizard including Node, optional dependencies and agent selection. Without a TTY, only after approval use `winget install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade`, reopen the terminal and check again. If WinGet is unavailable or elevation is required, stop and ask the user; [official installer](https://nodejs.org/en/download).
2. Read the `readiness` array returned by `node install.mjs --check`. Distinguish `available` (tool check passed), `blocked` (prerequisite problem) and `untested` (needs a real test). Explain downloads, disk space and relevance before asking for any components below. Do not install, change or stop ComfyUI. When multiple servers are detected ask which to reuse, e.g. append `--comfy-url http://127.0.0.1:8188`. See [ComfyUI handoff](COMFYUI-HANDOFF.en.md) for FastH3 video nodes and weights.
3. **Connect the current agent (recommended: Skill + app CLI).** Do not ask the user which agent they are using or infer it from installed apps, folders or PATH. Review `agent.target` and `agent.reason` in the `--check` response. Explain the initial settings to save and the local service to start or reuse. Before installing the Skill, show the user its destination (`agent.skillPath` when detected). Obtain separate approvals, then run **one** connection command. This opens no browser, downloads nothing and generates no media.

   - If you are Codex or Claude Code, connect yourself. Use `node install.mjs auto --yes --language en` only when `agent.reason` is `session` and both the detected target and destination match what the user approved. You can also select your own target explicitly with `node install.mjs codex --yes --language en` or `node install.mjs claude --yes --language en` without relying on detection.
   - If you're another client, can't identify the host, have an invalid profile path, can't install a persistent Skill or don't have approval to write it, use `node install.mjs cli --yes --language en` after approval to save and start. Read the [bundled Skill](skills/avatar-studio/SKILL.md) directly. This leaves the client unchanged. Without a unique session marker, `auto` also falls back to CLI. Never install into another client's profile.
   - **Advanced:** Only if the user requests MCP, use `node install.mjs mcp --yes --language en`. This checks local MCP and returns a `clientConfig` example without registering it. Obtain separate approval to merge it into a trusted client in the required format. Preserve existing settings. Standard setup never requires MCP.

4. **Verify.** Check exit status, `ok`, `target`, `connection.running`, `connection.next`, and `skill` when installing the Skill. Identical Skills are reused. Stop on conflict without overwriting. After Skill installation suggest reloading or starting a new chat: “Use Bubu AI Avatar to make an avatar video.” A local tool check does not confirm that the client has loaded the Skill or that models can render. Read `error` and completed steps on failure. Do not switch ports. Existing settings are preserved; use the wizard to change paths.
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
