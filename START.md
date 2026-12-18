# 试用与维护 · Bubu AI Avatar

[English](#english) · [让 Agent 配置](INSTALL.md) · [手动安装](FIRST-RUN.md) · [硬件](SYSTEM-REQUIREMENTS.md)

## 从一个例子开始

第一次用？推荐先让能访问本机的 Agent 阅读 [INSTALL.md](INSTALL.md)，检查环境后按需配置。不用助手时，参考[手动安装](FIRST-RUN.md)。

**接入后**，对助手说「用 Bubu AI Avatar 帮我做一条数字人视频。」它会依次询问主题、时长和画幅。第一次用自己的形象和声音时，准备清晰正面半身照，以及 4–15 秒本人单独讲话的自拍视频或录音。自己操作可双击 `Start-Bubu-AI-Avatar.bat`，选择「项目库 → 新建项目」。

**想先看效果？** 新建「演示讲解」时，在「视觉主题」下切换「风格样片」和「PPT 包装」，就能比较 [22 套内置模板](VISUAL-TEMPLATES.md)，不必先生成数字人。选「整片主题」统一版式与字幕，或只换图解。做知识讲解或演示的智能自由编排时，还能请自己的 Agent 参考示例源码，为这一段另做动效。

1. 完成基本配置后，双击 Start-Bubu-AI-Avatar.bat。在项目库选「3 步试做」。点击不同片段，观察提问、比较、揭晓的安排；关闭不会写入草稿。
2. 选「创建可编辑的示例」，在时间轴修改台词。示例不附带真人、语音或模型。准备好有授权的素材后再制作。
3. 采用配音或自己的录音，检查素材与估算耗时，核对本次需要的工作流。只改字幕或图解时试用仅重做后期；原片不匹配时先检查，勿重复提交。

### 从示例到第一条口播

**口播画幅。** 新建「稿件口播」或「自由编排 → 纯口播」默认 16:9（1280×720）。在「项目与素材 → 成片方向」切换 4:3 原幅或 9:16 竖屏。宽屏默认完整保留上下构图，两侧虚化延展；若要铺满画面，选择裁切并拖动滑块，验收定妆照后检查头顶和手势空间。调整的是后期构图，原始人物素材仍为 1024×768。历史项目不自动转换。

1. **选有数字人的片段。** 爆米花示例的第 1 段是人物，第 2 段有人物和图解，第 3 段是全屏图解。想检查口型就选前两段之一。想从空白开始可新建「自由编排」。
2. **准备画面。** 直接复用已验收的定妆照，或选「从原照制作 → 保留原照，只换背景」。用坐姿半身照片试 [3 种桌前机位](SYSTEM-REQUIREMENTS.md#backdrops)。先看草稿里的肩膀、桌沿和麦克风，再决定是否采用。
3. **听声音。** 音色参考提供的是声音样本，并不会自动成为台词。先填台词，生成候选并点「采用所选音轨」；已经录好这句话可直接用「备选：上传已有音轨」。
4. **先做 5–10 秒。** 检查台词前后有没有被截断、眼神和手势是否自然、桌面物件是否稳定。口型、身份和表情仍需人工复核。更改字幕或图解后，优先查看[能否复用口播](PRODUCTION-TOOLS.md)。

![内置背景和桌前机位](docs/backdrops-zh.png)

**实景合成。** 原照抠图或透明 PNG 与内置或上传的实景合成时，应用会自动清理杂边，轻微柔化人物轮廓，并在边缘融入少量环境光。无需额外安装软件或模型，不重画脸，也不影响绿幕、素色背景或已采用的定妆照。

**进阶：用文字生成背景或重绘人物。** 在「从原照制作」中选「AI 生成背景图」或「H3 重绘人物与背景」，再点「[配置 H3 Image](SYSTEM-REQUIREMENTS.md#h3-image)」。

**每周做一期？** 保存栏目，每次套用会新建独立项目。可选数字人库造型、语言、字幕、配音偏好及适用的画幅、时长、风格。不会复用上一期台词和授权。Agent 可先读 shows，按栏目 ID 和版本创建新一期，遵循[本机工作流](skills/avatar-studio/SKILL.md)。

**出现问题？** 点顶栏状态核对网页与服务版本、ComfyUI 连接和队列。动效可主动检测，不会仅为显示状态而启动浏览器。提问请先检查「复制脱敏诊断」的内容，勿发完整配置、项目、密钥、肖像或声音。关闭或重启仅针对工作室，先保存并确认没有正在运行或等待的任务。

![新建演示讲解，预览整片视觉主题](docs/create-zh.png)

截图来自离线示例，未连接 ComfyUI 时也能编辑，不代表已通过视频生成实测。

## 备份与升级

**栏目成片**：按需在栏目里选择片头、片尾（各不超过 30 秒）和静态 Logo。选择已完成的整片，点「导出栏目版」并确认授权；FFmpeg 会另存到 local-data/show-exports，不调用 H3，不覆盖原片。Logo 只叠在正片上。外挂字幕需按提示推迟片头时长。

- 点项目标题旁「版本」手动保存、比较、恢复或分支。版本指向原素材，不替代备份。运行中心的存储分析只提供线索，未发现引用不代表可删。
- JSON 是编辑配方；.avstudio 包含单个项目和相关素材，但不包含所有历史。完整备份应在退出后保留整个旧目录及自定义数据目录。素材包未加密。
- 同一台 Windows 电脑：将新版解压到另一个**未启动、未配置**的目录，在新版目录打开终端。先执行下面的第一行，仅预览。检查路径和可用空间后，保存旧项目并退出工作室，再决定是否执行第二行。路径请换成原程序目录。自定义数据路径需手工备份，不使用此工具。

```powershell
node upgrade.mjs --from "D:\Apps\Bubu-Previous"
node upgrade.mjs --from "D:\Apps\Bubu-Previous" --apply
```

工具复制 local-data、同机配置及 Node 路径，逐文件校验，不覆盖目标。旧版仍可单独启动，两个副本之后不会自动同步。更新桌面快捷方式与 Agent 目录。中断时旧版不变，新目录可能含私有中间文件，勿上传。

## 兼容性与计划

| 场景 | 支持与限制 |
|---|---|
| Windows x64、独立 Node.js 22.19+ | 本地网页与 Agent 入口；不提供公网多人服务 |
| 自备音轨、复用口播、纯图解 | 按配方使用 FFmpeg；HTML 动画另需本机浏览器与动效组件 |
| FastH3 视频 | 先配置视频模型、视频编码器和音视频 VAE。首尾帧复用定妆照。接口检查不等于生成通过。 |
| 网页一键重启 | 需新版启动器托管、队列可确认且空闲、无未完成传输；关闭仅针对本应用 |

**下一步验证：** 全新 Windows 实机安装、更多显存档位与多期栏目维护。暂不承诺 ARM 原生包或跨机自动迁移。更新版本不会自动改动模型。

## English

New here? Ask a trusted local agent to follow [INSTALL.md](INSTALL.md#english) and inspect this PC before installing anything. If you prefer to install manually, see [the English guide](README.en.md).

![Presentation project and whole-video theme preview](docs/create-en.png)

These screenshots use an offline sample. Editing does not require ComfyUI and is not a model test.

**Preview a look first.** Start a presentation and switch between the animated sample and the slide layout to compare [22 built-in templates](VISUAL-TEMPLATES.md#english) without generating a presenter. Theme the whole video or change just the graphics. In explainers and freely directed presentations, your agent can also study the examples and design original motion for a scene.

[Agent setup](INSTALL.md#english) · [Requirements](SYSTEM-REQUIREMENTS.md#english) · [First clip](README.en.md)

**Once connected**, say “Use Bubu AI Avatar to help me make a presenter video.” Your agent will ask about the topic, duration and aspect ratio. For your own likeness, prepare a clear front-facing upper-body photo and a 4–15 second selfie video or audio recording of just you speaking. To work manually, double-click `Start-Bubu-AI-Avatar.bat` and choose **Projects → New project**.

**Compatibility:** Windows x64 and standalone Node.js 22.19+ for editing and Agent use. FFmpeg for assembly; local browser and motion tools for animated HTML. Configure ComfyUI and FastH3 for video. First/last frames reuse your portrait. API checks do not guarantee inference. One-click restart requires the new launcher, an idle queue and no active transfers. Local single-user access only. Next checks: clean Windows hardware, different VRAM tiers and long-running series. No ARM release or automated cross-device migration promised.

1. Launch Start-Bubu-AI-Avatar.bat. Open Guided sample in Projects. Explore the question, comparison and reveal. Close to discard without writing a project.
2. Choose Create editable sample and edit the timeline. No real identity, voice or models are supplied. Use only authorized media.
3. Approve your narration or use recordings. Check inputs, estimates and required workflows. For caption or graphic changes try post-only. If a source no longer matches, review before resubmitting.

### Turn the sample into a real take

**Presenter framing.** New scripted and free presenter-only projects default to 16:9 (1280×720). Switch to native 4:3 or vertical 9:16 under Output orientation. The widescreen default retains the entire shot with soft side fill. For full bleed, move the crop window and check headroom and gesture space on the approved portrait. Only composition changes: the source stays 1024×768. Existing projects keep their format.

1. **Pick a presenter segment.** In the popcorn sample, segment 1 is the presenter, segment 2 adds a visual, and segment 3 is a full-screen graphic. Use 1 or 2 to check lip movement.
2. **Choose a portrait.** Reuse an approved portrait or choose **Create from a source photo → Keep the original photo, replace the background**. Try a seated upper-body photo with the [three desk setups](SYSTEM-REQUIREMENTS.md#backdrops-en). Check the shoulders, desk edge and mic before approval.
3. **Choose the actual audio.** A voice reference supplies the voice, not the words. Enter the line and generate a candidate, then click **Use selected audio**. If you recorded this line already, use **Alternative: upload audio**.
4. **Start with 5–10 seconds.** Check the start and end of the audio, expression, identity, lips, gestures and nearby objects. These need human review. For caption or graphics edits, [check whether you can reuse the take](PRODUCTION-TOOLS.md).

![Built-in scenes and desk setups](docs/backdrops-en.png)

**Compositing a scene.** When you combine a photo cutout or transparent PNG with a built-in or uploaded scene, the app automatically removes color fringes, gently softens the outline and blends a little ambient light into the edges. This requires no extra software or models and doesn’t redraw the face. Green screens, solid backgrounds and approved portraits are unaffected.

**Advanced: generate a scene from text or redraw the presenter.** Open **Create from a source photo**, choose **Generate a background** or **Redraw presenter and background with H3**, then click **[Set up H3 Image](SYSTEM-REQUIREMENTS.md#h3-image-en)**.

**Series:** create an independent episode from a show. Use an optional saved look, language, captions, voice preference and applicable runtime, orientation and style. Previous scripts and consent are not carried over. Agents can read shows and use a specific ID and revision. See [local workflow](skills/avatar-studio/SKILL.md).

**Support:** select the top status indicator to compare versions, inspect the queue, test motion or copy a sanitized report. Review it before posting. Never share raw settings, logs, secrets, project files or media. Save and wait for idle before stopping or restarting Studio. ComfyUI runs separately.

**Branded edition:** add optional intro/outro clips (up to 30 seconds each) and a still logo to a show. Select a completed full job and confirm rights under Export series edition. FFmpeg creates a separate MP4 in local-data/show-exports without H3. The logo covers only the main video. Shift external subtitles by the displayed intro offset.

**Data:** draft versions support comparison, restore and branches, but depend on original assets. Storage analysis is not proof that a file can be deleted. JSON is a recipe. An unencrypted .avstudio package includes one project and its linked assets, not every revision. Back up your entire installation and custom data roots while stopped.

**Same-PC upgrade:** extract into a separate fresh directory before opening or configuring it. From there run the first command above with your old installation path to preview. Save, exit Studio and check disk space before using --apply. Copies and verifies local-data, local settings and Node path; refuses to overwrite. Back up custom data directories manually instead. Update shortcuts and Agent paths. The previous copy remains a rollback option; changes do not sync. Treat interrupted staging files as private.
