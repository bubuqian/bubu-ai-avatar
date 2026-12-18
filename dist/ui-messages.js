// UI copy only. These IDs are not persisted in project recipes or used as model inputs.
const rows=`
app.name¦布布 AI 数字人¦Bubu AI Avatar
app.title¦布布 AI 数字人 · 本地视频生成器¦Bubu AI Avatar · Local Video Generator
app.intro¦从定妆到成片¦From reference portrait to finished video
app.introHint¦视频在本机生成，无需付费调用云端视频模型 API，也不消耗云视频生成 Token。¦Your PC generates the video. No paid cloud video API or cloud video generation tokens needed.
app.planningCost¦如果选用 AI 写稿或编排服务，服务商可能另行收费。¦Optional AI scripting or planning services may charge separately.
app.production¦固定生产版¦Production baseline
app.healthChecking¦正在检查 ComfyUI¦Checking ComfyUI
app.preflight¦兼容性检查¦Compatibility check
app.uiLanguage¦界面语言¦Interface language
common.close¦关闭¦Close
common.refresh¦刷新¦Refresh
common.retake¦重新生成¦Regenerate
common.previous¦上一页¦Previous
common.next¦下一页¦Next
common.or¦或¦or
shows.changed¦栏目已更新或删除，请刷新列表再试。¦The series changed or was removed. Refresh the list and try again.
shows.invalid¦请检查栏目名称、类型和参数。¦Check the series name, type and settings.
shows.look¦栏目对应的造型已不可用，请编辑栏目重新选择。¦This look is unavailable. Edit the series and select another.
shows.center¦竖屏演示请使用居中定妆照。¦Choose a centered portrait for stacked slides.
shows.home¦栏目模板¦Series templates
shows.export¦导出栏目版¦Export series edition
shows.media¦请检查片头和片尾（每段最长 30 秒）或静态标志（最大 32 MB）。¦Check the intro and outro (30 s max each) or still logo (32 MB max).
shows.source¦请选择当前项目已完成的整片，若版本已变请刷新。¦Select a completed full video from this project. Refresh if its version changed.
shows.render¦导出未通过。请检查磁盘、媒体编码及 FFmpeg，原成片未改动。¦Export failed. Check storage, codecs and FFmpeg. The source video is unchanged.
shows.busy¦另一个栏目正在导出，请等待完成。¦Another series export is in progress. Please wait.
shows.rights¦请确认使用栏目素材的权限并明确同意另存导出。¦Confirm that you have rights to the series media and want a separate export.
shows.save¦存为栏目¦Save as series
shows.unavailable¦栏目功能尚未就绪。更新后请重启工作室并刷新网页。¦Series templates are unavailable. After updating, restart the studio and reload.
common.language¦语言¦Language
common.mandarin¦普通话¦Mandarin
common.english¦英语¦English
common.layout¦版式¦Layout
common.audioLang¦台词语言¦Spoken language
common.noImage¦暂无图片¦No image yet
common.original¦查看原图¦View original
common.pending¦尚未验收¦Not approved yet
common.reset¦恢复默认¦Restore defaults
settings.title¦通用设置¦Settings
updates.title¦应用更新¦App updates
updates.mode¦启动时¦At startup
updates.ask¦更新前询问我¦Ask before updating
updates.auto¦静默更新¦Update silently
updates.off¦不自动检查¦Manual checks only
updates.interval¦检查间隔¦Check interval
updates.day¦每天¦Daily
updates.week¦每 7 天¦Every 7 days
updates.month¦每 30 天¦Every 30 days
updates.note¦工作室和 Agent 共用此设置。定期检查 GitHub 正式版，只在启动前安装。手动检查不会安装或重启。¦Studio and agents share this setting. Stable GitHub releases are checked periodically and installed only before startup. A manual check never installs or restarts anything.
updates.manualNote¦工作室和 Agent 启动时都不会检查更新。手动检查只查询 GitHub 正式版，不会安装或重启。¦Neither Studio nor agents will check at startup. A manual check only looks up stable GitHub releases. It won’t install anything or restart Studio.
updates.confirm¦开启静默更新？今后从工作室或 Agent 启动时，可自动下载并安装经校验的 GitHub 正式版，不再逐次询问。只替换程序文件，不改项目、配置或模型。¦Enable silent updates? When you or an agent start Studio, it can download and install verified stable GitHub releases without asking again. Only app files change, not projects, settings or models.
updates.check¦立即检查¦Check now
updates.retry¦重读设置¦Reload settings
updates.version¦已安装 v{version}¦Installed v{version}
updates.checked¦上次检查：{date}¦Last checked: {date}
updates.reading¦正在读取更新设置…¦Reading update settings…
updates.checking¦正在检查 GitHub 正式版…¦Checking for stable GitHub releases…
updates.saving¦正在保存更新设置…¦Saving update settings…
updates.saved¦更新设置已保存。¦Update settings saved.
updates.error¦无法确认更新设置。请重新读取后再试。¦Could not verify update settings. Reload the settings and try again.
updates.foreign¦此页面已连接到另一套工作室，无法更改设置。请从原安装目录重新打开。¦This tab now points to a different installation. Reopen Studio from the original folder to change settings.
updates.available¦发现正式版 v{version}。¦Stable release v{version} is available.
updates.nextAsk¦下次启动前会询问是否更新。¦You’ll be asked before the next launch.
updates.nextAuto¦下次启动前会尝试自动更新。¦An automatic update will be attempted before the next launch.
updates.nextOff¦如需在启动时更新，请改为“更新前询问我”或“静默更新”。¦To update at startup, choose “Ask before updating” or “Update silently”.
updates.current¦未发现更新的正式版。¦No newer stable release found.
updates.offline¦暂时无法连接 GitHub。可以继续创作，稍后再检查。¦Can’t reach GitHub. You can keep working and check again later.
updates.unsupported¦开发目录或缺少发行清单的安装不支持原地自动更新，请使用官方 Windows 发行包。¦In-place updates require an official Windows package. Development folders and installations without a release manifest are not supported.
updates.unverified¦未找到可校验的同版别安装包，未安装更新。¦No verifiable package for this edition was found. Nothing was installed.
updates.failed¦上次更新未完成。请检查可用空间和程序文件，再试一次。¦The last update didn’t finish. Check free space and application files before retrying.
updates.updated¦已在启动前完成更新。¦Updated before startup.
updates.deferred¦已推迟更新，可继续使用当前版本。¦Update postponed. You can keep using this version.
ai.unlisted¦不在目录中¦Not in list
ai.missingCli¦上次保存的模型不在当前目录中，请重新选择或先测试。¦The saved model is not in the current list. Choose another one or test before use.
ai.connection¦AI 连接¦AI connection
ai.service¦API 地址（Base URL）¦API base URL
ai.compatible¦OpenAI / 兼容 API¦OpenAI / compatible API
ai.protocol¦接口协议¦Protocol
ai.auto¦自动识别¦Automatic
ai.compat¦兼容模式 · 按提示返回 JSON¦Compatibility · prompted JSON
ai.local¦LM Studio 原生¦LM Studio native
ai.token¦访问令牌（Token）¦Access token
ai.model¦模型¦Model
ai.manual¦手动填写模型 ID¦Enter model ID
ai.choose¦选择模型¦Select a model
ai.effort¦推理强度¦Reasoning effort
ai.default¦模型默认¦Model default
ai.on¦开启思考¦Thinking on
ai.off¦关闭思考¦Thinking off
ai.refresh¦刷新模型¦Refresh models
ai.test¦测试连接与编排¦Test connection & planning
ai.checkNote¦测试会用内置短句请求一次表演编排，可能消耗额度。不会发送项目内容。¦The test uses one sample performance request and may consume quota. No project content is sent.
ai.tokenHint¦只保留在当前页面；更换地址或刷新后需重填。无鉴权服务可留空。¦Kept on this page only. Re-enter after changing the URL or reloading. Leave blank for an unauthenticated service.
ai.lan¦HTTP 不加密，只用于可信的本机或局域网服务。¦HTTP is unencrypted. Use only with a trusted local or LAN server.
ai.loaded¦已加载¦Loaded
ai.discovering¦正在读取可用模型…¦Fetching models…
ai.testing¦正在用内置短句测试表演编排…¦Testing performance planning with a sample line…
ai.success¦表演编排校验通过 · {engine}¦Performance check passed · {engine}
ai.found¦读到 {n} 个模型 · {source}¦Found {n} models · {source}
ai.hint¦推理档位按模型名称推测，服务未声明。请测试确认。¦Efforts inferred from the model name, not confirmed by the service. Test to verify.
ai.unknown¦接口未声明推理档位。建议保持默认，其他选项未经验证。¦The endpoint does not report reasoning support. Use the default or test an unverified override.
ai.noEffort¦该模型没有可调的推理档位。¦This model has no configurable reasoning levels.
ai.changed¦地址已更改，请重新填写 Token。¦Address changed. Re-enter the token.
ai.special¦这个档位适用于长任务，短编排可能超时。建议先测试。¦This level is intended for long tasks. Test first; the request may time out.
ai.cliNote2¦使用本机 Codex 登录。模型与推理强度用于 AI 编排和可选的看图复核，不改变视频模型。¦Uses your local Codex sign-in. These settings affect AI planning and optional visual review, not the video model.
ai.settingsChange¦模型设置已变化，请重新编排。¦Model settings changed. Plan again.
ai.badUrl¦请填写有效的 API 地址。公网须用 HTTPS；HTTP 仅支持本机和局域网 IP。地址不能带凭据、查询或片段。¦Use HTTPS, or HTTP on localhost or a private IP. Do not include credentials, query parameters or fragments.
ai.badKey¦请填写有效的 API Token。¦Enter a valid API token.
ai.badProtocol¦请选择支持的 API 协议。¦Select a supported API protocol.
ai.badModel¦请选择或输入有效的模型 ID。¦Select or enter a valid model ID.
ai.badEffort¦当前协议不支持所选的推理强度。¦The selected reasoning effort is not supported by this protocol.
ai.timeout¦接口请求超时，请检查服务或尝试降低推理强度。¦The request timed out. Check the server or try a lower reasoning effort.
ai.network¦访问接口失败。请检查地址、网络和证书；不跟随重定向。¦Cannot reach the API. Check the URL, network and certificate. Redirects are not followed.
ai.incompatible¦服务不接受这些参数。请检查模型和推理强度，或尝试兼容模式。¦The server rejected these settings. Check model and effort, or try compatibility mode.
ai.auth¦认证失败（401），请检查 Token。¦Authentication failed (401). Check the token.
ai.forbidden¦服务拒绝访问（403），请检查模型权限。¦Access denied (403). Check model permissions.
ai.missing¦找不到接口或模型，请检查地址、协议和模型 ID。¦Endpoint or model not found. Check the base URL, protocol and model ID.
ai.limit¦超出配额或限速（429），请稍后再试。¦Quota or rate limit reached (429). Try again later.
ai.upstream¦服务未能完成请求，请检查服务状态。¦Request failed. Check server status.
ai.invalidReply¦接口没有返回可用的 JSON 数据，请确认协议。¦The server did not return usable JSON. Check the selected protocol.
ai.incomplete¦模型未完成输出，请重试或降低推理强度。¦The model did not finish. Try again or reduce reasoning effort.
ai.refused¦模型拒绝了请求，请检查输入内容。¦The model refused the request. Check the input.
ai.noModels¦没有发现可选的文字模型，可手动填写模型 ID。¦No text models found. You can enter a model ID manually.
ai.cliMissing¦未找到 Codex CLI。使用网页 AI 时，请在 PATH 或 AVATAR_CODEX_BIN 指定 CLI 后重启应用。也可改用 API 或本地规则。¦Codex CLI not found. For in-app AI, add the CLI to PATH or set AVATAR_CODEX_BIN and restart. Alternatively, choose API or local rules.
ai.cliTimeout¦读取 Codex CLI 模型超时，请稍后重试。¦Listing Codex CLI models timed out. Try again shortly.
ai.cliUnavailable¦未能读取 Codex CLI 模型列表，请检查 CLI 版本和登录状态。¦Could not list CLI models. Check your CLI version and sign-in.
ai.invalidTest¦模型已回复，但结果未通过片段表演校验。请尝试其他模型或协议。¦The model replied, but failed the performance check. Try another model or protocol.
ai.cliFail¦CLI 请求未完成，请检查登录、额度及所选模型和推理强度。¦CLI request failed. Check login, quota, model and reasoning effort.
ai.invalidFrames¦预演截图无效。最多 8 张 JPEG，合计不超过 6 MB。¦Invalid preview frames. Use up to 8 JPEGs totaling at most 6 MB.
ai.visionUnsupported¦当前接口或模型无法处理预演截图，请选支持图片的模型和 Responses 或 Chat 协议。¦This model or endpoint could not process previews. Use a vision model over Responses or Chat.
ai.busy¦已有 AI 请求正在进行，请稍后再试。¦Another AI request is running. Try again soon.
settings.connection¦OpenAI 连接¦OpenAI connection
settings.uses¦用于网页内的 AI 导演、讲稿分段、演示讲解、表演编排和提示词翻译。直连的 Agent 使用自己的模型，不读取这里的设置或密钥。¦Used by AI Director, script segmentation, presentation planning, performance direction and prompt translation in the web app. Directly connected agents use their own models, not these settings or keys.
settings.provider¦连接方式¦Connection method
settings.localCodex¦本机 Codex CLI¦Local Codex CLI
settings.rules¦关闭 AI，仅用本地规则¦AI off · local rules only
settings.effort¦CLI 推理强度¦CLI reasoning effort
settings.defaultEffort¦默认（沿用 CLI 默认）¦Default (use CLI setting)
settings.xhigh¦xhigh（深度推理）¦xhigh (deep reasoning)
settings.effortHint¦多页 PPT 或复杂讲稿可选 xhigh，通常等得更久，也可能占用更多 Codex 用量。不影响视频生成模型。¦Use xhigh for large decks or complex scripts. It can be slower and use more of your Codex allowance. It does not change the video model.
settings.keyPlaceholder¦只在此页面填写，不保存¦Enter here · not saved
settings.model¦API 模型¦API model
settings.modelPlaceholder¦留空使用默认模型¦Leave blank to use the default model
settings.clear¦清除 Key¦Clear key
settings.privacy¦表演优化和提示词翻译不发送图片。AI 导演会提交创作要求、相关文字、时间点和所需的动画代码。仅在你同意看图复核时，才会向所选 AI 服务发送可能含人脸的预演截图。不会发送原始音视频文件。¦Performance direction and prompt translation send no images. AI Director sends the brief, relevant text, timing and any animation code needed. Only with your permission for visual review will the selected AI service receive preview frames, which may show faces. Original audio and video files are not sent.
project.back¦返回项目库¦Back to projects
project.current¦当前项目¦Current project
project.library¦项目库¦Projects
project.libraryHint¦新建视频项目，或继续编辑已有草稿。项目和生成记录都保存在本机。¦Start a video project or continue an existing draft. Projects and generation history stay on this computer.
project.new¦新建项目¦New project
project.name¦项目名称¦Project name
project.nameExample¦例如：静摩擦力与动摩擦力¦e.g. Static vs. kinetic friction
project.type¦选择制作类型¦Choose a project type
project.graphicStyle¦图解风格¦Graphic style
project.themeStyle¦视觉主题¦Visual theme
project.themeChange¦更换项目视觉主题¦Change visual theme
project.themeScope¦应用范围¦Apply to
project.themeShow¦整片主题¦Whole video
project.themeGraphics¦仅图解¦Graphics only
project.themeSlidesHint¦六种版式都可用，包括 AI 编排。统一画中画、幻灯片浮层、分屏、字幕、入场、转场和内置图解的风格。不重绘 PPT / PDF 原页，不改人物或自定义动画。¦All six layouts, including AI Director, share a theme for picture-in-picture, slide insets, split screens, captions, entrances, transitions and graphics. Original slides, presenter footage and custom animations stay intact.
project.themeExplainerHint¦内置图解、字幕、入场和转场统一风格。人物、旁白和自定义动画保持不变。¦Match built-in graphics, captions, entrances and transitions. Presenter footage, narration and custom animations stay intact.
project.themeGraphicsHint¦只改变内置图解。人物、字幕、转场和自定义动画保持不变。¦Style only built-in graphics. Presenter footage, captions, transitions and custom animations stay unchanged.
project.themeSample¦风格样片¦Style sample
project.themeFramed¦PPT 包装¦Framed PPT
project.themeFrameSample¦PPT 包装示例，未使用项目素材¦Framed slide preview with sample content
project.graphicFolio¦Folio · 杂志拼贴（默认）¦Folio · Magazine collage (default)
project.graphicEditorial¦Editorial · 简约深色¦Editorial · Minimal dark
project.graphicHint¦用于内置图解和新导入的网页文字。原始幻灯片和自定义动画保持不变。¦Applies to built-in graphics and newly imported web text. Original slides and custom animations stay unchanged.
project.graphicCount¦共 {n} 款¦{n} styles
project.graphicPrev¦上一款风格¦Previous style
project.graphicNext¦下一款风格¦Next style
project.graphicSample¦风格样片，使用示例内容¦Style preview with sample content
project.graphicChange¦更换项目图解风格¦Change project graphic style
project.graphicApply¦应用到项目¦Apply to project
project.graphicLegacy¦旧版排版¦Legacy layout
project.graphicCurrent¦当前：{name}。更换风格不改讲稿、人物素材、音轨或已导出的成片。¦Current: {name}. Your script, presenter footage, audio and exported videos stay unchanged.
project.graphicBusy¦请等当前操作完成并保存片段修改后，再应用风格。¦Finish the current operation and save any pending segment edits before applying a style.
project.create¦创建并打开¦Create and open
project.cancel¦取消新建¦Cancel
project.filters¦项目分类¦Project categories
project.active¦进行中¦Active
project.archived¦已归档¦Archived
project.trash¦回收站¦Trash
project.search¦搜索项目¦Search projects
project.searchHint¦按名称或类型搜索¦Search by name or type
project.import¦导入项目配方 JSON（不含素材）¦Import project JSON (media not included)
project.missingDeck¦导入失败：原项目演示文稿或页面素材不可用。JSON 不包含素材，请先恢复本机原项目和数据目录。¦The original slide deck or page images are unavailable. JSON files do not include media. Restore the original project and data folder first.
project.export¦导出项目配方 JSON（不含素材）¦Export project JSON (media not included)
project.history¦查看未归档任务¦View unfiled jobs
project.editScript¦编辑讲稿¦Edit script
project.retry¦重试保存¦Retry save
project.recovery¦导出未同步的恢复稿¦Export unsaved recovery draft
project.discard¦放弃项目¦Discard project
project.assets¦项目与素材¦Project and assets
deck.make¦制作演示讲解¦Create a presentation video
deck.import¦导入演示材料¦Import presentation material
deck.upload¦上传 PPT / PDF / HTML¦Upload PPT / PDF / HTML
deck.url¦在线 HTML 地址¦Online HTML URL
deck.fetch¦导入网页¦Import webpage
deck.importHint¦PPT / PDF 读取静态原页。HTML 读取公开静态正文并重新排成页，不载入登录、脚本或原网页动画。¦PPT and PDF use static source slides. Public HTML text is laid out as new pages; sign-ins, scripts, and original animations are not loaded.
deck.pages¦查看 / 选择页面¦View / select pages
deck.mode¦选择制作模式¦Choose a layout mode
deck.openPlanning¦查看演示文稿与讲稿¦View slides and script
deck.closePlanning¦返回片段编辑¦Back to segment editor
deck.fixedMode¦当前制作模式：{mode}¦Current layout mode: {mode}
deck.overlayNoSpace¦没有足够的安全空间完整展示叠层图解，请改为全屏图解或调整定妆构图。¦There is not enough space to show the complete overlay without covering the presenter. Use a full-screen graphic or reframe the portrait.
deck.modeLocked¦制作模式已锁定。要换模式，请新建演示项目。¦This project's layout mode is locked. Create a new presentation project to use a different mode.
deck.modeLockedDraft¦这份旧草稿使用另一种模式，不能应用。可以在当前模式下重新生成讲稿。¦This older draft uses a different mode and cannot be applied. Generate a script in the current mode instead.
deck.sides¦全片左右位置¦Left/right placement
deck.sidesHint¦只改变后期排版，不改讲稿、音轨或已导出的成片。¦Changes only the edit layout, not the script, audio, or any exported video.
deck.duration¦讲解时长（目标，秒）¦Target duration (seconds)
deck.audience¦讲给谁听（选填）¦Audience (optional)
deck.audienceExample¦例如：正在学物理的初中生¦e.g. Middle school physics students
deck.plan¦生成讲解编排¦Plan presentation
deck.progress¦演示文稿处理进度¦Presentation processing progress
deck.review¦讲解编排预览¦Presentation plan preview
deck.apply¦应用编排到片段¦Apply plan to segments
deck.reviewHint¦此处是脚本和画面预览，应用后才能试音出片。原讲稿与音轨不会在预览时被覆盖。¦Preview the script and visuals here. Apply the plan before testing voices or rendering. Preview does not overwrite existing script or audio.
deck.layoutHint¦一段一个版式。先在下方片段试听；纯幻灯片段不会调用 H3。PPT 和图解均在后期合成。¦One layout per segment. Review the audio below. Slides-only segments skip H3; slides and graphics are composited in post.
studio.styleTitle¦画面风格与编排要求¦Visual style and direction
studio.style¦画面风格（选填）¦Visual style (optional)
studio.styleExample¦例如：深蓝半透明底板，冰蓝线条，极简信息图¦e.g. Translucent navy panels, ice-blue lines, minimalist graphics
studio.suggestions¦推荐风格¦Suggested styles
studio.suggestionHint¦推荐风格 · 点击填入¦Suggested styles · click to use
studio.direction¦其他编排要求（选填）¦Other directions (optional)
studio.directionExample¦例如：先讲最直观的例子，数据出现时再配图¦e.g. Lead with a simple example; show charts when mentioning numbers
studio.styleHint¦留空则沿用默认样式。画风只影响后期叠层，不改变人物、声音或原 PPT。¦Leave blank for the default style. Style affects overlays only, not the presenter, audio, or source slides.
studio.versions¦画面改版与历史版本¦Visual revisions and history
studio.versionsHint¦复用已验收的口播、音轨和构图。只调整人物旁的动效叠层；原 PPT、全屏图解和字幕保留。¦Reuses approved video, audio, and framing. Only overlays near the presenter change; slides, fullscreen graphics, and captions are kept.
studio.source¦基于哪部成片¦Source video
studio.base¦基于哪个版本¦Base version
studio.scope¦修改范围¦Revision scope
studio.feedback¦你想改什么？¦What would you like to change?
studio.feedbackExample¦例如：改成粉色清新，底板不透明度 55%¦e.g. Fresh pink styling, with panels at 55% opacity
studio.feedbackHint¦可改风格、底板透明度、强调色（如 #86d9f8）及动效开关。修改台词、动作或其他编排，请回到制作流程。¦Change styling, panel opacity, accent colors (e.g. #86d9f8), or motion. Return to production to edit dialogue, gestures, or other direction.
studio.preview¦先预览一段¦Preview one segment
studio.render¦渲染整片新版本¦Render a new full version
studio.progress¦后期渲染进度¦Post-production render progress
output.layout¦成片版式¦Output layout
output.talk¦纯口播¦Presenter only
output.lecture¦知识讲解 · 1280 × 720¦Explainer · 1280 × 720
output.orientation¦成片方向¦Output orientation
output.direction¦方向¦Orientation
output.landscape¦4:3 横屏 · 1024 × 768¦4:3 landscape · 1024 × 768
output.wide¦16:9 宽屏 · 1280 × 720（推荐）¦16:9 widescreen · 1280 × 720 (recommended)
output.frame¦口播画幅¦Presenter video format
output.wideFit¦宽屏构图¦Widescreen framing
output.wideSafe¦保留全高 · 两侧虚化延展¦Keep full height · soft side fill
output.wideFill¦铺满画面 · 裁切上下¦Fill frame · crop vertically
output.wideAdjust¦裁切窗口上下位置¦Move crop window vertically
output.widePreview¦宽屏构图预览¦Widescreen framing preview
output.wideSafeHint¦保留原片的头顶和手势，用同一镜头的虚化背景填满两侧。¦Keeps the entire shot, including headroom and gestures. Blurred footage fills both sides.
output.wideFillHint¦先检查头顶和肩部。画面按预览固定裁切，靠近底部的手势可能不入镜。¦Check the head and shoulders. The crop stays fixed; gestures near the bottom may be cut off.
output.needsRestart¦当前服务不支持此画幅。请在任务空闲时重启 Bubu AI Avatar，再刷新页面。¦This service does not support this format. Restart Bubu AI Avatar when idle and refresh.
output.portrait¦9:16 竖屏 · 720 × 1280¦9:16 portrait · 720 × 1280
output.personPosition¦人物在原图的位置¦Presenter position in the source
output.framing¦竖屏景别¦Portrait framing
output.cropHint¦固定裁切，不拉伸或跟拍。标准中景先用「保留全高」；原照人物偏小、头顶留白较多时可用「紧凑中景」，并在右边确认头顶和肩部没有裁掉。¦Fixed crop, with no stretching or tracking. Start with Full height. If the source has excess headroom, try the tighter crop and check the head and shoulders in the preview.
output.preview¦竖屏构图预览¦Portrait framing preview
output.previewAlt¦已验收定妆照的竖屏裁切预览¦Portrait crop of the approved reference
output.previewEmpty¦验收定妆照后预览构图¦Approve a reference to preview the crop
anchor.title¦人物定妆¦Reference portrait
anchor.approved¦当前生效的定妆照¦Active reference portrait
anchor.openApproved¦查看当前定妆照原图¦View the active reference at full size
anchor.current¦当前定妆照¦Current reference portrait
anchor.confirmCenter¦确认当前定妆照的人物居中¦Confirm the presenter is centered
anchor.source¦定妆照来源¦Reference portrait source
anchor.reuse¦复用已有定妆照¦Use an existing reference
anchor.create¦从原照制作¦Create from a source photo
anchor.reuseHint¦已有定妆照可直接用，短边至少 768 像素。请与人物画幅一致，保留头顶、双肩和手势空间。原 4:3 素材可兼容复用。¦Use a finished portrait matching the presenter frame, at least 768 px on its short edge. Leave headroom and space for gestures. Legacy 4:3 portraits are supported.
anchor.choose¦选择已有定妆照¦Choose an existing reference
anchor.method¦定妆方式¦Reference creation method
anchor.cutout¦保留原照，只换背景（推荐）¦Keep the original photo, replace the background (recommended)
background.setupImage¦配置 H3 Image¦Set up H3 Image
background.setupUpgrade¦请先从工作室状态重启工作室，刷新页面后再打开配置。¦Restart Studio in Studio status, reload the page, then open setup again.
anchor.redraw¦H3 重绘人物与背景¦Redraw presenter and background with H3
anchor.style¦拍摄风格¦Photography style
anchor.photo¦人物原照¦Source photo
anchor.photoHint¦清晰正面照，短边至少 600 像素。推荐拍到腰部、露出双肩和手臂。胸像或头像也可用，抠图会保留近景，不补画身体。¦Use a clear front-facing photo with a short side of at least 600 px. A waist-up photo with shoulders and arms works best. Bust portraits and headshots can stay close; cutouts never invent a body.
anchor.choosePhoto¦选择原照¦Choose source photo
body.options¦想把近景补成半身？¦Want a waist-up view from a close-up?
body.keep¦可以直接保留近景。若需要手势空间，优先换一张露出双肩、手臂和腰部的原照。¦You can keep the close-up. For more gesture space, a source photo showing both shoulders, arms and waist works best.
body.agent¦给当前 Agent 的提示词¦Prompt for your current Agent
body.prompt¦请先向我确认肖像使用授权。如果需要云端处理，请说明照片将发送到哪里并征得我的明确同意。仅使用我提供的原照，一次性向外延展到腰部，不要用生成结果反复重绘。保持原有脸部、发型、服装和光线不变，完整保留头顶和双肩，两侧给手臂留出空间。输出一张原生高质量 {aspect} 定妆照（建议 {size}），不要放大低清图。请把成品交给我核对，再由我从「复用已有定妆照」导入。¦First confirm that I have permission to use the portrait. If cloud processing is needed, tell me where the photo will go and get my explicit consent first. Extend only the original photo I provide to a waist-up view in one pass. Do not use generated images as new references. Preserve the face, hair, clothing and lighting. Include the full head and both shoulders, with room for the arms. Return one high-quality native {aspect} portrait (ideally {size}), not an upscaled low-resolution image. Let me review it and import it through “Use an existing reference”.
body.privacy¦仅复制文字，不会发送照片或路径。先确认肖像授权和是否同意云端处理，再自行向 Agent 提供原照。¦Only text is copied. No photo or path is sent. Confirm portrait rights and whether you agree to cloud processing before sharing the original with your Agent yourself.
body.copy¦复制提示词¦Copy prompt
body.copied¦提示词已复制，未发送照片。¦Prompt copied. No photo was sent.
body.manual¦请手动复制选中的提示词。¦Copy the selected prompt manually.
body.import¦核对成品后，在「复用已有定妆照」中导入并验收。¦Review the result, then import and approve it under “Use an existing reference”.
body.needed¦我无法使用 Agent，仍需要补成半身。¦I can’t use an Agent and still need a waist-up extension.
body.warning¦本机 H3 Image 会重绘人物，脸或衣着可能变化。切换不会安装模型或生成图片。¦Local H3 Image redraws the person and may change facial features or clothing. Switching does not install a model or generate an image.
body.enable¦改用本机 H3 Image 尝试补全¦Try extending with local H3 Image
body.upgrade¦当前工作室不支持补全，请在空闲时重启新版工作室并刷新页面。¦This Studio does not support extensions. Restart the updated Studio when idle and reload the page.
body.active¦已启用本机 H3 Image 半身补全。点击「生成定妆照草稿」才会检查模型并尝试重绘，请仔细核对面容和衣着。¦Local H3 Image waist-up extension enabled. Select “Create reference draft” to check the model and attempt a redraw. Review the face and clothing carefully.
body.cancel¦取消补全，恢复原照抠图¦Cancel extension and restore the original cutout
anchor.shot¦人物景别¦Shot size
anchor.position¦人物位置¦Presenter position
anchor.reviewHint¦使用上方原照和所选背景。验收前不会替换当前定妆照。¦Uses the source photo and selected background above. Approval is required before replacing the active reference.
anchor.generate¦生成定妆照草稿¦Create reference draft
anchor.review¦待验收定妆照¦Reference awaiting approval
anchor.verify¦确认面相、头身比例和背景后再采用。¦Check facial likeness, proportions, and background before approval.
anchor.approve¦验收并设为当前¦Approve and use
anchor.openCandidate¦查看候选原图¦View candidate at full size
anchor.openCutout¦查看原分辨率透明人像¦View full-resolution transparent portrait
background.title¦定妆背景¦Reference background
background.hint¦只想换背景？用原照抠图搭配内置或上传的背景即可。¦Just changing the background? Composite your original portrait with a built-in or uploaded scene.
background.source¦背景来源¦Background source
background.library¦内置背景¦Built-in scenes
background.deskTag¦坐姿¦Seated
background.micTag¦麦克风¦Mic
background.deskCutout¦建议用至少拍到腰部的原照。桌沿会挡住人物下缘，请确认要展示的手势在桌面上方。¦Use a photo that includes at least the full upper body. The desk covers the lower edge of the portrait. Check that hand gestures are visible above the desk.
background.deskRedraw¦重绘只把整张图作为场景参考，不单独叠加桌面。¦Redraw uses the full scene as a reference. It does not overlay a separate desk.
background.micCutout¦建议用至少拍到腰部的正面照。合成时按估算的嘴部位置摆放麦克风，验收时请确认没有挡住嘴。¦Use a front-facing photo showing at least the full upper body. The microphone is placed using the estimated mouth position. Check that it leaves the mouth visible before approval.
background.micRedraw¦H3 重绘只把图片作为场景参考，不会按嘴部位置单独放置麦克风。¦H3 redraw uses the image as a scene reference. It does not position a separate microphone near the mouth.
background.deskRestart¦当前运行的工作室还不支持新版桌前合成。请重启工作室并刷新网页，或选择其他场景。¦The running Studio does not support the new desk scenes yet. Restart Studio and reload the page, or choose another scene.
background.libraryMissing¦这张背景不可用，请重新选择一张内置背景。¦This scene is unavailable. Please choose another built-in scene.
background.libraryOffline¦内置背景未载入。请重启工作室并刷新网页，或改为上传背景图。¦Built-in scenes did not load. Restart Studio and refresh this page, or upload a background instead.
background.h3Optional¦H3 Image 是可选组件，全套生图权重约 68.54 GB。生成前先检查可用性，不会自动下载。¦H3 Image is optional. The full image model set takes about 68.54 GB. Studio checks availability before generation and never downloads weights automatically.
background.h3Unavailable¦此操作需要可选的 H3 Image。请检查 ComfyUI 连接后重试，或改用原照抠图和内置、上传或纯色背景。未提交任务。¦This action needs the optional H3 Image workflow. Check your ComfyUI connection and try again, or composite the original photo with a built-in, uploaded or solid background. No job was submitted.
background.h3Missing¦可选的 H3 Image 工作流未就绪，未提交任务。可用原照抠图搭配内置或上传背景。若确实需要生图，请把「配置 H3 Image」里的检查指令发给 Agent，确认后只补缺项。{detail}¦The optional H3 Image workflow is not ready. No job was submitted. Composite your original photo with a built-in or uploaded background instead. For image generation, give your agent the instructions in Set up H3 Image and add only missing components with your approval.{detail}
background.h3Checking¦正在检查 H3 Image 工作流…¦Checking the H3 Image workflow…
background.inputsChanged¦制图设置已更改，请确认后重新提交。¦The image settings changed. Check them and submit again.
background.usePreset¦使用背景预设¦Use a background preset
background.upload¦上传背景图¦Upload background
background.ai¦AI 生成背景图 · 本地 H3 Image¦Generate a background · local H3 Image
background.preset¦背景预设¦Background preset
background.studioRedraw¦实景摄影棚（H3 重绘）¦Studio setting (H3 redraw)
background.light¦浅色素背景¦Light solid background
background.green¦均匀绿幕¦Even green screen
background.real¦实景背景¦Real-world setting
background.solid¦素色背景¦Solid background
background.choose¦选择背景图¦Choose background
background.describe¦背景描述¦Background description
background.example¦例如：白天的播客录制棚，浅灰墙、左侧窗光。¦e.g. A daytime podcast studio with light gray walls and window light on the left.
background.generate¦生成背景图¦Generate background
background.generated¦生成的背景图¦Generated background
background.apply¦用作定妆背景¦Use as reference background
background.details¦希望保留的背景细节（选填）¦Background details to keep (optional)
background.detailsExample¦例如：保留左侧窗光、灰蓝墙和右侧书架。¦e.g. Keep the lighting from the left, blue-gray wall, and bookshelf on the right.
background.kind¦这张图的背景类型¦Background type
reference.motion¦动作参考视频（可选，默认不加）¦Motion reference video (optional)
reference.motionHint¦定妆照仍负责长相、构图和背景；视频只供模型参考头部和上身动作，不使用它的声音。建议用同一个人 3–5 秒的正面短片参考，先单独生成一段。¦The portrait defines appearance, composition, and background. The video guides head and upper-body motion only; its audio is not used. Start by generating one segment using a 3–5 second front-facing clip of the same person.
reference.motionOff¦未启用 · 使用定妆照＋锁定音轨¦Off · use reference portrait and locked audio
reference.chooseMotion¦选择动作视频¦Choose motion video
reference.disableMotion¦关闭动作参考¦Disable motion reference
reference.startMotion¦动作开始（秒）¦Motion start (s)
reference.lengthMotion¦动作长度（秒）¦Motion duration (s)
reference.enableMotion¦截取并启用动作参考¦Trim and enable motion reference
reference.voice¦音色参考¦Voice reference
reference.voiceHint¦用 VoxCPM2 生成音轨前只需设置一次。可上传音频或从自拍视频截取，推荐 6–10 秒单人干净原声。¦Set once before using VoxCPM2. Upload audio or extract it from a recording. Use 6–10 seconds of clean speech from one speaker.
reference.chooseAudio¦选择参考音频¦Choose reference audio
reference.video¦从视频取音色¦Extract voice from a video
reference.chooseVideo¦选择自拍视频¦Choose a recording
reference.useSameVideo¦也用上面的自拍视频¦Use the same recording
reference.extractHint¦先预览并定位到一段清楚的讲话，再设定截取时间。只取原声，不降噪、不变速。¦Find a clean section of speech, then set the trim range. Audio is kept as recorded, with no denoising or speed changes.
reference.startAtCursor¦用播放位置设开头¦Use playback position as start
reference.startAudio¦音色开始（秒）¦Voice reference start (s)
reference.lengthAudio¦音色长度（秒）¦Voice reference duration (s)
reference.extract¦提取并设为音色参考¦Extract and set as voice reference
reference.capture¦取当前画面作原照¦Use current frame as source photo
reference.remove¦移除参考¦Remove reference
script.title¦从整篇讲稿制作纯口播¦Create a presenter-only video from a script
script.hint¦粘贴已写好的台词。AI 只划分口播片段、安排表情和动作，不改写原稿。所有片段使用同一张已验收定妆照，不混排 PPT 或其他画面。¦Paste a completed script. AI splits it into segments and plans expressions and gestures without rewriting it. All segments use the same approved reference, with no slides or other visuals.
script.body¦讲稿正文¦Script
script.example¦粘贴讲稿；可保留原有换行和段落。¦Paste the script, keeping its line breaks and paragraphs.
script.language¦整稿播讲语言¦Script narration language
script.ai¦AI 分段与编排¦Split and direct with AI
script.rules¦仅按本地规则分段¦Split using local rules only
script.progress¦正在规划整篇讲稿¦Planning the script
script.preview¦分段预览¦Segment preview
script.openDraft¦查看或编辑讲稿¦View or edit script
script.closeDraft¦返回片段编辑¦Back to segment editor
script.apply¦应用分段到当前项目¦Apply segments to this project
script.backup¦下载应用前的项目备份¦Download the previous project backup
script.applyHint¦应用时只替换当前片段列表，并保留上一版项目备份。¦Only replaces the segment list and retains a backup of the previous version.
script.batch¦批量制作纯口播¦Batch presenter-only production
script.batchHint¦批量配音统一使用自然原声和默认参数，不覆盖已采用的音轨。如需自定义语气，请在片段内单独生成并试听。¦Batch narration uses the natural delivery and default settings. Approved audio is kept. Generate a single segment for custom delivery.
script.timeHint¦估时仅供参考，不必据此删稿。请先生成配音，在试听区核对实际时长；每段人物口播需 2–14.8 秒。¦Estimates are for planning only. Generate speech before shortening your script. Check the recording: each presenter take needs 2–14.8 seconds.
scene.title¦制作片段¦Production segments
scene.add¦新增片段¦Add segment
scene.remove¦移除此段¦Remove segment
scene.line¦台词¦Dialogue
scene.dialogueHint¦一段完整的话，音轨内容应与这里一致¦Enter a complete line that matches the audio
scene.timingHint¦先定真实音轨，再做画面。口播以每段 10–14 秒为宜；超长请拆，不拉伸音轨或补无意义静音。¦Lock the actual audio first. Aim for 10–14 seconds per segment. Split longer lines instead of stretching audio or adding unnecessary silence.
scene.layoutHost¦人物全景 + 信息卡¦Presenter + information card
scene.layoutSplit¦人物 / 图解分屏¦Presenter / graphics split screen
scene.layoutPip¦图解 + 人物画中画¦Graphics + presenter picture-in-picture
scene.layoutKey¦绿幕人物融合图解¦Green-screen presenter over graphics
scene.layoutBoard¦纯图解 / B-roll¦Graphics / B-roll only
scene.picture¦画面来源¦Picture source
scene.newVideo¦新生成口播¦Generate new presenter video
scene.reuseVideo¦复用现成口播¦Reuse existing presenter video
scene.chooseVideo¦选择已验收口播¦Choose approved presenter video
scene.reuseHint¦只取视频画面，跳过 FastH3；音轨请选与原口型匹配的版本。¦Uses the original image track and skips FastH3. Choose audio that matches the existing lip motion.
audio.title¦本段成片音轨¦Final audio for this segment
audio.generate¦根据台词生成音轨¦Generate audio from dialogue
audio.delivery¦说话方式¦Delivery
audio.guide¦查看风格指令和出处¦View style instruction and source
audio.official¦官方 VoxCPM2 示例¦Official VoxCPM2 example
audio.readyHint¦填好台词后可生成并试听。¦Enter dialogue to generate and review audio.
audio.progress¦正在生成候选音轨¦Generating audio candidate
audio.waitHint¦音轨完成后会在本段出现，无需再次点击。¦The audio will appear here automatically when it is ready.
audio.active¦已采用音轨¦Adopted audio
audio.confirmMatch¦确认音轨与本段台词一致¦Confirm audio matches this dialogue
audio.candidates¦待试听音轨¦Audio candidates
audio.candidatesHint¦可以逐条试听。选中一条，再点「采用所选音轨」；没选中的会继续保留。¦Listen to each candidate, select one, then click Use selected audio. Other candidates are retained.
audio.adopt¦采用所选音轨¦Use selected audio
audio.advanced¦高级参数 · VoxCPM2¦Advanced · VoxCPM2
audio.cfg¦引导强度（CFG）¦Guidance strength (CFG)
audio.cfgHint¦影响生成约束，不是音色相似度滑块。¦Controls generation guidance, not voice similarity.
audio.steps¦推理步数¦Inference steps
audio.stepCount¦{number} 步¦{number} steps
audio.stepsHint¦步数更多通常更慢，不一定更好听。¦More steps usually take longer and do not necessarily improve the result.
audio.seed¦随机种子¦Random seed
audio.seedAuto¦自动：首次默认，重试换种¦Auto: default first, new seed on retry
audio.seedFixed¦固定：用于对照与复现¦Fixed: for comparisons and reproducibility
audio.seedRandom¦随机：每次换种¦Random: a new seed each time
audio.seedValue¦固定种子¦Fixed seed
audio.tuningHint¦只影响本段下一次生成，不更改已采用的音轨。¦Applies to the next generation for this segment only. Adopted audio is unchanged.
audio.upload¦备选：上传已有音轨¦Alternative: upload audio
audio.uploadHint¦已自己录好或已在别处生成时使用。请确保讲话内容与本段台词一致。¦Use audio you recorded or generated elsewhere. Make sure it matches this segment's dialogue.
audio.choose¦选择已有音轨¦Choose existing audio
audio.batch¦批量生成缺少的音轨¦Generate missing audio in batch
audio.listenRender¦试听与生成¦Review audio and render
audio.confirmClip¦确认音轨与新视频口型匹配¦Confirm audio matches the new video's lip movements
audio.confirmRender¦确认采用音轨并生成整片¦Confirm audio and render full video
perf.title¦表演编排¦Performance direction
perf.segment¦本段表演编排¦Performance direction for this segment
perf.how¦表演编排方式¦Direction mode
perf.ai¦AI 编排¦AI direction
perf.manual¦手动编排¦Manual direction
perf.aiHint¦只填台词，AI 按语义安排表情、视线和小幅动作。音轨、机位和人物参考保持不变。¦Enter the dialogue. AI plans expressions, gaze, and subtle gestures. Audio, camera, and the reference portrait remain unchanged.
perf.optimize¦AI 优化表演¦Direct performance with AI
perf.approved¦已采用的表演提示点¦Applied performance cues
perf.quick¦快捷动作¦Quick gesture
perf.steady¦自然口播¦Natural delivery
perf.emphasis¦一次轻手势¦One subtle gesture
perf.question¦提问与轻微歪头¦Question with a slight head tilt
perf.count¦一次小幅数数动作¦One small counting gesture
perf.manualApplied¦已使用手动编排，快捷动作不再叠加。¦Manual cues are active. The quick gesture is not added.
perf.edit¦编辑手动草稿¦Edit manual draft
perf.editHint¦可组合最多 3 项动作或表情。草稿要点「应用」才生效；时机不是逐帧锁定。¦Combine up to three gestures or expressions. Apply the draft to use it; timings are approximate, not frame-locked.
perf.add¦添加动作¦Add cue
perf.import¦带入 AI 方案¦Bring in AI plan
perf.apply¦应用手动编排¦Apply manual direction
perf.reset¦恢复快捷动作¦Restore quick gesture
prompt.title¦最终视频提示词¦Final video prompt
prompt.segment¦本段最终视频提示词¦Final video prompt for this segment
prompt.copy¦复制提交原文¦Copy submitted prompt
prompt.wait¦填写台词后自动显示规则版，不会生成视频。¦Enter dialogue to preview the rules-based prompt without generating video.
prompt.details¦查看完整提示词¦View full prompt
prompt.language¦提示词语言¦Prompt language
prompt.zh¦中文解读¦Chinese reading copy
prompt.original¦提交原文¦Submitted prompt
prompt.zhHint¦中文用于审阅。只有下面标出的表演指令可改；台词、音轨、定妆照和机位仍由原设置决定。¦The Chinese copy is for review. Edit only the performance directions below; dialogue, audio, reference, and camera remain controlled by the original settings.
prompt.editZh¦编辑中文表演指令¦Edit performance directions in Chinese
prompt.sync¦同步修改到英文¦Sync changes to English
prompt.translate¦翻译未译动作¦Translate remaining cues
prompt.submitted¦查看本次提交的提示词¦View the prompt submitted for this run
graphic.kind¦图解模板¦Graphic template
graphic.card¦信息卡¦Information card
graphic.metric¦大数字 / 公式¦Large number / formula
graphic.compare¦对比（用 | 分隔）¦Comparison (separate with |)
graphic.steps¦步骤（用 | 分隔）¦Steps (separate with |)
graphic.title¦图解标题¦Graphic title
graphic.titleHint¦这一段只讲一个重点¦Focus on one idea in this segment
graphic.value¦关键数字或公式¦Key number or formula
graphic.body¦解释文字¦Explanation
graphic.media¦添加自有图解 / B-roll¦Add your own graphics / B-roll
jobs.title¦生成与验收¦Generate and review
ux.batchRendered¦所选片段¦Selected segments
ux.batchMissing¦请先确认素材授权、音色参考和所选片段的台词。复用视频的片段请单独配音。¦Confirm media rights, a voice reference and dialogue. Record tracks for reused videos individually.
ux.noBasis¦找不到匹配的已验收口播，未提交生成任务。¦No matching approved take. No render was submitted.
jobs.hint¦可单独生成时间轴选中的片段，在「单段成片」查看。重新生成会保留之前的结果。¦Generate the segment selected on the timeline and view it in Segment preview. Regenerating keeps earlier results.
jobs.tail¦用同一定妆照约束首尾帧¦Use the same reference for the first and last frames
jobs.test¦生成所选片段¦Generate selected segment
jobs.segmentGenerate¦生成第 {number} 段¦Generate segment {number}
jobs.segmentGenerating¦正在生成第 {number} 段…¦Generating segment {number}…
jobs.segmentRegenerate¦重新生成第 {number} 段¦Regenerate segment {number}
jobs.full¦生成并拼接全片¦Render and join full video
jobs.promptHint¦每段实际提交给 FastH3 的提示词，在对应片段里逐段查看。¦See the exact prompt sent to FastH3 in each segment.
jobs.project¦本项目任务¦Project jobs
jobs.unfiled¦未归档任务¦Unfiled jobs
jobs.none¦暂无任务¦No jobs yet
jobs.imageProgress¦图像生成进度¦Image generation progress
project.caption¦字幕¦Captions
project.disclosure¦AI 演绎标识¦AI-generated content label
project.rights¦我有权使用本项目中的肖像、声音和素材¦I have permission to use the likenesses, voices, and media in this project
type.manuscript¦稿件口播¦Script to presenter video
type.manuscriptDesc¦我已经有完整讲稿，只需要数字人对镜头讲。可做横屏或竖屏。¦I have a finished script. I want a presenter speaking to camera in landscape or portrait.
type.presentation¦演示讲解¦Presentation explainer
type.presentationDesc¦我有 PPT、PDF 或网页，想让数字人配合原页或重排的图文讲解。¦I have slides, a PDF or a webpage to explain with the original pages or redesigned visuals.
type.explainer¦知识讲解¦Explainer video
type.explainerDesc¦我想把原稿做成知识视频，穿插要点、图解或动画，不需要 PPT。¦I want an explainer with key points, graphics or animation alongside my script. No slides needed.
type.free¦自由编排¦Manual editor
type.freeDesc¦我想自己逐段安排台词和画面，或先试做一个小片段。¦I want to direct each segment myself, use existing footage or make a single test shot.
project.untitled¦未命名项目¦Untitled project
project.untitledType¦未命名{type}¦Untitled · {type}
project.saving¦保存到本机中…¦Saving locally…
project.unreadable¦项目文件无法读取，请检查文件或从备份恢复。¦This project file could not be read. Check the file or restore it from a backup.
project.retryRead¦重新读取¦Retry loading
project.newerRevision¦这个项目在另一窗口已更新；本页没有覆盖磁盘版本¦Another window updated this project; your changes did not overwrite the saved version
project.saved¦已保存到本机¦Saved locally
project.staleSubmit¦项目已更新，未启动任务。请保留本页未保存的修改，刷新项目后再提交。¦The project changed. No job was started. Keep a copy of any unsaved edits and reload the project before submitting.
project.conflict¦{detail}。可导出本页草稿再导入为新项目。¦{detail}. Export this draft and import it as a new project to preserve your edits.
project.saveFailed¦尚未保存到磁盘：{detail}¦Not saved to disk: {detail}
project.busy¦有素材或编排正在提交。完成登记后再切换，已开始的后台生成无需等待。¦Assets or a plan are being submitted. Wait for submission to finish; ongoing generation can continue in the background.
project.loading¦正在读取本地项目…¦Loading local projects…
project.loadFailed¦无法读取项目库：{detail}¦Could not load projects: {detail}
project.confirmDiscard¦放弃「{name}」？项目会移入回收站，可恢复；素材和成片不会删除。¦Discard “{name}”? It will move to Trash and can be restored. Assets and videos will be kept.
project.confirmTrash¦删除「{name}」？项目会移入回收站，可恢复；素材和成片不会删除。¦Move “{name}” to Trash? You can restore it later. Assets and videos will be kept.
project.trashed¦项目已移入回收站，素材和成片仍保留。¦Moved to Trash. Assets and videos were kept.
project.trashHelp¦删除的项目可以在这里恢复，素材和成片没有被删除。¦Restore deleted projects here. Their assets and videos were not deleted.
project.archiveHelp¦归档用于收起暂时不用的项目，随时可以恢复。¦Archived projects are out of the way but can be restored at any time.
project.needRestart¦重启布布 AI 数字人后即可删除项目和使用回收站。¦Restart Bubu AI Avatar to enable deletion and Trash.
project.noMatches¦没有符合搜索的项目。¦No projects match your search.
project.noTrash¦回收站是空的。¦Trash is empty.
project.noArchive¦还没有已归档的项目。¦No archived projects yet.
project.noActive¦还没有进行中的项目。可以新建一个，或导入已有的项目 JSON。¦No active projects yet. Start a project or import an existing project JSON.
project.segmentCount¦{count} 段¦{count} segment(s)
project.trashedAt¦删除于 {date}¦Deleted {date}
project.updatedAt¦更新于 {date}¦Updated {date}
project.restore¦恢复项目¦Restore project
project.restoredArchive¦项目已恢复到「已归档」。¦Project restored to Archived.
project.restoredActive¦项目已恢复到「进行中」。¦Project restored to Active.
project.continue¦继续编辑¦Continue editing
project.unarchive¦恢复到进行中¦Move back to Active
project.archive¦归档¦Archive
project.delete¦删除¦Move to Trash
project.confirmArchive¦归档「{name}」？素材和成片会保留，可从项目库恢复。¦Archive “{name}”? Its assets and videos will be kept, and you can restore it from Projects.
project.restored¦项目已恢复。¦Project restored.
project.archivedDone¦项目已归档，文件未删除。¦Project archived. Files were not deleted.
project.invalidImport¦项目版本或片段结构不兼容¦Incompatible project version or segment format
project.closeHistory¦收起未归档任务¦Hide unfiled jobs
project.legacyFailed¦旧草稿仍保留在浏览器，迁移没有完成：{detail}¦The old draft is still in this browser. It could not be migrated: {detail}
project.alreadyTrash¦这个项目已移入回收站，可在首页恢复。¦This project is in Trash. Restore it from the project library.
project.alreadyArchive¦这个项目已归档，可在首页恢复。¦This project is archived. Restore it from the project library.
project.openFailed¦无法打开项目：{detail}¦Could not open project: {detail}
project.chooseType¦请先选择制作类型¦Choose a project type first
deck.slidesMode¦PPT 主画面¦Slides first
deck.presenterMode¦数字人主画面¦Presenter first
deck.directorMode¦智能版式编排¦AI layout director
deck.studioMode¦智能自由编排¦AI creative director
deck.splitMode¦横屏左右分屏¦Landscape split screen
deck.verticalMode¦竖屏上下分屏¦Portrait stacked layout
deck.modeSlidesDesc¦原页全屏；圆形头颈头像只在四角找留白。都有内容时，选遮挡最少的一角。¦Fullscreen source slides, with a circular head-and-neck inset in the least obstructive corner.
deck.modePresenterDesc¦数字人画面全屏，PPT 在不遮人物的空位等比叠放，不切左右栏。¦Fullscreen presenter, with a proportional slide overlay in open space. No split-screen columns.
deck.modeDirectorDesc¦保留原页，可选全屏人物＋浮层、幻灯片＋圆形头像、左右各半分屏和纯幻灯片。¦Keep the original slides and switch among presenter overlays, circular insets, equal split screens, and slides-only shots.
deck.modeStudioDesc¦按讲解节奏，在数字人周围分批叠加关键词、数字、流程和比较元素；需要时才切图解。¦Reveal keywords, numbers, diagrams, and comparisons around the presenter in step with the narration. Cut to fullscreen graphics only when needed.
deck.modeSplitDesc¦全片固定左右各半，原比例显示 PPT。人物与 PPT 可互换位置。¦Keep a 50/50 split with slides at their original proportions. The presenter and slides can swap sides.
deck.modeVerticalDesc¦720 × 1280；原比例幻灯片在上，居中人物裁到贴合下半屏。无中间黑条，底部单列字幕。¦720 × 1280. Original-proportion slides on top, centered presenter below, no black divider, and a separate caption area.
deck.sideLeft¦人物在左，PPT 在右¦Presenter left, slides right
deck.sideRight¦PPT 在左，人物在右¦Slides left, presenter right
deck.layoutPip¦PPT 主画面 · 四角圆形头像¦Slides · circular corner inset
deck.layoutHost¦全屏人物 · 幻灯片浮层¦Fullscreen presenter · slide overlay
deck.layoutSplit¦左右各半 · 人物与幻灯片¦50/50 split · presenter and slides
deck.layoutBoard¦纯幻灯片 / 图解¦Slides / graphics only
deck.layoutStack¦竖屏 · 上方幻灯片，下方人物¦Portrait · slides above presenter
deck.layoutLayered¦全屏人物 · 动态图文叠层¦Fullscreen presenter · animated overlays
deck.cornerAuto¦自动选择遮挡最少的一角¦Automatically choose the least obstructive corner
deck.cornerBR¦同等留白时优先右下¦Prefer bottom right if tied
deck.cornerTR¦同等留白时优先右上¦Prefer top right if tied
deck.cornerBL¦同等留白时优先左下¦Prefer bottom left if tied
deck.cornerTL¦同等留白时优先左上¦Prefer top left if tied
deck.graphicsOriginal¦原始页¦Source slide
deck.graphicsCard¦要点卡¦Key point card
deck.graphicsNumber¦数字卡¦Number card
deck.graphicsCompare¦对比图¦Comparison
deck.graphicsBars¦柱状图¦Bar chart
deck.graphicsFlow¦流程图¦Flowchart
deck.graphicsDiagram¦关系示意¦Relationship diagram
deck.restart¦重启应用后可选。¦Restart Bubu AI Avatar to enable this mode.
deck.missingMotion¦本机未找到动效组件；仍可填写其他编排要求、查看历史成片。¦Motion tools are unavailable. You can still add directions and view existing videos.
deck.olderStyle¦推荐风格仍可使用；重启应用后即可使用自定义描述。¦Suggested styles remain available. Restart Bubu AI Avatar to use a custom description.
deck.connectAI¦请在通用设置中接入 Codex CLI 或 OpenAI API。¦Connect Codex CLI or the OpenAI API in Settings.
deck.settingsChanged¦选页或编排设置已变化；重新生成后再应用。¦Pages or settings changed. Generate a new plan before applying.
deck.styleChanged¦画面风格或编排要求已变化；重新生成编排后再应用。¦Style or directions changed. Generate a new plan before applying.
deck.oldCustom¦自定义画风需要新版应用。请关闭启动窗口后重新打开。¦Custom styles require the updated app. Close the launch window and reopen Bubu AI Avatar.
deck.confirmApply¦用这份新编排替换当前片段？旧草稿会备份，已生成文件和任务不变。¦Replace the current segments with this plan? The old draft will be backed up; existing files and jobs will not change.
deck.applied¦编排已应用。确认定妆素材，再试听和生成。¦Plan applied. Confirm the reference portrait, then review audio and render.
deck.readFile¦正在读取并导出幻灯片，不占用视频模型…¦Reading and exporting slides. The video model is not used…
deck.readWeb¦正在读取公开网页并生成静态页面…¦Reading the public webpage and preparing static pages…
deck.aiWorking¦AI 正在写讲稿、拆分片段并校验引用；不会启动视频模型…¦AI is writing the script, splitting segments, and checking citations. The video model is not used…
deck.stalePlan¦导入或编排条件已改变，旧结果未采用¦Input or settings changed. The old result was not applied.
deck.roundPosition¦圆形头像位置偏好¦Preferred corner for the circular inset
deck.pageNote¦核对或补充文字¦Review or add page text
deck.durationOffset¦与目标 {seconds} 秒有偏差，已保留通过来源校验且更接近目标的草稿。可手动调整。¦Outside the {seconds}s target range. Kept the closest source-checked draft for your review.
deck.pageWithNotes¦核对正文与演讲者备注¦Review text and speaker notes
deck.issuePages¦第 {pages} 页可能缺少部分内容。请展开「查看 / 选择页面」，对照原稿核对画面和正文。¦Content may be missing on page(s) {pages}. Open “View / select pages” and compare the previews and text with the original.
deck.issueReview¦可能不完整：{items}¦Possibly incomplete: {items}
deck.issueTable¦表格¦tables
deck.issueChart¦图表¦charts
deck.issueObject¦其他对象¦other objects
deck.issueText¦文字¦text
deck.tables¦检测到 {count} 个表格¦Tables detected: {count}
deck.notePages¦第 {pages} 页有演讲者备注，可展开查看并选择加入正文。¦Speaker notes on page(s) {pages}. Expand to review and optionally add them to the text.
deck.speakerNotes¦演讲者备注¦Speaker notes
deck.notesAdd¦将备注追加到正文¦Append notes to page text
deck.notesAlreadyAdded¦正文中已有此备注¦Notes already in page text
deck.notesOptIn¦不会自动发送。请先检查隐私信息。加入后，选中此页并生成编排时，备注将随正文发送给 AI。¦Not sent automatically. Check for private details first. Once added, the notes are sent with the text when you plan this page with AI.
deck.notesIncluded¦选中此页生成编排时会将正文发送给 AI。可在上方直接修改或删去备注。¦The page text goes to AI when planning this page. Edit or remove the notes above if needed.
deck.notesTooLong¦加入全部备注会超出每页 {count} 字的限制，正文未变。请手动摘录需要的部分。¦Adding all notes would exceed the {count}-character limit. The text is unchanged. Copy only the parts you need.
deck.notesTruncated¦备注过长，仅预览前 {count} 字，未自动加入。请核对原稿并手动摘录需要的部分。¦Only the first {count} characters of these notes are available. Nothing was added. Check the original and copy the parts you need.
deck.pageLimit¦一次最多选择 {count} 页。¦Select up to {count} pages at a time.
deck.pageTitle¦第 {number} 页 · {name}¦Page {number} · {name}
deck.selected¦已选 {count} 页¦{count} page(s) selected
deck.pageText¦第 {number} 页供 AI 使用的正文¦Page {number} text for AI planning
deck.afterImport¦已导入 {count} 页。核对选页后可生成编排；已有成片和片段未改。¦Imported {count} pages. Review the selection, then generate a plan. Existing videos and segments are unchanged.
deck.editorOnly¦{count} 页 · 仅用于后期合成¦{count} page(s) · for post-production only
deck.providerNote¦通过 {provider} 编排：只发送选中页的文字和你的讲解要求，不发送演示文稿、截图、定妆照和声音。¦Planning with {provider}: only selected page text and your directions are sent, not the deck file, screenshots, portrait, or voice.
deck.htmlSource¦静态正文重新排版¦Reformatted static webpage text
deck.popplerFallback¦Poppler 不可用，已切换至基础导入¦Poppler is unavailable. Switched to basic import.
deck.converterFallback¦原页转换失败，已切换至基础导入¦Slide conversion failed. Switched to basic import.
deck.pptSource¦PPTX 保留原页比例，排版可能有差异，请核对预览¦PPTX proportions are preserved, but layouts may differ. Check the previews.
deck.complex¦检测到需人工核对的复杂对象¦Complex objects detected; review manually
deck.exactPDF¦需要原样排版时，请确认已安装 Poppler 后上传 PDF¦For the original layout, make sure Poppler is installed and upload a PDF.
deck.snapshot¦原页快照，保留比例¦Source-page snapshots, original proportions
deck.pageCounts¦可用 {available} 页，已选 {selected} 页¦{available} page(s) available, {selected} selected
deck.truncated¦当前仅导入前 {count} 页¦Only the first {count} pages were imported
deck.emptyPages¦{count} 页未读到文字，可展开后补充可核对的正文¦No text detected on {count} page(s). Expand to add verifiable text.
deck.sourcePage¦原稿第 {number} 页¦Source slide {number}
deck.upperSlide¦上方 · 原稿第 {number} 页¦Top · source slide {number}
deck.presenterReference¦数字人定妆照¦Presenter reference
deck.presenter¦数字人¦Presenter
deck.previewStack¦竖屏上下分屏构图预览¦Portrait split preview
deck.lowerReference¦下方 · 数字人定妆照¦Bottom · presenter reference
deck.lowerPresenter¦下方显示数字人¦Presenter below
deck.previewFull¦全屏数字人预览¦Fullscreen presenter preview
deck.studioOverlays¦图文按讲解节奏依次出现；位置在渲染时避开人物。¦Overlays appear in narration order and are positioned to avoid the presenter during rendering.
deck.noGraphics¦没有图解¦No graphics
deck.progressive¦逐项出现¦Progressive reveal
deck.customStyle¦自定义画风¦Custom style
deck.estimate¦{count} 段 · 预计 {seconds} 秒¦{count} segment(s) · about {seconds} seconds
deck.sourceCitation¦来源：第 {pages} 页¦Source: page(s) {pages}
deck.planDone¦编排已完成。请检查台词和引用，再应用到片段。¦Plan ready. Review the dialogue and citations before applying it.
deck.fullSplit¦左右对半分屏：{sides}¦50/50 split: {sides}
deck.pageOnly¦第 {number} 页¦Page {number}
deck.quote¦第 {number} 页：「{quote}」¦Page {number}: “{quote}”
theme.editorial¦游戏编辑风¦Game editorial
theme.coast¦海岸落日¦Coastal sunset
theme.blush¦粉色清新¦Fresh pink
theme.magazine¦现代杂志¦Modern magazine
theme.mint¦薄荷实验室¦Mint lab
shelf.changed¦资料已变化，请刷新数字人库后再试。¦This profile changed. Refresh the library and try again.
shelf.required¦请填写名称与造型，先确认使用授权及定妆。¦Name the presenter and look, then confirm consent and the portrait.
shelf.missing¦无法使用这组素材，请检查原文件和定妆照尺寸。¦Check the source files and approved portrait dimensions.
theme.ink¦水墨信笺¦Ink on paper
theme.signal¦霓虹电台¦Neon radio
theme.sun¦杏黄手帐¦Apricot journal
jobs.alreadyQueued¦项目已排队，请先在运行中心取消等待。¦Project already queued. Cancel it in Operations first.
jobs.needOutput¦请先完成视频。¦Finish rendering the video first.
jobs.seamBusy¦正在检查另一条视频的接缝，请稍后再试。¦Another cut check is running. Try again later.
jobs.seamUnavailable¦此旧版成片没有选片记录，无法定位接缝。¦No take selection record for this older render.
captions.invalid¦字幕时间重叠、越界或文字过长，请重新对齐。¦Invalid or overlapping captions. Check length and timing, or align again.
portrait.center¦居中（推荐）¦Centered (recommended)
portrait.left¦人物偏左¦Presenter left of center
portrait.right¦人物偏右¦Presenter right of center
portrait.full¦保留全高（稳妥）¦Full height (safer)
portrait.compact¦紧凑中景（减少头顶留白）¦Tighter medium shot (less headroom)
frame.half¦半身 · 默认¦Waist-up · default
frame.halfHint¦保留到腰部和两侧的手势空间。¦Include the waist with room for gestures on both sides.
anchor.deskShot.half¦优先半身，胸像或头像保留近景。请确认桌面或话筒不遮挡人物。¦Aim for waist-up; keep closer photos close. Check that the desk or microphone leaves the speaker visible.
frame.autoHalf¦照片拍到哪里就保留到哪里。胸像、大头照可以按近景使用。¦Use what the photo shows. Bust portraits and headshots can stay close.
frame.zoom¦人物缩放¦Presenter scale
frame.estimate¦人脸位置由轮廓估算，请核对取景。¦Face position estimated from the silhouette. Check the crop.
frame.target.native¦4:3 横屏¦4:3 landscape
frame.target.wide¦16:9 宽屏口播¦16:9 widescreen talk
frame.target.portrait¦9:16 竖屏¦9:16 portrait
frame.target.stack¦9:16 上下分屏¦9:16 stacked
frame.target.split¦16:9 左右分屏¦16:9 split
frame.target.lecture¦16:9 主讲镜头¦16:9 presenter shot
frame.target.pip¦16:9 圆形头像¦16:9 circular inset
frame.preview¦成片取景预览 · {target}¦Delivery preview · {target}
frame.adjust¦确认头顶和手势空间。调整景别、位置或缩放后请重新合成。¦Check headroom and gesture space. Recompose after changing the framing, position or scale.
frame.review¦请核对头顶、双肩和手势空间。¦Check headroom, shoulders and room for gestures.
frame.direct¦按 {aspect} 满幅制作。先选择背景，再调整人物位置和大小，无需补边。¦Full-frame {aspect}. Choose a background, then adjust presenter size and placement. No side fill.
frame.mismatch¦定妆照与当前画幅或镜位不匹配，请按新构图重新制作或导入。¦Recompose or import a portrait matching this format and camera.
frame.tight¦请核对头顶和下缘。近景合适可直接采用；需要更多手势空间时，再换拍到腰部的原照。¦Check the top and bottom edges. Keep this close-up if it works, or choose a waist-up photo for more gesture space.
frame.bust¦原照看起来是胸像，可以按胸像继续。检查双肩和下缘，想展示手势再换半身照。¦This looks like a bust portrait. Keep this framing after checking the shoulders and bottom edge, or use a waist-up photo for gestures.
frame.head¦原照看起来是大头照，可按近景使用，也适合圆形头像。请核对额头和下巴，不会补画身体。¦This looks like a headshot. A close-up or circular inset can work. Check the forehead and chin. No body is generated.
frame.shotHead¦近景（按原照）¦Close-up from source
frame.shotBust¦胸像（按原照）¦Bust from source
frame.noMic¦为避免挡脸，本次未叠加麦克风。¦The microphone was omitted to keep the face clear.
frame.noDesk¦为避免遮挡，本次未叠加桌面前景。¦The desk foreground was omitted to avoid occlusion.
frame.approx¦取景示意，实际人脸定位、页面或落位可能有差异。¦Framing estimate only. Face detection, slides and placement may vary.
frame.loading¦正在预览成片取景…¦Preparing the delivery preview…
frame.unavailable¦无法预览取景，请打开候选原图核对。¦Preview unavailable. Check the original candidate image.
frame.wide¦偏远 · 留更多环境¦Wider · more of the setting
frame.medium¦中景 · 常规口播¦Medium · standard presenter framing
frame.close¦偏近 · 突出五官¦Closer · emphasize the face
frame.wideHint¦人物目标约占画高 55–65%，适合留出更多环境。¦Aim for 55–65% of frame height to leave more room for the setting.
frame.mediumHint¦人物目标约占画高 65–75%，兼顾五官和动作。¦Aim for 65–75% of frame height to capture facial detail and gestures.
frame.closeHint¦人物目标约占画高 80–88%，更突出五官，手势空间较少。¦Aim for 80–88% of frame height for facial detail, with less room for gestures.
frame.center¦居中¦Centered
frame.left¦偏左 · 右侧留白¦Left · space on the right
frame.right¦偏右 · 左侧留白¦Right · space on the left
frame.centerHint¦推荐常规口播。¦Recommended for standard presenter shots.
frame.leftHint¦为右侧信息卡或字幕留位。¦Leave room for graphics or captions on the right.
frame.rightHint¦为左侧信息卡或字幕留位。¦Leave room for graphics or captions on the left.
frame.soft¦中性柔光口播（默认）¦Soft neutral presenter lighting (default)
frame.softHint¦柔和正面光、自然哑光肤质，尽量不让背景暖色和逆光染到脸上。¦Soft frontal light and natural matte skin. Keep warm spill and backlight off the face.
frame.location¦明亮实景 · 保留环境色¦Bright location · retain ambient color
frame.locationHint¦保留地点本来的环境色和光向，脸部仍补柔光，适合有明确氛围的实景。¦Retain the location's ambient color and light direction, with gentle fill on the face.
voice.natural¦自然原声（默认）¦Natural delivery (default)
voice.naturalHint¦只用参考音色和台词，不额外指定语速或情绪。¦Use only the reference voice and dialogue, without extra pacing or emotion instructions.
voice.steady¦沉稳讲解 · 节奏平稳¦Calm explanation · even pace
voice.steadyHint¦适合解释概念、数据和流程。¦For explaining concepts, data, and procedures.
voice.community¦社区参考 · ComfyUI-VoxCPM 可控克隆示例¦Community example · ComfyUI-VoxCPM controlled cloning
voice.soft¦柔和收尾 · 节奏偏慢¦Gentle close · slower pace
voice.softHint¦适合总结或有情绪的短段；这是风格引导，不保证每句都变慢。¦For conclusions or short expressive passages. This is style guidance, not a fixed speaking rate.
voice.bright¦轻快开场 · 稍快¦Lively opening · slightly faster
voice.brightHint¦适合开场、引入问题，语气更轻快。¦For openings or introducing a question with a lighter tone.
voice.quick¦快速带过 · 明亮饱满¦Quick transition · bright and full
voice.quickHint¦适合简短过渡或回顾，可能明显加快；不建议整段长文用。¦For short transitions or recaps. Can be noticeably faster; avoid for long passages.
voice.whisper¦轻声耳语 · 一句旁白¦Soft whisper · one aside
voice.whisperHint¦适合一句悄声提醒或插话，不作为常规讲解语气。¦Use for one quiet aside, not for regular narration.
editions.preview¦样片 · 片段 {clip}¦Preview · segment {clip}
editions.revision¦整片修订¦Full revision
editions.original¦原始成片¦Original video
editions.all¦所有有动效叠层的片段¦All segments with motion overlays
editions.working¦正在纯后期处理 · {current}/{total} 段 · 不调用 H3 或语音模型¦Post-production only · {current}/{total} segments · no H3 or voice model
editions.play¦播放¦Play
editions.download¦下载¦Download
editions.revert¦回到原版¦Restore original
editions.use¦采用这个版本¦Use this version
editions.switched¦已切换采用版本。¦Active version updated.
editions.rendering¦正在渲染¦Rendering
editions.empty¦完成一部智能自由编排成片后，就能在这里改版。¦Render an AI creative director video before making revisions here.
editions.noSafe¦这部成片没有可安全重渲染的动效叠层。¦This video has no motion overlay that can be safely re-rendered.
editions.noRuntime¦本机缺少动效组件；可查看、下载、回退历史版本。¦Motion tools are missing. Existing versions can still be viewed, downloaded, or restored.
editions.choose¦选择片段或全部，先预览，再生成新版本。¦Choose one or all segments. Preview before rendering a new version.
editions.previewDone¦样片已就绪，确认效果后可渲染整片。¦Preview ready. Review it before rendering the full video.
editions.renderDone¦新成片已通过尺寸与音画校验，原版未覆盖。¦The new video passed size and duration checks. The original was not overwritten.
editions.submitting¦正在提交…¦Submitting…
editions.current¦当前采用¦Active
editions.renderCount¦仅重渲染 {count} 段¦Re-rendered {count} segment(s)
editions.reused¦复用 {count} 段样片¦Reused {count} preview segment(s)
editions.postTime¦后期耗时 {seconds} 秒¦Post-production {seconds} s
jobs.prepare¦准备中¦Preparing
jobs.running¦运行中¦Running
jobs.waiting¦等待共享 ComfyUI 空闲¦Waiting for shared ComfyUI
jobs.queued¦已提交到 ComfyUI，等待开始¦Queued in ComfyUI
jobs.comfyRender¦ComfyUI 生成中 · {slot}¦ComfyUI rendering · {slot}
jobs.videoRender¦第 {scene} 段 · 正在生成与声音同步的人物画面¦Segment {scene} · generating the presenter in sync with speech
jobs.afterSampling¦采样已结束，正在处理输出画面¦Sampling complete · processing the output frames
jobs.imageCheck¦正在核对 H3 Image 工作流¦Checking the H3 Image workflow
jobs.imageBackground¦本地 H3 Image · 生成空场景底图¦Local H3 Image · generating the empty background
jobs.imageRenderBg¦H3 Image 正在生成空场景背景¦H3 Image is rendering the background
jobs.imageRenderAnchor¦H3 Image 正在生成人物定妆照¦H3 Image is rendering the reference portrait
jobs.reconnect¦暂时无法读取 ComfyUI 状态，正在重连¦ComfyUI status unavailable; reconnecting
jobs.saveMedia¦正在保存生成结果¦Saving generated media
jobs.loadPhoto¦正在载入原照；透明 PNG 会直接复用原透明度¦Loading the source photo; the alpha channel of a transparent PNG is reused
jobs.mask¦BiRefNet HR 正在计算发丝及人物边缘 · 不重画原照¦BiRefNet HR is isolating hair and portrait edges · no redraw
jobs.maskCPU¦共享 GPU 空间不足或忙碌 · 正以 CPU 运行同一 2048 抠图模型¦GPU is busy or short on memory · running the same 2048 matting model on CPU
jobs.photoCompose¦正在按选定比例和位置合成背景¦Compositing the background at the selected scale and position
jobs.photoSave¦正在保存无损定妆照和透明人像¦Saving the lossless reference and transparent portrait
jobs.preparePhotoBg¦正在验证并准备原照与背景图¦Checking and preparing source photo and background
jobs.preparePhoto¦正在验证并准备人物原照¦Checking and preparing the source photo
jobs.backgroundReady¦背景图可预览，确认后选作定妆背景¦Background ready to preview and approve
jobs.cutoutReady¦原照合成完成，待人工验收¦Portrait composited; awaiting review
jobs.anchorReady¦定妆照待人工验收¦Reference portrait awaiting review
jobs.prepareVoice¦正在准备音色参考¦Preparing the voice reference
jobs.voiceReady¦音轨已生成，待试听¦Audio generated; review before using
jobs.videoReady¦质量验收完成 · 已拼接¦Quality checks completed · video joined
jobs.reviewState¦待人工复核¦Awaiting manual review
jobs.done¦已完成¦Complete
jobs.errorState¦任务已暂停，可检查后继续¦Job stopped; review before resuming
jobs.resumed¦恢复；已有 ComfyUI ID 不重复提交¦Resuming without resubmitting existing ComfyUI jobs
jobs.resumedVoice¦正在恢复；已生成的音轨不重复计算¦Resuming without regenerating completed audio
jobs.motionCheck¦检查无声动作参考片段¦Checking the silent motion reference
jobs.autoRetry¦第 {scene} 段未达质量门槛 · 换种子自动重跑一次¦Segment {scene} missed the quality threshold; retrying once with a new seed
jobs.sceneRetry¦第 {scene} 段 · 单段重跑¦Segment {scene} · retrying this segment
jobs.scenePrepare¦第 {scene} 段 · 准备画面¦Segment {scene} · preparing picture
jobs.sceneQuality¦第 {scene} 段 · 核对人脸大小、位置和帧数¦Segment {scene} · checking face size, position, and frame count
jobs.sceneAudio¦第 {scene} 段 · 保存可试听候选¦Segment {scene} · saving audio candidate
jobs.sceneRender¦第 {scene} 段 · 合成画面、字幕与音轨¦Segment {scene} · compositing picture, captions and audio
jobs.verifyFinal¦核验成片帧数与音画时长¦Verifying frame count and audio/video durations
jobs.sceneHistory¦历史片段 {scene} · 质量复查（不改旧文件）¦Historical segment {scene} · checking quality without changing old files
jobs.qualityPending¦有 {count} 段待复核或重跑{suffix}¦{count} segment(s) need review or a retry{suffix}
jobs.qualityPrevious¦ · 上一版成片保留¦ · previous video kept
jobs.qualityDone¦检查完成 · 原成片保留，可单独重跑或采用候选¦Checks complete. The original video is kept. Retry a segment or adopt a candidate.
jobs.joining¦合并已选片段并验收成片帧数及音画时长¦Joining selected segments and checking frame count and audio/video durations
jobs.sceneCandidate¦第 {scene} 段新候选已保存 · 试听确认后再采用，原成片不变¦New candidate for segment {scene} saved. Review it before adopting; the original video is unchanged.
jobs.alignAudio¦检查并对齐第 {scene} 段音轨¦Checking and aligning audio for segment {scene}
jobs.qualityRegistered¦已登记片段质量操作¦Segment quality operation queued
jobs.labelAnchor¦定妆草稿¦Reference draft
jobs.labelBackground¦背景图¦Background
jobs.labelVoice¦音轨草稿¦Audio draft
jobs.labelVoiceBatch¦批量音轨¦Batch audio
jobs.labelTest¦片段生成¦Segment render
jobs.labelFull¦全片¦Full video
jobs.noProject¦本项目还没有任务。¦No jobs in this project yet.
jobs.noUnfiled¦没有未归档任务。¦No unfiled jobs.
jobs.returnProject¦返回本项目任务¦Back to project jobs
jobs.projectOnly¦只显示本项目的试音、生成和成片。¦Showing tests, generation, and finished videos for this project only.
jobs.unfiledCanAttach¦过去未关联项目的任务。可将选中的历史任务归入当前项目，不会移动文件。¦Jobs not linked to a project. You can attach one to this project without moving its files.
jobs.unfiledOpenFirst¦过去未关联项目的任务。打开一个项目后可以手动归入。¦Jobs not linked to a project. Open a project to attach one.
jobs.resume¦恢复任务¦Resume job
jobs.retryFailed¦重新计算失败片段并继续¦Recompute failed segment and continue
jobs.retryingFailed¦正在重新计算失败的片段，保留已完成部分¦Recomputing the failed segment. Completed work is preserved.
jobs.retryChanged¦任务状态已变化，请刷新后重新确认。¦The job has changed. Refresh before retrying.
jobs.retryUnknown¦无法确认原任务已失败，未重复提交。请先核对 ComfyUI 的任务记录。¦The failure could not be confirmed. Nothing was resubmitted. Check ComfyUI history first.
jobs.interrupted¦应用已重启，请核对任务状态。¦The app restarted. Check the job status.
jobs.attach¦归到当前项目¦Attach to this project
jobs.audioDownload¦下载音轨¦Download audio
jobs.videoDownload¦下载成片¦Download video
jobs.selectedDownload¦下载当前采用版¦Download active version
jobs.reviewAnchor¦在制作区查看定妆草稿¦Review reference draft in the editor
jobs.reviewBackground¦在制作区查看背景图¦Review background in the editor
jobs.inspect¦复查历史片段质量¦Review quality of historical segments
jobs.recompose¦复用口播，只重新合成¦Recompose using the original presenter video
jobs.previewCandidate¦预览候选¦Preview candidate
jobs.adoptCandidate¦采用候选¦Use candidate
jobs.manuallyAdopt¦人工确认后采用¦Review and use
jobs.retryScene¦换种子生成本段候选（保留原片）¦Try a new seed for this segment (keep original)
jobs.seedNote¦「重新生成」使用当前设置和固定起始种子。想比较不同表演，请用下方的「换种子生成本段候选」。¦Regenerate uses the current settings and the fixed initial seed. To compare performances, try a new seed below.
jobs.versions¦成片版本记录¦Video version history
jobs.ready¦空闲¦Idle
jobs.offline¦ComfyUI 未连接¦ComfyUI is offline
jobs.statusUnavailable¦ComfyUI 状态暂不可查¦ComfyUI status unavailable
errors.missing¦找不到该页面¦Page not found
errors.request¦请求失败¦Request failed
errors.network¦无法连接布布 AI 数字人。请检查启动窗口，再重试。¦Cannot reach Bubu AI Avatar. Check the launch window and try again.
errors.busy¦已有任务正在运行¦Bubu AI Avatar already has a running job.
errors.consent¦先确认肖像、音色和第三方素材有权使用¦Confirm you have permission to use the likeness, voice, and third-party assets.
errors.approveAudio¦生成视频前先确认音轨已试听¦Review and approve the audio before generating video.
errors.applyPlan¦请先确认演示编排并应用到片段¦Review and apply the presentation plan to its segments first.
errors.noScene¦需要演示片段¦Presentation segments are required.
errors.noPhoto¦请先选择一张人物原照¦Choose a source photo first.
errors.noBackground¦请先上传背景，或在背景预览里点「用作定妆背景」。¦Upload a background or choose Use as reference background in its preview.
errors.backgroundBrief¦请先填写要生成的背景描述¦Enter a description for the background first.
errors.originalDiagnostic¦原始诊断¦Original diagnostic
asset.preview¦本地素材预览¦Local asset preview
asset.view¦查看素材¦View asset
asset.clear¦清除¦Clear
asset.saving¦正在保存素材…¦Saving asset…
asset.saved¦素材已保存在本机¦Asset saved locally
anchor.styleBackground¦AI 背景图风格¦AI background style
anchor.bgOnlyHint¦只影响新生成的背景图，不会调整人物的肤质、色调或光线。¦Applies only to new backgrounds. The presenter's skin texture, color, and lighting are not changed.
anchor.bothStyles¦同时用于新背景图和新定妆照。¦Applies to both new backgrounds and reference portraits.
anchor.placementHint¦缩放是目标值，不会放大原片或补画身体。人物下缘需要贴合画面，实际缩放可能受限。¦Scale is a target. The original is not enlarged or extended; keeping the torso grounded can limit the adjustment.
anchor.deskShot.wide¦取景稍远，留出更多环境和手势空间。¦A wider shot leaves more room for the surroundings and gestures.
anchor.deskShot.medium¦按所选场景取景，兼顾面部和上身。¦The scene’s default framing balances the face and upper body.
anchor.deskShot.close¦取景更近，突出面部，手势空间较少。¦A tighter shot emphasizes the face and leaves less room for gestures.
anchor.h3Placement¦这是 H3 构图指令，不是像素锁定。¦This guides H3 framing; it does not lock pixels.
anchor.fixedCenter¦竖屏上下分屏固定使用居中构图。¦Portrait split screen uses centered framing.
anchor.compositing¦正在合成定妆照…¦Compositing the reference portrait…
anchor.generating¦正在生成定妆照…¦Generating the reference portrait…
anchor.compose¦合成定妆照草稿¦Composite reference draft
anchor.thumb¦当前定妆照缩略图¦Current reference portrait thumbnail
anchor.methodCutout¦原照抠图合成¦Source photo cutout and composite
anchor.methodH3¦H3 重绘¦H3 redraw
anchor.methodUpload¦上传的成品照片¦Uploaded reference portrait
anchor.methodUnknown¦历史来源未记录¦Historical source not recorded
anchor.oldPending¦这张旧定妆照尚未验收，请在下方确认。¦This older reference is unapproved. Review it below.
anchor.notApproved¦还没有已验收定妆照。¦No approved reference portrait yet.
anchor.centeredDone¦已确认人物居中；竖屏下半屏将保留这张定妆照的完整构图。¦Presenter confirmed as centered. The lower area retains this reference composition.
anchor.useAlpha¦沿用原照透明通道¦Reused the original alpha channel
anchor.matteModel¦BiRefNet HR · 2048 抠图¦BiRefNet HR · 2048 px matting
anchor.centerAndAdopt¦确认人物居中并采用¦Confirm centered framing and use
anchor.badCrop¦这张草稿按偏侧构图制作，请用居中位置重新制作，或上传居中的 4:3 定妆照。¦This draft is off-center. Recreate it with centered framing or upload a centered 4:3 reference.
anchor.checkCenter¦请在预览中确认人物实际在水平正中，再采用。定妆构图会被保留到视频中。¦Check that the presenter is horizontally centered before approval. The video retains this framing.
anchor.reviewNoReplace¦验收面相、比例和背景后再采用；当前定妆照不会自动换掉。¦Review likeness, proportions, and background. The active reference is not replaced automatically.
anchor.checkBeforeUse¦核对面相、比例和背景。验收后才用于口播。¦Check likeness, proportions, and background. Approval is required before using it.
anchor.cutoutHint¦原照抠图或透明 PNG 与实景合成时，会自动清理杂边、轻微柔化轮廓并融入少量环境光。不重画脸，也不补画缺失的身体部位。¦When placing a photo cutout or transparent PNG in a scene, the app cleans up fringes, gently softens edges and adds a hint of ambient light. It won’t redraw faces or fill in missing body parts.
anchor.h3Hint¦重绘可能改变长相，只有换图或调整构图仍无法解决时再考虑。这里的 H3 会尝试保留原服装。若必须换装或改姿势，可让 Agent 单独制作，经核对后从「复用已有定妆照」导入。¦Redrawing can change likeness. Try a different photo or framing first. H3 here aims to keep the original clothing. If a new outfit or pose is essential, ask your agent for a new reference, review it, then import it via Use an existing reference.
anchor.pendingAdded¦已加入待验收区，未替换当前定妆照。¦Added for review. The active reference is unchanged.
anchor.regenerateCentered¦这张草稿按偏侧构图制作，请重新制作居中定妆照。¦This draft is off-center. Create a centered reference instead.
anchor.approvedDone¦已使用这张定妆照；新生成的口播将用它作为参考。¦Reference approved. New presenter clips will use it.
anchor.centerConfirmed¦已确认当前定妆照的人物居中。¦Presenter confirmed as centered in the active reference.
anchor.verticalMissing¦竖屏上下分屏请先验收一张人物居中的 4:3 定妆照。¦Approve a centered 4:3 reference for the portrait split layout.
anchor.verticalOffCenter¦当前定妆照人物偏左或偏右，请换一张居中定妆照；系统不会裁切或移动人物。¦The presenter is off-center. Choose a centered reference; the app will not move or crop the presenter to center.
anchor.verticalConfirm¦请在「人物定妆」预览当前照片，并确认人物居中。¦Preview the photo in Reference portrait and confirm that the presenter is centered.
background.generating¦正在生成背景图…¦Generating the background…
background.candidate¦生成的背景图候选¦Generated background candidate
background.applied¦已用作定妆背景¦In use as the reference background
background.historical¦历史背景图¦Previous background
background.selected¦已选用¦Selected
background.pendingAlternate¦待确认 · 当前仍使用上方已选背景¦Awaiting approval · previous selection stays active
background.requireReview¦确认后才会用于定妆照¦Approval required before using
background.compositeHint¦先按人物画幅取景，再合成人像，不重绘。¦The background is framed for the presenter before compositing, without redrawing.
background.referenceHint¦已选背景会作为下一张定妆照的环境参考。¦The selected background guides the environment in the next reference.
background.emptyHint¦只生成空场景，不把原照交给背景模型。预览满意后点「用作定妆背景」。¦Only an empty scene is generated. The background model does not receive the portrait. Review the scene and choose Use as reference background.
background.uploadHint¦建议选无人物、构图清晰的场景图。¦Choose a clear, well-composed background without people.
jobs.imageSubmitting¦正在提交本地图像任务¦Submitting local image job
jobs.imageIncomplete¦生成未完成¦Generation did not complete
jobs.imageConnecting¦已提交，正在获取本地任务状态¦Submitted · fetching local job status
jobs.elapsed¦已等待 {seconds} 秒¦Elapsed: {seconds} s
jobs.reconnecting¦暂时读不到状态，正在重连。无需重复提交。¦Status unavailable; reconnecting. Do not submit again.
jobs.imageWait¦完成后会在这里预览，可以先编辑其他内容。¦The result will appear here. You can edit elsewhere while waiting.
jobs.tailMotion¦当前用动作参考控制表演，首尾帧优化暂停。关闭动作参考后会恢复之前的选择。¦Motion reference controls performance. First/last-frame matching is paused until the motion reference is disabled.
jobs.tailExplain¦适用于所有新生成的人物片段。按模型帧数，句尾最多补 {p0} 秒作对齐；触及时长上限则保留首帧。纯图解和复用片段不重生；不会引用前一段末帧。¦For new presenter clips. The model may add up to {p0} seconds at the end for frame alignment, or use first-frame-only at the duration limit. Graphics and reused clips are not regenerated. Prior tail frames are not reused.
output.talkShort¦纯口播¦Presenter only
output.verticalLecture¦竖屏讲解 · 720 × 1280¦Portrait presentation · 720 × 1280
ai.notReady¦AI 配置未就绪，使用本地规则¦AI is not configured; using local rules
ai.disabled¦已关闭 AI，使用本地规则¦AI is off; using local rules
ai.missingKey¦未填 API Key，使用本地规则¦No API key entered; using local rules
ai.apiNote¦使用 OpenAI API 单独计费；Key 只保留在当前页面，不保存或导出。¦OpenAI API usage is billed separately. The key stays in this page and is not saved or exported.
ai.rulesNote¦不发出新的 AI 请求；仍可使用规则和已经保存的编排。¦No new AI requests are sent. Local rules and saved plans remain available.
ai.cliNote¦复用这台电脑登录的 Codex CLI，无须填写 API Key。连接不可用时保留本地规则。¦Uses the existing Codex CLI login. No API key is required. Local rules remain available if disconnected.
ai.defaultModel¦默认 {p0}¦Default: {p0}
prompt.connectAI¦同步和自定义动作翻译需要在通用设置接入 AI。¦Connect AI in Settings to sync or translate custom cues.
prompt.stillUntranslated¦可先翻译原动作，或直接填入新的中文表演指令。¦Translate the original cue first, or enter new Chinese directions.
prompt.translating¦正在翻译自定义动作；提交原文不会改变。¦Translating custom cues. The submitted prompt will not change.
prompt.syncing¦正在同步英文；成功前仍使用原提示词。¦Syncing English. The original prompt remains active until this succeeds.
prompt.completed¦中文解读已补全，提交原文未改动。¦Chinese reading copy updated. The submitted prompt is unchanged.
prompt.copyDone¦已复制¦Copied
prompt.copyError¦无法访问剪贴板；可直接选中文本复制。¦Clipboard unavailable. Select and copy the text manually.
prompt.localPreview¦填入台词后自动显示本地规则版。¦Enter dialogue to preview the local rules-based prompt.
prompt.waitAI¦正在用 AI 优化；下方显示的是优化前的提示词。¦AI is optimizing. The previous prompt remains visible below.
perf.optimizing¦正在优化表演…¦Directing performance…
perf.optimizeAgain¦重新 AI 优化表演¦Redo AI performance direction
perf.aiPlan¦AI 表演方案¦AI-directed performance
perf.ruleSteady¦本地规则 · 自然口播¦Local rules · natural delivery
perf.draftAnchorInvalid¦台词已改，原动作锚点无效，请修正后应用或恢复快捷动作。¦Dialogue changed. Fix the timing cue and apply it, or restore the quick gesture.
perf.draftPending¦手动草稿未应用；下方仍显示当前生效的提示词。¦The manual draft has not been applied. The current prompt is shown below.
perf.draftActive¦当前手动编排已应用。¦Manual direction is active.
perf.quickHelp¦可直接用快捷动作，或添加动作后点应用。¦Use a quick gesture, or add cues and apply them.
perf.moveUp¦上移¦Move up
perf.removeCue¦移除¦Remove
perf.timing¦动作时机¦Cue timing
perf.chooseCue¦选择动作¦Choose cue
perf.anchorHint¦从上方台词原样摘一小句（只能出现一次）¦Copy a short phrase from the dialogue that occurs only once
perf.anchorText¦台词锚点¦Dialogue anchor
perf.cueExample¦例如：右手在胸口以下朝左短暂示意，再放松。¦e.g. Gesture briefly to the left, below chest level, then relax the right hand.
perf.cuePrompt¦动作提示词（可编辑）¦Gesture prompt (editable)
perf.draftImported¦已带入手动草稿。可编辑，应用后才生效。¦Copied to the manual draft. Edit and apply it to use it.
perf.draftApplied¦手动编排已应用；台词和音轨保持不变。¦Manual direction applied. Dialogue and audio are unchanged.
perf.draftCleared¦已清除手动编排，使用快捷动作。¦Manual direction cleared. The quick gesture is active.
perf.quickRestored¦已恢复快捷动作。¦Quick gesture restored.
perf.noExtra¦自然口播 · 不加额外手势¦Natural delivery · no extra gestures
scene.selectIndex¦选择片段 {p0}¦Select segment {p0}
scene.index¦片段 {p0}¦Segment {p0}
scene.editIndex¦当前片段 {p0}¦Editing segment {p0}
scene.estimate¦片段 {p0} · 预计 {p1} 秒¦Segment {p0} · about {p1} seconds
scene.max¦最多 30 个片段¦Up to 30 segments
timeline.label¦片段时间轴¦Segment timeline
timeline.previous¦向左查看更多片段¦Show earlier segments
timeline.next¦向右查看更多片段¦Show later segments
timeline.count¦{start}–{end} / 共 {total} 段¦{start}–{end} of {total}
timeline.info¦查看片段摘要¦Show segment summary
timeline.emptyTitle¦未填写台词¦Untitled segment
timeline.estimated¦约 {seconds} 秒¦~{seconds} s
timeline.editorTabs¦当前片段编辑区¦Current segment editor
timeline.tab.dialogue¦台词¦Script
timeline.tab.performance¦表演¦Acting
timeline.tab.captions¦字幕¦Captions
ux.preference¦表演要求（选填）¦Performance preference (optional)
ux.preferenceHint¦例如：对比两个方案时，双手自然分开¦Example: gently separate both hands when comparing two ideas
ux.keepAI¦未应用新建议，原表演保留。¦No changes applied. Previous performance kept.
ux.invalidAI¦AI 编排失败，原表演已保留。¦AI planning failed. Your previous performance was kept.
ux.blocked¦请先完成编辑，或等待正在运行的任务结束。¦Finish editing or wait for the running job.
ux.post¦只重新合成本段¦Recompose this segment
ux.pickMissing¦所选片段必须有可用台词、授权和音色参考。¦Selected segments need dialogue, consent and a voice reference.
ux.batch¦已提交 {n} 段，将单独保留本次任务。¦Submitted {n} segments as a separate job.
ux.fullConfirm¦本次将新生成人物 {new} 段，复用 {reuse} 段、纯图解 {board} 段。只改字幕或版式可取消并在全片验收中选择「只重新合成」。继续？¦New takes: {new}. Existing footage: {reuse}. Graphics only: {board}. For captions or layout only, cancel and use Recompose under Review. Continue?
timeline.tab.audio¦音轨¦Audio
timeline.tab.visual¦画面素材¦Visuals
timeline.tab.preview¦单段成片¦Takes
timeline.loadPreview¦加载并播放预览¦Load and play preview
timeline.previewEmpty¦当前段还没有关联的成片。可以单独生成；更早的结果仍可在本项目任务中打开。¦No render is linked to this segment yet. Generate it separately, or open older results in Project jobs.
timeline.previousTake¦片段设置已改动。下方是上一次的结果；重新生成后会更新。¦This segment has changed. The result below is from the previous run; regenerate to update it.
timeline.status.draft¦待填台词¦Needs dialogue
timeline.status.audio¦待确认音轨¦Needs approved audio
timeline.status.ready¦待生成画面¦Ready to render
timeline.status.running¦正在处理¦In progress
timeline.status.review¦待复核成片¦Needs review
timeline.status.error¦需处理¦Needs attention
timeline.status.done¦成片可预览¦Render available
timeline.status.stale¦已有旧版，待更新¦Older render available
timeline.assetPresent¦有画面素材¦Visual asset attached
animation.noSlot¦找不到不会遮住人物的动画位置，请改用全屏图解。¦No unobstructed space for the animation beside the presenter. Try a full-screen visual.
animation.sourceMissing¦找不到 HTML 动画素材。¦The HTML animation source was not found.
director.invalid¦请核对主题或原稿、风格、时长（8–180 秒）和资料长度。¦Check the topic or script, style, reference length and target duration (8–180 seconds).
director.format¦导演的回复格式不完整，请检查模型是否支持所选输出格式。¦The director returned an incomplete response. Check structured output support for this model.
director.planInvalid¦两次分镜都未通过台词、时长或画面校验。请调整目标时长或拆短原稿。¦Neither draft passed narration, timing or storyboard checks. Adjust the target length or shorten the script.
director.badArt¦动效未通过渲染或透明度检查，原片未改。请简化本段创意后重试。¦The animation failed rendering or transparency checks. Nothing was replaced. Simplify the brief and retry.
director.stale¦项目或片段已有变化，请重新打开项目并预演该段。¦The project or scene changed. Reopen the project and rehearse again.
director.scene¦请选择知识讲解或智能自由编排中的人物叠层或全屏图解片段。¦Choose a presenter overlay or graphic board in an explainer or a free-form presentation.
director.inputs¦请确认素材授权并采用本段音轨。人物叠层还需确认定妆照。¦Confirm rights and approve the narration. A presenter overlay also needs an approved portrait.
director.busy¦这个片段正在预演，稍后查看进度，无需重复提交。¦This segment is already in rehearsal. Check its progress instead of resubmitting.
animation.windowInvalid¦叠层的显示时间必须在本段内，并至少持续一帧。¦Keep the overlay within the scene and show it for at least one frame.
animation.layerInvalid¦透明叠层仅适用于知识讲解或智能自由编排中的人物叠层 HTML。¦Transparent HTML layers require a presenter overlay in an explainer or free-form presentation.
animation.studioLayerRequired¦智能自由编排的人物叠层必须使用透明 HTML 动画。¦Studio presenter overlays require transparent HTML animation.
animation.studioSource¦演示动画仅可用于智能自由编排已改绘的图解或人物叠层，不可替换原始页。¦Presentation animations require a redesigned graphic in Studio, either full-screen or layered. Original slides cannot be replaced.
animation.studioEvidence¦请核对动画对应的引用页、原文和数据。仅可使用来源支持的台词与图解。¦Verify the cited slides, quotes and data for this animation. Narration and graphics must be supported by those sources.
animation.studioFallback¦保留的原图解 · 应用 HTML 后，成片以动画为准。¦Fallback graphic · Applied HTML takes precedence in the video.
animation.studioLayout¦本段使用自定义动画。如需更换版式，请先在「画面素材」恢复原图解。¦Custom animation is attached. Restore the original graphic in Visuals before changing the layout.
animation.studioSplit¦请先在「画面素材」恢复原图解，再拆分片段，以免将整段动画重复使用。¦Restore the original graphic in Visuals before splitting, so the full animation is not repeated.
animation.studioReplace¦替换本段已采用的动画？原图解和旁白将保留。¦Replace the applied animation? The original graphic and narration will be kept.
animation.studioReturn¦恢复本段原图解？将解除与这份动画的关联，不会删除原文件。可撤销。¦Restore the original graphic? This detaches the animation without deleting the file. You can undo this.
animation.rangeInvalid¦动画取用区间无效，请检查入点、出点和素材时长。¦Invalid animation range. Check the in point, out point, and source duration.
animation.rangeUnsaved¦动画区间未保存。请先到「画面素材」修正入点或出点。¦The animation range has not been saved. Fix the in or out point in Visuals first.
animation.rangeTooLong¦动画取用区间比该段成片长，请先调整入点或出点。¦The selected animation range is longer than this segment. Adjust the in or out point.
animation.previewBusy¦已有一段 HTML 正在生成预览，完成后可再试。¦Another HTML preview is rendering. Try again once it finishes.
animation.preparingScene¦正在准备第 {scene} 段动画素材¦Preparing animation for segment {scene}
animation.summaryRange¦素材第 {start}–{end} 秒¦Source range: {start}–{end} s
animation.recompose¦只重合成本段动画¦Recompose animation only
animation.cannotReuseShot¦未找到符合当前台词、音轨与表演设置的已验收口播。请重新生成本段。¦No approved presenter take matches the current narration and performance. Regenerate this segment.
animation.htmlSize¦请上传不超过 2 MB 的自包含 HTML。¦Upload a self-contained HTML file no larger than 2 MB.
animation.htmlDocument¦没有读到有效的 UTF-8 HTML 页面。¦No valid UTF-8 HTML document was found.
animation.htmlMetadata¦HTML 声明的动画时长或预设区间无效。¦The HTML declares an invalid animation duration or named range.
animation.htmlRuntime¦缺少本机浏览器或动效组件，暂不能录制 HTML。仍可使用已有视频。¦HTML capture requires a local browser and the motion runtime. You can still use existing video.
animation.htmlNeedsSeek¦普通 HTML 只能从 0–15 秒开始录制。更晚的入点需要素材提供时间轴接口。¦Ordinary HTML can only start recording within the first 15 seconds. Later points require the timeline interface.
animation.htmlOffline¦HTML 未能保持在离线预览中。请检查素材是否依赖外部网页或文件。¦The HTML did not stay in the offline preview. Check for dependencies on external pages or files.
animation.renderTimeout¦HTML 预览渲染超时，请缩短区间或简化页面。¦HTML preview rendering timed out. Shorten the range or simplify the page.
animation.videoInvalid¦无法读取动画视频，请选择可正常播放的 MP4、WebM 或 MOV。¦Cannot read the animation video. Choose a playable MP4, WebM, or MOV.
script.provider¦将讲稿交给 {p0}；不会上传照片、声音或视频。¦Sends the script to {p0}. Photos, audio, and videos are not uploaded.
script.batchSubmitting¦正在提交批量音轨…¦Submitting batch audio…
script.rights¦先确认素材使用权。¦Confirm permission to use assets first.
script.chooseVoice¦先选择音色参考。¦Choose a voice reference first.
script.missingLine¦请补齐台词。¦Complete the dialogue.
script.reuseVideo¦第 {n} 段需要上传复用的口播视频。¦Upload the presenter video for segment {n}.
script.reuseAudio¦请先在第 {n} 段试听并采用与复用视频匹配的音轨。¦Review and adopt a matching audio track for the reused video in segment {n}.
script.batchReady¦{p0}/{p1} 段音轨可用。¦{p0}/{p1} audio tracks ready.
script.needAnchor¦生成含人物的片段前先验收定妆照。¦Approve a reference portrait before generating presenter segments.
script.renderAll¦生成并拼接整片¦Render and join the full video
script.aiWorking¦AI 正在按语义断段、安排表演…¦AI is splitting the script by meaning and planning the performance…
script.rulesWorking¦正在按句子和时长初步断段…¦Splitting by sentence boundaries and estimated duration…
script.stale¦内容或配置已经变化，旧结果未应用，请重新规划。¦Content or settings changed. The old result was not applied. Generate a new plan.
script.coverage¦已核对原稿覆盖，无删改台词。¦Script coverage checked. No dialogue was deleted or rewritten.
script.applied¦已应用 {p0} 段纯口播，原定妆照、音色和字幕设置不变。¦Applied {p0} presenter segments. The reference, voice, and caption settings are unchanged.
script.resumeHint¦已生成片段保留，可从最近任务继续。¦Completed segments are kept. Resume from recent jobs.
script.durationIssues¦第 {segments} 段实测时长超限或不足，请在片段区调整后重做。¦Audio duration is outside the limits for segment(s) {segments}. Adjust and regenerate them in the editor.
audio.oldJob¦上次任务未完成，可以重新生成。¦The previous job did not complete. You can regenerate.
audio.default¦（默认）¦ (default)
audio.readDuration¦正在读取时长…¦Reading duration…
audio.readFailed¦无法读取音轨时长¦Could not read audio duration
audio.userUpload¦手动上传¦Uploaded
audio.previous¦此前采用¦Previously adopted
audio.localGeneration¦本地生成¦Generated locally
audio.candidateIndex¦候选 {p0} · {p1}¦Candidate {p0} · {p1}
audio.pick¦选择¦Select
audio.removeCandidate¦移出候选¦Remove candidate
audio.timings¦模型加载 {p0} 秒 · 合成 {p1} 秒¦Model load {p0} s · synthesis {p1} s
audio.params¦本次生成参数¦Generation settings
audio.blockedLocal¦已有本地任务在运行，结束后可生成。¦A local job is running. You can generate audio when it finishes.
audio.blockedAI¦AI 文字处理完成后可生成。¦Wait for AI text processing to finish before generating audio.
audio.blockedRequest¦请求处理中，请稍候。¦Bubu AI Avatar is processing a request.
audio.blockedComfy¦共享 ComfyUI 正在生成，空闲后可提交音轨。¦Shared ComfyUI is busy. Submit audio when the queue is idle.
audio.blockedOffline¦共享 ComfyUI 未连接，启动后再试。¦Shared ComfyUI is offline. Start it and try again.
audio.needDialogue¦填写本段台词¦Enter dialogue for this segment
audio.needVoice¦设置音色参考¦Set a voice reference
audio.needRights¦确认素材使用权¦Confirm asset permissions
audio.generating¦正在生成音轨…¦Generating audio…
audio.regenerate¦重新生成音轨¦Regenerate audio
audio.keepEditing¦可继续编辑其他片段。¦You can continue editing other segments.
audio.uploadForReuse¦复用口播时，请上传或采用和原画面口型匹配的音轨。¦For reused clips, upload or adopt audio that matches the original lip movement.
audio.refMissing¦本段还未提交。先设置一次音色参考，之后各段可重复使用。¦Not submitted. Set one voice reference to reuse across segments.
audio.rightsMissing¦本段还未提交。请核对并勾选素材使用权。¦Not submitted. Review and confirm the asset permissions.
audio.generatesCandidate¦重新生成会新增一条候选，不会替换已有音轨。¦Regenerating adds a candidate without replacing existing audio.
audio.canRegenerate¦可继续使用已选音轨，也可以重新生成候选。¦Keep the selected audio or generate another candidate.
audio.modelIsolation¦用当前参考音色合成本段台词，不会启动视频生成。¦Synthesizes this dialogue using the selected voice. The video model is not run.
audio.jobConnecting¦已提交，正在连接本地语音任务¦Submitted · connecting to the local audio job
audio.submitting¦正在提交本地音轨任务¦Submitting local audio job
audio.candidateCount¦{p0} 条¦{p0} candidate(s)
audio.adopting¦当前采用¦Active
audio.oldDialogue¦对应旧台词¦For previous dialogue
audio.reviewCurrent¦当前音轨 · 需确认¦Current audio · review required
audio.needCandidate¦请先选择一条候选。¦Choose an audio candidate first.
audio.wrongDialogue¦这条对应旧台词，不能直接采用。¦This audio matches previous dialogue and cannot be used directly.
audio.alreadyActive¦当前已采用这条音轨。¦This audio is already active.
audio.badRead¦无法读取这条音轨。¦Could not read this audio.
audio.listenFirst¦试听确认后再采用。¦Listen and confirm before using it.
audio.lengthLimit¦这条音轨超出本段时长限制。¦This audio is outside the segment duration limits.
audio.checkSelection¦正在读取所选音轨时长…¦Reading the selected audio duration…
audio.beforeUpload¦先填写与录音一致的台词，再上传本段音轨。¦Enter the matching dialogue before uploading this segment's audio.
reference.voiceRemoved¦已移除音色参考；已采用的片段音轨不变。¦Voice reference removed. Adopted segment audio is unchanged.
reference.savingVideo¦正在把视频存入本机…¦Saving video locally…
reference.videoReady¦视频已就绪，可以播放并选择要截取的时间。¦Video ready. Play it and choose the part to trim.
reference.noPreview¦预览未就绪；也可以手动填写开始秒数。¦Preview unavailable. You can enter a start time manually.
reference.sameVideo¦已选用同一个视频；动作片段和音色片段可以选不同的时间。¦Using the same recording. Motion and voice clips can use different time ranges.
reference.motionDisabled¦动作参考已关闭，恢复定妆照＋锁定音轨。¦Motion reference disabled. Reference portrait and locked audio restored.
reference.needTrim¦请先选择视频并填好秒数。¦Choose a video and enter the trim times first.
reference.localWorking¦正在本机处理参考素材…¦Processing reference assets locally…
reference.sourceChanged¦已切换源视频，刚才的提取结果未自动采用。¦The source changed. The extracted clip was not applied automatically.
reference.extracted¦已提取 {p0} 秒原声，先试听，再点试音。¦Extracted {p0} seconds of original audio. Listen before generating a voice test.
reference.motionEnabled¦已启用无声动作参考；建议先单独生成一个片段。¦Silent motion reference enabled. Generate one segment first.
jobs.checkAndSubmit¦正在检查素材并登记任务…¦Checking assets and submitting the job…
jobs.agreeAudio¦先在片段 {p0} 试听并采用与台词一致的音轨。¦Review and adopt matching audio for segment {p0} first.
jobs.emptyReference¦定妆素材准备。¦Preparing the reference portrait.
jobs.receipt¦已登记 {p0}，下方会显示当前步骤。¦Job {p0} submitted. Progress appears below.
jobs.receiptRunning¦已登记 {id} · 正在执行：{step}¦Job {id} submitted · Running: {step}
jobs.receiptDone¦{kind}已完成 · {id}¦{kind} complete · {id}
jobs.receiptReview¦{kind}待人工复核 · {id}¦{kind} needs review · {id}
jobs.receiptError¦{kind}失败，请查看任务详情 · {id}¦{kind} failed. Check job details · {id}
jobs.receiptPaused¦{kind}已暂停，请查看任务详情 · {id}¦{kind} paused. Check job details · {id}
jobs.postOnly¦仅后期合成¦Post-production
jobs.qcPass¦自动通过¦Passed automatic checks
jobs.qcFail¦未通过¦Failed checks
jobs.qcSkip¦复用 / 图解¦Reuse / graphics
jobs.qcRunning¦生成或验证中¦Generating or verifying
jobs.qcExplain¦自动检查人脸构图和画面规格。口型、表情与语气请试听看片。换种子不改原稿、定妆或音轨。¦Automatically checks face framing and video specs. Review lip sync, expressions, and delivery yourself. Changing the seed does not change the script, reference, or audio.
jobs.qcPendingOld¦下面的候选还未全部验收；上方仍是上一版成片。¦Some candidates are still awaiting review. The previous video is shown above.
jobs.qcConfirm¦此候选没有自动通过。请先确认人物比例、口型和接缝。确定仍采用吗？¦This candidate did not pass automatic checks. Review proportions, lip sync, and seams before using it. Continue?
jobs.pagination¦{p0} / {p1} 页¦Page {p0} of {p1}
jobs.anchorRejected¦仅保留用于排查，不可选用。¦Kept for troubleshooting only; cannot be selected.
jobs.backgroundRejected¦仅保留用于排查，不可选作背景。¦Kept for troubleshooting only; cannot be used as a background.
jobs.reuseMismatch¦第 {number} 段的音轨、人物素材或表演与原片不匹配，不能只做后期。请核对素材或重新生成。¦Segment {number} has different audio, presenter footage or performance. Review the inputs or regenerate before recomposing.
jobs.reuseCount¦片段数量已变化，不能直接复用口播。¦The segment count has changed. Presenter footage cannot be reused directly.
jobs.recomposeWait¦请先核对已采用音轨，并等待当前任务结束。¦Review adopted audio and wait for the current job to finish.
jobs.preflightWorking¦正在核对节点、模型文件名和注意力后端…¦Checking nodes, model files, and the attention backend…
jobs.preflightIncompatible¦不兼容：{p0}¦Incompatible: {p0}
jobs.preflightVideoReady¦视频工作流已匹配（仅检查接口）。¦Video workflows matched (API checks only).
jobs.notChecked¦尚未检测，请重启新版应用¦Not checked. Restart the updated app.
jobs.probe.video¦基础口播¦Presenter
jobs.probe.tailVideo¦首尾帧¦First and last frames
jobs.probe.motionVideo¦动作参考¦Motion reference
jobs.probe.image¦人物重绘¦Portrait redraw
jobs.probe.sceneAnchor¦带背景参考重绘¦Redraw with a background image
jobs.probe.background¦空场景生成¦Empty scene generation
jobs.preflightReady¦已识别首尾帧、动作参考、生图和所需模型。这里只检查接口，请再生成一小段验证。¦First/last frames, motion reference, images and required models detected. This checks APIs only; render a short clip to verify.
jobs.unreadable¦任务暂不可读取：{detail}¦Cannot read jobs right now: {detail}
errors.projectFirst¦请先新建或打开项目，再提交任务。¦Create or open a project before submitting a job.
anchor.approvedStatus¦已验收 · {method} · {stage}{size}¦Approved · {method} · {stage}{size}
anchor.compositeStats¦{method} · 原照未重绘 · 人物占画高 {height}% · 人物横向中心 {center}% · {seconds} 秒¦{method} · original photo unchanged · presenter height {height}% · horizontal center {center}% · {seconds} s
anchor.estimateMic¦人脸未能准确定位，已按轮廓估算。请检查麦克风是否遮住嘴或下巴。¦Face position estimated from the silhouette. Check that the mic clears the mouth and chin.
anchor.estimateDesk¦人脸未能准确定位，已按轮廓估算。请检查头顶和桌面位置。¦Face position estimated from the silhouette. Check headroom and desk height.
anchor.inheritedStage¦背景类型：{stage}（继承本次生成设置）¦Background: {stage} (from generation settings)
anchor.framingResult¦本次构图：{shot} / {position}¦Framing: {shot} / {position}
anchor.styleResult¦风格：{style}¦Style: {style}
background.resultBrief¦生成描述：{brief}¦Generation description: {brief}
background.resultTime¦生成 {seconds} 秒¦Generation: {seconds} s
reference.motionOn¦已启用{duration} · 仅作用于新生成的人物段¦Enabled{duration} · applies to new presenter segments only
common.seconds¦{seconds} 秒¦{seconds} s
ai.textOnly¦使用 {provider} · 只提交文字¦{provider} · text only
perf.ruleFallback¦本地规则 · AI 未采用：{detail}¦Local rules · AI plan not applied: {detail}
perf.beatsApplied¦{source} · 已采用 {count} 个表演提示点¦{source} · {count} performance cue(s) applied
perf.reviewed¦{source} · 已审阅台词，保留自然口播¦{source} · dialogue reviewed; natural delivery retained
perf.manuallyApplied¦手动编排 · 已应用 {count} 项¦Manual direction · {count} cue(s) applied
perf.localMotion¦本地规则 · {motion}¦Local rules · {motion}
perf.cueIndex¦动作 {number}¦Cue {number}
audio.statusError¦未生成新音轨：{detail}¦New audio was not generated: {detail}
audio.actionSelect¦选择{candidate}¦Select {candidate}
audio.timingDetails¦音轨 {seconds} 秒{clip}¦Audio {seconds} s{clip}
audio.alignedDetails¦ · 成片约 {seconds} 秒¦ · about {seconds} s in video
audio.durationOut¦音轨 {seconds} 秒 · 需在 {min}–{max} 秒内¦Audio {seconds} s · must be within {min}–{max} s
jobs.audioRuntime¦正在启动本地语音环境¦Starting the local voice runtime
jobs.audioLoad¦正在加载 VoxCPM2 模型¦Loading the VoxCPM2 model
jobs.audioSynthesis¦正在合成这段台词¦Synthesizing this dialogue
jobs.audioSave¦正在整理并保存音轨¦Preparing and saving audio
jobs.audioBatchStep¦音轨 {current}/{total} · 片段 {scene} · {label}¦Audio {current}/{total} · segment {scene} · {label}
jobs.audioBatchNeedsReview¦批量音轨已生成 · {count} 段时长不符合口播要求，请试听并调整¦Batch audio generated · {count} segment(s) fall outside duration limits. Listen and adjust.
jobs.audioBatchReady¦批量音轨已生成 · 试听确认后可生成整片¦Batch audio generated · review before rendering
jobs.originalStep¦原始任务步骤¦Original task step
perf.whenWhole¦整段¦Throughout
perf.whenOpening¦开场¦Opening
perf.whenPhrase¦说到这句话时¦On this phrase
perf.whenAfter¦说完这句话时¦After this phrase
perf.whenPause¦停顿时¦During a pause
perf.whenClosing¦收尾¦Closing
perf.palm¦张掌强调¦Open-palm emphasis
perf.nod¦轻点头¦Subtle nod
perf.tilt¦轻歪头 / 抬眉¦Slight head tilt or brow raise
perf.brow¦轻抬眉¦Slight brow raise
perf.gaze¦目光稍专注¦More attentive gaze
perf.compareHands¦双手做对比¦Two-handed comparison
perf.counting¦数数 / 列要点¦Count or list points
perf.indicate¦轻指示方向¦Small directional gesture
perf.smile¦短暂自然微笑¦Brief natural smile
perf.wave¦短促招呼¦Brief greeting wave
perf.custom¦自定义动作¦Custom gesture
perf.usingDraft¦编辑手动草稿 · 已应用 {count} 项¦Edit manual draft · {count} cue(s) applied
jobs.qcSummary¦片段质检 · 已选 {selected}/{total}¦Segment quality · {selected}/{total} selected
jobs.qcPendingCount¦待复核 {count}¦{count} awaiting review
jobs.qcAuto¦自动重跑 {count}¦{count} auto-retried
jobs.sceneSelected¦已选候选 {count}¦Candidate {count} selected
jobs.sceneUnselected¦未选定¦Not selected
jobs.automaticRetry¦自动重跑¦Automatic retry
jobs.reviewedManually¦人工确认¦Manually reviewed
jobs.tailExtra¦首尾帧已启用 · 句尾对齐增加 {frames} 帧（{seconds} 秒）¦First/last reference enabled · {frames} frames added for end alignment ({seconds} s)
jobs.tailNoPad¦首尾帧已启用 · 无需额外静音¦First/last reference enabled · no extra silence needed
jobs.tailCap¦本段只用首帧 · 尾帧对齐会超过时长上限¦First frame only · end alignment would exceed the duration limit
jobs.tailBudget¦本段只用首帧 · 需补 {frames} 帧，超过停顿预算¦First frame only · {frames} frames needed, beyond the pause budget
jobs.faceRatio¦脸部约为定妆照的 {ratio}% · 有效抽样 {frames} 帧¦Face size about {ratio}% of the reference · {frames} valid sampled frames
jobs.pipSidebar¦这页没有足够留白，已保留小边栏，头像不压幻灯片内容。¦Not enough space on the slide. A small sidebar prevents the inset from covering content.
jobs.pipSmaller¦四角都有内容，已缩小头像并选择遮挡最少的一角。¦All corners contain content. The inset was reduced and placed in the least obstructive corner.
jobs.versionIndex¦版本 {number}¦Version {number}
jobs.pinnedVersion¦预览、接缝和下载使用已采用的后期版本。更换候选只更新基础成片，不会覆盖已采用版。¦Preview, cut review and download use your adopted edit. Changing takes only updates the base video.
jobs.versionCurrent¦当前¦Current
jobs.timings¦成片 {video}s{size} · 生成 {generation}s · 合成 {composition}s · 拼接 {join}s¦Video {video}s{size} · generation {generation}s · compositing {composition}s · joining {join}s
jobs.imageTiming¦制图 {seconds}s¦Image generation {seconds}s
jobs.compositeTiming¦原照合成 {seconds}s¦Photo composite {seconds}s
jobs.discardedTiming¦另有候选生成 {seconds}s（未用于当前成片）¦Other candidates took {seconds}s; not used in this video
jobs.recomposeSubmitted¦已登记纯后期任务 {job}；不会调用 H3。¦Post-production job {job} queued; H3 is not used.
voice.liveElapsed¦已用 {seconds} 秒¦Elapsed: {seconds} s
audio.settingsSummary¦CFG {cfg} · {steps} 步 · 种子 {seed}¦CFG {cfg} · {steps} steps · seed {seed}
voice.naturalShort¦自然原声¦Natural delivery
voice.selectedDelivery¦说话方式：{style}¦Delivery: {style}
script.planResult¦共 {count} 段 · {engine}。¦{count} segment(s) · {engine}.
script.dropped¦{count} 段表演校验未通过，保留自然口播。¦{count} performance plan(s) failed validation and will use natural delivery.
script.rulesAlternative¦也可以选择仅按本地规则分段。¦You can also split using local rules only.
explainer.title¦制作知识讲解¦Create an explainer video
explainer.previewBadge¦基础预览版¦Early preview
explainer.editStoryboard¦查看原稿与分镜¦View script and storyboard
explainer.backToProduction¦返回制作区¦Back to production
explainer.appliedOverview¦已应用 {count} 段。在制作区的时间轴切换片段。¦{count} segments applied. Select a segment from the production timeline.
explainer.draftChanges¦草稿改动会保留；返回制作区不会覆盖已应用的片段。¦Draft changes are saved. Returning won’t replace applied segments.
explainer.intro¦不用准备 PPT。粘贴现成口播稿，再按段决定主持人出镜、画面支持和参考依据。¦Paste a finished script and plan presenter footage, supporting visuals, and sources scene by scene. No slides needed.
explainer.script¦口播原稿¦Narration script
explainer.scriptPlaceholder¦按你希望被播讲的顺序粘贴全文。¦Paste the full script in the order you want it spoken.
explainer.resources¦资料笔记（选填）¦Reference notes (optional)
explainer.resourcesPlaceholder¦可填写资料名称、页码、链接、数据出处或实验记录。¦Add source names, page numbers, URLs, data sources, or experiment notes.
explainer.plan¦生成分镜草稿¦Draft storyboard
explainer.progress¦知识讲解编排进度¦Explainer planning progress
explainer.planHint¦本地规则只按原稿拆段，不改写台词、不打开资料链接或验证事实，也不会开始生成声音或视频。¦Local rules split the script without rewriting it, opening source links, verifying facts, or starting audio or video generation.
explainer.review¦逐段检查台词、画面和依据¦Review dialogue, visuals, and sources for each segment
explainer.sourceHint¦每段选一种画面。事实或数字请注明依据；示意图请写清是示意，不要当作实测数据。¦Choose one visual treatment per segment. Cite supporting facts and figures, and label illustrations so they are not mistaken for measured data.
explainer.apply¦确认并应用到制作区¦Review and apply to the editor
explainer.applyHint¦应用只更新项目片段；之后由你试听或发起生成。¦Applying only updates the project segments. You can then review audio or start generation yourself.
explainer.host¦主持人口播¦Presenter only
explainer.overlay¦主持人＋图解¦Presenter with a visual
explainer.board¦纯图解＋旁白¦Full-screen visual with narration
explainer.production¦知识讲解制作¦Explainer production
explainer.batch¦逐段生成、试听并采用音轨¦Generate, review, and select narration tracks
explainer.segment¦片段 {num}¦Segment {num}
explainer.estimate¦当前台词约 {seconds} 秒，以录音为准¦~{seconds} s · confirm with the actual recording
explainer.count¦{count} 段 · 本地规则¦{count} segments · local rules
explainer.dialogue¦本段口播台词¦Segment dialogue
explainer.visual¦画面类型¦Visual treatment
explainer.visualTitle¦图解标题¦Visual title
explainer.visualTitlePlaceholder¦例如：为什么导航有时让你绕远？¦For example: Why does navigation sometimes send you the long way?
explainer.visualBody¦图解内容（选填）¦Visual content (optional)
explainer.visualBodyPlaceholder¦填写要显示的文字；不要把长段台词复制过来。¦Add the text to show. Keep it shorter than the dialogue.
explainer.source¦本段依据（选填）¦Source for this segment (optional)
explainer.sourcePlaceholder¦例如：资料名称和页码；或注明「两条路线为示意」。¦For example: a source name and page, or “Both routes are illustrative.”
explainer.sourceNeeded¦尚未填依据。若涉及事实、数据或引用，请在应用前补充。¦No source noted. If this segment uses facts, figures, or quotes, add a source before applying.
explainer.working¦正在拆分原稿…¦Splitting the script…
explainer.applying¦正在校验并应用…¦Validating and applying…
explainer.ready¦草稿已就绪。可以逐段修改，不会自动生成影片。¦The draft is ready. Edit any segment; no video will be generated automatically.
explainer.applied¦已将 {count} 段应用到制作区。尚未生成音频或视频。¦Applied {count} segments to the editor. No audio or video has been generated.
explainer.stale¦口播原稿或语言已经修改。若要使用新稿，请重新生成分镜。¦The script or narration language has changed. Draft a new storyboard before applying.
explainer.missing¦请检查每段台词。包含图解的片段还需要一个图解标题。¦Check that all segments have dialogue and that any visual segment has a title.
explainer.redraft¦重新拆段会替换当前分镜草稿（包括草稿中的手动修改），不会修改已应用的制作片段。继续吗？¦Drafting again will replace this storyboard and its manual edits, but won’t change segments already applied to the editor. Continue?
explainer.failed¦未能完成：{detail}¦Could not complete: {detail}
perf.aiWaiting¦正在用 {provider} 优化表演，暂未更新提示词。¦Directing performance with {provider}; the prompt has not changed yet.
prompt.unchanged¦提交原文未改动。¦The submitted prompt is unchanged.
reference.frameTooSmall¦当前画面为 {width}×{height}，短边不足 600 px，未替换原照。可以改用清晰原照；这段视频仍可取音色或动作。¦This frame is {width}×{height}; the short edge is under 600 px. Use a clearer photo. This video can still provide a voice or motion reference.
reference.frameUsed¦已选择 {width}×{height} 的画面为原照；先检查正脸和清晰度，再生成定妆照。¦Selected a {width}×{height} frame as the source photo. Check the face angle and clarity before creating the reference.
`;

export const UI_MESSAGES=Object.freeze(Object.fromEntries(rows.trim().split('\n').map(row=>{
  const [key,zh,en]=row.split('¦');
  if(!key||!zh||!en)throw Error('Invalid UI localization row: '+row);
  return [key,Object.freeze({zh,en})];
})));
