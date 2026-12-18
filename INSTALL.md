# Bubu AI Avatar · 安装与接入 / Agent setup

[中文](#中文) · [English](#english) · [手动安装 / Manual setup](FIRST-RUN.md)

## 中文

> 从 https://github.com/bubuqian/bubu-ai-avatar 安装 skills/avatar-studio 这个 Skill，按它的指引接入本机，已有环境优先复用，改动前问我。

**默认让当前助手自己安装 [通用 Skill](skills/avatar-studio/SKILL.md)。** 已安装就直接用。支持 GitHub 的助手按自己的方式安装 `bubuqian/bubu-ai-avatar` 下的 `skills/avatar-studio`。否则按客户端支持的方式导入完整文件夹或 `Bubu-AI-Avatar-Skill.zip`（若发行版提供）。WorkBuddy 无法直装时也可用本地导入。不要只复制 `SKILL.md`，不要把完整应用 ZIP 当技能包。

Skill 负责引导，不包含应用或模型。读本文不代表授权。安装 Skill、下载应用、改设置、启动服务或生成均须用户许可。只能看网页不能执行本机命令时，说明限制，交给用户[手动安装](FIRST-RUN.md#手动安装)；只接入助手不必下载模型或注册 MCP。

**给助手的沟通规则。** 下面的命令、状态字段和验收表供你内部核实，不是给用户照读的台词。用用户的语言，先说明“我先检查能复用什么，改动前会问你”。只在有实质进展、需要选择或遇到阻碍时简报；不要逐条发命令、版本号、检查清单、日志或任务编号。下载、联网、费用、权限、文件改动与跳过影响要在决定前讲清楚，不能为求简短省略。出错说清影响和下一步，不掩盖失败；技术细节按需展开。接入外部助手不用探测或安装 Codex CLI，不用查微软商店。

**首次接入不升级。** 之后启动 Windows 发行版时，`start` 会遵循「通用设置 → 应用更新」。仅在程序要求确认时问「本次启动前更新，还是稍后？」按回答继续；勿代开静默更新或中断正在运行的服务。用户明确要求[手动升级或回退](START.md#同机升级与回退)时，另行解压可信的同版别包，先预览再确认。不要覆盖解压、搬动数据或改写外部 Skill。

### 1. 先找应用，不要先下载

1. 如果用户已给出应用目录，优先核实那里。否则在通用 Skill 目录用 `node scripts/locate.mjs` 只读查找；也可从任意目录运行 `node "<Skill 绝对目录>/scripts/locate.mjs" --app "<应用绝对目录>"` 核实指定位置（替换引号内路径）。没有 Node 时先核实文件，按第 2 步处理。未找到就问原目录；不要扫描私人目录、假定 Skill 上两级是应用，或因新工作区为空就重装。
2. 在同一层核对非空文件 `INSTALL.md`、`studio.cmd`、`install.mjs`、`agent.mjs`、`connect-agent.mjs`、`setup-windows.mjs` 和 `skills/avatar-studio/SKILL.md`。找到就读该目录的说明，直接进入第 2 步。项目不要求根目录有 `package.json`，无需运行 `npm install`。
3. **确需下载**：仅从 [官方仓库](https://github.com/bubuqian/bubu-ai-avatar) 获取。已指定版本就用对应的 [Windows Share 发行包](https://github.com/bubuqian/bubu-ai-avatar/releases)，没有发行包可选时说明 [main ZIP](https://github.com/bubuqian/bubu-ai-avatar/archive/refs/heads/main.zip) 是当前源码快照（可能是候选版），确认来源与新目录。使用能保存二进制文件的下载工具或获准的本机命令。实际验证 ZIP 能打开；核对条目路径，解压到新的长期可写目录，再按上一步核对文件。不要用网页阅读器下载 ZIP。若 WebFetch 失败，已获准使用本机下载工具则用它获取同一官方地址，否则交给用户手动下载。不拼凑源码、不用镜像、不覆盖旧目录。

**下载受阻就报告事实。** 例：「我只在 ___ 找过，未找到完整应用。已读在线说明，但没有下载或解压。请告诉我原目录，或解压后把含 studio.cmd 的文件夹发给我。」不建占位目录，不用记录文件冒充安装包。

### 2. 在确认的目录内，只读检查

在已确认的**应用目录**运行以下命令，不在独立 Skill 目录运行。**已有 Skill 默认只选第一行，不再按客户端复制。** 老版本不支持 `portable` 时，按原安装目录的说明走 CLI，不必为此重装。

| 用途 | 只读检查 | 批准后才执行的接入命令 |
| --- | --- | --- |
| 通用 Skill（推荐） | `node install.mjs --check --for portable --language zh` | `node install.mjs portable --yes --language zh` |
| 不记目录，按需读随包 Skill | `node install.mjs --check --for cli --language zh` | `node install.mjs cli --yes --language zh` |

- 需要独立 Node.js 22.19+。PATH 找不到时，将 `node install.mjs` 替换为 `.\studio.cmd`，其余参数不变；后续命令可用结果中的 Node 绝对路径。确实缺少时，说明后经同意再通过向导或 `winget install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade` 安装，重开终端复检。无 WinGet 或需提权请用户处理（[官网](https://nodejs.org/en/download)）。
- 退出码非零或 `ok:false` 时，根据 `stage`、`error`、`next` 说明哪里没完成、会影响什么和如何继续，不直接输出字段。`source.missing` 列缺失文件。`other-workspace` 表示服务来自其他安装或数据目录，应回到原目录重查；端口无法验证也先停止。不要另开端口、关服务或补装模型。Skill 有冲突时保留原件，经同意可改用 CLI。
- `stage:checked` 只表示检查完成。核实应用目录、服务与 `actions` 中的待办项。无法确定 ComfyUI 地址时询问用户，确认后在两条命令末尾都加如 `--comfy-url http://127.0.0.1:8188`。不改动、重装或停止已有 ComfyUI。
- `portable` 预检中的 `location.status`：`missing` 未记录，`unchanged` 可复用。`conflict`（指向别处）或 `stale`（原目录失效）先停下核实。只有用户确认改用当前目录，才在**检查和接入两条命令**都加 `--replace-location`，重新检查并询问。替换会在同目录保留 `.bak` 备份。`invalid` 不覆盖，先排查或改走 CLI。

### 3. 告知用户，获准后再接入

**首次配置推荐 PDF 工具，不是接入的前提。** 如果检查结果 `recommendations` 包含 `pdf`，先单独问：「要加上 PDF 导入功能吗？只做口播或普通 PPTX 可以先跳过。」决定前简述将通过 Windows 包管理器联网安装 Poppler、可能弹出权限请求；大小与安装位置以安装器为准，未知请直说。内部核对来源 `oschwartz10612.Poppler`。只有用户明确选择安装后才在已确认的应用目录执行 `node setup-windows.mjs -InstallComponents pdf -ConfirmInstall -Language zh`。其他情况直接跳过，不影响接入。装后重跑第 2 步，确认 `pdfinfo`、`pdftoppm`、`pdftotext` 都通过；缺失只报缺项。旧版 `.ppt` 或复杂 PPTX 需要额外转换时再讨论 LibreOffice，不默认安装。

- **分别确认保存初始配置、启动本机服务、记住或更换目录。** 只做 `actions` 列出的事，复用已有配置；待办项为空可直接验证。`remember-location` / `replace-location` 在 `%LOCALAPPDATA%\Bubu-AI-Avatar\app.json` 记录当前 Windows 用户的应用位置，不保存素材或密钥、不写客户端。拒绝记住目录时改查 CLI 方案。所有待办项获准后才运行对应的**一条**接入命令。只检查不用 `--yes`。
- **备用：仅当助手不能自行安装、用户希望应用代装时**，可用 `Connect-Agent.bat`（2 Codex、3 Claude Code、6 WorkBuddy；7 仅记应用目录），或将上表 `portable` 换成 `codex`、`claude`、`workbuddy` 中实际使用的目标，例如 `node install.mjs --check --for workbuddy --language zh`。检查 `agent.skillPath`、`agent.skillStatus`，展示位置，单独征得写入同意后才用 `node install.mjs workbuddy --yes --language zh`。不得覆盖同名 Skill。

- 仅用户要求 MCP 时，先用 CLI 路线检查环境，另用 `./Connect-Agent.bat --check` 检查本机 MCP。经同意才用 `node install.mjs mcp --yes --language zh`；返回 `clientConfig`，不自动注册。合并客户端设置须另行同意。

### 4. 内部核验，给用户简短结果

| 能报告的结果 | 必须有的证据 |
| --- | --- |
| 找到程序 | 区分复用和新下载，核对本地文件与[版本](CHANGELOG.md)，不是网页上的目录列表。 |
| 已连接本机服务 | `connection.running:true`。若执行接入，还要退出码 0、`ok:true`、`stage:connected`、`target` 正确。用 `node agent.mjs capabilities --language zh` 核对 `clientVersion`、`serverVersion` 及 `next`；`ready` 只代表协议。版本不一致先说明；须重启时等队列空闲、用户同意后只重启本应用。 |
| Skill 已安装或复用 | 由客户端核实安装记录和实际文件；代装时再核对 `skill` 为 `installed` 或 `unchanged`。`portable` 只记应用位置，不负责安装 Skill。直接读随包 Skill 不算客户端已注册。 |
| 助手会使用 | 助手实际加载 Skill 并成功调用本应用才算验证。可用下一次真实请求核对；不要求用户先发诊断口令。 |
| 已验证出片 | 另获授权后，由该助手提交、跟踪并核实可播放的成片。记下任务号。其他人代跑须注明，不能算该助手完成。 |

**只要求接入就到此为止。** 不创建项目、不读取素材、不调用其他模型、不提交生成。用一句话说明实际结果：没完成就先说影响和下一步；仅能手动使用时不要声称助手已接入。未测过出片，不要承诺所有功能已就绪。

**接入成功后，主动告诉用户怎么开始。** 优先用自然语言转达 `firstVideo`，没有该项时也给出以下指引，不贴字段名或示例题材：

- **让当前助手带着做**：在当前对话说「用 Bubu AI Avatar 帮我做一条数字人视频。」开始新片时，未提供照片就先请用户发照片或指定已有数字人，再按需确认主题、时长和画幅。
- **自己操作**：双击应用目录的 **Start-Bubu-AI-Avatar.bat**，在网页点 **项目库 → 新建项目**。
- **用自己的形象和声音**：准备一张清晰正面半身照和一段 4–15 秒本人单独清晰讲话的自拍视频或音频（推荐 6–10 秒）。已有合适的数字人可以复用，不要在安装时索要私人素材。

### 5. 用户要求制作时，再按用途补齐

先看 `readiness`：`available` 通过工具检查、`blocked` 前置条件不齐、`untested` 仍待实测。单项安装见文末。

- 本地视频不耗付费云视频 API 额度；需要 Windows、能运行 H3 的显卡和[相应空间](SYSTEM-REQUIREMENTS.md)。先复用现有组件。看项目和拆稿不用视频权重；生成视频另查 [ComfyUI 与 FastH3](COMFYUI-HANDOFF.md)。外部助手可能将工具结果、路径、台词传给它的模型并收费；网页 AI 才需要另配 Codex CLI 或 API。
- 每次说明一个模块：用途、跳过影响、来源、下载量与磁盘、目录、联网及权限、改动；未知明说。等「安装 / 跳过 / 查看详情 / 停止」。不交互或未回复只报告。Python、改已有环境、大权重须另获同意，只有用户明确批准完整清单才可批量。逐项复检，失败说明已改内容、阻碍和下一步，不自动换源或强制升级。
- 用 `guide` 选模式，按[创作交接](SCENE-TIMELINE.md)和 `creative_guide`、`next_step` 编排。确认肖像和音色授权，读取私人素材、委托其他模型（含 `direct` / `rehearse`）、生成前分别询问，不上传私人素材、报告或令牌。需要自然边缘时，优先用原照抠图或透明 PNG 配实景背景，确认合成预览；导入整张旧定妆照不会重新融合。
- 提交前用 `report` 预检和估时。保存项目和任务号；耗时任务按编号每 10–20 秒用 `node agent.mjs progress --language zh` 或 `avatar_progress` 跟踪，报告阶段、用时、下一步。采样步数只属当前节点；`etaSeconds:null` 表示未知。用 `inspect` 核对成片与待复核项，断线或超时不盲目重提。

## English

> Install the skills/avatar-studio Skill from https://github.com/bubuqian/bubu-ai-avatar and follow it to connect this PC. Reuse my setup and ask before making changes.

**Let your current agent install the [portable Skill](skills/avatar-studio/SKILL.md).** Reuse it if installed. With GitHub support, use the client’s native installer for `skills/avatar-studio` in `bubuqian/bubu-ai-avatar`. Otherwise import the entire folder or `Bubu-AI-Avatar-Skill.zip` if available with a release. Use local import in WorkBuddy if direct installation is unavailable. A single `SKILL.md` is incomplete. The app ZIP is not the Skill ZIP.

The Skill is a guide, not the app or models. Reading this file is not permission to install, download, change settings, start services or render. Without local command access, explain the limitation and offer [manual setup](FIRST-RUN.en.md#manual-setup). Connecting alone requires no model downloads or MCP registration.

**For the agent:** The commands, fields and evidence below are internal checks, not a script to read aloud. Use the user's language. Explain that you’ll check for reusable tools first and ask before changing anything. Keep updates to meaningful progress, decisions and blockers. Don't recite commands, versions, checklists, logs or job IDs. Explain downloads, network use, costs, permissions, file changes and the effect of skipping before the user decides. Report failures, impact and one next step; show diagnostics as needed. Connecting an external agent does not require probing for or installing Codex CLI or checking the Microsoft Store.

**Do not upgrade during initial connection.** Later, `start` follows **Settings → App updates** on packaged Windows editions. Only if prompted, ask “Update before starting, or do it later?” Follow the user's answer. Never enable silent updates on their behalf or interrupt a running service. For a requested [manual upgrade or rollback](START.md#same-pc-upgrades-and-rollback), extract a trusted package of the same edition separately, preview changes and ask for approval. Never extract over the app, move data or rewrite an external Skill.

### 1. Locate the app before downloading

1. Check the app folder the user provided first. Otherwise run `node scripts/locate.mjs` inside the portable Skill for a read-only lookup. To verify a specific app from anywhere, run `node "<absolute Skill folder>/scripts/locate.mjs" --app "<absolute app folder>"` with real paths. If Node is missing, verify files first and follow step 2. If not found, ask for the original folder. Never scan private folders, assume the app is two levels above the Skill, or reinstall just because your workspace is empty.
2. Verify non-empty `INSTALL.md`, `studio.cmd`, `install.mjs`, `agent.mjs`, `connect-agent.mjs`, `setup-windows.mjs` and `skills/avatar-studio/SKILL.md` under one root. Read its local guide and go to step 2. No root `package.json` or `npm install` required.
3. **Only if needed**: use the [official repository](https://github.com/bubuqian/bubu-ai-avatar). Use the selected [Windows Share release](https://github.com/bubuqian/bubu-ai-avatar/releases). If none is available, explain that [main ZIP](https://github.com/bubuqian/bubu-ai-avatar/archive/refs/heads/main.zip) is a source snapshot, possibly a release candidate. Confirm source and destination. Use a binary downloader or approved local command. Verify the archive opens and entry paths are safe, extract into a new permanent writable folder, then repeat file checks. Do not fetch ZIPs with a text reader. If WebFetch fails, use an authorized binary download tool for the same official URL, or ask the user to download manually. No reconstructing files, mirrors or overwrites.

**If blocked, report facts.** Example: “I checked ___ only. I read the online guide but did not download or extract the app. Please provide the original folder or the extracted folder containing studio.cmd.” No placeholder folders or notes in place of software.

### 2. Inspect from the verified directory

Run these from the **verified app folder**, not a standalone Skill folder. **For an installed Skill, use the first row. Do not copy it to the client again.** If an older build lacks `portable`, use the CLI instructions in that installation instead of reinstalling.

| Route | Read-only check | Connect only after consent |
| --- | --- | --- |
| Portable Skill (recommended) | `node install.mjs --check --for portable --language en` | `node install.mjs portable --yes --language en` |
| No saved location; read bundled Skill as needed | `node install.mjs --check --for cli --language en` | `node install.mjs cli --yes --language en` |

- Use standalone Node.js 22.19+. If not on PATH, replace `node install.mjs` with `.\studio.cmd`, keeping the arguments. Use the reported Node path later. If actually missing, explain and seek permission for the wizard or `winget install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade`. Reopen the terminal and recheck. If elevation is required or WinGet is unavailable, ask the user to handle it ([official installer](https://nodejs.org/en/download)).
- For non-zero exit or `ok:false`, use `stage`, `error` and `next` to explain what failed, its impact and the next step in plain language. Check `source.missing`. On `other-workspace` use the original app/data folder. Stop on an unverified port as well. Do not switch ports, stop services or install extra models. Preserve conflicting Skills; offer CLI with consent.
- `stage:checked` is inspection only. Confirm the folder, service and proposed `actions`. For ambiguous ComfyUI endpoints, ask which to use and append e.g. `--comfy-url http://127.0.0.1:8188` to both commands. Do not change, reinstall or stop ComfyUI.
- The `portable` preflight reports `location.status` as `missing` (not saved) or `unchanged` (reusable). Pause on `conflict` (another folder) or `stale` (previous folder unavailable). Only if the user confirms switching to this folder, append `--replace-location` to **both** commands, recheck and request approval. Replacing saves a `.bak` file alongside the original. Never overwrite `invalid` records; investigate or use the CLI route.

### 3. Explain and get approval

**Recommend PDF support on first setup; do not require it for connection.** If `recommendations` includes `pdf`, ask separately: “Add PDF import? You can skip this for talking-head videos or basic slides.” Before approval explain that Windows Package Manager downloads Poppler and may prompt for permissions. Verify the package ID `oschwartz10612.Poppler` internally. Use the size and location reported by WinGet or state that they are unknown. Only after the user explicitly agrees, run `node setup-windows.mjs -InstallComponents pdf -ConfirmInstall -Language en` in the verified app folder. Otherwise skip it; presenter videos and basic PPTX import do not need it. Repeat step 2 and verify `pdfinfo`, `pdftoppm` and `pdftotext`. Report remaining gaps without reinstalling. Offer LibreOffice only for legacy PPT or complex slide conversion when needed.

- **Ask separately before saving initial settings, starting the local service and remembering or replacing a location.** Reuse existing settings. Get approval only for the listed `actions`. If empty, proceed to verification. `remember-location` / `replace-location` records the app folder for this user in `%LOCALAPPDATA%\Bubu-AI-Avatar\app.json` without storing media or keys or modifying a client. If declined, inspect the CLI route instead. Run **one** matching connection command after all required approvals, never `--yes` for inspection.
- **Fallback only if the agent cannot install the Skill itself and the user requests a client copy:** run `Connect-Agent.bat` (2 Codex, 3 Claude Code, 6 WorkBuddy; 7 remembers the folder only), or replace `portable` in both commands with `codex`, `claude` or `workbuddy`. Example: `node install.mjs --check --for workbuddy --language en`. Review `agent.skillPath` and `agent.skillStatus`, show the destination and obtain separate write approval before `node install.mjs workbuddy --yes --language en`. Never overwrite existing Skills.

- Only if MCP is requested: use the CLI route to inspect the environment and `./Connect-Agent.bat --check` to check local MCP support. After approval, `node install.mjs mcp --yes --language en` returns `clientConfig` without registering it. Merging settings requires separate approval.

### 4. Verify internally and summarize briefly

| Claim | Evidence |
| --- | --- |
| App located | Distinguish reuse from download. Verify local files and [version](CHANGELOG.md), not a web listing. |
| Local service connected | `connection.running:true`. A connection command also requires exit 0, `ok:true`, `stage:connected` and the intended `target`. Check `clientVersion`, `serverVersion` and `next` with `node agent.mjs capabilities --language en`. `ready` only covers the protocol. Disclose any mismatch; if a restart is needed, wait for idle, get approval and restart only this app. |
| Skill installed or reused | Check client records and actual files; for a client-specific copy also check `skill` is `installed` or `unchanged`. `portable` remembers the app folder; it does not install a Skill. Reading a bundled file is not client registration. |
| Agent integration verified | Confirm the agent loaded the Skill and used the app successfully. You can check this on the next real request. Don't require a diagnostic prompt before creation. |
| Rendering verified | With separate approval, that agent submitted, tracked and verified a playable output. Record the job ID. Attribute any manual handoff; never credit it to the agent. |

**Stop here for setup only.** No projects, media access, other models or rendering. Summarize the verified outcome in one sentence. If incomplete, give the impact and one next step. Manual access is not agent integration; connecting does not prove rendering works.

**After a successful connection, tell the user how to start.** Paraphrase `firstVideo` when available, or give these instructions. Don't print field names or ask for a sample scenario.

- **Use this agent:** In this chat say “Use Bubu AI Avatar to help me make a presenter video.” For a new video, ask for a missing presenter photo or a saved presenter first, then check the topic, duration and format as needed.
- **Edit manually:** Double-click **Start-Bubu-AI-Avatar.bat** in the app folder, then choose **Projects → New project** in the browser.
- **Use your own face and voice:** Prepare a clear front-facing, waist-up photo and a 4–15 second selfie video or audio recording of just you speaking clearly (6–10 seconds is ideal). Reuse a suitable presenter if available. Don't request private media during setup.

### 5. Add production tools only when needed

Read `readiness`: `available` passed tool checks, `blocked` has unmet prerequisites, `untested` needs real testing. See the optional components below.

- Local video does not spend cloud video credits. Check Windows, an H3-capable GPU and [storage](SYSTEM-REQUIREMENTS.md#english). Reuse components first. No video weights needed for editing; see [ComfyUI and FastH3](COMFYUI-HANDOFF.en.md) for generation. A client may send paths, scripts or tool results to its own model and charge fees. Only editor AI needs a separate Codex CLI or API.
- Ask one module at a time: purpose, effect of skipping, source, download and disk size, destination, network, permissions and changes. Label unknowns. Wait for install, skip, details or stop. Without interaction or approval, report only. Get separate permission for Python, large weights or changing environments. Batch only with explicit approval for the exact list. Recheck each step; report changes, blockers and next steps. No silent retries, alternate sources or forced upgrades.
- Choose a mode with `guide` and follow [creative handoff](SCENE-TIMELINE.md), `creative_guide` and `next_step`. Verify likeness and voice rights. Ask separately before private media access, model delegation (including `direct` or `rehearse`) or rendering. Do not upload media, reports or secrets. For natural edges, composite a cutout or transparent PNG on a scene and approve the preview. Importing a finished portrait does not re-blend it.
- Run `report` before rendering. Retain project and job IDs. Poll `node agent.mjs progress --language en` or `avatar_progress` by ID every 10–20 seconds. Report stage, elapsed time and next action. Sampling counts are node-local; `etaSeconds:null` means unknown. Use `inspect` for the output or review flags. Do not resubmit after timeouts or disconnects without verification.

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

完成或跳过后重新执行 --check；查不到的组件不要报成功。已有配置需更新时经同意再运行向导，不用重复安装 Skill。/ Repeat --check after installs or skips, report gaps and get approval to update settings via the wizard if needed. Do not reinstall a working Skill.
