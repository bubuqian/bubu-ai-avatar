import {guideOptions} from './dist/guide.js';
import {framingTargets} from './dist/anchor-options.js';
import {orientations,projectOrientation} from './agent-aspect.mjs';
import {BACKDROPS,backdropById} from './dist/backdrops.js';
import {PROJECT_TYPES} from './dist/project-types.js';
import {WIDE_MAX_TOP} from './dist/output-options.js';
import {GRAPHIC_KINDS} from './dist/graphic-options.js';
import {FOLIO_STYLE,PRESENTATION_MODES,VISUAL_TEMPLATES,visualTemplate} from './dist/presentation-options.js';
const txt={type:'string'},bool={type:'boolean'},positive={type:'integer',minimum:1},choice=values=>({...txt,enum:values});
const object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const list=items=>({type:'array',items,minItems:1,maxItems:30});
const project={projectId:{...txt,pattern:'^p-[a-f0-9]{24}$'}},jobId={...txt,pattern:'^j-[a-f0-9]{16}$'};
const taskId={...txt,pattern:'^(?:[jvr]-[a-f0-9]{16}|q-[a-f0-9]{24})$'};
const write={...project,rev:{type:'integer',minimum:0}},lang=choice(['zh','en']);
const template=choice(Object.keys(PROJECT_TYPES)),direction=choice(['left','right']);
const editorFallback=choice(['unavailable','local-only']);
const orientation={...choice(orientations),
 description:'传成片比例，不是定妆照比例：16:9 宽屏（默认）、4:3 横屏（仅口播）、9:16 竖屏（口播或上下分屏演示）。英文枚举仅供旧版兼容。 / Use the final video ratio, not the portrait image: 16:9 widescreen (default), 4:3 landscape (talk only), 9:16 portrait (talk or stacked slides). Non-ratio values are legacy aliases.'};
const graphicStyle=choice(VISUAL_TEMPLATES.map(t=>t.id));
const mode=choice([...Object.keys(PRESENTATION_MODES),'lecture','talk']);
const portraitProject={type:template,mode,orientation};
const backdropId=choice(BACKDROPS.map(b=>b.id));
export function portraitStage(input,ui){
 const library=input.backdropId!==undefined,upload=input.background!==undefined;
 if(library&&!backdropById(input.backdropId))throw Error(ui==='zh'?
   '请从 backdrops 列表选取有效的 backdropId。':'Choose a valid backdropId from backdrops.');
 if(library&&upload)throw Error(ui==='zh'?
   '内置背景 backdropId 和自备背景 background 只能选一个。':'Choose either backdropId or background, not both.');
 // Older clients also send an empty background for plain and green portraits.
 const scene=library||Boolean(input.background),stage=input.stage??(scene?'studio':'plain');
 if(scene?stage!=='studio':!['plain','green'].includes(stage))throw Error(ui==='zh'?
   '使用内置或自备背景时选择 studio；无背景图时选择 plain 或 green。':
   'Use studio with a built-in or custom background, or plain/green without one.');
 return stage;
}
export const THEME_SCOPES=Object.freeze(['show','graphics']);
const themeScope=choice(THEME_SCOPES);
export function projectTheme(type,{graphicStyle:id,themeScope},lang){
 const supported=type==='explainer'||type==='presentation';
 if(id!==undefined&&(!supported||!visualTemplate(id)))throw Error(lang==='zh'?
   'graphicStyle 仅适用于知识讲解和演示讲解，请从 templates 中选用有效编号。':
   'Use a graphicStyle ID from templates for an explainer or presentation only.');
 if(themeScope!==undefined&&(!supported||!THEME_SCOPES.includes(themeScope)))throw Error(lang==='zh'?
   'themeScope 仅适用于知识讲解和演示讲解，请选 show（整片主题）或 graphics（仅图解）。':
   'Use themeScope show (whole video) or graphics (graphics only) for an explainer or presentation only.');
 return supported?{graphicStyle:id??FOLIO_STYLE,themeScope:themeScope??'show'}:{};
}
const seconds={type:'number'},layer=choice(['auto','transparent']);
const expectations=object({
 targetSeconds:{...seconds,minimum:0.001,maximum:Number.MAX_SAFE_INTEGER,
   description:'本次所选片段的目标总秒数，以帧对齐后的时长核对。 / Target total for the selected scenes, verified against frame-aligned seconds.'},
 toleranceSeconds:{...seconds,minimum:0,maximum:Number.MAX_SAFE_INTEGER,description:'目标时长上下浮动秒数，默认 10%。 / Absolute tolerance in seconds; defaults to 10% of the target.'},
 visuals:{...list(object({scene:positive,kind:choice(['visual','overlay','animation','html','html-overlay','graphic','board'])},['scene','kind'])),
   maxItems:90,description:'按项目段号列出承诺的画面，同段可列多项。 / Required visuals by 1-based project scene; all listed requirements must pass.'}
});
const voiceClip=object({start:{type:'number',minimum:0},seconds:{type:'number',minimum:4,maximum:15}},['start','seconds']);
const animation=object({start:seconds,end:seconds,fit:choice(['hold','loop']),at:seconds,until:seconds,layer});
const cueText=object({start:{type:'integer',minimum:0},end:positive,text:txt,translation:txt},['start','end','text']);
const captionTrack=object({align:bool,reset:bool,durationMs:positive,style:choice(['classic','warm','contrast']),
 cues:{...list(cueText),maxItems:64}});
const graphic=object({kind:choice(['original',...GRAPHIC_KINDS]),title:txt,summary:txt,
 unit:txt,animation:choice(['still','reveal']),items:{type:'array',maxItems:6,items:object({label:txt,value:txt},['label'])}},['kind']);
const fields={
 text:txt,kind:choice(['host','overlay','board']),title:txt,body:txt,source:txt,audio:txt,directorBrief:txt,
 motion:choice(['steady','question','emphasis','count']),cues:{...list(object({
 kind:choice(['wave','palm','compare','count','indicate','nod','question','brow','gaze']),
 when:choice(['opening','closing','pause','phrase','after_phrase','whole']),cue:txt
 },['kind','when'])),minItems:0,maxItems:3},
 layout:choice(['host','board','pip','split','stack','layered','key']),graphic,
 broll:txt,animationHtml:txt,animation,captionTrack,
 corner:choice(['auto','top-left','top-right','bottom-left','bottom-right'])
};
const scenes=list(object({...fields,page:positive,quote:txt,pages:{...list(positive),maxItems:4},
 evidence:{...list(object({page:positive,quote:txt},['page','quote'])),maxItems:8}},['text']));
const shot={...write,scene:positive},shotKeys=['projectId','rev','scene'];
const options={presenterSide:direction,design:{type:'object'}};
export const studioViewInstructions=Object.freeze({
 zh:'先用 open:false 获取 url。优先在用户可见、能访问本机的 Agent 内置浏览器展示。仅在明确无法内嵌且页面未被访问时，才用同一 viewId 传 open:true 唤起一次系统浏览器。已打开、状态不明、仅链接、免打扰、仅安装、远程或无桌面时都不弹窗。',
 en:'Get the url with open:false first. Prefer a user-visible in-app browser with local access. Only if that is clearly unavailable and the page has never been visited, reuse the same viewId with open:true once for the system browser. Never pop up if already opened, uncertain, link-only, no-focus, setup-only, remote or headless.'
});
const catalog={
 studio_view:['制作现场：'+studioViewInstructions.zh+' 不传 viewId 时新建，复用它读取模板选择或关联同一项目。预览不授权、不生成。',
   'Live studio: '+studioViewInstructions.en+' Omit viewId to create a view; reuse it for theme selection and the same project. No approval or media generation.',
   {...project,viewId:{...txt,pattern:'^v-[a-f0-9]{32}$'},focus:choice(['auto','templates','portrait','voice','video']),open:bool}],
 capabilities:['查看本机工作室连接和原生导演能力；不启动服务或模型。','Discover local Studio connectivity and native direction. No service start or inference.'],
 backdrops:['离线列出内置场景。deskForeground 表示桌沿遮挡，autoMic 表示按估计嘴位放置麦克风。将 id 作为 backdropId 传给 portrait，从原照抠图合成，无需 H3 Image。',
   'List built-in scenes offline. deskForeground marks a desk edge in front; autoMic places a boom mic by the estimated mouth position in the still. Pass an id to portrait as backdropId for a local cutout. No H3 Image required.'],
 templates:['离线列出视觉主题。用户想自己挑时传 gallery:true，展示全部图册页。按编号查 id，另传 id 查看设计和变体，加 source:true 读 HTML，variant 指定列出的文件。创建时把 id 传给 graphicStyle，范围传给 themeScope。',
   'List visual themes offline. For user selection pass gallery:true alone and show all pages. Match the printed number to the id. Separately pass id for design notes, source:true for sample HTML and optionally variant for a listed filename. Pass the id as graphicStyle and the scope as themeScope on create.',
   {id:graphicStyle,variant:txt,source:bool,gallery:bool}],
 creative_guide:['由你自己编排分镜和创作动效，获取约束和示例，不调用模型。','Get production rules and examples. Author the scenes and artwork yourself, without a second model.',
   {type:choice(['explainer','presentation']),graphicStyle,themeScope}],
 next_step:['读取制作进度、下一步和需要确认的事项，不提交任务。','Read the next action and review gates for this project without submitting work.',{...write},['projectId']],
 scene_brief:['读取已采用声音的实际时间轴、画面安全区、图解出处与交付规范。','Get the approved voice timeline, safe areas, source evidence and artwork requirements.',
   shot,shotKeys],
 preview_graphic:['用已验收的配音与静态人物预演当前内置图解，不调用模型、不改项目。获准后传 frames:true 可另存本机四帧对照图。',
   'Preview this native graphic with approved narration and a still presenter. No inference or project edits. With permission use frames:true for a local contact sheet.',
   {...shot,frames:bool},shotKeys],
 submit_art:['提交自创的完整 HTML 或本机文件，按任务书预演；不调用 AI，不替换现有画面。','Rehearse your own complete HTML or local file with the current brief. No AI or replacements.',
   {...shot,briefId:txt,html:txt,animationHtml:txt},[...shotKeys,'briefId']],
 review_art:['查看指定预演与检查结果。frames:true 仅在获准后生成本机四帧图。','Inspect a candidate and local checks. Only request a local contact sheet via frames:true with permission.',
   {...shot,previous:txt,frames:bool},[...shotKeys,'previous']],
 last_art:['只读找回当前段尚未采用的最近预演，不调用模型','Recover the last compatible unadopted rehearsal without a model call.',{...write,scene:positive},['projectId','rev','scene']],
 rehearse:['可选委托 Codex 为知识讲解或智能自由编排预演。默认请用 scene_brief 和 submit_art。vision 须明确授权。','Optional Codex rehearsal for explainers or studio presentations. Prefer scene_brief and submit_art. Share frames only with consent.',
 {...write,scene:positive,style:txt,feedback:txt,previous:txt,vision:bool,codexEffort:txt,codexModel:txt},['projectId','rev','scene']],
 adopt_art:['看过预演再传 reviewed:true；有旧画面时先确认替换。仅采用，不生成成片。','Confirm a watched rehearsal with reviewed:true. Confirm replaceVisual separately for existing visuals. No render.',
 {...write,scene:positive,previous:txt,replaceVisual:bool,reviewed:bool},['projectId','rev','scene','previous','reviewed']],
 direct:['可选委托 Codex CLI 设计知识讲解分镜；自行编排请用 creative_guide。','Optional delegation to Codex CLI for an explainer storyboard. Prefer creative_guide to plan directly.',
 {language:lang,topic:txt,script:txt,resources:txt,style:txt,audience:txt,seconds,codexEffort:txt,codexModel:txt},['language','seconds']],
 portrait_route:['仅建议如何处理近景。本人确认非补身体不可才传 needsBody:true。editor 指当前助手的原图编辑能力。仅缺可用编辑工具时按需检查本机，不传照片、不安装、不生成。',
   'Choose portrait handling without reading photos, installing or rendering. Set needsBody only for a confirmed need. editor is the current agent’s reference-editing ability. Check local readiness only when no usable editor exists.',
   {needsBody:bool,editor:choice(['unknown','local','cloud','unavailable','local-only']),withBackground:bool}],
 extend_portrait:['仅在确认需要补身体、当前助手无可用原图编辑能力、本人同意本机重绘后，用原照提交一次本机 H3 Image 半身定妆草稿。先查 portrait_route，不自动安装或采用。',
   'Only after portrait_route, confirmed need, no usable Agent photo editor and explicit permission for local redraw. Create a single H3 Image waist-up draft from the original. Never installs or approves.',
   {...portraitProject,title:txt,photo:txt,background:txt,backdropId,stage:choice(['plain','studio','green']),position:choice(['center','left','right']),
     target:choice(framingTargets),wideCropTop:{type:'integer',minimum:0,maximum:WIDE_MAX_TOP},consent:bool,
     needsBody:bool,editor:editorFallback,redrawApproved:bool},['photo','consent','needsBody','editor','redrawApproved']],
 doctor:['检查当前安装和队列，不启动服务','Inspect this installation and queue, without starting a service'],
 media_info:['经授权只读检查一份本机图片、音频或视频。用实测时长，不自行计算。未导入项目。','With consent, measure one local image, audio or video file without importing. Use the reported durations.',
   {file:txt,consent:bool},['file','consent']],
 start:['在本机启动布布 AI 数字人，不打开网页。若返回 confirm-update，先问用户本次更新或稍后，再原样传回 updateId 和选择。启动许可不等于更新许可。',
   'Start Bubu AI Avatar on loopback without a browser. For confirm-update, ask the user to install this version or defer, then pass the returned updateId and choice. Startup approval alone is not update approval.',
   {updateChoice:choice(['install','later']),updateId:{type:'string',pattern:'^[a-f0-9]{64}$'}}],
 updates:['读取应用更新设置。check 仅检查 GitHub 正式版；configure 需用户明确同意策略和间隔，尤其是静默更新。不会启动或重启。',
   'Read app update settings. check only queries stable GitHub releases; configure needs explicit approval of the policy and interval, especially silent updates. No start or restart.',
   {action:choice(['status','check','configure']),mode:choice(['ask','auto','off']),intervalDays:{type:'integer',minimum:1,maximum:30},approved:bool}],
 guide:['新片先确认出镜人。缺人物时先问 portrait.question 并等待；已有照片或已选人物时传 presenter:true，不代表授权。再按素材和目标选型。展示 aspectLabel；如有 styleChoice，询问推荐、浏览图册或自定义。','For new videos ask portrait.question first and wait if the presenter is missing. A supplied photo or selected presenter means presenter:true, not consent. Then recommend a format. Show aspectLabel; when styleChoice applies, offer automatic, gallery or custom styling.',
 {material:choice(guideOptions.material),goal:choice(guideOptions.goal),orientation,presenter:bool,topic:txt,graphicStyle,themeScope}],
 presenters:['列出可用数字人，不发送素材','List usable local presenter profiles without opening media'],
 projects:['经用户同意后列出进行中的项目摘要（每页 12 个），不含台词和路径。选定后用 inspect 接续。','With consent list active project summaries (12 per page), excluding scripts and paths. Use inspect on the selected project to resume.',
   {page:{type:'integer',minimum:1,maximum:10000},approved:bool},['approved']],
 show_export:['明确同意后，以已完成整片和栏目片头、片尾、角标另存 MP4。原片不变。','With approval, export a separate MP4 with series intro, outro or logo from a finished full job. No generation.',
   {...project,jobId,showId:{...txt,pattern:'^show-[a-f0-9]{24}$'},showRev:positive,approved:bool,source:txt},
   ['projectId','jobId','showId','showRev','approved']],
 shows:['只读列出栏目；传 showId 和 showRev 读取该版本的创作偏好。用相同编号和版本 create 新一期，仍需确认授权。',
   'List series. Pass showId and showRev to read preferences for one revision. Supply both to create a new episode. Consent still required.',
   {showId:{...txt,pattern:'^show-[a-f0-9]{24}$'},showRev:positive}],
 portrait:['先选制作方式和成片比例。nativePortrait:1 时传 guide.portraitDefaults 中的 type、mode（如有）、orientation，勿猜 target。优先复用合适的定妆照；新建推荐正面到腰，胸像与头像可用近景。确需补身体先查 portrait_route。原照本地抠图，backdropId 或 background 二选一。通过 inspect 展示实际取景和讲稿，请用户验收。',
   'Choose the format first. With nativePortrait:1 pass type, mode (if present) and orientation from guide.portraitDefaults; do not guess target. Reuse a suitable look or request a front-facing waist-up photo with shoulders and arms. Bust portraits and headshots can stay close. Use portrait_route only for missing body detail. Local cutout, backdropId OR background. Show the delivery view from inspect with the script for approval.',
 {...portraitProject,title:txt,photo:txt,background:txt,backdropId,stage:choice(['plain','studio','green']),shot:choice(['half','wide','medium','close']),position:choice(['center','left','right']),
   target:choice(framingTargets),zoom:{type:'integer',minimum:85,maximum:115},wideCropTop:{type:'integer',minimum:0,maximum:WIDE_MAX_TOP},consent:bool},['photo','consent']],
 create:['新建项目。没有人物先向用户要照片；严禁用占位图、代替用户授权或验收。验收本次定妆后从 inspect 原样传入 portraitDraft、anchorAsset 和 stage，继续同一项目。orientation 传成片比例；知识讲解用 16:9。知识讲解和所有演示版式可从 templates 选择 graphicStyle。themeScope 可选 show（整片主题，需 themePackaging:1）或 graphics（仅图解）。',
 'Create from an approved look and a script, scenes or deck; use absolute paths. Ask for a missing photo; never use a placeholder or grant consent or approval for the user. For a new portrait pass portraitDraft, anchorAsset and stage from inspect to continue in place. Pass the video ratio in orientation; use 16:9 for explainers. Explainers and all presentation modes accept graphicStyle from templates and themeScope: show (whole video, requires themePackaging:1) or graphics (graphics only).',
 {type:template,title:txt,language:lang,consent:bool,anchorApproved:bool,presenterId:txt,anchor:txt,anchorAsset:txt,voiceRef:txt,voiceClip,graphicStyle,themeScope,
 portraitDraft:object({...project,jobId,rev:positive},['projectId','jobId','rev']),
 showId:{...txt,pattern:'^show-[a-f0-9]{24}$'},showRev:positive,
 stage:txt,centered:bool,captions:bool,orientation,
 wideCropTop:{type:'integer',minimum:0,maximum:WIDE_MAX_TOP,multipleOf:2,
   description:'仅旧版 4:3 转宽屏口播用，指定偶数像素裁切位置。新定妆不传。 / Optional even-pixel offset for legacy 4:3 to wide presenter crops only. Omit with native portraits.'},script:txt,scenes,
 mode,deck:txt,...options},['type','title','consent','anchorApproved']],
 apply:['应用课件讲稿与逐页证据','Apply presentation scenes with exact supporting quotes',{...write,scenes,deck:txt,...options},['projectId','rev']],
 edit:['按最新 rev 修改一段，不生成。省略动作 cues 保留编排，明确传 cues:[] 才清除。素材传本地绝对路径；动画取用 start/end 与展示 at/until 用秒，字幕 cues 用毫秒。改词或动作后须重新试听。',
 'Patch one scene at its latest rev without rendering. Omit gesture cues to keep them, send cues:[] to clear. Use local absolute paths, source start/end and display at/until in seconds, caption cues in ms. Review audio again after speech or performance changes.',
 {...write,scene:positive,patch:object({...fields,clearVisual:bool})},['projectId','rev','scene','patch']],
 preview:['仅预览 HTML 动画源：提供本地 animationHtml 文件或 projectId 和 scene。可指定 start、seconds 和透明棋盘格预览。',
 'Preview HTML animation only. Supply a local animationHtml file or projectId and scene. Optional start, seconds and transparent checkerboard.',
 {...write,scene:positive,animationHtml:txt,start:seconds,seconds,layer}],
 srt:['按已完成任务的时间轴导出本机 SRT，保留可选译文。','Export a local SRT from the rendered job timeline, including optional translations.',
 {...project,jobId},['projectId','jobId']],
 progress:['只读查询进行中和近期任务，可按项目或任务编号筛选。etaSeconds 为 null 时没有可靠的剩余时间估计。',
 'Read active and recent tasks, optionally filtered by projectId and/or jobId. A null etaSeconds means no reliable estimate.',
 {...project,jobId:taskId}],
 inspect:['查看项目、候选和成片，指定 jobId 时包含任务进度','Inspect the project, candidates and output. Include jobId for progress.',{...project,jobId},['projectId']],
 voices:['用已确认音色生成候选。音色参考可用录音或自拍视频。长视频用 voiceClip 指定起点和长度（秒）。','Generate candidates from an approved recording or selfie video. Select a range in longer videos with voiceClip (start and seconds).',{...write,voiceRef:txt,voiceClip,scene:positive,regenerate:bool},['projectId','rev']],
 approve:['仅采用已试听的指定音轨','Approve explicitly reviewed tracks, never guessed assets',
 {...write,jobId,listened:bool,tracks:list(object({scene:positive,asset:txt},['scene','asset']))},['projectId','rev','listened','tracks']],
 report:['核对画幅、定妆、动作、音轨和首尾帧，检查生成条件和复用项。可用 expectations 核对本次时长及各段视觉承诺，提交时原样传给 render。',
   'Review format, portrait, gestures, narration, frame locks, readiness, cost and reuse. Optional expectations check selected duration and visuals; repeat them on render.',{...write,scene:positive,regenerate:bool,expectations},['projectId']],
 render:['提交单段或整片，实际调用本机模型。重传 report 的 expectations，未满足时不提交。',
   'Start a local take or full production after review. Consumes GPU time. Repeat report expectations to block submission on unmet requirements.',
 {...write,scene:positive,regenerate:bool,expectations},['projectId','rev']]
};
export function toolsFor(language){
 return Object.entries(catalog).map(([cmd,[zh,en,fields,required]])=>({
   name:'avatar_'+cmd,description:language==='zh'?zh:language==='en'?en:en+' / '+zh,
   inputSchema:object({ui:lang,...fields},required),annotations:{readOnlyHint:['portrait_route','doctor','media_info','guide','templates','backdrops','projects','presenters','shows','progress','inspect','report','capabilities','creative_guide','next_step','scene_brief','last_art'].includes(cmd),destructiveHint:false,openWorldHint:['direct','rehearse','updates','start'].includes(cmd)}
 }));
}
// The planner can keep renderer metadata; callers must receive a recipe that
// can go directly back through the strict CLI/MCP create schema.
export function publicDirectorScene({language,estimateSeconds,graphic:g,...scene}){
  if(g)scene.graphic=Object.fromEntries(Object.keys(graphic.properties)
    .filter(k=>g[k]!==undefined).map(k=>[k,g[k]]));
  return scene;
}
export function validate(cmd,input){
 const spec=toolsFor().find(t=>t.name==='avatar_'+cmd);
 if(!spec)throw Error('未知命令 / Unknown command: '+cmd);
 const walk=(v,s,path)=>{
   const err=()=>{
     if(s===orientation)throw Error((input.ui??input.language)==='zh'?
       '成片比例无效，请选 16:9 宽屏、4:3 横屏或 9:16 竖屏。':
       'Invalid orientation. Choose 16:9 widescreen, 4:3 landscape or 9:16 portrait.');
     throw Error('请核对参数 / Check field '+path+(s.enum?' ('+s.enum.join('|')+')':''));
   };
   if(s.type==='object'){
     if(!v||typeof v!=='object'||Array.isArray(v))err();
     if(s.properties){
       for(const k of s.required)if(!Object.hasOwn(v,k))throw Error('缺少字段 / Missing: '+path+'.'+k);
       for(const [k,x] of Object.entries(v)){
         if(!Object.hasOwn(s.properties,k))throw Error('未知字段 / Unknown field: '+path+'.'+k);
         walk(x,s.properties[k],path+'.'+k);
       }
     }
   }else if(s.type==='array'){
     if(!Array.isArray(v)||v.length<s.minItems||v.length>s.maxItems)err();
     v.forEach((x,i)=>walk(x,s.items,path+'['+i+']'));
   }else if(s.type==='integer'){if(!Number.isSafeInteger(v)||v<s.minimum||v>s.maximum||s.multipleOf&&v%s.multipleOf!==0)err()}
   else if(typeof v!==s.type||s.type==='number'&&(!Number.isFinite(v)||v<s.minimum||v>s.maximum)||s.enum&&!s.enum.includes(v)||s.pattern&&!new RegExp(s.pattern).test(v))err();
 };
 walk(input,spec.inputSchema,cmd);
 if(cmd==='start'&&!!input.updateChoice!==!!input.updateId)throw Error('请同时提供版本标识和选择 / Supply updateId and updateChoice together.');
 if(cmd==='updates'&&input.action==='configure'&&(!input.approved||!input.mode||![1,7,30].includes(input.intervalDays)))
   throw Error('请确认更新方式和检查周期（1、7 或 30 天） / Confirm update mode and interval (1, 7 or 30 days).');
 if(input.expectations&&input.expectations.targetSeconds===undefined&&
    (input.expectations.toleranceSeconds!==undefined||!input.expectations.visuals))
   throw Error(input.ui==='zh'?'请提供时长目标或画面要求；设置容差时必须提供目标秒数。':'Provide a duration target or required visuals. A tolerance needs targetSeconds.');
 if(input.voiceClip&&!/\.(mp4|mov|webm)$/iu.test(input.voiceRef||''))throw Error(input.ui==='zh'?'请为音色片段选择一段自拍视频。':'Select a selfie video for the voice clip.');
 if(cmd==='portrait'||cmd==='extend_portrait'){
   portraitStage(input,input.ui);
   if(input.type)projectOrientation(input,input.ui);
 }
 if(cmd==='extend_portrait'&&(!input.needsBody||!input.consent||!input.redrawApproved))
   throw Error(input.ui==='zh'?'请先确认确需补身体、原照使用权和本机重绘授权。':'Confirm the need, photo rights and permission to redraw locally first.');
 if(cmd==='create')projectTheme(input.type,input,input.ui||input.language);
 if(cmd==='create'&&!input.showId)projectOrientation(input,input.ui||input.language);
 if(cmd==='templates'&&input.gallery&&(input.id!==undefined||input.source||input.variant!==undefined))
   throw Error(input.ui==='zh'?'查看全部图册时请只传 gallery:true 和界面语言。':'Request the gallery with just gallery:true and the UI language.');
 if(cmd==='templates'&&(input.source||input.variant!==undefined)&&!input.id)
   throw Error(input.ui==='zh'?'请先从 templates 列表中选择 id。':'Choose an id from templates first.');
 if(['shows','create'].includes(cmd)&&((input.showId===undefined)!==(input.showRev===undefined)))
   throw Error('请同时提供 showId 和 showRev。 / Supply both showId and showRev.');
 if(cmd==='submit_art'&&((input.html===undefined)===(input.animationHtml===undefined)))
   throw Error('请只传 html 源码或 animationHtml 文件路径之一。 / Supply either html source or an animationHtml file, not both.');
}
