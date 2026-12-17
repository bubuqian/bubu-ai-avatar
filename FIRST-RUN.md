# 布布 AI 数字人 · Windows 首次运行

[English first-run guide](FIRST-RUN.en.md) · [English ComfyUI handoff](COMFYUI-HANDOFF.en.md)

## 推荐：让你的 Agent 安装

[查看助手安装步骤](INSTALL.md) · 请使用能在这台 Windows 电脑上读取文件、执行命令的可信助手。只能聊天的助手可以解释步骤，不能代为安装。

**还没下载？** 把下面两段一起发给助手。已解压只发第二段。

> 请从 https://github.com/bubuqian/bubu-ai-avatar 获取应用。优先选择我确认的官方 Release 分享版 ZIP；没有合适的发行包时，先问我是否使用官方仓库默认分支。在我确认的全新可写目录中解压，找到同时包含 INSTALL.md 和 studio.cmd 的文件夹。若无法访问、来源不符或需要覆盖文件，请停止，不找镜像。

> 请在这台电脑上读 Bubu AI Avatar 应用目录中的 INSTALL.md，先只读检查。告诉我哪些能复用、哪些缺失。按我的用途一次说明一个组件、下载量和安装位置，等我同意再装并复检。默认跳过 H3 Image。保存配置、启动服务、接入客户端、读取私人素材或生成视频前分别问我。

配置完成后，请助手报告可用功能和待实测项。可继续用助手制作，也可以双击 **Start-Bubu-AI-Avatar.bat** 打开网页。已经配好就不用再跑手动安装。

## 按用途选择组件

**视频在本机生成，不需要付费云端视频模型 API，也不消耗云视频生成 Token。** 如果你另选付费 AI 服务写稿或编排，费用按该服务计算。

**运行条件：** Windows 电脑，配一张能在本机运行 H3 的显卡。仅查看项目和编辑讲稿无需加载视频模型。[选卡参考、磁盘预算和试片步骤](SYSTEM-REQUIREMENTS.md)。

**选择起步方式。以后可以在同一项目中切换。**

- **自己的 Agent 当导演**：让能执行本机命令或使用 MCP 的助手直接编排。在「知识讲解」和「演示讲解 → 智能自由编排」中，它还能为图解片段创作 HTML 动画。本机按已采用的配音预演，确认后再合成。无需再给应用配置一套大模型。
- **自己编辑**：有讲稿就从「稿件口播」或「知识讲解」开始，用本地规则拆段，再在时间轴调整台词、动作、内置图解或自备素材。不需要配置大语言模型。
- **网页 AI 辅助**：希望从主题创作分镜，或按选中页编排汇报 PPT？在通用设置接入 Codex CLI 或兼容 API，检查草稿后再应用。仅使用本地规则不会调用这些服务。

## 手动安装

如果习惯命令行，在解压目录中运行 `.\studio.cmd setup`，进入同一个向导。

此 Windows 程序包不含原机项目、照片、音轨、成片、模型、登录信息或旧机路径配置，也不含 HyperFrames 安装包。无需连接原电脑；首次补装依赖时需联网。

1. 把整个文件夹解压到长期保留的可写目录（例如 `D:\Apps\AvatarStudio`）。如果要接入已有的 ComfyUI，请先启动它。只想试用编辑器时，向导询问 ComfyUI 地址可留空跳过。
2. 双击 **Setup-Bubu-AI-Avatar.bat**，首先选择 **1 中文 / 2 English**，再检查 Node.js（最低 22.19）。不依赖网页或 PowerShell 脚本。之后对缺项分别询问是否补装（默认否）。最后选择保存本机配置。WinGet、npm 等第三方工具的原始输出可能使用自己的语言。
3. 选用[自己的 Agent](#agent)，或双击 **Start-Bubu-AI-Avatar.bat** 使用网页（默认 `http://127.0.0.1:8193/`）。首次打开使用已保存的安装语言，之后以浏览器上次的选择为准；右上角可切换。生成整片前，先用已获授权的素材试做 5–10 秒。
4. 如果缺少视频模型或节点，请查看[接入现有 ComfyUI](COMFYUI-HANDOFF.md)。向导完成检查后，会在 `local-data/setup/` 输出 `Setup-Report.json` 和 `COMFYUI-TO-CODEX.md`。你可以自行查看，也可以让有权限的本机 Agent 按需核对；文件名中的 Codex 不代表必须安装 Codex。只检查模式不写文件。

首次配置默认尝试发现正在运行的本机 ComfyUI（8188、8000），不会启动、停止或安装它，也不检查它装在哪里。若用了其他端口，输入实际本机 API 地址。Node.js 已符合要求则复用；若没有，可以确认由 WinGet 安装官方 Node.js LTS。FFmpeg、Poppler 也通过 WinGet 按需安装。权限、签名或安装渠道受目标机策略限制时，按本机管理员要求处理，不关安全设置。

动效渲染复用已安装的兼容工具；首次选择补装时，通过官方 npm 仓库联网安装锁定的 HyperFrames 0.10.4、GSAP 3.13.0 和其他依赖，并按锁定清单校验下载。不会覆盖其他已安装的动效工具，也不会安装或注册第三方 Codex Skills。渲染还需要本机 Edge 或 Chrome、FFmpeg；安装成功不等于已完成动效渲染验收。

**配音、抠图与质检在 Windows x64 上可选补装。** 先寻找可用组件；没有才询问。需要时可由 WinGet 给当前用户安装 Python 3.11；依赖只进入应用的独立环境，不修改已有全局 Python、驱动、系统 CUDA 或 ComfyUI。VoxCPM2 需要受支持的 NVIDIA GPU，默认自动补装使用固定的 CUDA 12.8 版 PyTorch。安装后先做实际导入与小型 CUDA 测试，才下载约 5 GB 的权重。BiRefNet HR 使用同一个 2048 模型，有适合的既有 GPU 环境时可复用，否则可用 CPU（较慢），权重约 440 MB。人脸质检只需 OpenCV，不下载模型。新下载的模型和配套文件按固定版本校验；已有文件校验不符时不覆盖。自动补装不代表已做真实试音或抠图验收。

Windows ARM64 暂不自动补装这些 Python 组件，可以填写已有兼容环境。可以跳过配音直接上传成片音轨，或跳过 BiRefNet，只补装透明 PNG 合成需要的基础库。此路径不下载抠图模型。本包不安装、探测或推荐 WSL。ComfyUI 可由用户按自己的方式运行，只要本应用能访问它的本机 HTTP 接口；生成视频另配 FastH3 视频模型、视频编码器和视频、音频 VAE。

**文件放在哪？** 项目、上传素材和成片默认在程序目录下的 `local-data`。向导补装的动效、托管 Python 环境及配音、抠图模型默认在 `%LOCALAPPDATA%\AvatarStudio`（通常在系统盘）。两处都要留空间。ComfyUI 保留原输出目录。不要把本机配置 `avatar-studio.local.json` 或 `avatar-node.path` 复制到其他电脑。

**首次做定妆照也不用先装 H3 Image。** 有已验收的定妆照就复用；普通照片优先用 BiRefNet HR 抠图，自带透明度的 PNG 只需合成组件。搭配自备场景或 [6 张内置背景](SYSTEM-REQUIREMENTS.md#backdrops)，不用启动 ComfyUI。

**以后需要生图？** 首次配置默认跳过 H3 Image，不下载，也不把它算作缺项。到「从原照制作」选择「AI 生成背景图」或「H3 重绘人物与背景」，再点 **[配置 H3 Image](SYSTEM-REQUIREMENTS.md#h3-image)**；也可从顶部「工作室状态」进入。按清单手动配置或复制指令给本机 Agent，先核对已有文件，逐项同意后再补缺。重新检测不会自动开始生成。

**不想装？** 从项目的定妆区打开配置时，如果当前生图功能未就绪，可点「跳过安装，给原照片换背景」。这只会切换制作方式，保留原照片中的人物。选好背景后，点「合成定妆照草稿」。

**需要启动 ComfyUI 吗？** 只看示例、编辑讲稿或用已有素材做纯后期，不用启动它。用 VoxCPM2 合成配音不需要 H3 权重，但工作室会检查共享队列，ComfyUI 必须已启动且空闲。要用 H3 生成数字人或图片，还需另配对应的节点和权重。

**用完怎么退出？** 关网页不等于停服务，关终端也不能保证服务已停止。先保存所有标签页、停止预览、等下载结束，确认工作室和 ComfyUI 的任务都已完成且无排队。点顶栏显示 ComfyUI 的状态按钮 → **工作室状态 → 停止工作室**。这不会关闭 ComfyUI。若要释放它占用的内存和显存，确认没有其他项目在用，再从原启动入口单独退出 ComfyUI。

## Agent

**安装后连接自己的助手（可选）。**

由 [@bubuqian](https://github.com/bubuqian) 制作。安装末尾按回车就会跳过接入；以后可双击 **Connect-Agent.bat**。无需打开网页，也不必先安装第三方 Skill。

1. **Codex / Claude Code：** 选择自己的客户端，核对完整路径，明确回答“是”后才会在当前用户的客户端配置目录下新建 `skills/avatar-studio`。只复制使用说明和描述文件，不改登录信息或其他配置，不覆盖已有 Skill。重开客户端或新建对话。移动程序后，先备份并移走上次安装的该目录，再重新连接。
2. **其他 Agent：** 选择 CLI / MCP，复制 PowerShell 命令，或把显示的 stdio 配置按客户端要求合并到原设置，不要覆盖其他服务。安装器不会自动注册 MCP。只连接信任的助手，确认对话、文件和外部模型的数据处理方式；助手可能访问项目、导入素材和执行计算。
3. **核对连接。** 运行 `node agent.mjs capabilities --language zh`（MCP：`avatar_capabilities`）。升级后对照[更新日志](CHANGELOG.md)，检查 `clientVersion`（命令行）和 `serverVersion`（运行中的服务，未知时为 `null`）。`ready: true` 仅表示本机服务支持原生导演协议，不代表模型就绪。`next: start` 表示服务未启动；获准后用 `node agent.mjs start` 无网页启动。`next: restart` 表示当前服务不兼容；等任务空闲、经用户同意后，只重启本应用，不重启 ComfyUI。再运行同一检查。
4. **先问方案。** 用 `node agent.mjs doctor --language zh` 检查连接与队列。可请助手：“检查 Bubu AI Avatar，按我的资料推荐制作模式，先不要生成。” 对照[创作交接](SCENE-TIMELINE.md)检查草稿、授权、配音和预演，正式生成前先预检。

**先确认资料范围。** 不额外配置大模型不等于离线。外部 Agent 可能将工具结果（如页文、台词、时间点和本机路径）提交给自己的模型，可能计费。只连接可信客户端；未经另行同意，不让它读取私人文件、查看含人脸的预演图，或委托另一个模型。 见[数据和网络边界](PRIVACY.md)。

只读连接测试：`./Connect-Agent.bat --check` 在本地执行 MCP 握手和工具列表查询；`./Connect-Agent.bat --config` 仅输出配置示例。两者均不改客户端、不提交生成。握手成功不表示客户端已注册或所有模型都已就绪，配置包含本机绝对路径，请勿公开粘贴。已另行取得的作者教程可放在 `local-data/author/intro.mp4`（英文字幕同目录 `intro.en.vtt`），点击网页左上角签名观看。两者都不随程序包分发。

## 先检查，再跑一段

配置结束后查看终端或 `local-data/setup/Setup-Readiness.txt`。只处理本次会用到的功能。例如，稿件口播不需要 PDF 工具；已有定妆照也不需要抠图模型。

| 状态 | 如何判断 |
| --- | --- |
| 可用 `available` | 列出的工具已通过检查，不等于整片生成成功。 |
| 需处理 `blocked` | 这项功能缺少依赖或检查失败。先查看该行原因，不影响独立功能。 |
| 待实测 `untested` | 还没验证真实任务。先确认接口可用，再用获准素材试做。 |
| 按需配置 `optional` | 主动检查的 H3 Image 功能尚未就绪。无需生图可以跳过，不影响口播。 |

详细结果见同目录 `Setup-Report.json` 的 `readiness.rows`。首次配置不会读取 AI 凭据或提交视频生成。

- 本机验证过的参考组合：ComfyUI 0.46.0、T8 节点 1.65.0、FastH3 OmniRef INT8 8 步和可选的 H3 Image BF16。它们不是强制的唯一版本，不需要因为版本号不同重装后端。按 [后端交接](COMFYUI-HANDOFF.md) 和 `model-manifest.json` 核对文件。
- 首次配置仅检查基础口播、首尾帧和动作参考工作流。首尾帧需要 T8 的 `first_frame` 和 `last_frame`，默认复用同一张定妆照，**不调用生图模型**。`api-verified` 只说明节点和选项匹配，不代表显存足够或成片已验收。
- 安装器检查托管模型的完整性并尝试导入 Python 依赖；外部指定的目录由你自行信任。用 VoxCPM2 试音前，确保共享 ComfyUI 已启动且队列空闲。动效检测会用临时浏览器会话试启动，失败时尝试其他已安装的浏览器。
- 导出的 JSON 只是配方，不含媒体。备份前关闭应用，复制完整数据目录（默认 `local-data`）。同机导入配方保留原项目与课件归属。恢复任务会先检查旧记录，只有明确失败的生成才提供重新计算入口。

## 给会用终端的人

在此目录用普通 PowerShell 运行以下入口。它们都不提交 GPU 生成任务：

- `./Setup-Bubu-AI-Avatar.bat -CheckOnly -Language zh`：只扫描，不写配置、报告或项目。有 Node.js 时输出完整 JSON；没有时显示初步检查结果。
- `node setup-windows.mjs -CheckOnly -IncludeH3Image`：仅在需要生图时使用。额外检查人物重绘、带背景重绘和空背景生成，不安装、不生成。
- `./Setup-Bubu-AI-Avatar.bat -SaveDetected -Language en -ComfyUrl http://127.0.0.1:8188`：复用检测到的依赖，保存配置、英语默认界面和英文交接报告，不安装组件。可将 `en` 改为 `zh`。
- `./Setup-Bubu-AI-Avatar.bat -InstallMotion`：明确选择仅从官方 npm 仓库安装锁定的动效组件；需要联网，失败后可重试。不运行生成、不连接 ComfyUI，也不写项目配置。
- `./Start-Bubu-AI-Avatar.bat --check`：验证日常启动所用的 Node.js。

可用 `-NodePath`（放在首个参数）、`-FFmpegPath`、`-FFprobePath` 指定已经安装但不在系统 PATH 的程序。非标准的 Unicode Node.js 路径可用启动窗口的 `AVATAR_NODE_EXE` 指定；不自动改系统 PATH。VoxCPM2 / BiRefNet 可按交接说明提供实际 Windows 路径。发现文件和 Python 模块不等于 GPU 生成已经跑通；报告会明确标识未验收。报告包含本机路径，公开提交问题前先按 [隐私说明](PRIVACY.md) 脱敏。
