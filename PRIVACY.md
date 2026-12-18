# 布布 AI 数字人 · 数据和网络边界 / Bubu AI Avatar · Data and network use

**生成视频和 AI 写稿是两种不同的请求。** 如果你的 Windows 电脑配有[能在本机运行 H3 的显卡](SYSTEM-REQUIREMENTS.md)，应用会把视频任务交给本机 ComfyUI，无需付费云视频 API，也不消耗云视频生成 Token。选择在线 AI 或外部 Agent 时，请另外核对其数据范围和费用。

**Video generation and AI writing are separate requests.** On a [Windows PC with an H3-capable GPU](SYSTEM-REQUIREMENTS.md#english), video jobs go to your local ComfyUI installation. They require no paid cloud video API and use no cloud video generation tokens. Check your AI service or external agent separately for its data practices and fees.

## 三种制作方式 / Three ways to create

### 手动编辑与本地规则 / Manual editing and local rules

手动编辑、按本地规则拆分讲稿、在时间轴调整图解，无需向大语言模型提交材料。如果你不希望编排服务收到资料，不要启用 AI 功能，也不要将项目交给外部 Agent。首次安装和在线素材导入的联网情况见下文。

Editing, local script splitting and timeline adjustments do not require a language model. To avoid submitting material to a planning service, skip AI actions and do not share the project with an agent. See below for setup and online imports.

### 网页内的 AI / AI in the web editor

- 查询模型、测试连接和编排会向所选 Codex CLI 或 API 服务发请求。如填写密钥，它将随请求发送至你指定的服务器。仅使用可信地址；局域网 HTTP 不加密。API Key 不写入项目或磁盘配置，Codex 登录信息由本机 CLI 管理，不随包分发。
- 编排时服务会收到相应的台词、选中页正文、风格和动作要求。AI 导演还可能提交主题、笔记、分镜、时间点、修改意见和相关动画代码。请勿在其中放入凭据或敏感信息。应用的编排请求不附原始音视频或课件文件。
- AI 导演默认不向模型发送图片。仅当你明确启用看图复核时，所选服务才会收到预演截图，可能包含人脸、背景和字幕。Codex CLI 通过临时文件附加截图，请求结束后清理；使用本机 CLI 不代表离线推理。服务端数据保留取决于所选服务和账户。若不想发送预演图，请关闭看图复核并自己在本机检查。

- Model discovery, connection tests and planning contact the selected Codex CLI or API service. A supplied key goes to your chosen endpoint. Use a trusted server; LAN HTTP is unencrypted. API keys are not saved in project or disk configuration. Codex manages its own credentials locally; they are not distributed.
- Planning requests include relevant narration, selected slide text, style and gesture instructions. AI Director may also send your topic, notes, storyboard, timing, revision requests and relevant animation code. Do not include secrets. The app does not attach original recordings or slide files to planning requests.
- AI Director sends no images by default. Only if you explicitly enable visual review does the selected service receive preview frames, which may show faces, backgrounds and captions. Codex CLI attaches temporary files that the app cleans up after the request. A local CLI does not mean offline inference. Retention depends on the service and account. Keep visual review off to inspect frames locally yourself.

### 自己的 Agent / Your own agent

默认由助手按自己的方式安装通用 Skill。使用 GitHub 安装可能联网，安装位置和授权由客户端管理。`scripts/locate.mjs` 只读查找本机应用；路径可能包含用户名，分享结果前请先检查。经确认后，`portable` 接入或 `Connect-Agent.bat` 的选项 7 会把应用位置记在 `%LOCALAPPDATA%\Bubu-AI-Avatar\app.json`。经确认换目录后会在同一文件夹保留 `.bak` 备份。同一 Windows 用户的其他助手也能读取这些位置。文件不含素材、令牌或项目，接入不会替客户端再装 Skill。若不想记住目录可用 `cli`。

The agent normally installs the portable Skill itself. GitHub installation may use the network. The client manages its installation location and permissions. `scripts/locate.mjs` performs a read-only local lookup; review paths before sharing, as they may include a username. With permission, `portable` or option 7 in `Connect-Agent.bat` records the app location in `%LOCALAPPDATA%\Bubu-AI-Avatar\app.json`, readable by other agents running as the same Windows user. Switching folders leaves a `.bak` copy in the same directory. The record contains no media, credentials or projects. No second Skill is installed. Choose `cli` to avoid saving the location.

**备用客户端安装。** `auto` 仅从当前进程的会话标记判断 Codex 或 Claude Code，不记录会话编号、不读取登录凭据；不确定就用 CLI。代装到 WorkBuddy 时显式指定 `workbuddy`。经你确认才将 Skill 和本机命令路径写入对应用户目录。不会自动注册 MCP。首次使用时再核实是否加载。

**Client-specific fallback.** `auto` uses current process session markers for Codex or Claude Code without recording session IDs or reading credentials. If unsure it uses CLI only. For a client-specific WorkBuddy install, specify `workbuddy`. Only with your permission does setup write a Skill and local command path into a client profile. MCP registration is not automatic. Verify loading on first use.

- 原生导演通过本地 CLI 或 MCP 使用应用，不必配置第二个语言模型。助手可在「知识讲解」和「演示讲解 → 智能自由编排」中交付原创图解动画。只有另行委托的 `direct`、`rehearse` 会通过这组导演工具调用 Codex，接入时不需要调用它们。
- **工具返回内容也是数据。** 助手可能获得台词、选中页原文、时间点、动画代码、项目编号和本机路径等信息。助手客户端可能把对话、工具结果和你让它查看的文件提交给自己的模型服务，具体范围、留存和费用取决于客户端与服务。网页的看图开关不约束外部助手。
- 仅连接可信客户端。事先说明可用文件和是否允许查看预演、调用外部服务及消耗算力。`review_art` 的 `frames: true` 在本机生成四帧预览图并返回路径，只在获准后使用；生成本地图和把图交给外部模型查看是两件事。不要把令牌、私人资料或本机诊断报告粘贴给不受信任的助手。

- Native direction uses the local CLI or MCP without a second language model. Your agent can submit original animated graphics for explainers and free-form presentations. Only the optional delegated director tools `direct` and `rehearse` invoke Codex. Neither is needed for setup.
- **Tool results are data too.** Your agent may receive narration, selected slide text, timing, animation code, project IDs and local paths. Its client may send chats, tool results and files you ask it to inspect to its own model provider. Data handling, retention and charges depend on that client and provider. The web editor’s visual review setting does not control an external agent.
- Connect only trusted clients. Agree on files, previews, external services and compute before starting. With permission, `review_art` with `frames: true` generates a four-frame contact sheet locally and returns its path. Creating that file is separate from showing it to an external model. Do not give untrusted assistants tokens, private assets or local diagnostic reports.

## 本机数据与其他网络操作 / Local storage and other network activity

- 支持应用更新的 Windows 包默认每天访问 GitHub 查询正式版；仅在你同意本次更新或已开启静默更新时下载程序包。GitHub 可见请求 IP 等常规网络信息，更新器不上传项目、素材或密钥。在「通用设置 → 应用更新」选「不自动检查」可关闭定期联网；点「立即检查」仍会联网。
- Windows packages with the updater contact GitHub daily by default to check stable releases. Downloads require your approval or opt-in to silent updates. GitHub receives normal request metadata such as your IP address, not projects, media or credentials. **Settings → App updates → Manual checks only** disables scheduled requests. **Check now** still goes online.

- 照片、音视频、课件、项目、中间物和成片默认保存在程序目录的 `local-data/`；可另配数据路径。应用通过回环地址连接 ComfyUI，不跟随其接口重定向，也不搜寻或移动其他项目的文件。ComfyUI 仍可能在其输入、输出目录留存副本。
- 上传的自包含 HTML 动画和录制预览存储在本机数据目录。应用在隔离页面录制，禁止加载外部资源，预览显示录制后的 MP4。主动从公开 URL 导入 HTML 演示文稿则会向该网站请求页面。确认补装依赖时，包管理器会访问分发源。浏览器、系统、ComfyUI 节点及第三方运行时各有自己的联网设置。
- 本机配置、检查报告、工作流快照、日志和项目 JSON 可能含路径、用户名、页文、台词或素材信息。公开提问时只提交脱敏摘要，不上传整个 `local-data/`、`Setup-Report.json` 或本机配置。应用无多用户身份验证，保持回环监听，不直接发布到局域网或公网。

- Photos, recordings, decks, projects, intermediate files and exports default to `local-data/` unless you configure another location. The app connects to ComfyUI over loopback. It does not follow API redirects, search other projects or move their files. ComfyUI may keep its own input and output copies.
- Self-contained HTML animations and captured previews are stored locally. Capture runs on an isolated page with external resources blocked, and the preview shows a recorded MP4. Importing an HTML presentation from a public URL contacts that site. Approved dependency installs contact package sources. Browsers, the OS, ComfyUI nodes and other runtimes have their own network settings.
- Settings, reports, workflow snapshots, logs and project JSON may contain local paths, usernames, slide text, narration or asset details. Share redacted summaries, not `local-data/`, `Setup-Report.json` or local configuration. The app has no multi-user authentication. Keep it on loopback; do not expose it to a LAN or the internet.
