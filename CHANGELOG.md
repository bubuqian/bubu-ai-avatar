# Bubu AI Avatar · 更新日志 / Changelog

## v1.0.0 · 首个正式版 / First stable release · 2026-12-18

从讲稿、演示文稿、一个选题或手动编排开始，在 Windows 本机制作数字人视频。网页和外部 Agent 共用项目、试听和验收流程。内置 22 套视觉主题、6 个背景。应用和独立 Skill 分开下载，模型权重另行配置。

Create local presenter videos on Windows from a script, slides, a topic or a manual timeline. The editor and external agents share projects, audio previews and reviews. Includes 22 visual themes and six backdrops. The Windows app and standalone Skill are separate downloads; model weights require separate setup.

### 从 RC21 升级 / Changes since RC21

- 新数字人任务先确认出镜照片或已有数字人，再问内容需求。不使用占位图代替用户验收。
- 同机升级在原安装路径按程序清单替换文件，提供只读预览和程序回退；项目、配置、模型及外部 Skill 不搬迁。
- Windows 发行版定期检查 GitHub 正式版，桌面和 Agent 启动共用设置。默认更新前询问，可选静默更新或关闭检查；制作中不替换程序。
- For new videos the agent first asks for a photo or a saved presenter. A placeholder is not approval.
- Same-PC updates preview changes and replace only managed program files in place. Rollback restores software, not projects. Settings, models and external Skills stay in place.
- Windows packages check GitHub for stable releases. Desktop and agent launches share one policy: ask by default, opt into silent updates or disable checks. Running sessions stay on their current version.

## v1.0.0-rc.21 · 2026-12-18

- 内置 PPTX 解析器可显示原生表格并保留单元格关系。复杂对象与截断按页提示，演讲者备注需主动加入。改进中文百分比、分隔符与图解单位校验。
- AI 导演可规划整片节奏，显示预估出镜比例和待制作的动画构想，超时可在原重试限额内调整，不改写指定保留的原稿。动效创作和复核会参考前两段的文字与图解。
- 网页使用 Codex 时，如配置、PATH 和 npm 均未找到 CLI，可识别已安装的 Windows 客户端内置 CLI。
- The built-in PPTX reader renders native tables, reports incomplete objects per page and keeps speaker notes opt-in. Improved number and unit checks for charts and Chinese percentages.
- AI Director now plans pacing, reports estimated presenter time and outstanding artwork, and can revise timing within the existing retry budget. Verbatim scripts stay unchanged. Animation creation and review use up to two earlier shots of editorial context.
- Web AI can find the CLI bundled with an installed Windows Codex desktop app when configured paths, PATH and npm miss it.

## v1.0.0-rc.20 · 2026-12-18

- 空闲编辑页转入后台后暂停查询；待处理的配音和图片继续低频接收。制作现场保留连接，切回时只刷新一次。
- Agent 先试配单段、再配全片时只生成缺少的段落。已有候选保留，未试听的音轨不会自动采用。中断任务会提示恢复。
- 续跑发现对齐音轨丢失、被截断或记录损坏时，从原音轨重建。历史列表翻页后仍显示已采用的演示改版。异常历史数据不再阻断估时。
- Hidden editors pause idle checks but still collect pending audio and images. Live studio keeps its connection and refreshes once on return.
- An agent can audition one scene and then request the rest without regenerating that scene. Candidates remain unapproved until reviewed. Interrupted batches offer recovery guidance.
- Resuming repairs missing or truncated aligned audio and damaged timing records from the original audio. Adopted presentation edits persist across history pages. Malformed history no longer blocks estimates.

## v1.0.0-rc.19 · 2026-12-18

- 知识讲解的导演指南按叙事需要选择人物表演、叠层和图解。纯人物镜头仍可使用，手动编排不变。
- 制作现场可以对比已选音轨和新候选、切换单段与整片预览。查看不会改动采用记录。
- 进度结合采样步数和分段耗时，区分新生成人物、动画、素材复用和后期。估时依据不足或已超时时不显示倒计时。
- 批量配音在同一批次内复用 VoxCPM2，逐段保存，批次结束即退出。单独试听和已采用音轨不变。
- Explainer direction now links the choice of performance, overlay or full-frame graphic to the story. Presenter-only shots remain valid; manual editing is unchanged.
- Live studio lets you compare selected audio with new candidates and switch between segment previews and full cuts without changing selections.
- Progress uses sampling steps and measured shot times, distinguishing new presenters, animation, reused footage and edits. Unreliable or overdue countdowns are hidden.
- Batch narration reuses VoxCPM2 within one batch, saves each take and releases the worker afterward. Single auditions and adopted tracks are unchanged.

## v1.0.0-rc.18 · 2026-12-18

- 「制作现场」与工作室共用页头和页脚。选模板、看定妆、试听配音、跟踪进度和查看成片仍在同一页完成。
- Skill、CLI 和 MCP 使用指引优先推荐助手内置的可见浏览器。仅在无法使用它访问本机页面时才考虑系统默认浏览器。支持仅发本机链接和免打扰，不重复打开页面。
- Live studio now shares the main studio’s header and footer. Review templates, portraits, narration, progress and the finished video in one tab.
- Skill, CLI and MCP guidance now prefers a visible in-app browser that can reach the local studio. The system browser is a fallback. Reuse the same page and respect link-only and do-not-disturb requests.

## v1.0.0-rc.17 · 2026-12-18

- 桌面助手创建项目时可打开一次「制作现场」，也可以只发本机链接。在同一页预览模板、把偏好发给助手、看定妆、听配音、跟踪进度和播放成片。关闭页面不影响已提交的任务。
- 修复部分 JPEG 照片无法识别的问题。助手显式传入时长或逐段画面要求时，预检会核对音轨对齐后的时长及指定画面类型。提交时带上相同要求，未通过就不会开始生成。
- Desktop agents can open **Live studio** once when creating a project, or just share the local link. Preview templates, send a preference to your agent, review the portrait and narration, follow progress and play the result. Closing the tab does not stop submitted jobs.
- Fixed detection of some JPEG photos. Agents can explicitly request checks for frame-aligned narration length and required visual types by scene. Pass the same requirements at submission to block rendering if checks fail.

## v1.0.0-rc.16 · 2026-12-18

- 新拍宽屏与竖屏先按镜位合成定妆，再用接近原 1024×768 像素预算的画面生成。全屏人物不再默认虚化补边。6 个内置场景分别适配 3 种取景，旧项目保留原配方。
- 安装后可在当前对话开始；Agent 可展示 22 套主题图册。合并创作确认，保留素材授权、定妆验收和真实试听。预检提前发现动画区间过长。
- New full-frame widescreen and vertical shots use matching portrait compositions and similar pixel budgets. Six backgrounds adapt to three formats. Existing 4:3 projects keep their original recipes.
- Continue in the current conversation, browse all 22 visual themes or delegate the design. Group creative reviews without bypassing consent, portrait or audio approval. Preflight checks the source animation length.

## v1.0.0-rc.15 · 2026-12-18

- 胸像、头像可以保留近景。确需补全时可交给有原图编辑能力的 Agent，或单独确认本机 H3 Image 补全。抠图不触发补画和安装。
- Keep bust portraits or headshots as close-ups. If a wider source is essential, hand off to a reference-capable Agent or explicitly opt into local H3 Image extension. Cutouts never trigger installation or redrawing.

- **先看成片构图。** 原照合成默认半身，支持调整位置和缩放，对照原始定妆与目标取景，近景照片有明确提示。既有项目保留原选择。
- **风格和图解分开选。** 知识讲解、演示讲解的智能自由编排可按镜头选 14 种表达（含要点卡），沿用 22 套风格。可编辑、预演或让外部 Agent 自制动画，演示图解核对来源。
- **Frame before approving.** Start with a waist-up composition, adjust position and scale, compare reference and target framing, and catch tight crops. Existing selections are preserved.
- **Style and structure are independent.** Combine 22 styles with 14 visual formats including simple cards in Explainers and Studio presentations. Edit or rehearse diagrams, check slide sources and mix in original Agent animation.

## v1.0.0-rc.14 · 2026-12-18

- 安装与接入不再检查 Codex CLI，不查商店注册表。新用户可直接使用自己的助手或网页本地规则。/ Setup and agent connection no longer look for Codex CLI or query the Store registry. Start with your agent or local rules.
- 完成接入后，提供手动入口和一句启动词。助手按需询问主题、时长和素材。/ Get a manual entry point and a one-line request after connection. The assistant asks about topic, duration and media as needed.
- CLI 和 MCP 可直接使用 16:9、4:3、9:16，兼容旧参数。可只读核对指定素材，在本机从自拍视频截取音色。/ CLI and MCP accept aspect ratios and legacy options. Inspect authorized media and extract a local voice reference from a selfie video.

## v1.0.0-rc.13 · 2026-12-17

- 新口播默认 16:9，可改原幅或竖屏；保留旧项目画幅。宽屏支持完整人物或预览后裁切。/ New presenter videos default to 16:9 with full height or a previewable crop. Keep 4:3, 9:16 and existing projects.
- Agent 可接续定妆草稿，核对实际配方，改稿保留有效动作。按录音时长验收，减少自动字幕闪切。/ Agents can continue the portrait draft, inspect the recipe and keep valid gestures across edits. Use measured audio and group short captions.
- 改进麦克风定位、PDF 依赖检查和双语交互。/ Improved mic placement, optional PDF setup and bilingual guidance.

## v1.0.0-rc.12 · 2026-12-17

- 通用 Skill 可单独从 GitHub 安装或导入。使用当前助手自己的安装方式，不需要为每种客户端单独适配。先找本机程序，确认后记住路径；切换需确认并备份。原来的专用安装、直接 CLI 和 MCP 仍可用。
- Import the standalone Skill with your agent’s own installer. Locate the app first, remember its folder with consent, and back up the record before an approved switch. Existing client-specific installers, direct CLI and MCP remain available.

## v1.0.0-rc.11 · 2026-12-17

- 新增 WorkBuddy 的 Skill + CLI 接入。先核对程序文件和运行目录，再决定是否保存配置、启动或写入 Skill。手动向导遇到其他目录的服务也会停下。已安装的版本不会自动替换。
- 中英文安装说明区分「网页可读」「文件已解压」「服务已连接」「助手实际调用」「已验证出片」，并说明原照合成和导入旧定妆照的区别。
- WorkBuddy now has an explicit Skill + CLI route. Check files and service identity before proposing changes. The interactive wizard also stops if another installation is running. Existing installations are not silently replaced.
- Both guides separate reading a page, extracting files, connecting, verifying actual agent use and rendering. They also distinguish a new composite from importing a finished portrait.

## v1.0.0-rc.10 · 2026-12-17

- 推荐用当前 Agent 的 Skill 和本应用的 CLI。安装时识别当前 Codex 或 Claude Code 会话，经确认后只为它安装；无法判断时可直接用随包 Skill，不改客户端。MCP 保留为高级选项，不再阻塞普通接入。
- Use the current agent’s Skill and the app CLI by default. Setup detects an active Codex or Claude Code session and installs only for that client with permission. If uncertain, use the bundled Skill without changing any client. MCP is optional and no longer blocks regular setup.

## v1.0.0-rc.9 · 2026-12-17

- 原照或透明 PNG 搭配实景背景时，自动清理发丝与衣物边缘的杂色，并加入少量环境反光。无需新模型。已采用的定妆照、绿幕和素底不变。
- 首次安装、Agent 接入和常规检查只列相关组件。要在本机生成背景或重绘人物时，在「从原照制作」中选择相应操作，再点「配置 H3 Image」。
- Portraits composited over a scene now get automatic fringe cleanup, gentle feathering and subtle reflected light. No extra model. Existing references, plain backgrounds and green screens stay unchanged.
- Initial setup, agent connection and routine checks show only relevant components. For local image generation, select a background generation or redraw option under Create from a source photo, then choose Set up H3 Image.

## v1.0.0-rc.8 · 2026-12-17

- 首次配置、Agent 接入和口播检查默认跳过 H3 Image。仅在文生背景或人物重绘时按需核对；原照合成、已有背景和首尾帧不受影响。
- 从「工作室状态」或「从原照制作」打开「配置 H3 Image」：查看三项模型及节点状态、复制给本机 Agent 的指令或按清单手动配置。检查不下载、不上传素材、不自动生成。
- First setup, agent connection and presenter checks skip H3 Image by default. Generating a backdrop or redrawing a presenter checks the relevant optional workflow before media transfer.
- Open Set up H3 Image in Studio status or the portrait editor. Review the model checklist, copy local agent instructions or configure manually. Checks do not install models or start a render.

## v1.0.0-rc.7 · 2026-12-17

- 重做三种桌前机位：左下电脑、斜向阅读桌、独立悬臂麦克风。抠图合成时按人物估算构图与麦克风位置，保留原图，不重绘脸。未检测到人脸时按轮廓估算，采用前请检查遮挡。
- Three new seated compositions: a laptop, an angled reading desk and a separate boom mic. Cutout mode fits the camera and mic to the portrait without redrawing it. When face detection is unavailable, framing is estimated from the silhouette. Review before adoption.

## v1.0.0-rc.6 · 2026-12-17

- 从原照制作定妆照时，可在 6 张内置空景（含 3 张桌前景）和自备背景中选择。本地抠图合成不需要 H3 Image；只在明确选择生图或重绘时检查对应工作流。
- Skill、CLI 和 MCP 优先推荐保留原照。`backdrops` 可离线选景，`portrait` 可用 `backdropId` 制作待验收草稿。换背景不必重画人脸。
- Choose from six offline backdrops, including three desk scenes, or supply your own. Local cutout composition does not require H3 Image. Image generation and portrait redraw check their own optional workflows.
- The skill, CLI and MCP recommend retaining the original person. Browse `backdrops` offline, then pass `backdropId` to `portrait` for a draft requiring review.

## v1.0.0-rc.5 · 2026-12-17

- 22 套整片主题适配演示讲解六种模式与知识讲解。可预览 PPT 包装，也可仅更换图解。旧项目与旧栏目保持原有范围。
- [视觉主题](VISUAL-TEMPLATES.md) 可随栏目保存；CLI / MCP 支持 themeScope。先检查原片复用条件，包装本身不要求生成新人物。
- [22 video themes](VISUAL-TEMPLATES.md#english) for all six presentation modes and explainers. Preview a framed slide or style graphics alone. Existing projects and series retain their scope.
- Save the choice with a series or pass themeScope via CLI / MCP. Check take eligibility first; applying the theme itself does not require a new presenter.

## v1.0.0-rc.4 · 2026-12-17

- [22 套内置图解风格](VISUAL-TEMPLATES.md)：中英文选用、动态范例、全屏图解和安全区旁注。保留原稿页、已采用的自定义动效和旧项目设置。
- Skill、CLI 和 MCP 可离线查询设计规则与 33 份示例源码；用 graphicStyle 新建项目，或按片段说明再创作。
- [22 built-in graphic styles](VISUAL-TEMPLATES.md#english) with bilingual selection, live samples, adaptive boards and safe-area callouts. Original slides, adopted art and existing projects are preserved.
- Skill, CLI and MCP can browse design notes and 33 source examples offline. Pass graphicStyle at creation or adapt the visual language to a scene brief.

## v1.0.0-rc.3 · 2026-12-16

- 双语引导示例、栏目模板及 Agent 复用、草稿版本与分支、只读存储分析。预检分开显示音轨状态、复用建议和此次实际所需工作流。
- 启动器复用本机实例。点顶部状态检查版本、诊断或显式关闭；通过新版启动器运行且空闲时可重启工作室。旧版需先手动重启。详见 [START.md](START.md)。
- Bilingual guided sample, reusable shows for editors and agents, draft history and branching, storage analysis, audio and workflow checks for this render.
- Reuse a running instance. Open the top status control to compare versions, diagnose or stop Studio. Restart only when idle under the new launcher. Restart older versions manually first. See [the guide](START.md#english).

## v1.0.0-rc.2 · 2026-12-16

- 修复 Windows 上 Edge 启动器交接后可能遗留无窗口进程的问题。打开编辑器仅检查动效组件和浏览器路径；首次渲染及安装验证仍会实际检查浏览器。
- Edge 使用独立临时目录，由短时辅助进程看护；正常完成、驱动连接失败或调用方退出后关闭本次实例。使用 Chrome 时保留原有 HyperFrames 流程；仅用 Edge 时用托管浏览器逐帧录制相同的 GSAP 动效。
- 升级后需重启工作室。用 `node agent.mjs capabilities --language zh` 确认 clientVersion、serverVersion 均为 `1.0.0-rc.2`。不会清理用户浏览器或任意旧进程。

### English

- Fixed a Windows Edge launcher handoff that could leave headless processes behind. Opening the editor now checks component and browser paths without launching a browser. Setup verification and rendering still probe the browser.
- Each managed Edge session has a private temporary profile and an owner that handles completion, connection failure and caller exit. Chrome retains the HyperFrames workflow; Edge captures the same GSAP timeline in the managed browser.
- Restart the studio after upgrading. Run `node agent.mjs capabilities --language en` and check that both clientVersion and serverVersion report `1.0.0-rc.2`. The app does not sweep existing browsers or unrelated processes.

## v1.0.0-rc.1 · 2026-12-16

首个带统一版本号的发布候选。应用版本独立于生产配置、模型和项目格式。

- **三种创作方式。** 保留手动时间轴、本地分段和网页 AI 辅助。外部 Agent 可通过 CLI 或 MCP 为知识讲解和演示讲解的「智能自由编排」设计分镜与原创动画，无需再配置第二个语言模型。
- **跟着实际旁白预演。** 用已确认的音轨时间、人物安全区和原文出处设计画面。先预演、检查，再采用；未采用的动画不会自行进入成片。保留内置图解和直接展示原页的选项。
- **修改与复用。** 能逐段编辑、试听和重做；只改画面时先检查原口播与音轨能否复用。个人素材、密钥和成片不随包分发。
- **升级检查。** 保存项目，确认没有运行或等待中的任务。备份程序、配置和完整数据目录，更新后重启工作室并刷新网页，不用重启 ComfyUI。点作者签名看版本，或运行 `node agent.mjs capabilities --language zh`：本次发布的 clientVersion、serverVersion 应均为 `1.0.0-rc.1`。ready 只代表协议就绪，不代表模型可用。

### English

First numbered release candidate. The app version is separate from production profiles, model versions and saved project formats.

- **Three ways to work.** Keep manual editing, local script splitting and AI assistance in the editor. An external agent can storyboard and animate explainers and redesigned presentation scenes via CLI or MCP without a second language model connection.
- **Rehearse to real audio.** Use approved narration cues, presenter-safe areas and source quotations. Preview, review and adopt custom graphics explicitly, or keep built-in graphics and original slides.
- **Revise by segment.** Audition, edit and redo individual takes. Check whether existing footage and audio match before recomposing. Personal media, credentials and rendered videos are not distributed.
- **Upgrade check.** Save projects, let pending work finish and back up the app, settings and full data directory. Restart the studio after updating, then refresh the browser. No ComfyUI restart is necessary. Click the author signature or run `node agent.mjs capabilities --language en`. Both clientVersion and serverVersion should report `1.0.0-rc.1`. Protocol readiness alone does not verify model availability.

[中文](README.md) · [English](README.en.md) · [CLI / MCP](SCENE-TIMELINE.md)
