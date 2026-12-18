import {createHash} from 'node:crypto';
import {ACTIONS,actionInstruction,normalizeActionPlan} from './actions.mjs';
import {normalizePerformancePlan,performanceInstructions} from './performance.mjs';
import {chinesePromptExplanation,editablePromptActions,PRESENTER_BLINK,PRESENTER_GESTURES} from './prompt-language.mjs';
import {VOICE_OPTIONS,VOICE_DELIVERY_VERSION} from './dist/voice-options.js';
import {ANCHOR_FRAMING,ANCHOR_STYLES,anchorFramingPrompt,normalizeAnchorStyle} from './dist/anchor-options.js';
import {PRESENTATION_VERSION,PRESENTATION_COMPOSITION,PRESENTATION_MODES,PRESENTATION_LAYOUTS,GRAPHICS,CORNERS,HORIZONTAL_SPLIT_MODE,presenterSideFor,usesNativeGraphics} from './dist/presentation-options.js';
import {studioDesign} from './dist/studio-design.js';
import {MOBILE_OUTPUT,NATIVE_AVATAR,WIDE_OUTPUT,validWideTop,portraitAlignFor,portraitFramingFor,frameAspect,projectFrameTarget,NATIVE_FRAMING_VERSION} from './dist/output-options.js';
import {EXPLAINER_LAYOUTS,EXPLAINER_VERSION} from './dist/explainer-options.js';
import {normalizeGraphic} from './dist/graphic-options.js';
import {parseAnimationClip} from './animation-clip.mjs';

import {AUTO_CAPTION_VERSION,normalizeCaptions} from './caption-tools.mjs';
export const PROFILE = Object.freeze({id:'avatar-production@1.0.0', fps:24, sampleRate:48000, ...NATIVE_AVATAR,
  lectureWidth:1280, lectureHeight:720, videoSeed:2211266204, voiceSeed:VOICE_OPTIONS.defaults.seed, voiceOptions:VOICE_OPTIONS, imageSeed:2211264192,
  voiceDeliveryVersion:VOICE_DELIVERY_VERSION, anchorCompositeSeed:1608517464,
  videoSteps:8, imageSteps:6, minSeconds:2, maxSeconds:14.8, recommendedMin:10, recommendedMax:14,
  checkpoint:'fasth3_omniref_8step_pruned_int8_convrot.safetensors', videoEncoder:'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors',
  videoVae:'minimax_h3_video_vae_fp16.safetensors', audioVae:'minimax_h3_audio_vae_fp32.safetensors',
  imageModel:'minimax_h3_image_pruned_bf16.safetensors', imageEncoder:'qwen3vl_32b_minimax_h3_int8_convrot.safetensors',
  imageVae:'minimax_h3_image_vae_fp16.safetensors', voiceModel:'VoxCPM2 / 2.0.3', computeBackend:'comfy kitchen attention'});
export const MOTION = Object.freeze({steady:'Keep the shoulders relaxed while speaking.',
  emphasis:'One small open-hand emphasis below chest level, then lower the hand naturally.',
  question:'A slight questioning brow lift and a brief conversational head tilt, returning to the camera.',
  count:'One compact counting gesture below chest level, without obscuring the lower face.'});
export const STAGE = Object.freeze({studio:'a realistic neutral-daylight recording room, restrained decor and clear separation from the subject',
  green:'an evenly illuminated, uniform matte chroma-green backdrop, no texture, shadows, props or spill on the subject',
  plain:'a simple neutral matte background with gentle depth and no distractions'});
export const LAYOUTS = Object.freeze(['host','split','pip','key','board','stack','layered']);
export const clean = (s,max=300) => String(s??'').trim().replace(/[\u0000-\u001f\u007f]+/gu,' ').replace(/\s+/gu,' ').slice(0,max);
export const sha = s => createHash('sha256').update(s).digest('hex');
export const framePlan = samples => {
  if(!Number.isSafeInteger(samples)||samples<=0) throw Error('音轨采样计数无效');
  const frames=Math.ceil(samples/2000), generated=5+17*Math.max(0,Math.ceil((frames-5)/17));
  if(frames/24<PROFILE.minSeconds || generated>362 || samples/48000>PROFILE.maxSeconds) throw Error('单段音轨须为 2–14.8 秒；请按语义拆段，不自动加速或截断句尾');
  return {samples,frames,generated,seconds:frames/24};
};
export const MOTION_REFERENCE_PROFILE='avatar-motion-reference@1.0.0';
export const LEGACY_VIDEO_PROMPT='avatar-video-prompt@1.0.0';
export const BLINK_VIDEO_PROMPT='avatar-video-prompt@1.1.0';
export const VIDEO_PROMPT='avatar-video-prompt@1.2.0';
export const videoPromptVersionFor=plan=>plan.videoPromptVersion??LEGACY_VIDEO_PROMPT;
export const ANCHOR_SCENE_PROFILE='avatar-anchor-scene@1.6.0';
export const BACKGROUND_SCENE_PROFILE='avatar-background-scene@1.3.0';
export const ANCHOR_RULES=Object.freeze({width:1536,height:1152,sourceMin:600,approvedMin:768,aspectTolerance:0.025,backgroundMin:600,briefMax:400,framing:ANCHOR_FRAMING,styles:ANCHOR_STYLES});
export const ANCHOR_COMPOSITE_PROFILE='avatar-anchor-composite@1.1.0';
// Versioned framing for the three seated plates only. Values are fractions
// of the 4:3 output; zoom is relative to the approved medium camera.
export const DESK_COMPOSITE_PROFILE='avatar-desk-composite@2.1.0';
// Ratios refer to the unmodified 4:3 H3 plate. Frame for the delivery crop;
// reserve several extra rows of background above the head in wide lectures.
export const FINAL_FRAMING=Object.freeze({
  id:'avatar-final-framing@1.0.0',nativeHeadWidth:{'16:9':.145,'9:16':.38},headWidth:{lecture:.162,wide:.181,native:.181,portrait:.153,stack:.177,split:.185,pip:.211},
  headroom:.082,lectureRoom:.225,maxHeadroom:.174,maxLectureRoom:.277,
  maxHeadFraction:.425,scaleTolerance:1.055
});
const seated=(headWidth,headroom,edge=null)=>Object.freeze({
  headWidth,headroom,edge,zoom:{wide:.83,medium:1,close:1.12},
  minHeadroom:.043,maxHeadroom:.18,micGap:.53,micDrop:.36,
});
export const DESK_RIG=Object.freeze({
  desk:seated(.222,.078,.948),reading:seated(.202,.081,.897),creator:seated(.241,.062),
});
export const MANUSCRIPT_PROFILE=Object.freeze({id:'avatar-manuscript@1.0.0',maxChars:3600,maxScenes:30,
  targetSeconds:11,estimatedMaxSeconds:13.5,maxSceneChars:240});
// Editing targets for AI proposals only. Never change approved audio, hand-authored
// storyboards or the H3 performance profile to meet these estimates.
export const DIRECTOR_PROFILE=Object.freeze({id:'avatar-director@1.1.0',
  durationTolerance:.10,minSlack:2,preferredPresenter:.55,boardRunSeconds:24,
  rhythmMinSeconds:35,reviewOnlyMinRatio:.68,reviewOnlyMaxRatio:1.38});
export const PRODUCTION_REVIEW=Object.freeze({seamLuma:0.095,backdropLuma:0.075,gainStep:11,speechFloor:-36,quietGap:.65,storageMiBPerSecond:6});
export const VIDEO_QC=Object.freeze({id:'avatar-shot-qc@1.0.0',sampleAt:[.03,.12,.28,.5,.75,.91],
  minFaceSamples:4,minFailedSamples:2,minScale:.72,maxScale:1.32,maxX:.085,maxY:.105,autoRetries:1,maxAttempts:20});
export const LEGACY_VIDEO_TAIL=Object.freeze({id:'avatar-same-anchor-tail@1.0.0',maxPaddingFrames:12});
export const VIDEO_TAIL=Object.freeze({id:'avatar-same-anchor-tail@1.1.0',maxPaddingFrames:16});
export const tailAnchorFor=(plan,scene)=>plan.tailAnchor===true&&!plan.motionRef&&scene.layout!=='board'&&!scene.avatar;
export function withTailAnchor(timing,enabled,profile=VIDEO_TAIL){
  if(!enabled)return timing;
  const add=timing.generated-timing.frames;
  const overLimit=add>0&&timing.generated/PROFILE.fps>PROFILE.maxSeconds;
  if(add>profile.maxPaddingFrames||overLimit){
    return {...timing,tail:{profile:profile.id,applied:false,requiredFrames:add,
      reason:overLimit?'duration-limit':'pause-limit'}};
  }
  return {...timing,frames:timing.generated,seconds:timing.generated/PROFILE.fps,
    tail:{profile:profile.id,applied:true,paddingFrames:add,frameIndex:timing.generated-1}};
}
const handCueKinds=new Set(['palm','compare','count','indicate','wave','custom']);
function buildVideoPrompt(scene,{motionReference=false,version=VIDEO_PROMPT}={}) {
  if(![LEGACY_VIDEO_PROMPT,BLINK_VIDEO_PROMPT,VIDEO_PROMPT].includes(version))throw Error('未知的口播提示词版本');
  const line=clean(scene.text,240);
  if(!line||/[<>]/u.test(line)) throw Error('台词不能为空或带模型控制标签');
  if(!Object.hasOwn(MOTION,scene.motion)) throw Error('动作不在白名单里');
  const reference=motionReference?' Use <Video 1> only as a loose example of natural head and upper-body movement, not for identity, clothing, background, framing or mouth timing. Keep the picture and audio as the main references.':'';
  const plan=normalizePerformancePlan(scene.performancePlan,{text:line,language:scene.language,hasVideo:motionReference});
  const manual=plan?undefined:normalizeActionPlan(scene.actionPlan,line);
  const movement=plan?(performanceInstructions(plan).map(c=>`${c.prefix} ${JSON.stringify(c.anchor)}: ${c.direction}`).join(' ')||MOTION.steady):actionInstruction(manual,line)||MOTION[scene.motion];
  // Custom directions can contain hand choreography even if their label is not a hand cue.
  const hasHandDirection=plan?plan.beats.some(b=>b.hand!=='none'):manual?
    manual.cues.some(c=>handCueKinds.has(c.kind)||c.direction!==ACTIONS[c.kind].direction):['emphasis','count'].includes(scene.motion);
  const defaultGestures=version===VIDEO_PROMPT&&!motionReference&&!hasHandDirection;
  const natural=version===LEGACY_VIDEO_PROMPT?'natural breathing, occasional blinks and subtle nods.':`natural breathing and subtle nods. ${PRESENTER_BLINK.en}`;
  const prompt=`subject_definitions:\n<Subject 1> is the presenter in <Picture 1>. Preserve the same face, natural skin texture, hairstyle and clothing.\nsummary:\n[reference generation] One conversational direct-to-camera presenter take.\nretention_analysis:\nAfter the first frame, keep the exact camera position, medium framing, head scale, body proportions, lighting and background from <Picture 1>. Keep the full crown and shoulders visible. No camera move, zoom, crop-in, reframing or angle change. <Audio 1>: fully_copy. Use its rhythm and pauses.${reference}\ndetailed_description:\n[Shot 1] Mouth, cheeks and jaw articulate with the supplied speech throughout the take. Keep the face front-facing and mouth unobstructed, with ${natural} ${movement}${defaultGestures?' '+PRESENTER_GESTURES.en:''} Clean video with no onscreen text, captions or graphics.\noverall_soundscape:\nUse only <Audio 1>: <d>[${scene.language==='en'?'English':'Chinese'}] ${line}</d> No music or other voices.\nnon_diegetic_music:\nN/A`;
  return {prompt,defaultGestures};
}
export function videoPrompt(scene,options) {
  return buildVideoPrompt(scene,options).prompt;
}
// The caller must opt in for this submission. Neither a saved project preference
// nor the absence of a full torso implies permission to reconstruct a person.
export function bodyExtensionRequested(body,draft,generatedPortraits){
  const {kind,anchorMethod,extendBody,framing,photo,plan,background}=body;
  if(extendBody===undefined||extendBody===false)return false;
  if(extendBody!==true||kind!=='anchor'||anchorMethod!=='h3'||framing?.shot!=='half')
    throw Error('补全上身只能明确选择 H3 半身定妆 / Body extension requires an explicit H3 waist-up portrait request.');
  const portraits=[plan?.anchor,plan?.anchorCandidate,draft?.anchor,draft?.anchorCandidate];
  const fromPortrait=id=>portraits.includes(id)||generatedPortraits?.has(id);
  if(!photo||background===photo||fromPortrait(photo)||(background&&fromPortrait(background))||
     (draft?.photo&&draft.photo!==photo)||(plan?.photo&&plan.photo!==photo))
    throw Error('补全上身请直接使用人物原照，不要沿用定妆照 / Extend directly from the original photo, not a portrait draft.');
  return true;
}

export function imagePrompt(stage,{background=false,backgroundDetails='',framing,photoStyle,extendBody=false}={}){
  if(!Object.hasOwn(STAGE,stage)) throw Error('未知定妆场景');
  if(background&&stage!=='studio')throw Error('自定义背景与绿幕、浅色底预设不能同时使用');
  if(typeof extendBody!=='boolean'||(extendBody&&framing?.shot!=='half'))
    throw Error('补全上身仅可使用半身景别 / Body extension requires waist-up framing.');
  const composition=anchorFramingPrompt(framing);
  const lighting=ANCHOR_STYLES[normalizeAnchorStyle(photoStyle)].portrait;
  if(extendBody){
    const room=background?
      'Use <Picture 2> for the environment only. Do not copy people, faces, clothing or body shapes from it.':
      `Background: ${STAGE[stage]}.`;
    const details=background?clean(backgroundDetails,ANCHOR_RULES.briefMax):'';
    const notes=details?` Background-only notes, secondary to the portrait: ${details.replace(/[。.!?！？]+$/u,'')}.`:'';
    return `Use the original <Picture 1> as the only identity and clothing reference. Create one realistic eye-level photograph of this person facing the camera. Extend the composition downward to the waist in a single pass. Preserve the visible face, facial geometry, apparent age, skin texture, hair and all visible clothing. Continue the existing garment naturally in the same fabric and color. Complete only the missing shoulders, torso and arms in natural proportions. Keep arms relaxed, elbows in frame and space for gestures. ${room}${notes} ${composition} ${lighting} No additional people, text, logo or watermark.`;
  }
  if(background){
    const details=clean(backgroundDetails,ANCHOR_RULES.briefMax);
    const notes=details?` Background-only notes, secondary to the portrait: ${details.replace(/[。.!?！？]+$/u,'')}.`:'';
    return `Edit <Picture 1>. Keep the person in the foreground with their face, hairstyle, clothing and natural body proportions unchanged. Replace only the background behind this person with the environment from <Picture 2>. ${composition} ${lighting}${notes}`;
  }
  const green=stage==='green'?' Keep the green screen uniformly exposed and avoid green clothing, green accessories and green spill onto the person.':'';
  return `Use <Picture 1> as the only identity reference. A realistic eye-level photograph of the same person, front-facing and looking at the camera. Preserve facial geometry, apparent age, hair, complexion, clothing and natural proportions. Relaxed mouth, unobstructed face, sharp eyes and natural skin texture. Background: ${STAGE[stage]}.${green} ${composition} ${lighting} No text, logo or watermark.`;
}
export function backgroundPrompt(brief,photoStyle,aspect='4:3'){
  if(!['16:9','9:16','4:3'].includes(aspect))throw Error('背景比例无效 / Invalid background aspect');
  if(typeof brief!=='string'||brief.trim().length>ANCHOR_RULES.briefMax||!brief.trim())throw Error(`请填写背景描述（1–${ANCHOR_RULES.briefMax} 字）`);
  const scene=clean(brief,ANCHOR_RULES.briefMax).replace(/[。.!?！？]+$/u,'');
  const lighting=ANCHOR_STYLES[normalizeAnchorStyle(photoStyle)];
  return /\p{Script=Han}/u.test(scene)?
    `${scene}。${lighting.roomZh}写实空间摄影，${aspect==='9:16'?'竖向':'横向'} ${aspect}，平视环境广角，中央留有开阔空间。空场景，场内无人，无人物倒影、文字、标志或水印。`:
    `${scene}. ${lighting.roomEn} Photorealistic location photography, eye-level wide environmental view, ${aspect==='9:16'?'portrait':'landscape'} ${aspect}, with open space in the center. Empty location only, no people, human reflections, text, logos or watermarks.`;
}
export const pictureSourceOf=s=>s.videoSource==='reuse'||(s.videoSource!=='new'&&s.avatar)?'reuse':'new';
function spokenScene(s,newTake,i=0,hasVideo=false){
  if(String(s.text||'').trim().length>240)throw Error(`片段 ${i+1} 台词超过 240 字；请拆成自然段`);
  const ai=s.directionMode==='ai'||(!s.directionMode&&Boolean(s.performancePlan)&&!s.actionPlan);
  const scene={motion:ai?'steady':s.motion||'steady',language:s.language==='en'?'en':'zh',text:clean(s.text,240)};
  if(s.directionMode==='manual'||ai)scene.directionMode=ai?'ai':'manual';
  if(newTake&&ai){const plan=normalizePerformancePlan(s.performancePlan,{...scene,hasVideo});if(plan)scene.performancePlan=plan;}
  const actionPlan=newTake&&!ai?normalizeActionPlan(s.actionPlan,scene.text):undefined;
  if(actionPlan)scene.actionPlan=actionPlan;
  return scene;
}
// Use the same dialogue normalization and prompt builder as the submitted graph,
// without requiring an audio file, portrait, or completed lecture layout.
export function previewVideoPrompt(raw){
  const s=raw?.scene||{};
  if(raw?.mode==='lecture'&&s.layout==='board')return {prompt:null,reason:'纯图解 / B-roll 不调用视频模型。'};
  if(pictureSourceOf(s)==='reuse')return {prompt:null,reason:s.avatar?'本段复用已验收口播，不调用视频模型。':'请先选择要复用的口播画面。'};
  const hasVideo=raw?.hasMotionReference===true, scene=spokenScene(s,true,0,hasVideo);
  const {prompt,defaultGestures}=buildVideoPrompt(scene,{motionReference:hasVideo});
  const editRows=editablePromptActions(scene,MOTION[scene.motion]);
  return {prompt,promptZh:chinesePromptExplanation(scene,hasVideo,editRows,{defaultGestures}),editRows,performance:performanceInstructions(scene.performancePlan)};
}
export function normalizePlan(raw){
  if(!raw||raw.profile!==PROFILE.id) throw Error('工作流版本不匹配；请显式迁移后再生成');
  if(!['talk','lecture'].includes(raw.mode)||!Object.hasOwn(STAGE,raw.stage)) throw Error('选择口播或讲解和一种定妆场景');
  if(!Array.isArray(raw.scenes)||!raw.scenes.length||raw.scenes.length>30) throw Error('需要 1–30 个片段');
  const source=raw.mode==='lecture'&&raw.presentation?.version===PRESENTATION_VERSION?raw.presentation:null;
  const explainer=raw.mode==='lecture'&&raw.explainer;
  if(explainer&&(source||explainer.version!==EXPLAINER_VERSION))throw Error('知识讲解分镜版本无效');
  if(source&&(!Object.hasOwn(PRESENTATION_MODES,source.mode)||!/^deck-[a-f0-9]{20}$/u.test(source.deckId)))throw Error('演示配方或课件编号无效');
  const portrait=raw.mode==='talk'?raw.outputFormat==='portrait':source&&PRESENTATION_MODES[source.mode].outputFormat==='portrait';
  const asset = v => { if(v&&!/^a-[a-f0-9]{16}\.(png|jpg|webp|wav|mp3|m4a|mp4|webm|mov)$/u.test(v)) throw Error('素材 ID 无效');return v||'';};
  const scenes=raw.scenes.map((s,i)=>{
    const layout=raw.mode==='talk'?'host':s.layout;
    const role=explainer?s.explainerKind:null;
    if(!LAYOUTS.includes(layout))throw Error(`片段 ${i+1} 版式不支持`);
    if(explainer&&(!Object.hasOwn(EXPLAINER_LAYOUTS,role)||EXPLAINER_LAYOUTS[role]!==layout))throw Error(`片段 ${i+1} 的知识讲解版式无效`);
    if(layout==='stack'&&!portrait)throw Error('上下分屏仅适用于竖屏演示讲解');
    if(layout==='layered'&&!explainer&&(source?.mode!=='studio'||!s.graphic))throw Error('动态叠层需要智能自由编排及有效图解素材');
    if(layout==='key'&&raw.stage!=='green')throw Error(`片段 ${i+1}：背景融合需要已验收的绿幕定妆照`);
    const visual=s.visual||{};
    const v={kind:['card','metric','compare','steps'].includes(visual.kind)?visual.kind:'card',title:clean(visual.title,48),body:clean(visual.body,130),value:clean(visual.value,24)};
    const broll=asset(s.broll);
    const animationHtml=raw.mode==='lecture'?s.animationHtml||'':'',animation=raw.mode==='lecture'?parseAnimationClip(s.animation):null;
    if(animationHtml&&(typeof animationHtml!=='string'||!/^h-[a-f0-9]{16}\.html$/u.test(animationHtml)))throw Object.assign(Error('HTML 动画素材编号无效'),{uiId:'animation.sourceMissing'});
    // Studio HTML is an alternative visualization of a sourced graphic. Keep
    // that graphic and its page references intact; never replace a raw slide.
    if(source&&(animationHtml||animation)){
      if(source.mode!=='studio'||!animationHtml||broll||!['board','layered'].includes(layout)||
          !Object.hasOwn(GRAPHICS,s.graphic?.kind)||s.graphic.kind==='original')
        throw Object.assign(Error('演示动画仅支持智能自由编排的自制图解或人物叠层。'),{uiId:'animation.studioSource'});
      if(layout==='layered'&&animation?.layer!=='transparent')
        throw Object.assign(Error('智能自由编排的人物叠层必须使用透明 HTML 动画。'),{uiId:'animation.studioLayerRequired'});
    }else if(animationHtml||animation){
      const allowed=!explainer||role==='board'||role==='overlay';
      if(!allowed||animationHtml&&broll||!animationHtml&&!/\.(mp4|webm|mov)$/u.test(broll))throw Error('当前片段不支持这个动画来源');
    }
    const overlay=role==='overlay'||source?.mode==='studio'&&layout==='layered';
    if(animation?.layer&&(!animationHtml||!overlay))throw Object.assign(Error('透明 HTML 需要知识讲解或智能自由编排的人物叠层。'),{uiId:'animation.layerInvalid'});
    if(!overlay&&(animation?.at||animation?.until!=null))throw Object.assign(Error('显示区间仅支持人物叠层'),{uiId:'animation.windowInvalid'});
    if(explainer){
      if(role!=='host'&&!v.title&&s.graphic?.title)v.title=clean(s.graphic.title,48);
      if(role!=='host'&&!v.title)throw Error(`知识讲解片段 ${i+1} 需要图解标题`);
      if(role==='host'&&s.graphic)throw Error('图解请用叠层或全屏图解。 / Choose overlay or board for graphics.');
      if(broll&&role!=='board'&&!(role==='overlay'&&animation))throw Error(`知识讲解片段 ${i+1}：叠层视频需要先设置取用区间`);
    }else if(source){
      const fixed=PRESENTATION_MODES[source.mode].layout;
      if(!Object.hasOwn(PRESENTATION_LAYOUTS,layout)||fixed&&fixed!==layout||Boolean(broll)===Boolean(s.graphic))throw Error(`演示片段 ${i+1} 需要一个有效版式和一份视觉素材`);
      if(source.mode!=='studio'&&s.graphic)throw Error('原页模式不能改绘课件');
    }else{
      if(raw.mode==='lecture'&&!v.title&&!broll&&!animationHtml)throw Error(`讲解片段 ${i+1} 必须有相关图解标题或 B-roll`);
      if(raw.mode==='lecture'&&layout==='host'&&!v.title)throw Error(`讲解片段 ${i+1} 全景口播必须有同期信息卡`);
    }
    const videoSource=explainer&&role==='board'?'new':pictureSourceOf(s),avatar=videoSource==='reuse'?asset(s.avatar):'';
    if(layout!=='board'&&videoSource==='reuse'&&!avatar)throw Error(`片段 ${i+1} 选择了复用口播，请上传口播视频或切回新生成`);
    const newTake=layout!=='board'&&!avatar, hasVideo=newTake&&Boolean(raw.motionRef);
    const scene={id:String(i+1).padStart(2,'0'),layout,...spokenScene(s,newTake,i,hasVideo),audio:asset(s.audio),avatar,broll,visual:v};
    const autoStyle=raw.showDefaults?.caption??s.autoCaptionStyle;
    if(['warm','contrast'].includes(autoStyle))scene.autoCaptionStyle=autoStyle;
    if(!raw.videoPromptVersion||!s.id||s.autoCaptionVersion===AUTO_CAPTION_VERSION)scene.autoCaptionVersion=AUTO_CAPTION_VERSION;
    if(s.captionTrack){
      const track=normalizeCaptions(s.captionTrack,scene,portrait,{optional:raw.captions===false});
      if(track)scene.captionTrack=track;
    }
    if(animationHtml)scene.animationHtml=animationHtml;
    if(animationHtml||animation)scene.animation=animation||{start:0,end:null,fit:'hold'};
    if(source){scene.pages=Array.isArray(s.pages)?s.pages.filter(Number.isInteger).slice(0,4):[];scene.graphic=s.graphic||null;
      if(raw.themeScope==='show'&&layout==='split'&&s.pageHeading)scene.pageHeading=clean(s.pageHeading,72);
      if((animationHtml||s.graphic?.chartVersion===1)&&Array.isArray(s.evidence))
        scene.evidence=s.evidence.slice(0,8).map(e=>({page:e?.page,quote:e?.quote}));
      scene.corner=Object.hasOwn(CORNERS,s.corner)?s.corner:'auto';}
    if(explainer){
      scene.explainerKind=role;scene.explainerSource=clean(s.explainerSource,240);
      // The draft keeps the structured fallback under custom media. Only the
      // selected visual enters the render recipe; old implicit cards replay as-is.
      if(s.graphic&&!broll&&!animationHtml&&(!s.id||s.graphic.kind!=='card'||s.graphic.explicit)){
        scene.graphic=normalizeGraphic({...s.graphic,title:v.title},s.language);
        if(scene.graphic.kind==='card')scene.graphic.explicit=true;
      }else if(role!=='host'&&!broll&&!animationHtml){
        const split=v.body.split(/[|｜]/u).map(p=>clean(p,34)).filter(Boolean).slice(0,3);
        scene.graphic={kind:'card',title:v.title,summary:role==='board'&&split.length<2?v.body:'',unit:'',
          items:(role==='overlay'?[v.title,...split.slice(0,2)]:split.length>1?split:[]).map(label=>({label,value:''})),animation:'reveal'};
      }
    }
    if(s.videoSource)scene.videoSource=videoSource;
    videoPrompt(scene,{motionReference:hasVideo});
    return scene;
  });
  const project={profile:PROFILE.id,title:clean(raw.title,60)||'未命名视频',mode:raw.mode,stage:raw.stage,
    anchor:asset(raw.anchor),voiceRef:asset(raw.voiceRef),motionRef:asset(raw.motionRef),consent:raw.consent===true,anchorApproved:raw.anchorApproved===true,
    voiceApproved:raw.voiceApproved===true,captions:raw.captions!==false,aiLabel:raw.aiLabel!==false,scenes};
  if((source||explainer)&&usesNativeGraphics(raw.graphicStyle))project.graphicStyle=raw.graphicStyle;
  if(project.graphicStyle&&raw.themeScope==='show'){
    project.themeScope='show';
    project.themeVersion='bubu-theme@1';
  }
  if(source){
    project.presentation={version:PRESENTATION_VERSION,deckId:source.deckId,mode:source.mode};
    if(source.mode===HORIZONTAL_SPLIT_MODE)project.presentation.presenterSide=presenterSideFor(source);
    if(source.mode==='studio'&&source.design)project.presentation.design=studioDesign(source.design);
    project.presentationComposition=PRESENTATION_COMPOSITION;
  }
  if(explainer)project.explainer={version:EXPLAINER_VERSION};
  if(raw.mode==='talk'&&raw.outputFormat==='wide'){
    project.outputFormat='wide';project.outputProfile=WIDE_OUTPUT.id;
    if(raw.wideCropTop!==undefined){
      if(!validWideTop(raw.wideCropTop))throw Error('宽屏裁切位置无效 / Invalid widescreen crop offset');
      project.wideCropTop=raw.wideCropTop;
    }
  }
  if(portrait){
    project.outputFormat='portrait';project.outputProfile=MOBILE_OUTPUT.id;
    if(raw.mode==='talk'){project.portraitAlign=portraitAlignFor(raw);project.portraitFraming=portraitFramingFor(raw);}
  }
  if(raw.nativeAspect!==undefined){
    if(raw.nativeAspect!==frameAspect(projectFrameTarget(project))||raw.wideCropTop!==undefined)
      throw Error('当前画幅与定妆照不匹配，请按新画幅重新定妆。 / Reframe the portrait for this output format.');
    project.nativeAspect=raw.nativeAspect;
    project.nativeProfile=NATIVE_FRAMING_VERSION;
  }
  project.videoPromptVersion=VIDEO_PROMPT;
  if(raw.tailAnchor!==false&&!project.motionRef){
    project.tailAnchor=true;project.tailAnchorProfile=VIDEO_TAIL.id;
  }
  if(['cutout','h3','import'].includes(raw.anchorApprovedMethod))project.anchorApprovedMethod=raw.anchorApprovedMethod;
  return project;
}

export const motionReferenceFor=(plan,scene)=>Boolean(plan.motionRef&&scene.layout!=='board'&&!scene.avatar);
