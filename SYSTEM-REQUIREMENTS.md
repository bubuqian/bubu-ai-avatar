# 布布 AI 数字人 · 本机配置 / Bubu AI Avatar · System requirements

[English](#english) · [让 Agent 配置](INSTALL.md) · [首次运行](FIRST-RUN.md) · [模型清单](model-manifest.json)

## 中文

**本机视频生成需要 Windows 电脑和能在本机运行 H3 的显卡。** 视频由本机 ComfyUI 生成，无需付费云端视频模型 API，不消耗云视频生成 Token。可选的 AI 写稿或编排服务可能另行收费。

| 想做什么 | 需要准备什么 |
| --- | --- |
| 运行网页、管理项目、编辑讲稿 | Windows x64、独立 Node.js 22.19+、现代浏览器以及可写的本机目录。只做这些不需要加载 ComfyUI 或模型。 |
| 用现成画面和声音剪辑 | 纯后期不需要 ComfyUI。配好 FFmpeg 和 ffprobe；HTML 动效另需 HyperFrames、GSAP 和 Edge 或 Chrome。 |
| 生成配音 | VoxCPM2 需要兼容的 NVIDIA CUDA 环境。配音不用 H3 权重，但工作室会先检查共享队列，因此 ComfyUI 必须已启动且空闲。也可直接上传录好的旁白。 |
| 准备定妆照 | 复用成品，或[从原照合成新定妆照](#backdrops)。普通照片用 BiRefNet HR 抠图（可用 CPU，较慢）；透明 PNG 只需合成组件。两者都不用启动 ComfyUI。 |
| 在本机生成人物视频 | 复用一套本机 ComfyUI，配齐工作流所需的节点和权重。默认使用 FastH3 OmniRef INT8、Qwen3-VL NVFP4 AWQ 文本与视觉编码器，24 fps、8 步。人物原片按构图选用 1024×768（4:3）、1184×672（宽屏）或 672×1184（竖屏）；固定画中画和分屏的人物区域仍用 4:3。 |

**显卡与内存。** 建议优先评估支持 CUDA 的 NVIDIA GeForce RTX 40 / 50 系列。部分量化工作流可将权重分批移到系统内存，12–16 GB 专用显存是这类方案的评估起点，**不保证能运行默认 INT8 工作流**。24 GB 以上余量更大。不要把共享内存算作专用显存。目前没有经过验证的统一系统内存（RAM）下限；卸载越多，通常越需要可用 RAM。对照 [H3 本地运行配置](https://github.com/MiniMax-AI/awesome-minimax-h3-integration/blob/main/docs/run-h3-locally.md)时，请注意工作流、精度与驱动差异。

### Backdrops

**桌面机位与麦克风**：先使用抠图环境的人脸检测器，不兼容时复用已配置的 OpenCV 人脸质检环境。只在本机处理灰度缩略图，不需要额外模型。没有可用检测器或没找到可靠人脸时，仍可按人物轮廓估算位置；请在定妆草稿核对头顶、桌面和麦克风是否遮脸。

**演示文稿**：推荐首次配置时确认安装 Poppler，支持 PDF 页面渲染及文字提取。口播和基础 PPTX 可跳过；需要转换旧版 PPT 或复杂版式时才单独配置转换工具。

**第一次做定妆照，先看原照够不够**

1. **能复用就复用。** 已验收、符合本次画幅和构图的定妆照可直接用。要换背景时，选「从原照制作 → 保留原照，只换背景」，优先保留原片里的人脸、衣着和姿势。普通照片用 BiRefNet HR；已有透明 PNG 用合成组件即可。
2. **先选场景。** 可以上传自己的空背景，或从 6 个内置机位中选一个，不用联网或启动 ComfyUI。明亮书房（`study`）、极简科技棚（`tech`）和新闻演播室（`news`）适合普通口播。以下三种机位建议使用能看清脸、双肩和上身的坐姿半身照。抠图不改姿势，也不补画手部。
   - 商务汇报用办公桌（`desk`），笔记本电脑从左下入画；读书分享用阅读书桌（`reading`），书本和杯子在右下。两者都有桌沿前景，检查是否挡住想展示的手势。
   - 个人 Vlog 用创作者电脑桌（`creator`），近景不露桌沿。合成定妆照时，系统根据脸部估计嘴位，自动摆放独立的悬臂麦克风；检测不到脸时，按人物轮廓估算。请核对距离和遮挡。此功能不逐帧跟踪视频。
3. **检查人物边缘。** 原照抠图或透明 PNG 与内置或上传的实景合成时，应用会自动清理杂边，轻微柔化人物轮廓，并在边缘融入少量环境光。无需额外安装软件或模型，不重画脸，也不影响绿幕、素色背景或已采用的定妆照。
4. **原照不合适？** 只有头像却要拍到手，先换一张露出双手的原照，或商量改为近景。换装或改姿势时，也先换合适的照片。验收前检查面貌、头身比例和边缘。未经单独同意，不把肖像传给云端。

**给 Agent：** 运行 `node agent.mjs backdrops --language zh`（MCP：`avatar_backdrops`）列出背景。桌前机位先确认 `capabilities.backdrops.deskRig:1`。用 `portrait` 合成时指定 `"backdropId":"creator"` 即可选用创作者电脑桌；使用自备场景改传 `background`，不要同时传两项。

### Weights

**模型占多少硬盘？**

**按用途选配，不需要把清单全部下载。** 下表按[本版模型清单](model-manifest.json)从零计算，每个文件只算一次。GB 按十进制；Windows 按二进制显示的数值会小一些。已安装的同一文件不必重复下载。

| 按需选择 | 磁盘增量 | 包含什么 |
| --- | ---: | --- |
| 用自己的定妆照和声音文件生成视频 | 43.71 GB | FastH3 OmniRef INT8 22.21 GB、Qwen3-VL NVFP4 AWQ 15.69 GB、视频和音频 VAE 合计 5.81 GB |
| 让程序合成新旁白 | +4.96 GB | VoxCPM2 配音模型及配套文件；已有录音可跳过 |
| 从原照抠出人物 | +0.44 GB | BiRefNet HR；已有定妆照可跳过 |

**常用组合：** 视频加配音和抠图约 **49.12 GB**。各项按文件字节数汇总后再四舍五入。以上是模型文件大小，不是显存或系统内存下限。另给环境、缓存和作品留余量。

### 日常使用与退出

- 安装文件占磁盘，运行程序才占内存。仅编辑时可以不开 ComfyUI。生成视频时 GPU、显存和内存占用可能升高，游戏或其他渲染程序可能变慢；建议错开使用。任务结束后，ComfyUI 可能仍缓存模型。
- 项目、导入素材和成片默认在应用的 `local-data` 下，ComfyUI 的输入和输出仍在原处。Windows 发行包补装的动效、托管 Python 环境及配音、抠图模型默认在 `%LOCALAPPDATA%\AvatarStudio`（通常在系统盘），请分别检查各盘空间。
- 关网页不等于停服务，也不要靠关终端判断。保存所有标签页，停止预览、等下载结束，确认工作室和 ComfyUI 均无运行中或排队的任务。点顶栏显示 ComfyUI 的状态按钮 → **工作室状态 → 停止工作室**。若还要释放 ComfyUI 占用的资源，先确认其他项目也不用它，再从原启动入口单独退出 ComfyUI。

**下载前检查。** 在任务管理器的「性能 → GPU」查看专用 GPU 内存总容量，或在 PowerShell 运行下方只读命令。

```powershell
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
```

**验收。** 先做兼容性检查，再用已获授权的定妆照和音轨试做一段 5–10 秒的视频。接口可连接、节点齐全，不等于显存、系统内存或 CUDA 算子足够。请确认口型、画面和音轨正常，再试更长的单段和多段拼接。

### H3 Image

**进阶：在本机用文字生成空背景或重绘人物。** 只想定制场景时，优先生成无人背景，再与原照合成。重绘可能改变相貌或物件位置；先征得同意，从原照一次生成，单独验收后再采用。

1. 在「从原照制作」中选「AI 生成背景图」或「H3 重绘人物与背景」，再点「配置 H3 Image」。可按清单手动配置，也可复制指令交给本机 Agent。
2. 先核对现有 ComfyUI 的连接和 `MiniMaxH3ImageConditioning` 节点。按 [model-manifest.json](model-manifest.json) 中标有 `optional=h3-image` 的三项核对文件。接口离线或未列出文件时，先检查服务、目录、文件名和模型列表是否刷新。复用现有实例和模型，不覆盖视频编码器。
3. 核对来源、授权和剩余磁盘，逐项征得同意后只补缺项。让原 ComfyUI 识别文件后，在功能内重新检测。也可在程序目录显式运行只读检查 `node setup-windows.mjs -CheckOnly -IncludeH3Image`。检查不会下载或提交生成，也不能代替试生成。确认后手动点生成。

**生图模型占用。** 从零配置约需 **68.54 GB**：H3 Image BF16 40.23 GB、Qwen3-VL INT8 ConvRot 27.14 GB、图像 VAE 1.17 GB。该编码器与视频的 NVFP4 版不同。两套 H3 工作流约 **112.26 GB**，再加配音和抠图合计 **117.66 GB（约 109.58 GiB）**。仅在从零配齐全部模型时，建议至少预留 160 GB SSD 空间，另给环境、缓存和作品留余量。

**改用已有背景？** 如生图未就绪，在定妆区选择「跳过安装，给原照片换背景」。选好内置或自备背景后，再点「合成定妆照草稿」。也可复用已有定妆照。

## English

**Local video generation requires Windows and a GPU that can run H3 on the same PC.** ComfyUI generates the footage locally without a paid cloud video API or cloud video generation tokens. Optional AI writing and planning services may charge separately.

| Task | What to prepare |
| --- | --- |
| Open the editor, manage projects and write scripts | Use Windows x64, standalone Node.js 22.19+, a modern browser and a writable local folder. No ComfyUI or model load is needed for these tasks. |
| Edit existing clips and audio | Post-production alone does not need ComfyUI. Set up FFmpeg and ffprobe. HTML motion also uses HyperFrames, GSAP and Edge or Chrome. |
| Synthesize speech | VoxCPM2 needs a compatible NVIDIA CUDA environment. Speech does not use H3 weights, but Studio checks the shared queue, so ComfyUI must be running and idle. You can supply recorded narration instead. |
| Prepare a portrait | Reuse a finished portrait or [make one from a source photo](#backdrops-en). Use BiRefNet HR for matting (slower on CPU) or just the compositing tools for a transparent PNG. Neither requires a running ComfyUI. |
| Generate presenter video locally | Connect an existing local ComfyUI installation with compatible nodes and weights. The default uses FastH3 OmniRef INT8, a Qwen3-VL NVFP4 AWQ text/vision encoder, 24 fps and eight steps. Presenter footage uses 1024×768 (4:3), 1184×672 (wide) or 672×1184 (vertical). Fixed insets and split layouts keep a 4:3 presenter. |

**GPU and memory.** Consider CUDA-capable NVIDIA GeForce RTX 40 or 50 series GPUs. For some quantized workflows that offload weights to system RAM, 12–16 GB of dedicated VRAM is a starting point to evaluate, **not a guarantee that the default INT8 workflow will run**. A GPU with 24 GB or more offers more headroom. Do not count shared memory as dedicated VRAM. No universal system RAM minimum has been verified. Offloading more weights generally requires more free RAM. Compare the workflows, precision and drivers in the [H3 local hardware guide](https://github.com/MiniMax-AI/awesome-minimax-h3-integration/blob/main/docs/run-h3-locally.md).

### Backdrops EN

**Desk and microphone placement**: Uses the matting runtime's face detector first, then the existing OpenCV quality-check runtime if needed. Only a grayscale thumbnail is passed locally; no extra model. If no reliable face is detected, check headroom, desk height and microphone placement in the estimated portrait before approving it.

**Presentations**: Poppler is recommended at first setup for PDF pages and text, with separate approval. It is not needed for presenter videos or basic PPTX. Set up a converter only for legacy PPT or complex layouts as needed.

**Is my source photo suitable?**

1. **Reuse an approved portrait** if it fits the shot. To replace just the background, choose **Create from a source photo → Keep the original photo, replace the background**. This preserves the face, clothes and pose. Use BiRefNet HR for a regular photo or just the compositing tools for a cutout PNG with transparency.
2. **Choose a scene.** Use your own or pick one of six built-in setups. These work offline without a running ComfyUI. For a standard shot, try Bright study (`study`), Minimal tech studio (`tech`) or Newsroom (`news`). For the following three, use a seated waist-up photo showing the face, shoulders and torso. A cutout cannot change posture or add hands.
   - For a briefing, Office desk (`desk`) places a laptop in the lower left. For a book review, Reading desk (`reading`) puts books and a cup in the lower right. Both have a desk edge in front. Check that important gestures remain visible.
   - For a personal vlog, Creator desk (`creator`) frames the presenter more tightly, with no desk edge in front. The compositor positions a separate boom mic using the estimated mouth position in the still, falling back to the cutout outline if it cannot detect a face. Check the distance and face clearance. This is not video tracking.
3. **Check the edges.** When you combine a photo cutout or transparent PNG with a built-in or uploaded scene, the app automatically removes color fringes, gently softens the outline and blends a little ambient light into the edges. This requires no extra software or models and doesn’t redraw the face. Green screens, solid backgrounds and approved portraits are unaffected.
4. **Does the photo fit?** If you need hands but only have a headshot, use a wider photo or agree on a closer shot. For a different outfit or pose, choose a matching photo. Check facial likeness, proportions and edges before approval. Never send a portrait to a cloud service without separate consent.

**For agents:** List backdrops with `node agent.mjs backdrops --language en` (MCP: `avatar_backdrops`). Check `capabilities.backdrops.deskRig:1` before choosing a desk setup. In a `portrait` request, use `"backdropId":"creator"` for Creator desk or supply `background` for a custom scene, never both.

### Model files

**Model storage by feature**

**Choose by task. The manifest is not a download list.** Figures below count each file in the [model manifest](model-manifest.json) once, in decimal GB. Windows may display a smaller binary figure. Reuse matching files you already have.

| Feature | Additional storage | What it includes |
| --- | ---: | --- |
| Make video with your own portrait and narration | 43.71 GB | FastH3 OmniRef INT8 22.21 GB, Qwen3-VL NVFP4 AWQ 15.69 GB, video and audio VAEs 5.81 GB |
| Generate new narration | +4.96 GB | VoxCPM2 and supporting files. Skip with a recording. |
| Cut a presenter out of a photo | +0.44 GB | BiRefNet HR. Skip with a finished portrait. |

**Typical configuration:** video, voice and matting total **49.12 GB**. Totals are rounded after adding file sizes. These figures are disk usage, not minimum VRAM or RAM requirements. Allow extra space for software, caches and output.

### Everyday use and shutdown

- Installed files use disk space. Only running software uses memory. You can leave ComfyUI off while editing. Video generation can use substantial GPU resources, VRAM and RAM, so run games and other renders separately. ComfyUI may keep models in memory after a job ends.
- Projects, imported media and finished videos default to the app’s `local-data` folder. ComfyUI keeps its own inputs and outputs. Windows package installs of motion tools, managed Python environments and voice or matting models default to `%LOCALAPPDATA%\AvatarStudio`, usually on your system drive. Check free space on each drive.
- Closing a browser tab or terminal is not a reliable way to stop services. Save all tabs, stop previews, wait for downloads and check that neither Studio nor ComfyUI has running or queued jobs. Click the ComfyUI status button in the header → **Studio status → Stop Studio**. To free ComfyUI resources too, confirm no other project needs it, then exit ComfyUI separately using its original launcher.

**Before downloading**, check total dedicated GPU memory in Task Manager → Performance → GPU, or run the read-only PowerShell command below.

```powershell
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
```

**Test first.** Run the compatibility check, then try a 5–10 second segment with an approved portrait and audio. A working API and listed nodes do not prove sufficient VRAM, RAM or kernel compatibility. Check lip sync, image and sound before trying a longer segment and a multi-segment render.

### H3 Image EN

**Advanced: generate a scene from text or redraw the presenter locally.** For a custom scene, generate an empty background and composite the original photo onto it. Redrawing may change the face or object placement. Get permission, generate once from the original and obtain separate approval before use.

1. Open **Create from a source photo**, choose **Generate a background** or **Redraw presenter and background with H3**, then click **Set up H3 Image**. Follow the manual checklist or copy instructions to your local agent.
2. Check the existing ComfyUI connection and the `MiniMaxH3ImageConditioning` node. Verify the three entries marked `optional=h3-image` in [model-manifest.json](model-manifest.json). If offline or a file is not listed, check the service, directories, filenames and model list refresh first. Reuse the existing instance and models. Do not overwrite the video encoder.
3. Check sources, terms and free space. Add only missing components with individual approval. Once ComfyUI recognizes the files, recheck in the portrait editor. For an explicit read-only check, run `node setup-windows.mjs -CheckOnly -IncludeH3Image` in the app folder. This neither downloads files nor starts generation. A check cannot replace a test render. Start generation manually when ready.

**Image model storage.** A full set takes **68.54 GB**: H3 Image BF16 40.23 GB, Qwen3-VL INT8 ConvRot 27.14 GB and image VAE 1.17 GB. This encoder differs from the NVFP4 video encoder. Both H3 workflows total **112.26 GB**, or **117.66 GB (109.58 GiB)** with voice and matting. Only for a new full setup, budget at least 160 GB of SSD capacity and allow extra room for software, caches and output.

**Prefer an existing backdrop?** If the image workflow is unavailable, choose **Skip setup and change the background** in the portrait editor. Select a built-in or uploaded background, then click **Composite reference draft**. You can also reuse an approved portrait.
