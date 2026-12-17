# 布布 AI 数字人 · 本机配置 / Bubu AI Avatar · System requirements

[English](#english) · [让 Agent 配置](INSTALL.md) · [首次运行](FIRST-RUN.md) · [模型清单](model-manifest.json)

## 中文

**本机视频生成需要 Windows 电脑和能在本机运行 H3 的显卡。** 视频由本机 ComfyUI 生成，无需付费云端视频模型 API，不消耗云视频生成 Token。可选的 AI 写稿或编排服务可能另行收费。

| 想做什么 | 需要准备什么 |
| --- | --- |
| 运行网页、管理项目、编辑讲稿 | Windows x64、独立 Node.js 22.19+、现代浏览器以及可写的本机目录。只做这些不需要加载 ComfyUI 或模型。 |
| 用现成画面和声音剪辑 | 纯后期不需要 ComfyUI。配好 FFmpeg 和 ffprobe；HTML 动效另需 HyperFrames、GSAP 和 Edge 或 Chrome。 |
| 生成配音 | VoxCPM2 需要兼容的 NVIDIA CUDA 环境。配音不用 H3 权重，但工作室会先检查共享队列，因此 ComfyUI 必须已启动且空闲。也可直接上传录好的旁白。 |
| 准备定妆照 | 用现成定妆照，或用 BiRefNet HR 抠图（可用 CPU，较慢），都不用启动 ComfyUI。[从原照合成新定妆照](#backdrops)不需要 H3 Image。 |
| 在本机生成人物视频 | 复用一套本机 ComfyUI，配齐工作流所需的节点和权重。默认使用 FastH3 OmniRef INT8、Qwen3-VL NVFP4 AWQ 文本与视觉编码器、1024×768、24 fps、8 步。 |

**显卡与内存。** 建议优先评估支持 CUDA 的 NVIDIA GeForce RTX 40 / 50 系列。部分量化工作流可将权重分批移到系统内存，12–16 GB 专用显存是这类方案的评估起点，**不保证能运行默认 INT8 工作流**。24 GB 以上余量更大。不要把共享内存算作专用显存。目前没有经过验证的统一系统内存（RAM）下限；卸载越多，通常越需要可用 RAM。对照 [H3 本地运行配置](https://github.com/MiniMax-AI/awesome-minimax-h3-integration/blob/main/docs/run-h3-locally.md)时，请注意工作流、精度与驱动差异。

### Backdrops

**第一次做定妆照，先看原照够不够**

1. **能复用就复用。** 已验收、符合本次构图的 4:3 定妆照可直接用。要换背景时，选「从原照制作 → 保留原照，只换背景」，优先保留原片里的人脸、衣着和姿势。普通照片用 BiRefNet HR；已有透明 PNG 用合成组件即可。
2. **先选场景。** 可以上传自己的空背景，或从 6 个内置机位中选一个，不用联网、启动 ComfyUI 或下载生图权重。明亮书房（`study`）、极简科技棚（`tech`）和新闻演播室（`news`）适合普通口播。以下三种机位建议使用能看清脸、双肩和上身的坐姿半身照。抠图不改姿势，也不补画手部。
   - 商务汇报用办公桌（`desk`），笔记本电脑从左下入画；读书分享用阅读书桌（`reading`），书本和杯子在右下。两者都有桌沿前景，检查是否挡住想展示的手势。
   - 个人 Vlog 用创作者电脑桌（`creator`），近景不露桌沿。合成定妆照时，系统根据脸部估计嘴位，自动摆放独立的悬臂麦克风；检测不到脸时，按人物轮廓估算。请核对距离和遮挡。此功能不逐帧跟踪视频，H3 重绘也不能保证物件位置。
3. **需要定制背景？** 优先让获准使用的 Agent 只生成无人背景，或选装 H3 Image 在本地生成空场景，再与原照合成。未经单独同意，不把肖像传给云端。
4. **原照不合适？** 只有头像却要拍到手，先换一张露出双手的原照，或商量改为近景。换装或改姿势时，也先换合适的照片；当前 H3 重绘提示词要求保留衣着。只有抠图无法满足时，才考虑由具备生图能力的 Agent 制作完整定妆照。先说明可能改变长相并征得同意，从原片一次生成，不反复重绘。单独核对面貌、头身比例和边缘，验收后再导入。

**给 Agent：** 运行 `node agent.mjs backdrops --language zh`（MCP：`avatar_backdrops`）列出背景。桌前机位先确认 `capabilities.backdrops.deskRig:1`。用 `portrait` 合成时指定 `"backdropId":"creator"` 即可选用创作者电脑桌；使用自备场景改传 `background`，不要同时传两项。

### H3 Image

**什么时候才需要 H3 Image？**

首次配置默认只核对 FastH3 视频工作流。即使要用同一张定妆照约束首尾帧，也不需要生图模型。只有想在本机**用文字生成空背景**，或明确要 **H3 重绘人物与背景**时，才需要以下步骤。

1. 从「从原照制作」或顶部「工作室状态」打开 **配置 H3 Image**。先确认连接的是正确的 ComfyUI。接口未连接或未检测，不代表权重一定缺失。
2. 查看结果。可复制配置指令交给本机 Agent，也可按清单手动处理。复用现有节点、文件与模型目录，先核对来源、授权、缺项和剩余磁盘。全新配置约需 **68.54 GB**，这不是每次都要下载的量。逐项确认后才补缺，不另装一套 ComfyUI。
3. 让原 ComfyUI 重新识别文件后，返回工作室重新检测。只读检查也可在程序目录运行 `node setup-windows.mjs -CheckOnly -IncludeH3Image`。检查通过不等于完成试生成。确认设置后，回到原操作手动点生成，不会自动重试。

**不准备安装？** 在项目的定妆区打开配置，如果当前生图功能未就绪，选择「跳过安装，给原照片换背景」。这只会切换制作方式。选好内置或自备背景后，再点「合成定妆照草稿」。已有定妆照也可直接复用。

### Weights

**模型占多少硬盘？**

**按用途选配，不需要把清单全部下载。** 下表按[本版模型清单](model-manifest.json)从零计算，每个文件只算一次。GB 按十进制；Windows 按二进制显示的数值会小一些。已安装的同一文件不必重复下载。

| 按需选择 | 磁盘增量 | 包含什么 |
| --- | ---: | --- |
| 用自己的定妆照和声音文件生成视频 | 43.71 GB | FastH3 OmniRef INT8 22.21 GB、Qwen3-VL NVFP4 AWQ 15.69 GB、视频和音频 VAE 合计 5.81 GB |
| 让程序合成新旁白 | +4.96 GB | VoxCPM2 配音模型及配套文件；已有录音可跳过 |
| 从原照抠出人物 | +0.44 GB | BiRefNet HR；已有定妆照可跳过 |
| 让 H3 Image 画人物或背景 | +68.54 GB | H3 Image BF16 40.23 GB、Qwen3-VL INT8 ConvRot 27.14 GB、图像 VAE 1.17 GB |

**常用组合：** 视频加配音和抠图约 **49.12 GB**，不必安装 H3 Image。两套 H3 工作流约 **112.26 GB**。两套再加配音、抠图，全部模型合计 **117.66 GB（约 109.58 GiB）**。各项按文件字节数汇总后再四舍五入。仅在从零配齐全部模型时，建议至少预留 160 GB SSD 空间，另给环境、缓存和作品留余量。

FastH3 视频和选装的 H3 Image 使用不同量化的 Qwen3-VL 文件，不是两份相同下载，也不是聊天用的 AI 助手。照片抠图、套用模板、导入幻灯片都不要求用 H3 Image 生图。以上是模型文件大小，不是显存或系统内存下限。

### 日常使用与退出

- 安装文件占磁盘，运行程序才占内存。仅编辑时可以不开 ComfyUI。生成视频时 GPU、显存和内存占用可能升高，游戏或其他渲染程序可能变慢；建议错开使用。任务结束后，ComfyUI 可能仍缓存模型。
- 项目、导入素材和成片默认在应用的 `local-data` 下，ComfyUI 的输入和输出仍在原处。Windows 发行包补装的动效、托管 Python 环境及配音、抠图模型默认在 `%LOCALAPPDATA%\AvatarStudio`（通常在系统盘），请分别检查各盘空间。
- 关网页不等于停服务，也不要靠关终端判断。保存所有标签页，停止预览、等下载结束，确认工作室和 ComfyUI 均无运行中或排队的任务。点顶栏显示 ComfyUI 的状态按钮 → **工作室状态 → 停止工作室**。若还要释放 ComfyUI 占用的资源，先确认其他项目也不用它，再从原启动入口单独退出 ComfyUI。

**下载前检查。** 在任务管理器的「性能 → GPU」查看专用 GPU 内存总容量，或在 PowerShell 运行下方只读命令。

```powershell
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
```

**验收。** 先做兼容性检查，再用已获授权的定妆照和音轨试做一段 5–10 秒的视频。接口可连接、节点齐全，不等于显存、系统内存或 CUDA 算子足够。请确认口型、画面和音轨正常，再试更长的单段和多段拼接。

## English

**Local video generation requires Windows and a GPU that can run H3 on the same PC.** ComfyUI generates the footage locally without a paid cloud video API or cloud video generation tokens. Optional AI writing and planning services may charge separately.

| Task | What to prepare |
| --- | --- |
| Open the editor, manage projects and write scripts | Use Windows x64, standalone Node.js 22.19+, a modern browser and a writable local folder. No ComfyUI or model load is needed for these tasks. |
| Edit existing clips and audio | Post-production alone does not need ComfyUI. Set up FFmpeg and ffprobe. HTML motion also uses HyperFrames, GSAP and Edge or Chrome. |
| Synthesize speech | VoxCPM2 needs a compatible NVIDIA CUDA environment. Speech does not use H3 weights, but Studio checks the shared queue, so ComfyUI must be running and idle. You can supply recorded narration instead. |
| Prepare a portrait | A finished portrait or BiRefNet HR matting (slower on CPU) does not require a running ComfyUI. [Compositing a new portrait from a photo](#backdrops-en) does not require H3 Image. |
| Generate presenter video locally | Connect an existing local ComfyUI installation with compatible nodes and weights. The default uses FastH3 OmniRef INT8, a Qwen3-VL NVFP4 AWQ text/vision encoder, 1024×768, 24 fps and eight steps. |

**GPU and memory.** Consider CUDA-capable NVIDIA GeForce RTX 40 or 50 series GPUs. For some quantized workflows that offload weights to system RAM, 12–16 GB of dedicated VRAM is a starting point to evaluate, **not a guarantee that the default INT8 workflow will run**. A GPU with 24 GB or more offers more headroom. Do not count shared memory as dedicated VRAM. No universal system RAM minimum has been verified. Offloading more weights generally requires more free RAM. Compare the workflows, precision and drivers in the [H3 local hardware guide](https://github.com/MiniMax-AI/awesome-minimax-h3-integration/blob/main/docs/run-h3-locally.md).

### Backdrops EN

**Do I need an image model for my first portrait?**

1. **Reuse an approved 4:3 portrait** if it fits the shot. To replace just the background, choose **Create from a source photo → Keep the original photo, replace the background**. This preserves the face, clothes and pose. Use BiRefNet HR for a regular photo or just the compositing tools for a cutout PNG with transparency.
2. **Choose a scene.** Use your own or pick one of six built-in setups. These work offline without a running ComfyUI or an image model. For a standard shot, try Bright study (`study`), Minimal tech studio (`tech`) or Newsroom (`news`). For the following three, use a seated waist-up photo showing the face, shoulders and torso. A cutout cannot change posture or add hands.
   - For a briefing, Office desk (`desk`) places a laptop in the lower left. For a book review, Reading desk (`reading`) puts books and a cup in the lower right. Both have a desk edge in front. Check that important gestures remain visible.
   - For a personal vlog, Creator desk (`creator`) frames the presenter more tightly, with no desk edge in front. The compositor positions a separate boom mic using the estimated mouth position in the still, falling back to the cutout outline if it cannot detect a face. Check the distance and face clearance. This is not video tracking, and H3 redraw cannot guarantee the same placement.
3. **Need a custom scene?** Have an authorized agent generate **only the empty background**, or use optional H3 Image locally. Composite the original photo onto it. Never send a portrait to a cloud service without separate consent.
4. **Does the photo fit?** If you need hands but only have a headshot, ask for a wider photo or agree on a closer shot. For a different outfit or pose, ask for a photo that matches first. The current H3 redraw prompt asks to preserve clothing. Only if a cutout cannot work, consider using an agent with image generation to create the full portrait. Explain that likeness can change, get permission and generate once from the original rather than feeding results back in. Review the face, proportions and edges and obtain separate approval before importing.

**For agents:** List backdrops with `node agent.mjs backdrops --language en` (MCP: `avatar_backdrops`). Check `capabilities.backdrops.deskRig:1` before choosing a desk setup. In a `portrait` request, use `"backdropId":"creator"` for Creator desk or supply `background` for a custom scene, never both.

### H3 Image EN

**When do I need H3 Image?**

First-run setup checks only FastH3 video workflows by default. Using the same portrait for the first and last frames does not require an image model. Follow these steps only for **generating an empty background from text** or **redrawing the presenter and background with H3** on this PC.

1. Open **Set up H3 Image** from **Create from a source photo** or **Studio status** in the header. Check that the correct ComfyUI instance is connected. Offline or unchecked does not mean files are missing.
2. Review the results. Copy the instructions to your local agent or follow the manual checklist. Reuse existing nodes, files and model directories. Check sources, terms, missing files and free disk space first. **68.54 GB** is the total for a fresh setup, not a required download each time. Approve each step and add only what is missing. Do not install a second ComfyUI.
3. Once the existing ComfyUI recognizes the files, recheck in Studio. For a read-only check, run `node setup-windows.mjs -CheckOnly -IncludeH3Image` from the app folder. A successful check is not a test render. Return to your original action and start generation manually; there is no automatic retry.

**Skipping installation?** If the image workflow is unavailable, choose **Skip setup and change the background** from the portrait editor’s setup panel. This only switches modes. Select a built-in or uploaded background, then click **Composite reference draft**. Alternatively, reuse an approved portrait.

### Model files

**Model storage by feature**

**Choose by task. The manifest is not a download list.** Figures below count each file in the [model manifest](model-manifest.json) once, in decimal GB. Windows may display a smaller binary figure. Reuse matching files you already have.

| Feature | Additional storage | What it includes |
| --- | ---: | --- |
| Make video with your own portrait and narration | 43.71 GB | FastH3 OmniRef INT8 22.21 GB, Qwen3-VL NVFP4 AWQ 15.69 GB, video and audio VAEs 5.81 GB |
| Generate new narration | +4.96 GB | VoxCPM2 and supporting files. Skip with a recording. |
| Cut a presenter out of a photo | +0.44 GB | BiRefNet HR. Skip with a finished portrait. |
| Generate portraits or backgrounds with H3 Image | +68.54 GB | H3 Image BF16 40.23 GB, Qwen3-VL INT8 ConvRot 27.14 GB and image VAE 1.17 GB |

**Typical configuration:** video, voice and matting total **49.12 GB** without H3 Image. Both H3 workflows total **112.26 GB**. All four options together total **117.66 GB (109.58 GiB)**. Totals are rounded after adding file sizes. Only for a new full setup, budget at least 160 GB of SSD capacity and allow extra space for software, caches and output.

The video and image workflows use different quantizations of Qwen3-VL, not duplicate downloads or chat assistants. Cutting out a photo, applying themes and importing slides do not require H3 Image. File sizes are not minimum VRAM or RAM requirements.

### Everyday use and shutdown

- Installed files use disk space. Only running software uses memory. You can leave ComfyUI off while editing. Video generation can use substantial GPU resources, VRAM and RAM, so run games and other renders separately. ComfyUI may keep models in memory after a job ends.
- Projects, imported media and finished videos default to the app’s `local-data` folder. ComfyUI keeps its own inputs and outputs. Windows package installs of motion tools, managed Python environments and voice or matting models default to `%LOCALAPPDATA%\AvatarStudio`, usually on your system drive. Check free space on each drive.
- Closing a browser tab or terminal is not a reliable way to stop services. Save all tabs, stop previews, wait for downloads and check that neither Studio nor ComfyUI has running or queued jobs. Click the ComfyUI status button in the header → **Studio status → Stop Studio**. To free ComfyUI resources too, confirm no other project needs it, then exit ComfyUI separately using its original launcher.

**Before downloading**, check total dedicated GPU memory in Task Manager → Performance → GPU, or run the read-only PowerShell command below.

```powershell
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
```

**Test first.** Run the compatibility check, then try a 5–10 second segment with an approved portrait and audio. A working API and listed nodes do not prove sufficient VRAM, RAM or kernel compatibility. Check lip sync, image and sound before trying a longer segment and a multi-segment render.
