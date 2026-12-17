# 布布 AI 数字人 · 接入现有 ComfyUI

**视频在本机生成，不需要付费云端视频模型 API，也不消耗云视频生成 Token。** 如果你另选付费 AI 服务写稿或编排，费用按该服务计算。

**运行条件：** Windows 电脑，配一张能在本机运行 H3 的显卡。仅查看项目和编辑讲稿无需加载视频模型。[选卡参考、磁盘预算和试片步骤](SYSTEM-REQUIREMENTS.md)。

**首次配置默认跳过 H3 Image。** 定妆优先复用原照，或抠图配自备场景或 [6 张内置背景](SYSTEM-REQUIREMENTS.md#backdrops)。抠图、音轨驱动和首尾帧约束都不依赖生图模型。不要把 `model-manifest.json` 里标有 `"optional":"h3-image"` 的三项列作视频缺项。

**只有用户明确要求本地文生背景或重绘时**，从应用目录运行 `node setup-windows.mjs -CheckOnly -IncludeH3Image`。未连接或未检测不能推断为缺文件。复用原实例的默认模型目录，按清单逐一核对图像主模型、INT8 编码器和图像 VAE（合计约 68.54 GB）。不要覆盖视频的 NVFP4 编码器。按[选装说明](SYSTEM-REQUIREMENTS.md#h3-image)逐项确认后才补缺。再跑同一检查，告知结果，等用户主动发起生成。

下载前先报告显卡型号、专用显存、可用磁盘和缺项。不擅自更改精度或下载权重。

[English handoff](COMFYUI-HANDOFF.en.md)

目标：让布布 AI 数字人连接**这台电脑现有的单套 ComfyUI**，并在不动其他项目的前提下验收。先读 `FIRST-RUN.md`。若存在 `local-data/setup/Setup-Report.json`，以它作为当前机器的探测线索，不把 API 通过或文件存在当作生成通过。

1. **盘点，再提出缺项。** 确认现有通用 ComfyUI 的实际本机 HTTP 端口、节点与它原本管理的默认模型目录；只需 API 可用，不改变已运行实例的安装方式。多个实例要询问使用哪一个。若确认完全没有，解释影响后等用户授权；新装采用目标 Windows 架构受支持的官方原生方式，不装第二套、不给这个项目私建端口或模型目录。
2. **核对基线，不盲目升级。** `model-manifest.json` 给出 FastH3 OmniRef INT8 ConvRot、对应编码器和 VAE，以及按需选装的 H3 Image、BiRefNet HR、VoxCPM2 的文件与大小。先核实是否已存在、是否已被 ComfyUI 枚举；必要时针对已有文件核对上游校验值。只向用户提出确有缺项，不擅自重下载或替换模型、驱动、PyTorch 或 CUDA。先与用户核对 [发布与模型授权记录](LICENSE-AUDIT.md)、来源、所需磁盘和影响，确认后才复制或下载。
3. **工作流以程序实际提交的版本为准。** `comfy.mjs` 构建口播（含定妆首尾帧和音轨驱动）、动作参考工作流，以及用户选装的生图工作流。`profile.mjs` 是当前参数。用目标机原有节点先测试；留意 T8、MiniMaxH3 条件节点、VSA/注意力后端和权重选项。兼容性检查失败时列明缺失节点类、输入或权重名，不换模型精度、回退 attention、覆盖用户工作流或中断共享队列。
4. **设置 Windows 本机路径，不改系统 PATH。** 从本目录运行 `.\Setup-Bubu-AI-Avatar.bat -SaveDetected -Language zh -ComfyUrl http://127.0.0.1:8188`（替换为已核实的本机地址，使用前先征得保存配置的同意）。可用 `-VoxPython <已有兼容的 Windows python.exe> -VoxModel <已验收VoxCPM2权重目录>` 复用配音环境，常规引擎结构也可加 `-VoxRoot`。非标准 Vox 代码路径在本机配置的 `variables.AVATAR_VOX_RUNTIME` 指明。已有 Windows 原生 ComfyUI 抠图库可指定 `-ComfyRoot <代码根> -ComfyModels <权重目录> -ComfyPython <现有兼容python.exe>`，不启动第二套 ComfyUI。缺少组件时，让用户在交互式首次配置中选择补装 Windows 原生 VoxCPM2、独立 BiRefNet HR 或 OpenCV；只安装缺项，不改已有 ComfyUI、驱动或全局 Python。只暴露 ComfyUI API 不代表 Windows 抠图组件也已具备。质检如使用另一套 Python，可设 `variables.AVATAR_QC_PYTHON`。
5. **实际验收。** 先在网页「兼容性检查」核对本次要用的工作流；不要求可选生图项通过。同用户确认素材且共享队列空闲后，先跑短 FastH3 口播，按需测试 VoxCPM2 和 BiRefNet，再跑一次带字幕的后期合成。记录每项为「找到文件」「API 校验」「真实生成通过」或「未验证」。检查生产项目输出是否在 应用的 `local-data`（默认目录） 下，不变更 ComfyUI 自有输出位置。

不复制原机的 Codex 登录、API 密钥或肖像/音色素材。智能编排可以在网页使用自己的 Codex CLI 或兼容 API，也可以[直接使用外部 Agent](skills/avatar-studio/SKILL.md)，无需再配置一个模型。

## 视频节点核对表

以 [模型清单](model-manifest.json)、[程序提交的图](comfy.mjs)和 [运行参数](profile.mjs) 为准。无需在编辑器里打开演示工作流。先检查实际连接的 ComfyUI，不要把报错统一当作「少装权重」。

| 要做的事 | 重点核对 |
| --- | --- |
| 生成口播 | `UNETLoader` 选择 FastH3 OmniRef 8 步 INT8；`CLIPLoader` 使用 `minimax` 与视频 NVFP4 编码器；`VAELoader` 分别加载视频和音频 VAE。 |
| 让口型跟随音轨 | `MiniMaxH3AudioConditioningT8` 支持 `Hybrid`、`lock_source`、`drive_audio`、`final_audio` 和 `first_frame`。 |
| 固定首尾姿势 | 同一个 T8 节点要有 `last_frame`。首尾复用同一张定妆照，不生成新图片，也不把上一段尾帧传给下一段。 |
| 使用动作参考 | 检查 `LoadVideo`、`GetVideoComponents` 和 T8 的 `ref_videos.ref_video_0`。此时不再强制固定尾帧。 |
| 采样和加速 | 检查 `MiniMaxH3SigmaShift`、`ModelAttentionBackend` 与 `BlockSparseAttention` 的 `vsa` 选项。节点可见不等于显卡能运行。 |
| 选装生图 | 仅在明确要求时核对 `MiniMaxH3ImageConditioning` 与生图专用的三个文件。 |

在应用目录打开 PowerShell。下例端口只是示例，请换成**现有实例**的地址。先只检查：

```powershell
.\Setup-Bubu-AI-Avatar.bat -CheckOnly -Language zh -ComfyUrl http://127.0.0.1:8188
```

如果接口不通，先检查服务和端口；如果节点存在但列表里没看到模型，先核对文件名、目录和列表刷新。确认缺项后再讨论补装。
