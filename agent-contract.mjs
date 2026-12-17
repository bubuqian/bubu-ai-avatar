import {guideOptions} from './dist/guide.js';
import {BACKDROPS,backdropById} from './dist/backdrops.js';
import {PROJECT_TYPES} from './dist/project-types.js';
import {WIDE_MAX_TOP} from './dist/output-options.js';
import {FOLIO_STYLE,PRESENTATION_MODES,VISUAL_TEMPLATES,visualTemplate} from './dist/presentation-options.js';
const txt={type:'string'},bool={type:'boolean'},positive={type:'integer',minimum:1},choice=values=>({...txt,enum:values});
const object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const list=items=>({type:'array',items,minItems:1,maxItems:30});
const project={projectId:{...txt,pattern:'^p-[a-f0-9]{24}$'}},jobId={...txt,pattern:'^j-[a-f0-9]{16}$'};
const taskId={...txt,pattern:'^(?:[jvr]-[a-f0-9]{16}|q-[a-f0-9]{24})$'};
const write={...project,rev:{type:'integer',minimum:0}},lang=choice(['zh','en']);
const template=choice(Object.keys(PROJECT_TYPES)),direction=choice(['left','right']);
const graphicStyle=choice(VISUAL_TEMPLATES.map(t=>t.id));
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
const animation=object({start:seconds,end:seconds,fit:choice(['hold','loop']),at:seconds,until:seconds,layer});
const cueText=object({start:{type:'integer',minimum:0},end:positive,text:txt,translation:txt},['start','end','text']);
const captionTrack=object({align:bool,reset:bool,durationMs:positive,style:choice(['classic','warm','contrast']),
 cues:{...list(cueText),maxItems:64}});
const graphic=object({kind:choice(['original','card','number','compare','bars','flow','diagram']),title:txt,summary:txt,
 unit:txt,animation:choice(['still','reveal']),items:{type:'array',maxItems:4,items:object({label:txt,value:txt},['label'])}},['kind']);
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
const catalog={
 capabilities:['查看本机工作室连接和原生导演能力；不启动服务或模型。','Discover local Studio connectivity and native direction. No service start or inference.'],
 backdrops:['离线列出内置场景。deskForeground 表示桌沿遮挡，autoMic 表示按估计嘴位放置麦克风。将 id 作为 backdropId 传给 portrait，从原照抠图合成，无需 H3 Image。',
   'List built-in scenes offline. deskForeground marks a desk edge in front; autoMic places a boom mic by the estimated mouth position in the still. Pass an id to portrait as backdropId for a local cutout. No H3 Image required.'],
 templates:['离线列出视觉主题。传 id 查看设计和变体，另传 source:true 读取 HTML 范例，可用 variant 指定列出的文件名。创建时将 id 传给 graphicStyle，范围传给 themeScope。',
   'List visual themes offline. Pass id for design notes and variants, add source:true for sample HTML and optionally variant for a listed filename. Pass the id as graphicStyle and the scope as themeScope on create.',
   {id:graphicStyle,variant:txt,source:bool}],
 creative_guide:['由你自己编排分镜和创作动效，获取约束和示例，不调用模型。','Get production rules and examples. Author the scenes and artwork yourself, without a second model.',
   {type:choice(['explainer','presentation']),graphicStyle,themeScope}],
 next_step:['读取制作进度、下一步和需要确认的事项，不提交任务。','Read the next action and review gates for this project without submitting work.',{...write},['projectId']],
 scene_brief:['读取已采用声音的实际时间轴、画面安全区、图解出处与交付规范。','Get the approved voice timeline, safe areas, source evidence and artwork requirements.',
   shot,shotKeys],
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
 doctor:['检查当前安装和队列，不启动服务','Inspect this installation and queue, without starting a service'],
 start:['在本机启动布布 AI 数字人，不打开网页','Start Bubu AI Avatar on loopback without a browser'],
 guide:['按材料、目的、画幅推荐模板','Recommend a template and return missing inputs; no rendering',
 {material:choice(guideOptions.material),goal:choice(guideOptions.goal),orientation:choice(guideOptions.orientation),presenter:bool,topic:txt,graphicStyle,themeScope}],
 presenters:['列出可用数字人，不发送素材','List usable local presenter profiles without opening media'],
 projects:['经用户同意后列出进行中的项目摘要（每页 12 个），不含台词和路径。选定后用 inspect 接续。','With consent list active project summaries (12 per page), excluding scripts and paths. Use inspect on the selected project to resume.',
   {page:{type:'integer',minimum:1,maximum:10000},approved:bool},['approved']],
 show_export:['明确同意后，以已完成整片和栏目片头、片尾、角标另存 MP4。原片不变。','With approval, export a separate MP4 with series intro, outro or logo from a finished full job. No generation.',
   {...project,jobId,showId:{...txt,pattern:'^show-[a-f0-9]{24}$'},showRev:positive,approved:bool,source:txt},
   ['projectId','jobId','showId','showRev','approved']],
 shows:['只读列出栏目；传 showId 和 showRev 读取该版本的创作偏好。用相同编号和版本 create 新一期，仍需确认授权。',
   'List series. Pass showId and showRev to read preferences for one revision. Supply both to create a new episode. Consent still required.',
   {showId:{...txt,pattern:'^show-[a-f0-9]{24}$'},showRev:positive}],
 portrait:['优先复用已验收的定妆照。制作新定妆照首选本地抠图，换背景不重绘人像。用 backdropId（见 backdrops）或 background 本机图片路径，二选一。仅生成待验收草稿。',
   'Reuse an approved look first. For a new look prefer local cutout from an authorized photo; never redraw just to change backgrounds. Use backdropId (see backdrops) OR a local background path. Review before use.',
 {title:txt,photo:txt,background:txt,backdropId,stage:choice(['plain','studio','green']),shot:choice(['wide','medium','close']),position:choice(['center','left','right']),consent:bool},['photo','consent']],
 create:['新建项目。验收本次定妆后从 inspect 原样传入 portraitDraft、anchorAsset 和 stage，继续同一项目。口播默认 wide 16:9，landscape 4:3，portrait 9:16。知识讲解和所有演示版式可从 templates 选择 graphicStyle。themeScope 可选 show（整片主题，需 themePackaging:1）或 graphics（仅图解）。',
 'Create from an approved look and a script, scenes or deck; use absolute paths. For a new portrait pass portraitDraft, anchorAsset and stage from inspect to continue in place. Talk: wide 16:9 (default), landscape 4:3, portrait 9:16. Explainers and all presentation modes accept graphicStyle from templates and themeScope: show (whole video, requires themePackaging:1) or graphics (graphics only).',
 {type:template,title:txt,language:lang,consent:bool,anchorApproved:bool,presenterId:txt,anchor:txt,anchorAsset:txt,voiceRef:txt,graphicStyle,themeScope,
 portraitDraft:object({...project,jobId,rev:positive},['projectId','jobId','rev']),
 showId:{...txt,pattern:'^show-[a-f0-9]{24}$'},showRev:positive,
 stage:txt,centered:bool,captions:bool,orientation:choice(guideOptions.orientation),
 wideCropTop:{type:'integer',minimum:0,maximum:WIDE_MAX_TOP,multipleOf:2,
   description:'仅宽屏口播：不传保留全高，传偶数像素则满幅裁切。 / Wide talk only. Omit for full height, or set the even-pixel top of a full-bleed crop.'},script:txt,scenes,
 mode:choice([...Object.keys(PRESENTATION_MODES),'lecture','talk']),deck:txt,...options},['type','title','consent','anchorApproved']],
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
 voices:['用已确认音色生成候选','Generate voice candidates using a local reference',{...write,voiceRef:txt,scene:positive,regenerate:bool},['projectId','rev']],
 approve:['仅采用已试听的指定音轨','Approve explicitly reviewed tracks, never guessed assets',
 {...write,jobId,listened:bool,tracks:list(object({scene:positive,asset:txt},['scene','asset']))},['projectId','rev','listened','tracks']],
 report:['核对 production 中的画幅、定妆、动作、音轨和首尾帧，再检查生成条件和可复用项。','Review production format, portrait, gestures, narration and frame locks; check readiness, cost and reuse.',{...write,scene:positive,regenerate:bool},['projectId']],
 render:['提交单段或整片，实际调用本机模型','Start a local take or full production after review. Consumes GPU time.',
 {...write,scene:positive,regenerate:bool},['projectId','rev']]
};
export function toolsFor(language){
 return Object.entries(catalog).map(([cmd,[zh,en,fields,required]])=>({
   name:'avatar_'+cmd,description:language==='zh'?zh:language==='en'?en:en+' / '+zh,
   inputSchema:object({ui:lang,...fields},required),annotations:{readOnlyHint:['doctor','guide','templates','backdrops','projects','presenters','shows','progress','inspect','report','capabilities','creative_guide','next_step','scene_brief','last_art'].includes(cmd),destructiveHint:false,openWorldHint:['direct','rehearse'].includes(cmd)}
 }));
}
export function validate(cmd,input){
 const spec=toolsFor().find(t=>t.name==='avatar_'+cmd);
 if(!spec)throw Error('未知命令 / Unknown command: '+cmd);
 const walk=(v,s,path)=>{
   const err=()=>{throw Error('请核对参数 / Check field '+path+(s.enum?' ('+s.enum.join('|')+')':''))};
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
   else if(typeof v!==s.type||s.type==='number'&&!Number.isFinite(v)||s.enum&&!s.enum.includes(v)||s.pattern&&!new RegExp(s.pattern).test(v))err();
 };
 walk(input,spec.inputSchema,cmd);
 if(cmd==='portrait')portraitStage(input,input.ui);
 if(cmd==='create')projectTheme(input.type,input,input.ui||input.language);
 if(cmd==='templates'&&(input.source||input.variant!==undefined)&&!input.id)
   throw Error(input.ui==='zh'?'请先从 templates 列表中选择 id。':'Choose an id from templates first.');
 if(['shows','create'].includes(cmd)&&((input.showId===undefined)!==(input.showRev===undefined)))
   throw Error('请同时提供 showId 和 showRev。 / Supply both showId and showRev.');
 if(cmd==='submit_art'&&((input.html===undefined)===(input.animationHtml===undefined)))
   throw Error('请只传 html 源码或 animationHtml 文件路径之一。 / Supply either html source or an animationHtml file, not both.');
}
