// Client-side adapters for the editor's existing media and caption APIs. Never
// send a local source path to the server or accept a caller-supplied asset ID.
import {basename} from 'node:path';
import {parseAnimationClip,overlayWindow,ANIMATION_FPS,ANIMATION_INTERVAL_LIMIT} from './animation-clip.mjs';
import {normalizeCaptions} from './caption-tools.mjs';
import {captureContext,matchingTrack,captionIssue} from './dist/caption-tools.js';
import {hasApprovedAudio,keepVoiceCandidate,voiceContext} from './dist/audio-review.js';

const htmlId=/^h-[a-f0-9]{16}\.html$/u;
const video=/\.(mp4|mov|webm)$/iu;
const EPS=1e-5,frame=1/ANIMATION_FPS;
const portrait=d=>d.mode==='talk'?d.outputFormat==='portrait':d.presentation?.mode==='vertical';

export function requireInput(ctx,ok,zh,en){
  if(!ok)throw new Error(ctx.lang==='en'?en:zh);
}

function clearVisual(scene,keepSlide){
  if(!keepSlide)scene.broll='';
  delete scene.animationHtml;
  delete scene.animation;
  delete scene.animationMeta;
}

function range(ctx,draft,scene,input){
  const html=Boolean(scene.animationHtml);
  requireInput(ctx,html||video.test(scene.broll),'动画区间需要视频或 HTML 动画。','Trimming requires a video or HTML animation.');
  const clip=parseAnimationClip(input);
  const {start,end}=clip,duration=scene.animationMeta?.duration,stop=end??duration;
  requireInput(ctx,(!html||start<=300&&(stop==null||stop<=300))&&
    (stop==null||stop<=ANIMATION_INTERVAL_LIMIT&&stop-start+EPS>=(html ? .25 : frame)&&(!duration||stop<=duration+EPS)),
    '动画取用区间不在有效时长内或太短。','The selected animation range is outside the source or too short.');
  const {at,until,layer}=clip;
  const overlay=draft.explainer&&scene.explainerKind==='overlay'||
    draft.presentation?.mode==='studio'&&scene.layout==='layered';
  requireInput(ctx,!layer||html&&overlay,
    '仅知识讲解或智能自由编排的 HTML 叠层支持透明模式。','Transparency requires a studio or explainer HTML overlay.');
  requireInput(ctx,!at&&until==null||overlay,
    '入场和消失时间仅用于人物叠层，至少相隔一帧。','Show/hide times require a presenter overlay and at least one frame.');
  return clip;
}

export function checkPlacement(ctx,scene,seconds){
  if(!scene.animation||!Number.isFinite(seconds))return;
  overlayWindow(scene.animation,seconds);
}

async function visuals(ctx,draft,scene,input){
  const replace=input.broll!==undefined||input.animationHtml!==undefined;
  if(!replace&&!input.clearVisual&&!input.animation)return;
  requireInput(ctx,!(input.broll!==undefined&&input.animationHtml!==undefined)&&!(input.clearVisual&&(replace||input.animation)),
    '请选择一份画面素材，或单独清除。','Choose one visual source or clear it separately.');
  if(draft.presentation){
    // A studio attachment is an optional layer over a sourced fallback. Never
    // replace or remove an original slide, including on a simultaneous layout edit.
    requireInput(ctx,draft.mode==='lecture'&&draft.presentation.mode==='studio'&&input.broll===undefined&&
      (input.clearVisual?scene.animationHtml:scene.graphic&&!scene.broll&&['layered','board'].includes(scene.layout)),
      '仅智能自由编排的重绘图解可附加 HTML 动画；原始页面不能被替换或删除。',
      'Only a sourced, redrawn studio graphic supports HTML animation. Do not replace or clear original slides.');
    if(!input.clearVisual){
      const transparent=input.animation?.layer==='transparent';
      requireInput(ctx,transparent===(scene.layout==='layered'),
        '人物叠层须指定 animation.layer 为 transparent，全屏图解请省略该字段。',
        'For a presenter overlay, set animation.layer to transparent. For a full-screen board, omit it.');
    }
  }else requireInput(ctx,draft.mode==='lecture'&&(!draft.explainer||scene.explainerKind!=='host'||input.clearVisual),
    '仅知识讲解图解、叠层及自由讲解片段可用外部画面。','External visuals require an explainer board, overlay or free lecture scene.');
  if(replace||input.clearVisual)clearVisual(scene,draft.presentation);
  if(input.clearVisual)return;
  if(input.animationHtml!==undefined){
    const {asset,meta}=await ctx.html(input.animationHtml);
    requireInput(ctx,htmlId.test(asset),'未收到有效的 HTML 素材编号。','Missing HTML animation receipt.');
    scene.animationHtml=asset;
    scene.animationMeta={asset,name:basename(input.animationHtml),duration:meta.duration,windows:meta.windows};
  }else if(input.broll!==undefined){
    requireInput(ctx,/\.(jpe?g|png|webp|mov|mp4|webm)$/iu.test(input.broll),'请选择图片或视频。','Use an image or video.');
    const asset=await ctx.asset(input.broll);
    scene.broll=asset;
    if(video.test(asset)){
      const {duration}=await ctx.api('animations/video-info',{asset});
      scene.animationMeta={asset,name:basename(input.broll),duration,windows:[]};
    }
  }
  if(input.animation||scene.animationHtml||video.test(scene.broll))scene.animation=range(ctx,draft,scene,input.animation??{});
}

async function captions(ctx,draft,scene,change,uploaded){
  if(change.reset){
    requireInput(ctx,Object.keys(change).length===1,'重置字幕时请勿同时传其他设置。','Send reset alone.');
    delete scene.captionTrack;return;
  }
  const approved=hasApprovedAudio(scene);
  requireInput(ctx,draft.captions!==false&&(approved||uploaded),
    '请开启字幕并先验收音轨，或同时上传本段录音。','Enable captions and approve audio first or supply a narration file with the scene.');
  const context=captureContext({...scene,audio:uploaded?.asset??scene.audio},portrait(draft));
  const prior=matchingTrack(scene.captionTrack,context)?scene.captionTrack:null;
  requireInput(ctx,!(change.align&&change.cues)&&(change.align||change.cues||change.style&&prior),
    '请选择自动对齐或提交完整的毫秒字幕列表。','Choose automatic alignment or provide a full cue list in milliseconds.');
  let track;
  if(change.align)track=(await ctx.api('captions/align',{...context,reviewed:prior??undefined})).track;
  else if(change.cues){
    const timing=uploaded??await ctx.api('audio/info',{asset:context.audio});
    track={v:1,...context,durationMs:Math.round(timing.seconds*1000),cues:change.cues};
  }else track=prior;
  requireInput(ctx,change.durationMs===undefined||change.durationMs===track?.durationMs,
    '字幕时长不匹配当前音轨，请刷新后再试。','Caption duration does not match the current audio. Inspect the scene again.');
  const autoStyle=draft.showDefaults?.caption;
  const candidate={...track,style:change.style??prior?.style??(['warm','contrast'].includes(autoStyle)?autoStyle:'classic')};
  requireInput(ctx,captionIssue(candidate)!=='translationLong',
    '译文仅限一行，横屏最多 64 个半角字符，竖屏最多 44 个，一个汉字占两个。',
    'Keep each translation on one line. Limit: 64 Latin or 32 CJK characters (44 or 22 in portrait).');
  const verified=normalizeCaptions(candidate,context,context.portrait);
  requireInput(ctx,verified,'字幕未匹配片段或音轨。','Caption context does not match this scene.');
  scene.captionTrack=verified;
}

export async function applyMedia(ctx,draft,scene,input){
  await visuals(ctx,draft,scene,input);
  let uploaded;
  if(input.audio!==undefined){
    requireInput(ctx,/\.(wav|mp3|m4a)$/iu.test(input.audio),'请提供本段独立录音。','Use a standalone narration audio file.');
    const asset=await ctx.asset(input.audio);
    const {seconds,alignedSeconds}=await ctx.api('audio/info',{asset});
    uploaded={asset,...voiceContext(scene),source:'upload',seconds,alignedSeconds,created:new Date().toISOString()};
    keepVoiceCandidate(scene,uploaded);
    scene.voiceSelected=asset;
  }
  if(input.captionTrack)await captions(ctx,draft,scene,input.captionTrack,uploaded);
  checkPlacement(ctx,scene,uploaded?.seconds??(hasApprovedAudio(scene)?scene.audioApproval.seconds:undefined));
}

// This previews source time, not project time. No H3, TTS, draft save or
// arbitrary server-side location. The source lives in the HTML-only store.
export async function previewAnimation(ctx,input,scene){
  const uploaded=scene?null:await ctx.html(input.animationHtml);
  const asset=uploaded?.asset??scene?.animationHtml;
  requireInput(ctx,htmlId.test(asset),'请选择 HTML 动画片段。','Select a scene with an HTML animation.');
  const meta=uploaded?.meta??scene?.animationMeta,clip=scene?.animation;
  const start=input.start??clip?.start??0,layer=input.layer??clip?.layer??'auto';
  const seconds=input.seconds??Math.min(5,(clip?.end??meta?.duration??300)-start);
  requireInput(ctx,Number.isFinite(start)&&start>=0&&start<=300&&Number.isFinite(seconds)&&seconds>=.25&&seconds<=15,
    '预览时长须在 0.25–15 秒之间。','Preview duration must be 0.25–15 seconds.');
  const result=await ctx.api('animations/preview',{asset,start,seconds,layer});
  requireInput(ctx,/^\/animation-preview\/preview-[0-9a-f]{24}\.mp4$/u.test(result.url),
    '未收到有效预览。','Invalid preview receipt.');
  return {output:result.url,layer,start:result.start,duration:result.duration,frames:result.frames,fps:result.fps,
    animationMeta:{duration:meta?.duration,windows:meta?.windows}};
}
