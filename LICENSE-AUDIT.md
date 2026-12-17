# 布布 AI 数字人 · 项目许可与第三方授权核对

**教程与样片 / Tutorials and examples · 2026-12-16**  
不要将 H3 生成的样片、定妆照或含这些素材的预览放入全球可下载的仓库或 ZIP，除非已取得覆盖该用途和区域的额外许可。即使不附带权重，也请在公开发布前单独核对生成工具本身适用的义务。参见 [FastH3 权重说明](https://huggingface.co/FastVideo/FastH3-Omni-Comfy)、[H3](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) 和 [H3 Image](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE) 的 I.5、V.4、V.5。

Keep H3-generated clips, portraits and previews containing them out of globally downloadable repositories and archives unless separately authorized for that use and territory. Review product-level obligations separately before release, even when weights are not bundled. See the linked licenses, especially I.5, V.4 and V.5.

第三方组件核对记录：2026-12-01。本文是工程核对，不是法律意见，也不替代根目录的 [LICENSE](LICENSE)。分享包包含应用源码、文档及动效依赖的锁定清单，不包含 HyperFrames npm 原始归档、其中的内置素材、模型权重、整套工作流备份或人物原始素材。

README 中的讲解画面为虚构人物的静态预演截图，不包含 H3 生成的图像或片段。未提供人物原图或音色样本。

The README shows a still rehearsal frame with a fictional presenter. It uses no H3-generated images or clips. The source portrait and voice samples are not included.

## 布布 AI 数字人代码 / Project files

This distribution includes [LICENSE](LICENSE) (PolyForm Noncommercial 1.0.0) and the author’s [NOTICE](NOTICE). Preserve both when redistributing the project. Check third-party software, model weights and media separately; this engineering checklist does not replace the applicable license texts.

- 布布 AI 数字人的自有代码和文档由 [bubuqian](https://github.com/bubuqian) 署名，采用 [PolyForm Noncommercial License 1.0.0](LICENSE)，允许符合条款的非商业使用、修改和再分发。再分发时须附带许可文本或其官方链接，并保留 [NOTICE](NOTICE) 中的 `Required Notice:` 声明。此许可不覆盖第三方代码、模板、运行时、权重或素材；新增外部内容时仍须核对权属和适用条款。
- 应用提交的 ComfyUI 图由 `comfy.mjs` 构建。这个包未携带独立的上游工作流 JSON 或节点代码归档；仍请确认实现有无直接复制的外部代码或模板，必要时补相应署名和原许可证。[ComfyUI](https://github.com/Comfy-Org/ComfyUI/blob/master/LICENSE) 和 [ComfyUI 官方工作流模板](https://github.com/Comfy-Org/workflow_templates/blob/main/LICENSE) 的许可不同。不要把模型、模板和运行时统一标注为本项目的许可。

## 权重与运行时

| 组件 | 对照上游 | 发布时如何处理 |
| --- | --- | --- |
| FastH3 Omni INT8 与 H3 视频配套文件 | [FastH3 模型卡](https://huggingface.co/FastVideo/FastH3-Omni-Comfy)、[MiniMax H3 视频协议](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) | FastH3 发布页明确沿用 MiniMax H3 社区许可。将模型与应用代码分开，只链接上游；须核对地区、商用、传播和可接受使用要求。 |
| H3 Image BF16 与配套组件 | [Comfy-Org H3 Image 模型卡](https://huggingface.co/Comfy-Org/MiniMax-H3-Image)、[MiniMax H3 Image 协议](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE) | 与视频协议不同。除地域及使用限制外，条款对向第三方提供托管服务、达到规定营收门槛等情形要求另外取得事先书面授权。不要以此候选版上线第三方生成服务。 |
| VoxCPM2 | [模型卡](https://huggingface.co/openbmb/VoxCPM2)、[OpenBMB 代码许可证](https://github.com/OpenBMB/VoxCPM/blob/main/LICENSE) | 上游标注 Apache-2.0；不随包分发，用户确认后从固定的官方源安装。声音使用权与模型的代码或权重许可是两回事，遵循模型卡关于冒充、欺诈和标识的说明。 |
| BiRefNet HR-matting | [作者模型页](https://huggingface.co/ZhengPeng7/BiRefNet_HR-matting)、[文件页](https://huggingface.co/ZhengPeng7/BiRefNet_HR-matting/blob/main/model.safetensors) | 作者模型页标注 MIT，用户确认后从固定的官方源下载到本机并校验；权重不随包分发。 |
| HyperFrames / GSAP | [动效组件声明](vendor/motion/THIRD-PARTY.md)、[GSAP 标准条款](https://gsap.com/community/standard-license/) | 不随包分发 HyperFrames、GSAP 或上游归档内的素材；用户确认后从官方 npm 仓库联网安装 HyperFrames 0.10.4 和应用使用的 GSAP 3.13.0。上游归档内的 GSAP 浏览器资源、字体和音效适用各自的条款；也不把 GSAP 3.13.0 按 Apache-2.0 授权。公开前复核最终发行范围和实际使用。 |
| Node.js / FFmpeg | [Node.js 许可证](https://github.com/nodejs/node/blob/main/LICENSE)、[FFmpeg 法律说明](https://ffmpeg.org/legal.html) | 只调用用户安装的程序。FFmpeg 授权与实际构建选项有关，含 libx264 的构建不要笼统标为 LGPL。本候选版不分发 FFmpeg 二进制。 |

两份 MiniMax 协议的适用地域目前均排除美国、欧盟、英国和韩国；两份都有下游使用与安全条款，不应把能下载权重当成全球可用。只发独立源码、不分发权重，不等于集成产品、输出示例或下游使用自动免除条款；给第三方提供模型能力、再分发权重、商业部署或发布涉及限制的示例前另作核对。

## 项目 Skill 与第三方参考 / Project skill and third-party references

分享版包含项目自己的 [Agent Skill](skills/avatar-studio/SKILL.md)，不含下表所列的第三方 Skills，也不含 HyperFrames 原始归档。客户端可单独安装完整的 `skills/avatar-studio` 目录。通用接入 `portable` 不向任何客户端复制文件；仅在需要由应用代装时，经用户授权才写入指定客户端的 Skill 目录。也可以直接使用随包 Skill 与 CLI，无需注册 MCP。

The public package includes the [project’s own agent skill](skills/avatar-studio/SKILL.md). It does not bundle the third-party skills below or the upstream HyperFrames archive. A client can install the entire `skills/avatar-studio` folder independently. The `portable` route does not copy files into a client. Only the optional client-specific installer writes a Skill to a client profile, with permission. The bundled Skill and CLI also work without MCP registration.

| 上游 | 授权核对 | 候选包处理 |
| --- | --- | --- |
| [iArt Explainer Video Skills](https://github.com/iart-ai/explainer-video-skills/blob/main/LICENSE) | 该讲解子包是 MIT。若复制选定的 Skill 文件，应保留该版本的版权声明及许可文本，并复查媒体、字体、外部素材和云服务的独立条件。此结论不自动覆盖名称相似的其他子包。 | 只列来源；不复制 Skill 或调用其云服务。 |
| [OpenChatCut](https://github.com/0xsline/OpenChatCut/blob/main/LICENSE) | 上游 [README](https://github.com/0xsline/OpenChatCut#license) 标明 AGPL-3.0 或更高版本。可以按原许可证分发；如复制或改编到本项目，需先界定改编或组合的范围，处理相应署名、源代码及许可证义务。不要把这些文件改标成 MIT。 | 保持上游独立，暂不拷入或要求安装。 |
| [HeyGen HyperFrames Skills](https://github.com/heygen-com/hyperframes/blob/main/.claude-plugin/marketplace.json) | 官方 Skill 包元数据与 [仓库许可证](https://github.com/heygen-com/hyperframes/blob/main/LICENSE) 均标 Apache-2.0。复制指定版本时要保留许可和适用声明；如有 NOTICE 或修改，按上游条款处理。不把 GSAP、字体、媒体和 HeyGen 云能力算进这一许可。 | 分享版不附带该第三方 Skill。用户选择联网安装的官方渲染器原包含有内部 Skill 资料；应用不会将这些资料安装或注册到 Codex，也不在运行时调用它们。 |

布布 AI 数字人的智能自由编排使用本仓库的编排规则与本地动效渲染，不要求先安装上表中的任何 Skill。若要新增任何第三方 Skill，先锁定具体名称、版本和文件，逐个复核，再决定采用独立链接还是附带文件。

## 发行检查

1. 保留根目录的 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)；新增外部贡献时确认权属，并保留适用的第三方许可和署名。
2. 只分发干净的分享目录。不要提交本机配置、项目数据、检查报告、浏览器档案、日志、私钥或任何模型文件。仅用自制或已获授权的素材做公开示例。
3. 在另一台电脑完整跑一次无私人素材的短片；没有验收的环境写成未验证。不将接口可见或权重名称匹配等同于生成通过。
