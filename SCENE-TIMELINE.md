# 布布 AI 数字人 · 片段时间轴与动画素材 / Bubu AI Avatar · Segment timeline and animation assets

## 中文

**只改一句话？** 修改台词后，在时间轴上选中该段，更新并确认配音，再单独生成这一段。用本机 ComfyUI 和 H3 重做人物画面，无需付费云视频 API，也不消耗云视频生成 Token。若另外请 AI 改稿或编排，所选服务可能收费。[查看 Windows 和显卡要求](SYSTEM-REQUIREMENTS.md)。

自由编排、稿件口播、演示讲解和知识讲解共用等宽时间轴。箭头只翻动可见卡片，选中卡片才切换编辑；悬浮卡片或点状态图标看摘要。只有选中的片段创建编辑区，视频预览按需打开；切段会停止并释放。

筹备和制作不会同时展示两条时间轴。应用分镜时，把当前选中段交给制作区；打开已应用的项目，默认回到制作区。演示讲解的制作模式在第一次应用时固定。可以查看课件与讲稿、继续调整同模式内的内容；要采用另一种全片模式，请新建演示项目。固定左右分屏仍可独立交换人物与课件。

动画入口在知识讲解的「全屏图解」或「主持人＋图解」，以及自由编排的「讲解」片段。支持 MP4、WebM、MOV 和不超过 2 MB 的自包含 UTF-8 HTML。可设置开始、结束；比片段短可停在末帧或循环选区，比片段长需缩短选区，程序不会改速。素材原声不进入成片。

上传 HTML 后，点「预览素材」会在隔离的本机浏览器生成一个可拖动的 MP4，不会在编辑器中执行上传的网页。普通自动播放或循环页面可录制；依赖点击推进、外部链接或独立资源文件的网页不在首版范围内。单次预览最多 15 秒。若希望从第 15 秒之后开始，HTML 应提供下面的时间轴接口。

「片段制作」里可用片段操作菜单插入、复制、拆分或移动片段；知识讲解的文案请回到分镜修改。「多选」支持配音、按所选片段生成和部分批量编辑。局部批次列在「历史任务」，不替换「全片验收」的整片。撤销和重做只针对本次编辑的草稿，不能撤销已提交的任务；更换任务或重新加载后会清空撤销历史。文本框内保留系统原生快捷键。

「表演」可填写偏好，AI 建议须确认才会应用。右侧预览可对照定妆照、人物原片和合成效果；有多个可用候选时可以 A/B 比较。「单段成片」用于检查或生成当前段。只改字幕、版式或动画且人物与音轨匹配时，选择「只重新合成本段」可以保留已验收的人物。若素材丢失，操作会停止，不会自动重新生成人物。「生成并拼接全片」会按确认框重新生成未指定复用的口播。

## English

**Changed just one line?** Select that segment, update and approve its narration, then regenerate only that take. With H3 and ComfyUI running locally, a retake needs no paid cloud video API and uses no cloud video generation tokens. Optional AI rewriting or planning may cost extra. [Check Windows and GPU requirements](SYSTEM-REQUIREMENTS.md#english).

Free-form, script narration, presentation and explainer projects share the same equal-width timeline. The arrows page through cards without changing the current scene. Hover or select the status icon for a text summary. Only one scene editor is mounted; previews open on demand and are released when you switch scenes.

Planning and production never show two timelines together. Applying a plan carries the selected segment into production. Applied projects open in production by default. A presentation's layout mode locks on first application; slides and scripts remain editable within the same mode. Create a new presentation to use a different overall mode. A fixed split can still swap the presenter and slides.

Choose a full-screen visual or presenter-with-visual explainer scene, or the lecture mode in a free-form project. Upload MP4, WebM, MOV or a self-contained UTF-8 HTML document no larger than 2 MB. Set an in and out point. Short material can hold its last frame or loop the chosen range; overlong material must be trimmed. Speed does not change and the scene keeps its narration.

HTML previews are rendered in an isolated local browser and played as MP4s, never as uploaded live web pages. Autoplay and looping pages can be recorded. Externally loaded resources, separate companion files and click-driven playback are out of scope. Each preview lasts up to 15 seconds. For in points past second 15, implement the timeline interface below.

In Segments, open the segment actions menu to insert, duplicate, split or move clips. Edit explainer dialogue in the storyboard. Select multiple clips for voice generation, rendering and compatible bulk edits. Partial batches are listed in History, not as full videos in Review. Undo and redo apply to this editing session only, not to submitted jobs. Job changes and reloads can clear undo history. Text inputs retain native shortcuts.

Add an optional preference under Acting and review the AI suggestion before applying. Compare the portrait, raw presenter and composite on the right; A/B comparison becomes available with multiple usable takes. Use Takes to generate or review a single segment. If only captions, layout or animation changed, Recompose segment keeps the approved presenter and track. Missing footage stops the request rather than falling back to generation. Rendering the full movie generates new presenter takes unless reuse is explicitly selected.

## HTML 时间轴接口 / HTML timeline contract

The metadata is optional. It can name multiple ranges without requiring the page to stop playing.

~~~html
<script type="application/json" id="avatar-animation">
{"duration":8,"windows":[{"title":"Route comparison","start":1,"end":6}]}
</script>
<script>
window.avatarAnimation = {
  seek(seconds) {
    // Draw the exact frame at the specified source time.
    drawScene(seconds);
  }
};
</script>
~~~

Use a 1280×720 or responsive design. Put styles, scripts and assets directly in the HTML; the renderer has no external network access.

## 用自己的动画和双语字幕 / Custom animation & bilingual subtitles

1. 在知识讲解的「主持人＋图解」选择[三杯爆米花示例](examples/popcorn-overlay.html)。请用 6.5 秒以上的口播，或缩短素材区间。默认「自动避开人物」适合普通视频与有底色的图解。这个示例专为居中人物设计，选「全画幅透明叠加」，先在棋盘格上预览，再合成片段检查人脸和字幕。白色背景不会自动变透明。
2. 「素材开始 / 结束」选取源动画；「入场 / 消失」决定在本段何时可见。比如取素材第 2–5 秒，在本段第 1–4 秒播放。窗口短会截断，长则停帧或循环，不会变速。一个片段可挂一份 HTML，内部可以同时画多个图形。
3. 采用音轨后，在字幕编辑里逐条填「译文（可选）」，不填仍是单语。不会自动翻译或朗读第二行。Agent 也可提供译文。改后期时先检查是否可复用；网页中已打开的项目先保存再交给 Agent，接手时重新打开最新草稿。

1. In a presenter-with-visual explainer, load the [three-cup example](examples/popcorn-overlay.html). Use at least 6.5 seconds of narration or trim the source. Keep Auto for regular clips. This example expects a centered presenter: choose Full-frame alpha. Check the source on the checkerboard, then check the presenter and subtitles in a composed take. A white background will remain white.
2. Source start/end trim the animation. Show from / Hide at set visibility within the segment. E.g., play source seconds 2–5 at segment seconds 1–4. A shorter window clips the animation; longer windows hold or loop. One HTML file may draw several elements at once.
3. After approving the audio, add an optional second line per cue. The editor does not translate it or speak it for you. Save before handing a project to an agent; reopen the latest draft to resume manual editing.

**CLI / MCP** · `inspect` → `edit` → `report` → `render` → `inspect` → `srt`. 传绝对路径；使用自己项目的实际修订号。Use local absolute paths, one-based scene numbers and the latest revision. Source preview does not require inference.

## 栏目交接 / Series handoff

在项目库点「栏目模板」新建或管理栏目；编辑已有项目时可点「存为栏目」。模板只引用数字人库中的造型和可选音色，不复制个人素材、动作视频、旧台词、选题、授权、旧任务或已试听音轨。修改或移除模板不改已创建的项目。「新建一期」只开独立草稿，不会开始推理。单段试听可改语气，批量制作使用本栏目默认语气；已编辑的分段字幕样式优先于栏目默认样式。

在安装目录运行 `node agent.mjs shows --language zh`，从结果中选择栏目，再以 `node agent.mjs shows --file chosen.json` 读取设置。文件格式为 `{"showId":"<实际编号>","showRev":1,"ui":"zh"}`，版本号以列表为准。把返回的 `createDefaults` 展开成 create 输入字段，补上本期标题、脚本或演示文件；按本期单独确认素材权利和定妆照。MCP 使用 `avatar_shows` 和 `avatar_create`。若栏目已更新，重新读取并核对设置；栏目版本不是项目的 rev。

Create or manage a template under Projects → Series templates, or use “Save as series” in an existing project. Templates reference a saved look and optional voice. They do not copy media, motion clips, dialogue, topics, approvals, jobs or accepted audio. Editing or removing a template never changes existing projects. “New episode” opens a separate draft without inference. Batch speech follows the preset delivery; individual auditions and edited caption tracks can override their defaults.

Run `node agent.mjs shows --language en`, then `node agent.mjs shows --file chosen.json` with `{"showId":"<actual ID>","showRev":1,"ui":"en"}` using the listed revision. Spread the returned `createDefaults` into the create input and add this episode’s title and script, scenes or deck. Confirm rights and portrait separately for each episode. The MCP equivalents are `avatar_shows` and `avatar_create`. If the series changed, re-read it and verify the settings. The series revision is independent of the project rev.

栏目编辑可另存片头、片尾（各不超过 30 秒）及静态 Logo。只有在整片完成后选择「导出栏目版」才会执行。片头片尾等比补边，缺音轨补静音，角标只出现在正文。导出目录为数据根目录下的 `show-exports`，原片与原字幕不变，外挂字幕另行推迟 `offsetSeconds` 秒。

Add optional intro/outro clips (≤30 s each) and a still logo in Series templates. Choose **Export series edition** on a completed full cut. Clips are fitted without stretching, missing audio is padded with silence, and the logo appears over the main program only. The new MP4 is in `show-exports` under the data root. Original media and SRT stay intact. Shift separate subtitles by `offsetSeconds`.

## Agent 原生导演 / Native direction

在安装目录运行 `node agent.mjs capabilities --language zh`；只检查协议连接。用 `doctor` 核对后台，`report` 核对台词、素材和复用条件。MCP 工具加前缀 `avatar_`。默认由自己的 Agent 创作，不需要为工作室再配语言模型；Agent 自身可能需要联网并收费。网页发起的 AI 创作、另行授权的 direct / rehearse 不属于这条路径。

1. `guide` 选型，`creative_guide` 获取规范。知识讲解用 `type:explainer`，PPT 用 `type:presentation`、`mode:studio`。先创建，再按返回的页面 `apply` 分镜；仅重绘图解支持自定义动画。一个镜头可引用 1–4 页，每页要有连续引文。原始幻灯片仍可单独出镜。
2. 明确批准肖像、授权和声音。按 `next_step` 提示，用最新 projectId、rev、scene 调用 `scene_brief`。跟着实际旁白时间点（毫秒）制作独立 HTML，入口 `window.avatarAnimation.seek(t)` 的 t 是绝对秒数。
3. `submit_art` 同时提交该段标识、briefId 和 html 源码（或 animationHtml 本地绝对路径）。工作室本地预演，不自动采用。把返回的 **previous** 传给 `review_art`；只有确认后才用同一个 previous 调用 `adopt_art`。断线用 `last_art` 恢复。只要修改了草稿，就用新 rev；原始音轨、版式、出处变化后重新取任务书。片段之间用 `next_step` 交接。用 visualReview 对照分镜，内置图解可以 preview_graphic 预演。核对信息、关系和时序后再做整片预检。
4. 预演使用静态定妆照，不代表最终动作。检查预演内容和数据；文字出处校验不能证明自写动画里的每个数字都正确。只有在用户授权并且预检就绪后才执行正式制作。

Run `node agent.mjs capabilities --language en` from the installation folder. It checks protocol availability only. Use `doctor` for the backend and `report` for production readiness. Prefix commands with `avatar_` in MCP. Use your own agent by default; its own connectivity and fees still apply. Web AI generation and optional Codex delegation (direct / rehearse) are separate.

1. Choose a template with guide. Ask creative_guide for type explainer or presentation. For a deck create in studio mode, read the returned pages, then apply. Group 1–4 pages with an exact quote from each. Custom animation augments redesigned graphics only. Show an original slide in its own scene.
2. Confirm rights, portrait and audio. Follow next_step. Request scene_brief with projectId, latest rev and scene. Cues use milliseconds; window.avatarAnimation.seek(t) takes absolute seconds.
3. Use submit_art with those fields, briefId and either html or the absolute local animationHtml path. Pass its **previous** value to review_art. Recover interrupted previews with last_art. Only after explicit review pass that same previous to adopt_art. Refresh revisions and obtain a new brief after changes. Use next_step between scenes. Check visualReview and rehearse native charts with preview_graphic. Verify the intended relationships and timing before report.
4. The rehearsal uses a still portrait. Verify timing, facts and visible figures manually; citations do not validate pixels. Preflight the full project before any authorized render.

### 直接挂载已有素材 / Attach existing art

~~~json
{"projectId":"<projectId>","rev":3,"scene":1,"patch":{"animationHtml":"C:/Bubu-AI-Avatar/examples/popcorn-overlay.html","animation":{"start":0,"end":6.5,"layer":"transparent","fit":"hold"}}}
~~~

`node agent.mjs edit --file edit.json` · `node agent.mjs help --language zh` · `node agent.mjs help --language en`. `avatar_preview` and `avatar_edit` use the same fields. Animation times are seconds; `captionTrack.cues` use milliseconds. Re-check `postOnly` after every edit. 如仅授权后期，预检要求重新推理时必须先停下并征求同意。
