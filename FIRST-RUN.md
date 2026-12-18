# 布布 AI 数字人 · Windows 首次运行

[English first-run guide](FIRST-RUN.en.md) · [English ComfyUI handoff](COMFYUI-HANDOFF.en.md)

## 推荐：让你的 Agent 安装

把下面这句话发给能在这台电脑上安装应用的可信助手：

> 从 https://github.com/bubuqian/bubu-ai-avatar 安装 skills/avatar-studio 这个 Skill，按它的指引接入本机，已有环境优先复用，改动前问我。

已装过？告诉助手原来的应用目录，不要重复下载。助手不能执行本机操作时，请直接看[手动安装](#手动安装)。

1. **先检查。** 助手会优先复用现有应用和工具，不用另装一个助手。
2. **按需确认。** 保存设置、启动本机应用、记住安装位置前，助手会分别询问。需要下载时，先看用途、来源、大小、位置和影响，再决定是否安装。可选项可以跳过。
3. **查看结果。** 助手会告诉你是否已接入，遇到问题时会说明下一步。已接入不代表全部视频组件都已验证，首次制作时按需检查即可。

## 开始制作第一条视频

**让助手引导。** 在已接入的助手里说一句：

> 用 Bubu AI Avatar 帮我做一条数字人视频。

直接在当前对话开始。新片没给照片时，助手先请你发一张清晰的正面半身照或指定已有数字人，再确认主题和时长。做知识讲解或演示时，还可让助手推荐风格、展示完整模板图册或按你的描述设计。通常先确认定妆和内容方案，再听整条配音并决定是否生成。

**想自己操作？** 双击应用目录里的 **Start-Bubu-AI-Avatar.bat**，在网页中点 **项目库 → 新建项目**，选择制作方式。

用自己的形象和声音时，准备一张清晰的正面半身照，以及一段 **4–15 秒**本人单独清晰讲话的自拍视频或音频（推荐 6–10 秒，无背景音乐）。用视频时可以直接在网页的「音色参考 → 选择自拍视频」中截取声音。已有合适的数字人可以复用。先确认授权、定妆照和配音，再试做 5–10 秒。

**如果助手不能直接安装技能：** 按客户端支持的方式导入完整的 `skills/avatar-studio` 文件夹或 `Bubu-AI-Avatar-Skill.zip`（若提供）。不要只复制 `SKILL.md`，也不要把整个应用 ZIP 当成技能包。详见[安装说明](INSTALL.md)。

## 按用途选择组件

**视频在本机生成，不需要付费云端视频模型 API，也不消耗云视频生成 Token。** 如果你另选付费 AI 服务写稿或编排，费用按该服务计算。

**运行条件：** Windows 电脑，配一张能在本机运行 H3 的显卡。仅查看项目和编辑讲稿无需加载视频模型。[选卡参考、磁盘预算和试片步骤](SYSTEM-REQUIREMENTS.md)。

**选择起步方式。以后可以在同一项目中切换。**

- **自己的 Agent 当导演**：推荐 Skill + 本应用 CLI。当前助手按随包说明直接编排，无需注册 MCP。在「知识讲解」和「演示讲解 → 智能自由编排」中，它还能为图解片段创作 HTML 动画。本机按已采用的配音预演，确认后再合成。无需再给应用配置一套大模型。
- **自己编辑**：有讲稿就从「稿件口播」或「知识讲解」开始，用本地规则拆段，再在时间轴调整台词、动作、内置图解或自备素材。不需要配置大语言模型。
- **网页 AI 辅助**：希望从主题创作分镜，或按选中页编排汇报 PPT？在通用设置接入 Codex CLI 或兼容 API，检查草稿后再应用。仅使用本地规则不会调用这些服务。

## 手动安装

没有应用目录时，从[官方发行页](https://github.com/bubuqian/bubu-ai-avatar/releases)下载 Windows Share 包。如未发布，使用[官方 main ZIP](https://github.com/bubuqian/bubu-ai-avatar/archive/refs/heads/main.zip)（当前源码快照）。核对来源、确认压缩包可读，解压到新的长期可写目录，不覆盖原安装。

如果习惯命令行，在解压目录中运行 `.\studio.cmd setup`，进入同一个向导。

此 Windows 程序包不含原机项目、照片、音轨、成片、模型、登录信息或旧机路径配置，也不含 HyperFrames 安装包。无需连接原电脑；首次补装依赖时需联网。

1. 把整个文件夹解压到长期保留的可写目录（例如 `D:\Apps\AvatarStudio`）。如果要接入已有的 ComfyUI，请先启动它。只想试用编辑器时，向导询问 ComfyUI 地址可留空跳过。
2. 双击 **Setup-Bubu-AI-Avatar.bat**，首先选择 **1 中文 / 2 English**，再检查 Node.js（最低 22.19）。不依赖网页或 PowerShell 脚本。之后对缺项分别询问是否补装（默认否）。最后选择保存本机配置。WinGet、npm 等第三方工具的原始输出可能使用自己的语言。
3. 选用[自己的 Agent](#agent)，或双击 **Start-Bubu-AI-Avatar.bat** 使用网页（默认 `http://127.0.0.1:8193/`）。首次打开使用已保存的安装语言，之后以浏览器上次的选择为准；右上角可切换。生成整片前，先用已获授权的素材试做 5–10 秒。
4. 如果缺少视频模型或节点，请查看[接入现有 ComfyUI](COMFYUI-HANDOFF.md)。向导完成检查后，会在 `local-data/setup/` 输出 `Setup-Report.json` 和 `COMFYUI-TO-CODEX.md`。你可以自行查看，也可以让有权限的本机 Agent 按需核对；文件名中的 Codex 不代表必须安装 Codex。只检查模式不写文件。

首次配置默认尝试发现正在运行的本机 ComfyUI（8188、8000），不会启动、停止或安装它，也不检查它装在哪里。若用了其他端口，输入实际本机 API 地址。Node.js 已符合要求则复用；若没有，可以确认由 WinGet 安装官方 Node.js LTS。FFmpeg 也通过 WinGet 按需安装。权限、签名或安装渠道受目标机策略限制时，按本机管理员要求处理，不关安全设置。

**首次推荐 Poppler**：用于读取 PDF 页面和文字。向导先复用已验证工具，缺失才单独询问是否用 WinGet 安装；跳过不影响纯口播或基础 PPTX。只有旧版 PPT、复杂版式确需转换时再配置转换工具。桌前机位会复用可用的人脸质检环境，无需重复安装 OpenCV；如提示按轮廓估算，请在定妆草稿核对桌面和麦克风位置。

动效渲染复用已安装的兼容工具；首次选择补装时，通过官方 npm 仓库联网安装锁定的 HyperFrames 0.10.4、GSAP 3.13.0 和其他依赖，并按锁定清单校验下载。不会覆盖其他已安装的动效工具，也不会安装或注册第三方 Codex Skills。渲染还需要本机 Edge 或 Chrome、FFmpeg；安装成功不等于已完成动效渲染验收。

**配音、抠图与质检在 Windows x64 上可选补装。** 先寻找可用组件；没有才询问。需要时可由 WinGet 给当前用户安装 Python 3.11；依赖只进入应用的独立环境，不修改已有全局 Python、驱动、系统 CUDA 或 ComfyUI。VoxCPM2 需要受支持的 NVIDIA GPU，默认自动补装使用固定的 CUDA 12.8 版 PyTorch。安装后先做实际导入与小型 CUDA 测试，才下载约 5 GB 的权重。BiRefNet HR 使用同一个 2048 模型，有适合的既有 GPU 环境时可复用，否则可用 CPU（较慢），权重约 440 MB。人脸质检只需 OpenCV，不下载模型。新下载的模型和配套文件按固定版本校验；已有文件校验不符时不覆盖。自动补装不代表已做真实试音或抠图验收。

Windows ARM64 暂不自动补装这些 Python 组件，可以填写已有兼容环境。可以跳过配音直接上传成片音轨，或跳过 BiRefNet，只补装透明 PNG 合成需要的基础库。此路径不下载抠图模型。本包不安装、探测或推荐 WSL。ComfyUI 可由用户按自己的方式运行，只要本应用能访问它的本机 HTTP 接口；生成视频另配 FastH3 视频模型、视频编码器和视频、音频 VAE。

**文件放在哪？** 项目、上传素材和成片默认在程序目录下的 `local-data`。向导补装的动效、托管 Python 环境及配音、抠图模型默认在 `%LOCALAPPDATA%\AvatarStudio`（通常在系统盘）。两处都要留空间。ComfyUI 保留原输出目录。不要把本机配置 `avatar-studio.local.json` 或 `avatar-node.path` 复制到其他电脑。

**如何准备定妆照？** 有已验收的定妆照就复用；普通照片优先用 BiRefNet HR 抠图，自带透明度的 PNG 只需合成组件。搭配自备场景或 [6 张内置背景](SYSTEM-REQUIREMENTS.md#backdrops)，不用启动 ComfyUI。用原照抠图或透明 PNG 与实景背景合成时会自动融合边缘；直接复用成品不会补做这一步。

**需要启动 ComfyUI 吗？** 只看示例、编辑讲稿或用已有素材做纯后期，不用启动它。用 VoxCPM2 合成配音不需要 H3 权重，但工作室会检查共享队列，ComfyUI 必须已启动且空闲。生成数字人视频还需配置 FastH3 的节点和权重。

**用完怎么退出？** 关网页不等于停服务，关终端也不能保证服务已停止。先保存所有标签页、停止预览、等下载结束，确认工作室和 ComfyUI 的任务都已完成且无排队。点顶栏显示 ComfyUI 的状态按钮 → **工作室状态 → 停止工作室**。这不会关闭 ComfyUI。若要释放它占用的内存和显存，确认没有其他项目在用，再从原启动入口单独退出 ComfyUI。

## Agent

**已加载通用 Skill？** 无论哪个助手，都从同一入口接入，无需指定客户端。没有 Skill 安装功能的助手也能在应用目录读[随包说明](skills/avatar-studio/SKILL.md)并调用 CLI，不必注册 MCP。

以下命令给助手使用。用独立 Node.js 22.19+，在核实的应用目录执行：

1. `node install.mjs --check --for portable --language zh` 只读检查。先确认路径和已有服务，再看 `actions`。没有待办项时直接验证。
2. 分别同意保存必要配置、启动服务、记住目录等待办项后，才运行 `node install.mjs portable --yes --language zh`。`%LOCALAPPDATA%\Bubu-AI-Avatar\app.json` 只记录应用位置，不修改客户端。若不想记住目录，或原程序版本不支持 `portable`，改用[安装说明](INSTALL.md)中的 CLI 方案。
3. 无法调用？先查助手是否加载了完整 Skill；若未加载，可在同一助手新开对话，再核对记住的位置是否仍然有效。移动程序后请先确认新目录，再按安装说明处理。手动读文件能调用 CLI 不代表助手会自动加载 Skill。

**手动接入（可选）。** 双击 **Connect-Agent.bat**。只有确认客户端及目标目录后才允许写入。若显示菜单：

- **1 · 网页**：只看网页启动方法。
- **2 · Codex / 3 · Claude Code**：为相应助手安装 Skill。
- **4 · 其他助手**：使用随包说明和 CLI，不改客户端。
- **5 · 高级 MCP**：仅需专门接口时使用，手动合并配置。
- **6 · WorkBuddy**：为 WorkBuddy 安装 Skill。
- **7 · 通用 Skill**：记住本机应用目录，不再复制 Skill。

只有需要由应用代装 Skill 时才选 2、3 或 6。不会覆盖已有 Skill 或改动登录信息。旧版 Skill 若仍指向旧目录，先核对、备份再处理。

**让助手核对连接。** 运行 `node agent.mjs capabilities --language zh`。升级后对照[更新日志](CHANGELOG.md)，检查 `clientVersion`（命令行）和 `serverVersion`（运行中的服务，未知时为 `null`）。`ready: true` 仅表示本机服务支持原生导演协议，不代表模型就绪。`next: start` 表示服务未启动；获准后用 `node agent.mjs start` 无网页启动。`next: restart` 表示当前服务不兼容；先核实是否为同一目录。另一份副本在运行时回原目录；仅同一份应用更新后，等任务空闲、经用户同意再重启本应用，不重启 ComfyUI。再运行同一检查。

**先问方案。** 用 `node agent.mjs doctor --language zh` 检查连接与队列。可请助手：“检查 Bubu AI Avatar，按我的资料推荐制作模式，先不要生成。” 对照[创作交接](SCENE-TIMELINE.md)检查草稿、授权、配音和预演，正式生成前先预检。

**先确认资料范围。** 不额外配置大模型不等于离线。外部 Agent 可能将工具结果（如页文、台词、时间点和本机路径）提交给自己的模型，可能计费。只连接可信客户端；未经另行同意，不让它读取私人文件、查看含人脸的预演图，或委托另一个模型。 见[数据和网络边界](PRIVACY.md)。

**高级选项：MCP。** 只在确实需要 MCP 时选菜单 5，按受信任客户端的要求手动合并配置，不覆盖已有服务。安装器不自动注册。`./Connect-Agent.bat --check` 在本地执行 MCP 握手和工具列表查询；`./Connect-Agent.bat --config` 仅输出配置示例。两者均不改客户端、不提交生成。握手成功不表示客户端已注册或所有模型都已就绪，配置包含本机绝对路径，请勿公开粘贴。

由 [@bubuqian](https://github.com/bubuqian) 制作。已另行取得的作者教程可放在 `local-data/author/intro.mp4`（英文字幕同目录 `intro.en.vtt`），点击网页左上角签名观看。两者都不随程序包分发。

## 先检查，再跑一段

配置结束后查看终端或 `local-data/setup/Setup-Readiness.txt`。只处理本次会用到的功能。例如，稿件口播不需要 PDF 工具；已有定妆照也不需要抠图模型。

| 状态 | 如何判断 |
| --- | --- |
| 可用 `available` | 列出的工具已通过检查，不等于整片生成成功。 |
| 需处理 `blocked` | 这项功能缺少依赖或检查失败。先查看该行原因，不影响独立功能。 |
| 待实测 `untested` | 还没验证真实任务。先确认接口可用，再用获准素材试做。 |

详细结果见同目录 `Setup-Report.json` 的 `readiness.rows`。首次配置不会读取 AI 凭据或提交视频生成。

- 本机验证过的参考组合：ComfyUI 0.46.0、T8 节点 1.65.0、FastH3 OmniRef INT8 8 步。它们不是强制的唯一版本，不需要因为版本号不同重装后端。按[后端交接](COMFYUI-HANDOFF.md)和 `model-manifest.json` 核对视频工作流所需的文件。
- 首次配置仅检查基础口播、首尾帧和动作参考工作流。首尾帧需要 T8 的 `first_frame` 和 `last_frame`，默认复用同一张定妆照。`api-verified` 只说明节点和选项匹配，不代表显存足够或成片已验收。
- 安装器检查托管模型的完整性并尝试导入 Python 依赖；外部指定的目录由你自行信任。用 VoxCPM2 试音前，确保共享 ComfyUI 已启动且队列空闲。动效检测会用临时浏览器会话试启动，失败时尝试其他已安装的浏览器。
- 导出的 JSON 只是配方，不含媒体。备份前关闭应用，复制完整数据目录（默认 `local-data`）。同机导入配方保留原项目与课件归属。恢复任务会先检查旧记录，只有明确失败的生成才提供重新计算入口。

## 给会用终端的人

在此目录用普通 PowerShell 运行以下入口。它们都不提交 GPU 生成任务：

- `./Setup-Bubu-AI-Avatar.bat -CheckOnly -Language zh`：只扫描，不写配置、报告或项目。有 Node.js 时输出完整 JSON；没有时显示初步检查结果。
- `./Setup-Bubu-AI-Avatar.bat -SaveDetected -Language en -ComfyUrl http://127.0.0.1:8188`：复用检测到的依赖，保存配置、英语默认界面和英文交接报告，不安装组件。可将 `en` 改为 `zh`。
- `./Setup-Bubu-AI-Avatar.bat -InstallMotion`：明确选择仅从官方 npm 仓库安装锁定的动效组件；需要联网，失败后可重试。不运行生成、不连接 ComfyUI，也不写项目配置。
- `./Start-Bubu-AI-Avatar.bat --check`：验证日常启动所用的 Node.js。

可用 `-NodePath`（放在首个参数）、`-FFmpegPath`、`-FFprobePath` 指定已经安装但不在系统 PATH 的程序。非标准的 Unicode Node.js 路径可用启动窗口的 `AVATAR_NODE_EXE` 指定；不自动改系统 PATH。VoxCPM2 / BiRefNet 可按交接说明提供实际 Windows 路径。发现文件和 Python 模块不等于 GPU 生成已经跑通；报告会明确标识未验收。报告包含本机路径，公开提交问题前先按 [隐私说明](PRIVACY.md) 脱敏。
