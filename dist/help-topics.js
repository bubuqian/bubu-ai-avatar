// The first line is also the short in-context tip. Keep the two locales together.
export const topics={
  start:[
    ['第一条视频怎么做？','Make your first video'],
    ['有讲稿？选「知识讲解」→「快速编排」，按本地规则拆段。不用接入大语言模型，也可以在「自由编排」逐段手动编辑。','Have a script? Choose Explainer video → Quick outline for local splitting, or use Manual editor to build one scene at a time. Neither needs a language model.'],
    ['只有选题？在「通用设置」连接 AI 后，选「知识讲解」→「AI 导演」，填写选题和目标时长，让 AI 起草讲稿和分镜。','Just a topic? Connect AI in Settings. In Explainer video → AI Director, give it your topic and target length for a draft script and storyboard.'],
    ['已有自己的 Agent？点「连接我的 Agent」，让它直接设计分镜和动画，无需在网页另配模型。它保存后，你可以从项目库打开同一项目继续编辑。','Already use an agent? Choose Connect my agent to let it design scenes and animations without setting up a second model in the editor. Once it saves, open the same project in Projects to continue editing.'],
    ['先预览自动分镜，有需要再改。选好定妆照和音色，试听并采用音轨后，先生成一段，看看长相、手势和口型。','Preview the storyboard and adjust it if needed. Choose a portrait and voice, approve a take and render one segment to check likeness, gestures and lip sync.'],
    ['满意后再生成全片。已有项目可直接从项目库继续，不要重复建项。','Render the full video once the sample looks right. Resume an existing project from the library instead of starting over.']
  ],
  manuscript:[
    ['整稿分段','Split a script'],
    ['粘贴口播正文，先让 AI 分段和编排动作。别把动作写进台词。未接入 AI 时可以用本地规则分段。','Paste the spoken text and let AI plan segments and gestures. Keep action notes out of the script. Local splitting works without AI.'],
    ['先看分段预览，避免把人名、数字和单位拆开。应用后再做音轨，改原稿不会自动重做已生成的声音。','Check the split before applying it, especially names, numbers and units. Make the audio next. Editing the script does not regenerate existing tracks.'],
    ['分段时长是估算，实际以录音为准。手机竖屏请到「人物与素材」检查裁切。','Segment lengths are estimates until audio exists. For portrait output, check cropping in Presenter & media.']
  ],
  presentation:[
    ['幻灯片与六种版式','Slides and six layouts'],
    ['要保留原版式，可优先导入 PDF。在线 HTML 只提取静态正文，不能重播网页脚本和切页动画。','For the original layout, try a PDF first. Online HTML imports static text only, not scripts or slide animations.'],
    ['六种版式都可用「整片主题」。在「PPT 包装」里试看主题如何衬托原页，原页文字和图表不会重绘。只想改变内置图解和新导入的网页文字，选「仅图解」。','All six layouts support Whole video. Use Framed PPT to see a sample slide with the theme around it. Slide text and charts are not redrawn. Choose Graphics only to style just built-in graphics and newly imported web text.'],
    ['网页编排需先在通用设置里连接 AI。也可以直接请自己的 Agent 读页、编写讲稿和分镜，无需再配模型。导入后可改选页面、指定总时长，实际时长以配音为准。','Connect AI in Settings for web planning, or use your own agent to read the slides and write a storyboard without a second model. Select pages and set a target. Actual length follows the narration.'],
    ['「智能自由编排」可把最多 4 页内容合成一段，也可把一页拆开讲。核对引用页和数字、采用音轨后，可为改绘图解预演动画。原始幻灯片不能替换为动画。','AI creative director can group up to 4 slides or split one slide across scenes. Verify the cited pages and figures, then approve the audio. Rehearse animations for redesigned graphics only, not original slides.'],
    ['应用编排后锁定制作模式；想比较不同模式，请另建项目。幻灯片只在后期叠加，不画进人物视频。','Applying a plan locks the mode. Use a separate project for another mode. Slides are composited after presenter generation.']
  ],
  explainer:[
    ['知识讲解分镜','Explainer storyboards'],
    ['「快速编排」按原稿拆段，不改写台词。只有选题时，可连接 AI 后用「AI 导演」拟稿，也可以直接请自己的 Agent 设计分镜。','Quick outline splits your script without rewriting it. With just a topic, connect AI to draft with AI Director or ask your own agent to plan the scenes directly.'],
    ['先用人物镜头提出问题。讲数字时叠加要点，细节很多时切全屏图解。一段只选一种画面。','Pose the question on camera. Overlay key numbers or use a full-screen graphic for dense details. Choose one layout per segment.'],
    ['点项目名旁的风格可在「整片主题」和「仅图解」间切换。整片主题让字幕、入场和转场与内置图解搭配。切换不会改写 AI 导演的自定义动画，也不改人物和音轨，可撤销。','Use the style next to the project title to switch between Whole video and Graphics only. Whole video matches captions, entrances and transitions to the built-in graphics. You can undo the change. AI Director animations, presenter footage and audio stay intact.'],
    ['选「主持人＋图解」或「纯图解＋旁白」，让 Agent 按已采用的旁白制作动画。到该段「AI 导演 · 动画预演」点「找回上次预演」。用静态定妆照核对位置和节奏，口型要看正式样片。','Choose Presenter with a visual or Full-screen visual with narration. Your agent can animate to approved audio. In AI Director · Animation rehearsal, choose Recover last rehearsal. Check timing and placement with a still portrait. Check lip sync in a rendered sample.'],
    ['资料笔记仅供自己核对，不会自动打开链接。图解要填标题，数字要保留单位和依据。','Notes are for your own checks. Links are not opened automatically. Give each graphic a title; keep units and sources with numbers.']
  ],
  portrait:[
    ['人物与定妆照','Presenter and portrait'],
    ['在「从原照制作」选择「AI 生成背景图」或「H3 重绘人物与背景」后，点「配置 H3 Image」。复制指令给本机 Agent 或按清单手动配置。点「重新检测」后再手动生成。','In Create from a source photo, choose Generate a background or Redraw presenter and background with H3, then Set up H3 Image. Copy the instructions for your local agent or use the manual checklist. Recheck, then click Generate.'],
    ['只换场景，首选原照抠图，搭配内置背景或自带照片，不用 H3 Image。需要新场景，优先只生成空背景。','Keep the original person. Use a cutout with a built-in or uploaded background, no H3 Image required. For custom settings, generate the empty scene only.'],
    ['只有头像却需要半身？先换原照或改近景。确实缺少身体、要换装或改姿势时才考虑重绘，五官可能改变，须重新验收。','Need a torso but only have a headshot? Try another photo or a closer crop. Only consider redrawing for missing anatomy, wardrobe or pose changes. Review likeness again.'],
    ['原照短边至少 600 像素，脸和肩膀要清楚。有定妆照可直接验收，短边至少 768 像素，取景要与成片中的人物区域匹配。','Use a clear face and shoulders with a short edge of at least 600 px. You can approve an existing portrait that fits the presenter area (short edge ≥768 px).'],
    ['竖屏上下分屏用居中人物。需要手势时给双臂留空间，先看头顶和手指有没有被裁掉。','Center the presenter for stacked portrait video. Leave arm room for gestures and check the crop at the head and fingertips.'],
    ['先确认有权使用本项目的肖像、声音和素材，换项目时需要重新确认。','Confirm rights to this project’s likeness, voice and media. Each new project needs its own confirmation.']
  ],
  voice:[
    ['音色与成片音轨','Voice reference vs. final audio'],
    ['音色用来模仿声音；成片音轨才是观众听到、也用来驱动口型的录音。','A voice reference sets the voice. The approved track is what viewers hear and what drives lip sync.'],
    ['从自拍视频里取 6–10 秒干净单人原声，避免音乐和半个字的开头。已经亲自读完整段？直接上传与台词一致的音轨。','Use 6–10 clean seconds of one speaker without music or clipped words. If you already recorded this segment, upload the matching audio directly.'],
    ['逐条试听候选再采用，特别留意开头和结尾。单段音轨应在 2–14.8 秒，超长请按语义拆段。','Compare takes before approving, especially the first and last words. Aim for 2–14.8 seconds per clip. Split long lines at a natural pause.']
  ],
  motion:[
    ['动作与首尾帧','Motion and end frames'],
    ['多段口播可用同一定妆照约束首尾，减少接缝跳动。想大幅移动时，先单段比较。','Use one portrait for both ends of a talking-head clip to reduce jumps. For larger movements, test one segment first.'],
    ['启用动作参考视频会停用尾帧约束。先试同一人 3–5 秒正面动作，参考动作不等于逐帧复制，也不会带入它的声音。','A motion video disables the end anchor. Try 3–5 seconds facing forward. Motion is guidance, not an exact copy; the reference audio is not used.'],
    ['在表演里安排手势。台词只写对白；中文解读可帮助核对提交给视频模型的原文。','Direct gestures in Performance. Dialogue is for speech only. Use the Chinese interpretation to check the original video prompt.']
  ],
  edit:[
    ['片段与时间轴','Segment timeline'],
    ['点时间轴选中一段，下方只编辑和生成这一段。卡片等宽，以时间数字判断长度。','Select a segment in the timeline to edit or render just that part. Cards are equal in width; check their duration labels.'],
    ['改台词后要核对旧音轨。改了人物、声音或动作需要生成新镜头；仅改字幕或版式时优先只重新合成。','After changing dialogue, check the audio. A new presenter, voice or gesture needs a new shot. For caption or layout edits, try recomposing only.'],
    ['多个片段建议先做一个短样片，再检查前两段的接缝。生成时可在任务里看进度，不要反复提交。','Try one short take and check the first cut before a batch. Track progress in History instead of submitting twice.']
  ],
  visual:[
    ['图解和外部动画','Graphics and animation'],
    ['在知识讲解或自由编排的讲解片段里，可把视频或自包含 HTML 当作画面素材。','Use a video or standalone HTML animation as a visual in an explainer or a lecture-style freeform segment.'],
    ['演示讲解的「智能自由编排」可为改绘图解上传 HTML：人物叠层须透明，全屏图解须铺满画面。点「恢复原图解」可撤回动画，原文件不删除。','For redesigned graphics in Presentation explainer → AI creative director, upload transparent HTML for presenter overlays or full-frame HTML for boards. Restore original graphic removes the link, not the file.'],
    ['HTML 动画须能自动播放，不依赖外链或点击。循环没有天然结束点，指定开始时间与录制长度后先预览。','HTML must play automatically without external assets or clicks. Loops have no fixed end. Set a start and duration, then preview.'],
    ['动画或字幕调整后先尝试只做后期。找不到对应原片时，需要先恢复素材或决定是否重做人物。','After editing animation or captions, try a post-only update. If the original take is missing, restore it or decide whether to render the presenter again.']
  ],
  review:[
    ['验收与重做','Review and retakes'],
    ['重点听句首、句尾，看眨眼、手势、口型和切段。自动检查不能代替你判断是否像本人。','Listen at both ends. Check blinks, gestures, lip sync and cuts. Automated checks cannot judge likeness for you.'],
    ['不满意可以换种子增加候选。已经生成过的版本可到历史任务查看，草稿修改不会自动写进旧成片。','Try a new seed for a different take. Previous results remain in History. Draft edits do not change old renders.'],
    ['跨电脑继续制作时优先使用包含素材的项目包；单独的项目 JSON 不包含图片、音视频或模型。','To move the project, prefer a project bundle with media. A project JSON alone does not contain images, audio, video or models.']
  ],
  setup:[
    ['环境、AI 与任务排查','Setup, AI and jobs'],
    ['在 Windows 上用 H3 本地生成数字人视频，需要能运行 H3 的 NVIDIA 显卡。打开编辑器、整理讲稿或查看项目不需要这块显卡。','Generating avatar videos locally on Windows requires an NVIDIA GPU that can run H3. You do not need that GPU to open the editor, work on a script or browse projects.'],
    ['在「连接我的 Agent」里复制提示词，让助手用通用 Skill 检查环境。手动配置可运行 Setup-Bubu-AI-Avatar.bat。检查能发现缺少的节点或模型，能否出片还要用短片验证。','Copy the prompt under Connect my agent to have the Skill check your setup. For manual setup, run Setup-Bubu-AI-Avatar.bat. Checks can flag missing nodes or models; verify rendering with a short clip.'],
    ['ComfyUI 离线时，启动已配置的实例；队列忙时等待当前任务结束。先查历史任务再决定是否重试。','If ComfyUI is offline, start the configured instance. If busy, wait for the active job. Check History before retrying.'],
    ['通用设置里的 AI 供网页编排和创作动画使用。选本机 Codex CLI，或填服务地址和必要的令牌，选模型后测试连接。令牌只在当前页面有效。','AI in Settings powers planning and animation design in the editor. Choose local Codex CLI, or enter an API endpoint and any required token. Select a model and test. Tokens last only for the current page.'],
    ['用自己的 Agent 直接调用本程序，不必先在网页配 AI。接入方法见「连接我的 Agent」。','Using your own agent directly? You can skip AI setup in the browser. See “Connect my agent”.'],
    ['联网的 AI 可能接收讲稿或幻灯片文字，发送前确认内容可分享。只做本地规则分段可关闭 AI。','Network AI can receive scripts or slide text. Check content before sending. Turn AI off for local rule-based splitting.']
  ],
  live:[
    ['在制作现场和 Agent 协作','Working with your agent in Live studio'],
    ['选模板时点缩略图可预览动效，点「选用」把偏好告诉助手。回到对话说「选好了」即可，不会修改已有成片。','Select a thumbnail to preview its motion. Choose a theme, then tell your agent you’ve picked one. This does not change existing videos.'],
    ['切换到定妆、配音或成片，检查已有素材。查看不代表同意生成，请在对话中确认下一步。','Check your portrait, voice and final cut using the tabs. Viewing is not approval; confirm the next step in chat.'],
    ['点「打开项目」进入完整编辑器。关掉制作现场不会取消后台任务。','Open project takes you to the full editor. Closing Live studio does not cancel a running job.']
  ],
  agent:[
    ['连接我的 Agent','Connect my agent'],
    ['把下方提示词发给能执行本机命令的助手。它会按通用 Skill 的指引找到本机应用，不用你选客户端。','Send the prompt below to an agent with local command access. The portable Skill guides it to the app on this PC. No need to choose a client.'],
    ['直连时，Agent 和网页各用自己的模型和设置，不必为 Agent 在网页另配模型。两边共用项目和生成队列，请勿同时修改同一项目。Agent 可能联网并收费，请先核对可分享的资料。','Your agent and the editor use separate models and settings. No second model is needed for direct agent use. They share projects and the render queue. Avoid simultaneous edits. Check what your agent may send online and what it charges.']
  ]
};

// These are instructions for an external agent, never executable input.
// Keep prompts independent of the current user's local paths, settings and projects.
const repository='https://github.com/bubuqian/bubu-ai-avatar';
export const agentMethods={
  portable:{
    name:['通用 Skill','Portable Skill'],
    hint:['已有 Skill 就复用。若助手不支持从 GitHub 安装，可导入完整的 Skill 包，或用下方手动接入方式。','Reuse an existing Skill. If your agent can’t install from GitHub, import the full Skill package or use manual setup below.']
  },
  cli:{
    name:['通用 CLI','Generic CLI'],
    hint:['适合能运行命令的助手，无需安装 Skill 或更改客户端。','For agents with shell access. No Skill or client changes needed.'],
    prompt:['用通用 CLI 直连，读 skills/avatar-studio/SKILL.md 并运行 node agent.mjs help --language zh 查看用法。不安装 Skill、不改客户端。','Use the CLI directly. Read skills/avatar-studio/SKILL.md and run node agent.mjs help --language en. Do not install a Skill or change client settings.']
  },
  codex:{name:['Codex','Codex'],choice:2},
  claude:{name:['Claude Code','Claude Code'],choice:3},
  workbuddy:{name:['WorkBuddy','WorkBuddy'],choice:6},
  mcp:{
    name:['MCP','MCP'],
    hint:['高级选项，仅在需要 MCP 时使用。为支持本机 stdio 的客户端手动合并配置；握手通过不代表已注册或能出片。','Optional advanced integration for local stdio clients. Merge the configuration manually. A handshake does not verify client registration or rendering.'],
    prompt:['用 node connect-agent.mjs --check 测试 MCP 握手，告诉我如何在本机用 --config 生成配置并手动合并。不要写入客户端，也不要把配置贴到对话里。','Test the MCP handshake with node connect-agent.mjs --check. Explain how to use --config locally and merge the result manually. Do not write client settings or paste the configuration into chat.']
  }
};

export function agentPreflight(target,language){
  return `node install.mjs --check --for ${target==='mcp'?'cli':target} --language ${language}`;
}

export function agentPrompt(firstRun,target,language){
  const tr=(zh,en)=>language==='en'?en:zh;
  const method=agentMethods[target],name=tr(...method.name);
  if(target==='portable'){
    const skill=tr(
      `请复用已有的 Bubu AI Avatar Skill。若没有，先问我，再用你的技能管理工具从 ${repository} 安装整个 skills/avatar-studio 目录。`,
      `Reuse the Bubu AI Avatar Skill if installed. Otherwise ask me, then use your skill manager to install the entire skills/avatar-studio folder from ${repository}.`);
    const setup=firstRun?
      tr('按 Skill 指引先只读检查，优先复用本机环境，缺项逐个问我再装。',
         'Follow the Skill. Inspect first, reuse the local setup and ask before installing each missing component.'):
      tr('按 Skill 指引只读查找已有应用，找不到就问我，不重装应用或下载依赖。',
         'Follow the Skill to locate my existing app. Check read-only and ask if missing. No app reinstall or dependency downloads.');
    return [skill,setup,tr('写入或启动前分别问我。接入后验证连接，先不读素材、不生成。',
      'Ask before each write or launch. Connect and verify. No media access or rendering.')].join(language==='en'?' ':'');
  }
  const request=firstRun?
    tr('请按本机 INSTALL.md 配置 Bubu AI Avatar。','Set up Bubu AI Avatar using the local INSTALL.md.'):
    tr('请按本机 INSTALL.md 连接已安装的 Bubu AI Avatar。不重装、不下载依赖、不改现有配置。','Connect to my existing Bubu AI Avatar using the local INSTALL.md. Do not reinstall, download dependencies or change existing settings.');
  const check=tr('先确认能执行本机命令，再只读检查并优先复用原安装。只能看网页或目录不符就停下说明。',
     'Confirm local shell access, then run read-only checks and reuse the existing installation. Stop and explain if you only have web access or the folder is wrong.');
  const consent=(firstRun?tr('逐项说明缺项和影响，每项经我同意再安装并复检。','Explain missing components and their impact. Get approval for each before installing and rechecking it. '):'')+
    tr('写入或启动前分别问我。','Ask separately before writing files or starting services.');
  const limits=tr('不改 ComfyUI、不上传资料、不建项目、不生成。分别报告连接和 Skill 加载状态，未验证就注明未验证。',
    'Do not change ComfyUI, upload data, create a project or render anything. Report connection and Skill loading separately. Mark unverified steps as such.');
  const methodStep=method.choice?
    tr(`为 ${name} 运行只读预检：${agentPreflight(target,language)}。复用现有 Skill；写入个人 Skill 前单独问我，不覆盖。告诉我如何在当前对话开始制作。`,
       `Run the read-only check for ${name}: ${agentPreflight(target,language)}. Reuse the existing Skill. Ask separately before writing a personal Skill and never overwrite it. Explain how to start creating in this chat.`):
    tr(...method.prompt);
  return [request,check,methodStep,consent,
    tr('接入后运行 node agent.mjs doctor --language zh 和 node agent.mjs capabilities --language zh 验证。',
       'After connecting, verify with node agent.mjs doctor --language en and node agent.mjs capabilities --language en.'),limits].join('\n');
}
