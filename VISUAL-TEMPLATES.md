# 整片主题 · Video themes

**22 套内置视觉模板，可直接用，也可交给 Agent 自由创作。** [按用途选模板](#22-templates) · [English](#english)

在助手中，跟它说「帮我选」「我想看全部主题」或直接描述风格。看[图册上页](docs/gallery-zh-1.jpg)和[图册下页](docs/gallery-zh-2.jpg)，告诉它图上的编号即可。

在「知识讲解」或「演示讲解」新建页选择 **视觉主题**，用左右箭头浏览。演示项目可切到「PPT 包装」查看示例版式，示例不读取你的素材。已有项目可在标题旁点当前主题，预览后应用；取消不保存，更改可撤销。新项目默认 Folio · 整片主题，旧项目和旧栏目保持原样。

**整片主题**按实际版式设计，不会把所有装饰同时贴上去：

| 演示方式 | 主题呈现 |
|---|---|
| PPT 主画面 | 在原有四角避让位置内绘制头像环，不扩大遮挡范围 |
| 数字人主画面 | 在画面留白处展示原比例幻灯片，配合窗口边框和入场动效 |
| 智能版式编排 | 依原页顺序切换，按当前片段应用对应包装，原页不重绘 |
| 智能自由编排 | 在重组内容的基础上统一图解、人物旁注、字幕及转场 |
| 横屏左右分屏 | 同等宽度的双窗口，配合页码、可用的页标题与背景；支持左右互换 |
| 竖屏上下分屏 | 原页在上，人物在下，单独的底部字幕区跟随主题 |

知识讲解同步内置图解、旁注、字幕与入场动效。字幕保留原时间、译文和用户明确指定的暖色或高对比样式。想保留原来的窗口和字幕，请选 **仅图解**。只改包装时优先使用验收过的口播，先检查复用条件。原片不在或口播、动作等已变化时，不能保证仅重做后期。

- 选择影响内置全屏图解、人物安全区旁注和随后导入的纯文本网页图解。原稿页、已有图片、已采用的自定义动效和成片不会被重画。纯口播、手动剪辑不强加模板。
- 样片用于看视觉语言，非一比一成片承诺。字幕区、人物留白、条目数和实际旁白会改变排版。电视样例的新闻或行情是演示，不是实时数据源；正式制作不填造天气、报价或指数。模板不替换人物背景。液态玻璃默认是薄荷 C，其他配色是创作参考。
- 自定义动效和明确指定的后期改版优先。先检查可复用原片，再做后期；不要把可视化改动直接等同于免重生成。浏览器渲染组件未就绪时可能使用基础字幕图解。

## Agent：直接选用或学习

每个分镜各做三个决定：观众需要理解什么关系，如何画清楚，再选用哪套视觉语言。知识讲解、演示讲解的智能自由编排都能编辑要点卡、数字卡、对比、柱状、折线、饼图、进度、流程、关系、组织、分支、时间轴、步骤和重点标注。例如「分工」画成组织图，「满位怎么办」用分支汇合；若讲的是开伞时连杆的运动，按真实音轨自制可定位动画更合适。既可以混合使用，也可以只用一种。模板不决定题材。

用 `inspect` 核对实际挂载的内容。内置图解采用音轨后可用 `preview_graphic` 预演；原创动效按 `scene_brief` 的时长与安全区制作。外部动画或视频存在时优先播放它，移除后再显示图解。PPT 中的数字、单位与所引页面对应。

允许 Agent 自由创作时，推荐使用知识讲解或演示讲解的「智能自由编排」。Agent 可以从零写 HTML 动画，也可以只借鉴模板的字体、动效或配色。将动画用于图解或人物旁注，保留的 PPT 原页单独展示。先用实际旁白预演。你可在采用配音时授权助手检查动效并继续生成；也可要求逐镜确认。

在应用目录运行 `node agent.mjs templates`。MCP 工具为 `avatar_templates`。不需要运行服务或模型。按需传下面的 JSON（CLI 用 `node agent.mjs templates --file request.json` 或 `node agent.mjs templates -` 从标准输入读取）。

```json
{"ui":"zh","id":"glass-v1","source":true}
```

1. 用户想挑选时传 `{"gallery":true,"ui":"zh"}`，展示返回的全部图册；按图上编号匹配 `id`，不要用序号推算。自动推荐时先用 `{}` 列目录，按论证和受众选择。只有需要再设计时才读取源码。用 `variant` 可选返回的示例文件名，不能传任意路径。
2. 在 `guide`、`creative_guide`、`create` 的其他必填字段外传 `"graphicStyle":"glass-v1","themeScope":"show"`。仅图解使用 `"themeScope":"graphics"`。整片主题需 `capabilities.themePackaging` 为 1；旧服务即使能列出模板也要先在空闲时由用户重启。栏目可保存这两个字段。
3. 例如讲“为什么删掉文件还能找回”：可取玻璃折射边缘、暗字和浮层的层级关系，用文档从列表移入回收站的动作解释。不要把范例的三栏、文案或数字也照抄过来。需要原创动效时，走 [项目 Skill 的验收流程](skills/avatar-studio/SKILL.md)，逐段依据实际音轨和安全区创作。

## English

Choose the relationship, the drawing and the visual language independently. Explainers and Studio presentations offer key points, numbers, comparisons, bars, lines, pie, progress, flow, relationships, org charts, branches, timelines, steps and highlights. Show responsibilities as a tree, alternatives as branches and a moving umbrella linkage with custom animation. Mix formats shot by shot.

Check actual bindings with `inspect`. Use `preview_graphic` after audio approval or create original timed art from `scene_brief`. Attached animation or footage takes precedence; removing it restores the diagram. Match figures and units to the cited slides.

**Choose from 22 built-in templates or let your agent design original motion graphics.** [Find a theme by use case](#22-templates).

In chat, ask the agent to choose, show all looks or follow your style brief. Send a number from the gallery: [page 1](docs/gallery-en-1.jpg), [page 2](docs/gallery-en-2.jpg).

Use an explainer or a free-form presentation for original animation. Your agent can author HTML from scratch or borrow typography, motion or colors from a template. Use custom art for a diagram or presenter callout and show any original slide separately. At narration review you can delegate visual checks and authorize rendering, or ask to review each shot.

Select **Visual theme** for an explainer or presentation. Switch to **Framed PPT** to see a sample without sharing your slides. In existing projects click the theme by the title to preview, apply, cancel or undo. New projects use Folio · Whole video. Earlier projects and series keep their settings.

**Whole video** adapts to each layout: a presenter ring on slide-first shots, an inset frame on presenter-first shots, and a background, page number and available heading on balanced splits. Portrait mode keeps a separate caption lane. AI layout selection retains slide order and artwork. Free-form direction can reorganize content and use matching graphics and callouts. Explainers use matching native graphics, captions and entrances. Caption timing, translations and explicit warm or high-contrast styles are preserved. Choose **Graphics only** to keep prior framing and captions.

- Styles affect native boards, safe-area callouts and newly imported text-only web graphics. They do not repaint slide images, adopted custom artwork, exported videos or the presenter background. Manual edits and script-only projects are unchanged.
- Samples illustrate the visual language. Production adjusts to text length, captions, speech and safe areas. News and finance examples use demo data, not live feeds. Glass uses Mint C; other sample variants are references. Explicit revisions and custom artwork take precedence. Check reuse before rendering. Without a compatible browser runtime, basic text graphics may appear instead.
- Use `node agent.mjs templates` or MCP `avatar_templates` offline. For user selection pass `{"gallery":true,"ui":"en"}` and show every page. Match the printed number, not the list position. For recommendations browse with `{}`, then request one design with `{"id":"glass-v1","ui":"en","source":true}`. CLI accepts `--file request.json` or `-` for stdin. Optional `variant` must be a returned sample filename.
- Supply `graphicStyle` and `themeScope` alongside required inputs on `guide`, `creative_guide` and `create`. Use `show` for a video theme (requires `capabilities.themePackaging:1`) and `graphics` for graphics alone. The offline catalog does not imply server support. Save both settings in a series; restart only with permission when idle.
- Borrow typography, hierarchy and motion, not sample claims. For example, use refractive layers and a moving document to explain a recycle bin rather than copying the sample's three-column comparison. Follow the [bundled Skill](skills/avatar-studio/SKILL.md) to author, review and adopt per-scene animation.

## 22 templates

**22 套内置模板速查。** 按编辑器顺序排列。选模板不需要模型，名称旁的例子只是建议。让 Agent 按 ID 选用时，将最后一列的值传给 `graphicStyle`。

Listed in editor order. Choosing a theme needs no model. The examples are suggestions, not topic restrictions. Agents can pass the ID in the last column as `graphicStyle`.

| 视觉主题 · Visual theme | 适合怎样的内容？ · Try it for | ID |
|---|---|---|
| Folio · 杂志拼贴 / Folio · Collage | 用票签圈出价格差 / Highlight a price gap with ticket stubs | `folio-v2` |
| Editorial · 简约深色 / Editorial · Dark | 连续讲解多张趋势图 / Walk through a series of charts | `editorial-v1` |
| Press · 艺术月刊 / Press · Art journal | 用大标题切入下一章 / Open a new chapter with a headline | `press-v1` |
| Orbit · 光轨 / Orbit · Light trails | 串联几个关联概念 / Connect related ideas | `orbit-v1` |
| Toy · 立体玩具 / Toy · Sculpted | 逐步拆解入门操作 / Teach a beginner’s first steps | `toy-v1` |
| Ink · 水墨 / Ink · Brushwork | 突出一句引文 / Spotlight a quotation | `ink-v1` |
| Arcade · 像素街机 / Arcade · Pixel | 将学习进度分成关卡 / Show progress as levels | `arcade-v1` |
| Signal · 撞色海报 / Signal · Poster | 对照两种观点 / Contrast two claims | `signal-v1` |
| 白刻绿 · 深绿白字 / Evergreen · White relief | 用图标概括栏目要点 / Summarize a recurring segment with icons | `evergreen-v1` |
| 钴蓝快切 / Rush · Cobalt | 快速回顾本周更新 / Recap a week of updates | `rush-v1` |
| 液态玻璃 · 薄荷 C / Glass · Mint C | 在汇报中分层展示方案 / Present a proposal in layers | `glass-v1` |
| 律动 · 酸绿 / Pulse · Rhythm | 配合重音打出关键词 / Punctuate spoken keywords | `pulse-v1` |
| 竞速 · 橙黑 / Speed · Kinetic | 揭晓性能对比结果 / Reveal benchmark results | `speed-v1` |
| 原色纸 · 无印 / Quiet · Natural paper | 梳理读书笔记 / Organize reading notes | `quiet-v1` |
| 拼色积木 / Build · Color blocks | 讲清系统各部件的关系 / Explain how parts fit together | `build-v1` |
| 拆解 · 口播旁注 / Insight · Host notes | 在人物旁标出转折点 / Mark a turning point beside the presenter | `insight-v1` |
| 实验室 · 交互 / Lab · Interaction | 对比点击前后的状态 / Compare a control before and after a click | `lab-v1` |
| 立体舞台字 / Stage · Dimensional | 用一句话收束演讲 / Close a talk with one takeaway | `stage-v1` |
| 黄框图解 / Field · Yellow frame | 圈定画面中的观察对象 / Frame a detail worth noticing | `wild-v1` |
| BBA · 综合新闻 / BBA · News | 播报已核实的简讯 / Present a verified news brief | `world-v1` |
| BubuAvatar · 财经 / BubuAvatar · Markets | 解读有来源的财报数字 / Explain figures from a financial report | `ticker-v1` |
| 霓虹终端 · 赛博朋克 / Neon · Cyber terminal | 展示游戏机制或工具参数 / Explain a game mechanic or tool setting | `neon-v1` |
