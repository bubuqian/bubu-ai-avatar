# 可选动效组件声明

- 分享包只携带动效组件的安装声明、锁定清单和本文所列的告知文档，不携带 HyperFrames 归档、GSAP 脚本、上游字体或样例音效。用户明确选择补装后，首次安装需要联网，从官方 npm 仓库下载 HeyGen 的 [HyperFrames 0.10.4](https://www.npmjs.com/package/hyperframes/v/0.10.4)、工作台图层使用的 GSAP 3.13.0 及其他锁定依赖。安装按 `package-lock.json` 校验下载完整性，不执行 npm 包自定义安装脚本；已安装的兼容程序可复用。
- HyperFrames 对应 [源码提交 `0ccc108`](https://github.com/heygen-com/hyperframes/tree/0ccc108ce30717ff36e1ec2ec925a71de3112bc2) 和 [上游许可证](HyperFrames-LICENSE.txt)。用户下载的原始 npm 归档含 GSAP 浏览器资源、Unicode 声明、OFL 字体和按 [Pixabay 条款](https://pixabay.com/service/license-summary/) 标注的样例音效。各资源保留各自的权利声明，不按 Apache-2.0 重新授权；工作台另外安装的 GSAP 3.13.0 也适用 [GSAP 标准条款](https://gsap.com/community/standard-license/)。公开分发前应按产品当时的范围复核 GSAP 条款与本项目的发行和编辑能力。
- npm 原包中的上游文档和 Skill 资源不会由工作台安装、注册或更新到 Codex。动效渲染复用本机浏览器和 FFmpeg，不捆绑它们；不安装 ComfyUI、模型或第三方 Codex Skills。完成安装后仍需单独验证实际渲染。
