// External agents supply speech and storyboard choices, never model prompts,
// graph parameters, authentication, review flags or raw internal scene IDs.
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {PROFILE,MANUSCRIPT_PROFILE,MOTION,STAGE,normalizePlan} from './profile.mjs';
import {ACTION_VERSION,normalizeActionPlan} from './actions.mjs';
import {normalizePerformancePlan,parsePerformanceResult,performanceInput} from './performance.mjs';
import {estimateSeconds,manuscriptInput,ruleManuscript} from './manuscript.mjs';
import {EXPLAINER_VERSION,planExplainer,validateExplainerStoryboard} from './explainer.mjs';
import {parsePresentation,presentationInput} from './presentation-plan.mjs';
import {EXPLAINER_LAYOUTS} from './dist/explainer-options.js';
import {normalizeAnchorFraming} from './dist/anchor-options.js';
import {backdropById} from './dist/backdrops.js';
import {PRESENTATION_MODES,CORNERS,PRESENTER_SIDES,isCollectionStyle} from './dist/presentation-options.js';
import {portraitStage,projectTheme} from './agent-contract.mjs';
import {projectOrientation} from './agent-aspect.mjs';
import {studioDesign} from './dist/studio-design.js';
import {hasProjectType} from './dist/project-types.js';
import {validWideTop,WIDE_MAX_TOP,frameAspect,projectFrameTarget,anchorAspect} from './dist/output-options.js';
import {voiceContext,keepVoiceCandidate,hasApprovedAudio} from './dist/audio-review.js';
import {applyMedia,requireInput} from './agent-media.mjs';
import {importVoiceRef} from './agent-media-info.mjs';
export {requireInput};

function speak(ctx,line,language){
  const text=voiceContext(line).text;
  requireInput(ctx,typeof line.text==='string'&&/[\p{L}\p{N}]/u.test(text)&&
    !/[<>]/u.test(text)&&text.length<=MANUSCRIPT_PROFILE.maxSceneChars,
    '每段需要 1–240 个字符的台词，不含模型标签。','Each segment needs 1–240 characters of dialogue without tags.');
  const motion=line.motion??'steady';
  requireInput(ctx,Object.hasOwn(MOTION,motion),'请选择支持的手势。','Choose a supported gesture.');
  const scene={text,language,motion,directionMode:'manual',avatar:'',audio:'',videoSource:'new',layout:'host',
    broll:'',visual:{kind:'card',title:'',body:'',value:''},manuscriptKey:randomUUID(),
    estimateSeconds:Math.round(estimateSeconds(text)*10)/10};
  if(line.cues!==undefined){
    requireInput(ctx,Array.isArray(line.cues)&&line.cues.every(c=>c&&
      ['wave','palm','compare','count','indicate','nod','question','brow','gaze'].includes(c.kind)&&
      Object.keys(c).every(k=>['kind','when','cue'].includes(k))),
      '只可使用标准动作及其时机。','Use named gestures and their timing only.');
    scene.actionPlan=normalizeActionPlan({version:ACTION_VERSION,cues:line.cues},text);
  }
  return scene;
}

function bounded(ctx,text,max){
  if(text===undefined)return '';
  requireInput(ctx,typeof text==='string'&&text.trim().length<=max&&!/[<>\x00-\x1f]/u.test(text),
    `图文内容须为不超过 ${max} 字的纯文字。`,`Use plain text up to ${max} characters.`);
  return text.trim();
}

function graphic(ctx,line,mode){
  const g=line.graphic;
  if(!g||g.kind==='original')return {kind:'original',animation:'still'};
  requireInput(ctx,mode==='studio'&&Array.isArray(g.items??[]),
    '自定义图解只适用于智能自由编排。','Only studio mode accepts custom graphics.');
  return {kind:g.kind,title:g.title,summary:g.summary??'',unit:g.unit??'',animation:g.animation??'reveal',
    items:(g.items??[]).map(v=>({label:v?.label,value:v?.value??''}))};
}

function checkGraphicSupport(ctx,type,g){
  if(!g||g.kind==='original')return;
  const compatible=type==='presentation'&&['card','number','bars','flow','diagram','compare'].includes(g.kind)&&
    (g.items?.length??0)<=4;
  requireInput(ctx,compatible||ctx.graphics?.()!==0,
    '当前服务不支持此图解。请在空闲时重启新版工作室，或改用自创动画。',
    'This server cannot render that graphic. Restart the updated Studio when idle or use original artwork.');
}

function slideSources(ctx,mode,deck,line,index){
  if(line.pages!==undefined||line.evidence!==undefined){
    requireInput(ctx,mode==='studio'&&line.page===undefined&&line.quote===undefined&&
      Array.isArray(line.pages)&&line.pages.length>=1&&line.pages.length<=4&&
      line.pages.every(n=>Number.isSafeInteger(n)&&deck.pages.some(p=>p.n===n))&&
      Array.isArray(line.evidence)&&line.evidence.length>=1&&line.evidence.length<=8&&
      line.evidence.every(item=>line.pages.includes(item?.page)&&typeof item?.quote==='string'),
      '仅智能自由编排可传 pages（1–4 页）和 evidence（1–8 条逐页原文），不可混用 page/quote。',
      'Only studio accepts pages (1–4) with evidence (1–8 exact quotes, covering each page). Do not mix with page/quote.');
    // parsePresentation checks uniqueness, per-page quote matches and numeric provenance.
    return {pages:[...line.pages],evidence:line.evidence.map(({page,quote})=>({page,quote}))};
  }
  const page=line.page??index+1;
  requireInput(ctx,Number.isSafeInteger(page)&&deck.pages.some(p=>p.n===page)&&typeof line.quote==='string',
    '每段须指定 page 页码及 quote（该页的 4–110 字连续原文）。',
    'Provide page and quote (4–110 consecutive characters of that page) for each segment.');
  return {pages:[page],evidence:[{page,quote:line.quote}]};
}

function slideScenes(ctx,draft,deck,raw,lines,scenes,language){
  const w=draft.deckWork,mode=w.mode;
  const segments=lines.map((line,i)=>{
    const layout=PRESENTATION_MODES[mode].layout||line.layout||(mode==='studio'?'layered':'pip');
    const text=scenes[i].text;
    return {text,layout,motion:scenes[i].motion,...slideSources(ctx,mode,deck,line,i),graphic:graphic(ctx,line,mode)};
  });
  const pages=[...new Set(segments.flatMap(s=>s.pages))],runtime=draft.showDefaults?w.runtime:Math.min(300,Math.max(15,lines.length*10));
  const settings=presentationInput(deck,{mode,language,pages,pageNotes:w.pageNotes,runtime});
  if(mode==='studio')settings.design=studioDesign(raw.design??w.design);
  const plan=parsePresentation({title:draft.title,outline:draft.title,segments},settings,deck);
  const {version,deckId,design}=plan;
  const side=raw.presenterSide??w.presenterSide??'left';
  requireInput(ctx,Object.hasOwn(PRESENTER_SIDES,side),'请选择人物在左或在右。','Select left or right for the presenter.');
  draft.deckWork={...w,runtime,pages,presenterSide:side};
  draft.presentation={version,mode,deckId,...(mode==='side-by-side'?{presenterSide:side}:{}),...(design?{design}:{})};
  if(mode==='studio'&&draft.showDefaults&&w.studio?.style)draft.presentation.directorStyle=w.studio.style;
  for(const [i,scene] of scenes.entries()){
    const corner=lines[i].corner??'auto';
    requireInput(ctx,Object.hasOwn(CORNERS,corner),'请选择有效头像角落。','Select a supported corner.');
    Object.assign(scene,plan.scenes[i],{corner});
    if(mode==='studio'&&lines[i].directorBrief!==undefined)
      scene.directorBrief=bounded(ctx,lines[i].directorBrief,800);
  }
}

function sceneList(ctx,type,raw,language){
  if(raw.script!==undefined){
    requireInput(ctx,raw.scenes===undefined&&type!=='presentation',
      '请在整稿和分段间二选一，演示讲解必须提供分段。','Choose script or scenes. A presentation requires scenes.');
    const data={text:raw.script,language};
    return type==='explainer'?planExplainer(data).scenes:ruleManuscript(manuscriptInput(data)).scenes;
  }
  const lines=raw.scenes;
  requireInput(ctx,Array.isArray(lines)&&lines.length>0&&lines.length<=MANUSCRIPT_PROFILE.maxScenes&&
    lines.every(v=>v&&typeof v==='object'&&!Array.isArray(v)),
    '请提供 1–30 个场景对象。','Provide 1–30 scene objects.');
  return lines;
}

export async function bindScenes(ctx,type,draft,raw,deck){
  const language=draft.deckWork?.language??raw.language??'zh';
  const lines=sceneList(ctx,type,raw,language), scenes=lines.map(line=>speak(ctx,line,language));
  for(const line of lines){
    if(line.graphic!==undefined)requireInput(ctx,type==='presentation'||type==='explainer',
      '此模式不支持结构化图解。','This project type does not support structured graphics.');
    checkGraphicSupport(ctx,type,line.graphic);
  }
  requireInput(ctx,type==='presentation'||lines.every(line=>line.pages===undefined&&line.evidence===undefined),
    '仅演示讲解支持引用课件页面。','Only presentations support deck citations.');
  const text=raw.script??scenes.map(s=>s.text).join('\n');
  requireInput(ctx,text.length<=MANUSCRIPT_PROFILE.maxChars,'总稿件超过 3600 字，请拆成多个项目。','Split manuscripts over 3600 characters into multiple projects.');
  if(type==='presentation'){
    slideScenes(ctx,draft,deck,raw,lines,scenes,language);
  }else if(type==='explainer'){
    const storyboard=validateExplainerStoryboard({version:EXPLAINER_VERSION,scenes:lines.map((line,i)=>({
      kind:line.kind??(line.title||line.graphic?'overlay':'host'),text:scenes[i].text,language,
      title:line.title,body:line.body,source:line.source,graphic:line.graphic}))});
    draft.explainer={version:EXPLAINER_VERSION};
    draft.explainerDraft={text,language,resources:'',storyboard:{...storyboard,input:{text,language}}};
    for(const [i,s] of scenes.entries()){
      const b=storyboard.scenes[i];
      if(lines[i].directorBrief){
        s.directorBrief=bounded(ctx,lines[i].directorBrief,800);
        Object.assign(b,{directorBrief:s.directorBrief,motion:s.motion});
      }
      s.explainerKind=b.kind;s.layout=EXPLAINER_LAYOUTS[b.kind];s.explainerSource=b.source;
      if(b.graphic)s.graphic=structuredClone(b.graphic);
      s.visual={...s.visual,title:b.title,body:b.body};
    }
  }else if(type==='manuscript'){
    draft.manuscriptText=text;draft.manuscriptLanguage=language;
  }else if(type==='free'&&draft.mode==='lecture'){
    for(const [i,line] of lines.entries()){
      const s=scenes[i];
      s.layout=line.layout??'host';
      s.visual={kind:'card',title:bounded(ctx,line.title,48),body:bounded(ctx,line.body,130),value:''};
    }
  }
  for(const [i,line] of lines.entries())await applyMedia(ctx,draft,scenes[i],line);
  draft.scenes=scenes;
  normalizePlan(draft); // Reject incompatible layout/source combinations before saving.
  return draft;
}

function reviseDelivery(ctx,scene,patch,hasVideo){
  const line=speak(ctx,{text:patch.text??scene.text,motion:patch.motion??scene.motion,cues:patch.cues},scene.language);
  const rewritten=line.text!==voiceContext(scene).text;
  const directed=patch.motion!==undefined&&line.motion!==scene.motion||
    patch.cues!==undefined&&(Boolean(scene.performancePlan)||!isDeepStrictEqual(scene.actionPlan??undefined,line.actionPlan));
  if(rewritten||directed){
    requireInput(ctx,!scene.avatar||scene.videoSource==='new',
      '已绑定口播视频，请先在编辑器里切换为新生成。','Switch from reused footage to a new take in the editor first.');
    // Omitting cues means "keep", even after a text edit. Validate against
    // both lines before rebinding a fingerprinted performance. An invalid
    // phrase must not silently turn a directed segment into a generic take.
    if(patch.cues===undefined&&(scene.actionPlan||scene.performancePlan)){
      try{
        if(scene.directionMode==='ai'||(!scene.directionMode&&scene.performancePlan&&!scene.actionPlan)){
          const verified=normalizePerformancePlan(scene.performancePlan,{...scene,hasVideo});
          if(verified){
            line.performancePlan=parsePerformanceResult(JSON.stringify({beats:verified.beats}),performanceInput({...line,hasVideo}));
            line.directionMode='ai';
          }
        }else line.actionPlan=normalizeActionPlan(scene.actionPlan,line.text);
      }catch{
        requireInput(ctx,false,'改稿后有动作找不到唯一对应的台词或不再适用，未保存。请保留原句、重新指定 cues，或明确传 cues:[] 清除动作。',
          'The existing gesture or its phrase no longer fits the script. Nothing saved. Keep each phrase unique, supply revised cues, or explicitly clear with cues:[].');
      }
    }
    // Never discard the old take: render must check against that snapshot
    // before it can submit another GPU request.
    for(const key of ['actionPlan','actionDraft','performancePlan','performanceSummary','performanceResult'])delete scene[key];
    for(const key of ['text','estimateSeconds','motion','directionMode'])scene[key]=line[key];
    if(line.actionPlan)scene.actionPlan=line.actionPlan;
    if(line.performancePlan)scene.performancePlan=line.performancePlan;
  }
  if(rewritten||directed||patch.audio!==undefined){
    if(scene.audioApproval?.asset)keepVoiceCandidate(scene,{...scene.audioApproval,source:'adopted'});
    if(rewritten||patch.audio!==undefined){
      scene.audio='';
      for(const key of ['audioApproval','captionTrack','voiceSelected'])delete scene[key];
      if(rewritten)scene.manuscriptKey=randomUUID();
    }else if(scene.audioApproval)scene.audioApproval={...scene.audioApproval,needsReview:true};
  }
}

function reviseStoryboard(ctx,draft,scene,patch){
  const rows=draft.scenes.map(s=>({kind:s.explainerKind,text:s.text,language:s.language,title:s.visual?.title,
    body:s.visual?.body,source:s.explainerSource,graphic:s.graphic}));
  const index=draft.scenes.indexOf(scene);
  for(const name of ['kind','title','body','source'])if(patch[name]!==undefined)rows[index][name]=patch[name];
  if(patch.graphic!==undefined){
    rows[index].graphic=patch.graphic;
    if(patch.title===undefined&&patch.graphic.title)rows[index].title=patch.graphic.title;
  }else if(patch.kind==='host')delete rows[index].graphic;
  const checked=validateExplainerStoryboard({version:EXPLAINER_VERSION,scenes:rows});
  const row=checked.scenes[index];
  if(row.graphic)scene.graphic=row.graphic;
  else delete scene.graphic;
  Object.assign(scene,{layout:EXPLAINER_LAYOUTS[row.kind],explainerKind:row.kind,explainerSource:row.source,
    visual:{...scene.visual,title:row.title,body:row.body}});
  const w=draft.explainerDraft;
  // Only mirror fields changed on this segment. Other storyboard rows may
  // contain unsaved-in-production creative work from the manual editor.
  const target=w?.storyboard?.scenes?.[index];
  if(target){
    if(patch.graphic!==undefined||patch.title!==undefined||patch.kind==='host'){
      if(row.graphic)target.graphic=structuredClone(row.graphic);
      else delete target.graphic;
      target.title=row.title;
    }
    for(const key of ['kind','text','title','body','source'])if(patch[key]!==undefined)target[key]=row[key];
    if(patch.text!==undefined)target.estimateSeconds=row.estimateSeconds;
    if(patch.motion!==undefined)target.motion=scene.motion;
    if(patch.directorBrief!==undefined)target.directorBrief=scene.directorBrief;
  }
}

async function reviseSlide(ctx,p,scene,patch){
  const w=p.draft.presentation,mode=w.mode;
  if(patch.layout!==undefined){
    requireInput(ctx,!PRESENTATION_MODES[mode].layout&&['host','pip','split','board','layered'].includes(patch.layout),
      '请选择可调整的演示版式。','Use an editable presentation layout.');
    scene.layout=patch.layout;
  }
  if(patch.corner!==undefined)scene.corner=patch.corner;
  if(patch.graphic!==undefined){
    requireInput(ctx,mode==='studio'&&scene.pages?.length,
      '仅智能自由编排支持替换结构化图解。','Custom graphics require a sourced studio scene.');
    scene.graphic=graphic(ctx,patch,mode);
  }
  if(patch.graphic===undefined&&patch.text===undefined&&patch.layout===undefined)return;
  // Reuse the same quote, duration, number/unit, and layout checks as create.
  // Source pages and evidence come from the stored project, not the caller.
  const deck=await ctx.api('presentation/'+p.id+'/deck?id='+encodeURIComponent(w.deckId));
  const {scenes,deckWork,title}=p.draft,pages=[...new Set(scenes.flatMap(s=>s.pages))];
  const settings=presentationInput(deck,{mode,pages,pageNotes:deckWork?.pageNotes,language:scene.language,runtime:scenes.length*10});
  const segments=scenes.map(s=>({...s,graphic:s.graphic||{kind:'original',animation:'still'}}));
  const validated=parsePresentation({title,outline:title,segments},settings,deck).scenes[scenes.indexOf(scene)];
  requireInput(ctx,patch.layout===undefined||patch.layout===validated.layout,
    '所选版式与本段画面不兼容。','The layout conflicts with this visual.');
  // Revalidate against the cited pages, but only opt into the new renderer
  // when the caller actually asked for a new graphic.
  if(patch.graphic===undefined)delete validated.graphic;
  Object.assign(scene,validated);
}

// Only a single editor draft is changed, never the previous job or its media.
export async function editScene(ctx,p,index,patch){
  const {draft,type}=p,s=draft.scenes[index];
  requireInput(ctx,patch&&Object.keys(patch).length,'请至少指定一个修改项。','Supply at least one scene change.');
  const free=type==='free'&&draft.mode==='lecture',explainer=type==='explainer',deck=type==='presentation';
  if(patch.directorBrief!==undefined){
    requireInput(ctx,explainer||deck&&draft.presentation?.mode==='studio',
      '创意要求仅适用于知识讲解和智能自由编排。','Director briefs require an explainer or studio presentation.');
    s.directorBrief=bounded(ctx,patch.directorBrief,800);
  }
  requireInput(ctx,(explainer||patch.kind===undefined&&patch.source===undefined)&&
    (explainer||free||patch.title===undefined&&patch.body===undefined)&&
    (deck||(explainer||patch.graphic===undefined)&&patch.corner===undefined)&&(free||deck||patch.layout===undefined),
    '所选项目不支持这种画面调整。','This project does not support the requested visual change.');
  if(['text','motion','cues','audio'].some(key=>patch[key]!==undefined))reviseDelivery(ctx,s,patch,Boolean(draft.motionRef));
  checkGraphicSupport(ctx,type,patch.graphic);
  if(explainer&&['kind','title','body','source','text','directorBrief','motion','graphic'].some(key=>patch[key]!==undefined))reviseStoryboard(ctx,draft,s,patch);
  if(deck)await reviseSlide(ctx,p,s,patch);
  if(free){
    if(patch.layout!==undefined)s.layout=patch.layout;
    for(const [key,max] of [['title',48],['body',130]])if(patch[key]!==undefined)
      s.visual={...s.visual,[key]:bounded(ctx,patch[key],max)};
  }
  requireInput(ctx,draft.scenes.map(row=>row.text).join('\n').length<=MANUSCRIPT_PROFILE.maxChars,
    '总稿件过长，请拆成多个项目。','The script is too long. Split it across projects.');
  await applyMedia(ctx,draft,s,patch);
  draft.voiceApproved=draft.scenes.every(hasApprovedAudio);
  normalizePlan(draft);
}

export async function checkVoiceRef(ctx,asset){
  const {seconds}=await ctx.api('audio/info',{asset});
  requireInput(ctx,seconds>=4&&seconds<=15,'音色参考须为 4–15 秒单人干声。','Provide 4–15 seconds of clean single-speaker audio.');
}

export async function makeDraft(ctx,input){
  const {type,presenterId,language='zh'}=input;
  requireInput(ctx,hasProjectType(type)&&['zh','en'].includes(language),'项目类型或播讲语言无效。','Invalid project type or spoken language.');
  const orientation=projectOrientation(input,ctx.lang);
  // Check the effective episode settings before opening or sending any media.
  for(const line of input.scenes??[])checkGraphicSupport(ctx,type,line.graphic);
  const theme=projectTheme(type,input,ctx.lang);
  requireInput(ctx,!isCollectionStyle(theme.graphicStyle)||ctx.visualTemplates?.()!==0,
    '当前工作室服务不支持此图解风格。请在空闲后重启工作室，尚未上传素材。',
    'This Studio server does not support the selected graphic style. Restart Studio when idle. No media uploaded.');
  if(ctx.themePackaging?.()!==1){
    requireInput(ctx,input.themeScope!=='show',
      '当前工作室服务不支持整片主题。请在空闲后重启工作室，或选 graphics（仅图解）。尚未上传素材。',
      'This Studio server does not support whole-video themes. Restart Studio when idle or choose graphics only. No media uploaded.');
    delete theme.themeScope; // Absent means graphics only on pre-theme servers.
  }
  const title=bounded(ctx,input.title,60);
  requireInput(ctx,title,'请提供项目标题。','Provide a project title.');
  requireInput(ctx,input.consent===true,'先确认本项目肖像、声音及其他素材的使用授权。','Confirm rights to use the portrait, voice, and other assets in this project.');
  requireInput(ctx,input.anchorApproved===true,'先确认定妆照清晰、构图合适。','Review and approve the portrait before use.');
  requireInput(ctx,[input.anchor,input.anchorAsset,presenterId].filter(Boolean).length===1,
    '请从已验收定妆文件、定妆素材或已保存数字人中选一个。',
    'Choose exactly one approved anchor file, anchorAsset or presenterId.');
  if(input.anchorAsset)requireInput(ctx,typeof input.anchorAsset==='string'&&/^a-[0-9a-f]{16}\.png$/u.test(input.anchorAsset),
    '请提供定妆任务返回的 anchorAsset。','Use the anchorAsset returned by portrait review.');
  let look;
  if(presenterId){
    requireInput(ctx,!input.anchor&&!input.voiceRef,'已选数字人不能同时指定其他肖像或音色。','Choose one saved presenter or provide media files, not both.');
    const current=(await ctx.api('presenters')).looks.find(x=>x.id===presenterId&&!x.archived&&!x.missing);
    requireInput(ctx,current,'找不到可用的数字人。','Saved presenter missing or unavailable.');
    look=await ctx.api('presenters',{action:'select',id:presenterId,rev:current.rev});
  }
  const stage=look?.stage??input.stage??'studio';
  requireInput(ctx,Object.hasOwn(STAGE,stage),'请提供有效场景类型。','Select a supported stage.');
  const mode=type==='free'?(input.mode??'talk'):type==='manuscript'?'talk':'lecture';
  requireInput(ctx,['lecture','talk'].includes(mode),'自由编排支持 talk 或 lecture。','Free editing accepts talk or lecture.');
  const deckMode=type==='presentation'?(input.mode??(orientation==='portrait'?'vertical':'slides')):null;
  requireInput(ctx,type!=='presentation'||(Object.hasOwn(PRESENTATION_MODES,deckMode)&&input.deck),
    '演示讲解需要课件及有效的版式。','A presentation requires a deck and a supported mode.');
  if(mode==='talk'&&(orientation==='wide'||orientation===undefined||type==='free'&&orientation==='portrait'))
    requireInput(ctx,ctx.talkFormats?.()!==0,
      '当前服务不支持所选口播比例，请空闲时重启。若要保留原始画幅，请选 4:3 横屏。',
      'This server does not support the requested presenter format. Restart it when idle, or explicitly choose 4:3 landscape.');
  if(input.wideCropTop!==undefined)
    requireInput(ctx,mode==='talk'&&(orientation??'wide')==='wide'&&validWideTop(input.wideCropTop),
      `仅 16:9 宽屏口播可指定裁切位置，须为 0–${WIDE_MAX_TOP} 的偶整数；省略可保留全高。`,`Only 16:9 widescreen talk accepts wideCropTop: use an even integer from 0 to ${WIDE_MAX_TOP} or omit it to retain full height.`);
  if(deckMode==='vertical')requireInput(ctx,input.centered===true&&!['left','right'].includes(look?.position),
    '竖屏演示请先核实定妆照居中，再传 centered:true。','For vertical presentations confirm the presenter is centered (centered:true).');
  const anchor=look?.anchor||input.anchorAsset||await ctx.asset(input.anchor);
  const {width,height}=await ctx.api('anchor/check',{asset:anchor});
  const actual=anchorAspect(width,height);
  const expected=frameAspect(projectFrameTarget({mode,outputFormat:orientation??'wide',deckWork:deckMode?{mode:deckMode}:null}));
  if(actual&&actual!=='4:3')requireInput(ctx,actual===expected&&input.wideCropTop===undefined,
    '这张定妆照不符合选定镜位，请先重新构图。','Reframe the portrait for the selected shot before proceeding.');
  const voiceRef=look?.voiceRef||(input.voiceRef?await importVoiceRef(ctx,input):'');
  if(voiceRef)await checkVoiceRef(ctx,voiceRef);
  const draft={profile:PROFILE.id,title,stage,mode,voiceRef,anchor,anchorApproved:true,consent:true,
    anchorSize:`${width}×${height}`,anchorApprovedMethod:look?.method||(input.anchorAsset?'cutout':'import'),
    anchorApprovedPosition:look?.position||(input.centered?'center':''),
    ...(look?.shot?{anchorApprovedShot:look.shot}:{}),
    motionRef:'',tailAnchor:true,voiceApproved:false,audioReviewMode:'per-scene',captions:input.captions!==false,aiLabel:true};
  Object.assign(draft,theme);
  if(actual&&actual!=='4:3')draft.nativeAspect=actual;
  if(mode==='talk'&&orientation!=='landscape')draft.outputFormat=orientation??'wide';
  if(input.wideCropTop!==undefined)draft.wideCropTop=input.wideCropTop;
  if(deckMode){
    if(deckMode==='vertical')draft.verticalAnchorChecked=anchor;
    draft.deckWork={mode:deckMode,language,runtime:60,audience:'',pages:[],pageNotes:{},preview:null};
    if(deckMode==='side-by-side')draft.deckWork.presenterSide=input.presenterSide??'left';
    if(deckMode==='studio')draft.deckWork.design=studioDesign(input.design);
    draft.scenes=[{text:'',language,layout:'host',motion:'steady'}];
    return draft;
  }
  return bindScenes(ctx,type,draft,input);
}

// A portrait is a reusable asset, not an implicit approval for a video.
// Keep its source project in the library so the user can reopen/reframe it.
export function intendedPortrait(ctx,input){
  const {type,mode}=input;
  requireInput(ctx,type||!mode,'指定版式时请同时提供制作类型。','Specify the project type with its layout.');
  const orientation=projectOrientation(type?input:{...input,type:'manuscript'},ctx.lang);
  let target;
  if(type){
    requireInput(ctx,hasProjectType(type)&&(!mode||(type==='presentation'?Object.hasOwn(PRESENTATION_MODES,mode):
      type==='free'?['lecture','talk'].includes(mode):mode===(type==='manuscript'?'talk':'lecture'))),
      '制作类型与版式不匹配。','Choose a layout supported by this project type.');
    target=projectFrameTarget({
      mode:type==='free'?mode??'talk':type==='manuscript'?'talk':'lecture',
      outputFormat:orientation??'wide',
      deckWork:type==='presentation'?{mode:mode??(orientation==='portrait'?'vertical':'slides')}:null});
  }else if(orientation&&!input.target)target=orientation==='landscape'?'native':orientation;
  if(input.target){
    const explicit=normalizeAnchorFraming({target:input.target}).target;
    requireInput(ctx,(!target||explicit===target||input.target===frameAspect(target))&&
      (type||!orientation||frameAspect(explicit)===frameAspect(orientation==='landscape'?'native':orientation)),
      '镜位与制作类型或比例不匹配。','Camera, project and format disagree.');
    target??=explicit;
  }
  return target??'lecture';
}
export async function portraitDraft(ctx,input){
  requireInput(ctx,input.consent===true&&input.photo,
    '请提供有权使用的原照并确认素材授权。','Supply an authorized photo and confirm consent.');
  const stage=portraitStage(input,ctx.lang),{backdropId}=input;
  const still=path=>typeof path==='string'&&/\.(png|jpe?g|webp)$/iu.test(path);
  requireInput(ctx,still(input.photo)&&(!input.background||still(input.background)),
    '原照和背景须为 PNG、JPEG 或 WebP 静态图片。','Use PNG, JPEG or WebP stills for the photo and background.');
  if(backdropId)requireInput(ctx,ctx.backdrops?.()===1,
    '当前服务不支持内置背景。请在空闲时重启工作室，尚未上传素材。',
    'This Studio server does not support built-in backgrounds. Restart Studio when idle. No media uploaded.');
  // The same IDs existed before desk props and portrait framing were revised.
  if(backdropById(backdropId)?.framing)requireInput(ctx,ctx.deskRig?.()===1,
    '当前服务不支持新版桌前机位。请在空闲时重启工作室，尚未上传素材。',
    'This Studio server lacks the new desk layouts. Restart Studio when idle. No media uploaded.');
  const finalFrame=ctx.portraitFraming?.()===1;
  requireInput(ctx,finalFrame||input.shot!=='half'&&input.zoom===undefined&&input.target===undefined&&input.wideCropTop===undefined,
    '请在空闲时重启工作室以使用成片取景。尚未上传原照。','Restart Studio when idle to enable final framing. No photo uploaded.');
  const native=ctx.nativePortrait?.()===1&&input.wideCropTop===undefined;
  if(input.type||input.orientation||input.mode)requireInput(ctx,native,
    '请先更新并重启工作室，或移除旧版裁切设置。','Update and restart Studio or remove the legacy crop setting.');
  const target=finalFrame?intendedPortrait(ctx,input):input.target;
  const anchorFraming=normalizeAnchorFraming({position:input.position,shot:input.shot??(finalFrame?'half':undefined),
    target,...(native?{aspect:frameAspect(target)}:{}),zoom:input.zoom,wideCropTop:input.wideCropTop});
  const title=bounded(ctx,input.title,60)||(ctx.lang==='en'?'Portrait draft':'定妆草稿');
  // Resolve the bundled scene before reading the portrait. Never put a library
  // asset in the custom-upload slot or silently render against a plain wall.
  let libraryAsset;
  if(backdropId){
    libraryAsset=(await ctx.api('backdrops',{id:backdropId}))?.asset;
    requireInput(ctx,typeof libraryAsset==='string'&&/^a-[0-9a-f]{16}\.webp$/u.test(libraryAsset),
      '内置背景不可用，请检查安装文件。尚未上传原照。',
      'Built-in background unavailable. Check installation files. No photo uploaded.');
  }
  const photo=await ctx.asset(input.photo),backgroundUpload=input.background?await ctx.asset(input.background):'';
  requireInput(ctx,[photo,backgroundUpload].filter(Boolean).every(f=>/\.(png|jpg|webp)$/u.test(f)),
    '原照和背景须为静态图片。','Photo and background must be still images.');
  const draft={profile:PROFILE.id,title,mode:'talk',stage,draftStage:stage,photo,anchorFraming,anchorTab:'make',anchorMethod:'cutout',
    ...(native&&input.type?{portraitIntent:{type:input.type,mode:input.mode,orientation:input.orientation}}:{}),
    ...(ctx.portraitDraft?.()===1?{agentPortraitDraft:true}:{}),
    ...(backdropId?{backgroundMode:'library',backdropId}:{backgroundMode:backgroundUpload?'upload':'preset'}),
    backgroundUpload,consent:true,anchorApproved:false,
    voiceApproved:false,tailAnchor:true,captions:true,aiLabel:true,
    scenes:[{text:'',language:ctx.lang==='en'?'en':'zh',motion:'steady',layout:'host'}]};
  return {draft,background:libraryAsset||backgroundUpload||undefined};
}
