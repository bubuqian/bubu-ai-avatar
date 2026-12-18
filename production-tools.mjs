import {join} from 'node:path';
import {stat,statfs,readFile} from 'node:fs/promises';
import {anchorAspect,nativeVideoSize} from './dist/output-options.js';
import {PROFILE,ANCHOR_RULES,PRODUCTION_REVIEW as RULE,normalizePlan,framePlan,withTailAnchor,tailAnchorFor} from './profile.mjs';
import {hasApprovedAudio} from './dist/audio-review.js';
import {graphNeeds,workBudget} from './dist/work-check.js';
import {verticalAnchorIssue} from './dist/presentation-options.js';
import {overlayWindow,htmlSourceEnd} from './animation-clip.mjs';
import {validateStudioEvidence} from './presentation-plan.mjs';
import {hasGraphicRuntime,inspectHtml} from './animation-html.mjs';
import {videoCosts,videoTiming} from './task-progress.mjs';
import {sizeFor} from './render.mjs';
export {analyzeSeams} from './seam-tools.mjs';
export {createPresenterShelf} from './presenter-shelf.mjs';

const median=values=>{
  const list=values.filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b);
  return list.length?(list[Math.floor(list.length/2)]+list[Math.floor((list.length-1)/2)])/2:null;
};
export function estimateWork(recent,rows,size){
  const completed=recent.map(videoTiming).filter(Boolean).reverse();
  const cost=videoCosts(completed,{},size),known=rows.every(r=>r.seconds>0);
  const total=known?rows.reduce((n,r)=>n+r.seconds,0):null;
  const joinRate=median(completed.map(t=>t.join/t.seconds).slice(-6))||0;
  function estimate(postOnly){
    if(!known)return null;
    let seconds=joinRate*total;
    for(const row of rows){
      const fresh=!postOnly&&row.mode==='new',animation=row.animation;
      const render=cost.render({fresh,animation,reuse:!fresh&&row.mode!=='board'});
      if(!render||fresh&&!cost.model||animation&&!cost.animation)return null;
      seconds+=row.seconds*(render+(fresh?cost.model:0)+(animation?cost.animation:0));
    }
    return Math.ceil(seconds);
  }
  return {total,modelSamples:cost.modelSamples,postSamples:cost.postSamples,
    estimate:estimate(false),postEstimate:estimate(true),
    reserveMiB:known?Math.ceil(total*RULE.storageMiBPerSecond):null};
}
const video=/\.(mp4|webm|mov)$/u;
export async function productionReport({plan,owner,root,probe,decks,requireAsset,recent}){
  if(!Array.isArray(plan?.scenes)||!plan.scenes.length||plan.scenes.length>30)throw Error('Invalid scene count');
  const problems=[],rows=[];
  if(!plan.consent)problems.push('consent');
  if(owner.archivedAt||owner.trashedAt)problems.push('archived');
  let deck;
  if(owner.type==='presentation'){
    try{deck=await decks.read(plan.presentation.deckId,owner.id);}catch{problems.push('deck');}
  }
  const infos=new Map();
  let graphicsReady;
  async function info(name,pattern){
    const file=await requireAsset(name,pattern,'media');
    if(!infos.has(file))infos.set(file,await probe(root,file));
    return infos.get(file);
  }
  for(const [index,scene] of plan.scenes.entries()){
    const errors=[];
    let normalized;
    try{normalized=normalizePlan({...plan,scenes:[scene]}).scenes[0];}catch{errors.push('recipe');}
    const mode=plan.mode==='lecture'&&scene.layout==='board'?'board':scene.videoSource==='reuse'||(!scene.videoSource&&scene.avatar)?'reuse':'new';
    const row={index,errors,mode,animation:Boolean(normalized?.animation||scene.animation||scene.animationHtml),
      audioState:hasApprovedAudio(scene)?'approved':scene.audio?'review':'missing'};
    rows.push(row);
    if(!scene.text?.trim())errors.push('text');
    if(!hasApprovedAudio(scene))errors.push('approve');
    if(scene.audio){
      try{
        const meta=await info(scene.audio,/\.(mp3|wav|m4a)$/u),a=meta.streams.find(v=>v.codec_type==='audio');
        const seconds=Number(a.duration)||Number(meta.format?.duration);
        try{
          const t=withTailAnchor(framePlan(Math.round(seconds*PROFILE.sampleRate)),normalized&&tailAnchorFor({...plan,tailAnchor:plan.tailAnchor!==false},normalized));
          row.seconds=t.seconds;row.fallback=t.tail?.applied===false;
          if(normalized?.captionTrack?.durationMs>Math.round(t.seconds*1000))errors.push('recipe');
        }catch{errors.push('duration');}
      }catch{errors.push('audio');}
    }
    if(mode==='reuse'){
      try{
        const v=(await info(scene.avatar,video)).streams.find(x=>x.codec_type==='video');
        const raster=nativeVideoSize(plan.nativeAspect);
        if(v.width!==raster.width||v.height!==raster.height||v.avg_frame_rate!=='24/1'||
          (Number.isFinite(Number(v.nb_frames))?Number(v.nb_frames)/24<row.seconds:!(Number(v.duration)+.042>=row.seconds)))errors.push('source');
      }catch{errors.push('source');}
    }
    if(deck&&(!Array.isArray(scene.pages)||!scene.pages.length||scene.pages.some(n=>!deck.pages.find(p=>p.n===n))||
      !scene.graphic&&deck.pages.find(p=>p.n===scene.pages[0])?.asset!==scene.broll))errors.push('slide');
    else if(deck&&(scene.animationHtml||scene.graphic?.chartVersion===1)&&plan.presentation?.mode==='studio'){
      const work=owner.draft?.deckWork;
      try{validateStudioEvidence(scene,deck,work?.deckId===deck.id?work?.pageNotes:null);}
      catch{errors.push('slide');}
    }
    if(normalized?.graphic?.chartVersion===1&&!scene.animationHtml&&!scene.broll){
      graphicsReady??=await hasGraphicRuntime();
      if(!graphicsReady)errors.push('graphicRuntime');
    }
    try{
      if(normalized?.animation&&row.seconds)overlayWindow(normalized.animation,row.seconds);
      if(scene.broll)await requireAsset(scene.broll,/\.(mp4|webm|mov|png|jpg|webp)$/u,'visual');
      if(scene.animationHtml&&(!/^h-[0-9a-f]{16}\.html$/u.test(scene.animationHtml)||
        !(await stat(join(root,'animations',scene.animationHtml))).isFile()))errors.push('visual');
      if(normalized?.animation&&row.seconds&&!errors.includes('visual')){
        if(scene.animationHtml){
          const meta=inspectHtml(await readFile(join(root,'animations',scene.animationHtml),'utf8'));
          htmlSourceEnd(normalized.animation,meta.duration,row.seconds);
        }else if(scene.broll){
          const meta=await info(scene.broll,video);
          const v=meta.streams.find(s=>s.codec_type==='video');
          const duration=Number(v?.duration)||Number(meta.format?.duration);
          const {start,end}=normalized.animation;
          const stop=end??duration;
          if(!v||!Number.isFinite(duration)||stop>duration+.00001||stop-start<1/24-.00001||stop-start>row.seconds+.00001)
            errors.push('visual');
        }
      }
    }catch(error){errors.push('visual');if(error.uiId)row.visualIssue=error.uiId;}
  }
  if(rows.some(r=>r.mode==='new')){
    try{
      const v=(await info(plan.anchor,/\.(png|jpg|webp)$/u)).streams.find(x=>x.codec_type==='video');
      if(!plan.anchorApproved||Math.min(v.width,v.height)<ANCHOR_RULES.approvedMin||anchorAspect(v.width,v.height)!==(plan.nativeAspect??'4:3'))problems.push('anchor');
    }catch{problems.push('anchor');}
    if(plan.presentation?.mode==='vertical'&&verticalAnchorIssue(plan))problems.push('center');
    if(plan.motionRef)try{await requireAsset(plan.motionRef,video,'motion');}catch{problems.push('motion');}
  }
  const estimate=estimateWork(recent,rows,sizeFor(plan.mode,plan.outputFormat).join('x'));
  const freeMiB=await statfs(root).then(s=>Math.floor(s.bavail*s.bsize/1048576),()=>null);
  if(freeMiB!==null&&freeMiB<estimate.reserveMiB)problems.push('space');
  return {...estimate,rows,freeMiB,problems,budget:workBudget(rows),requiredWorkflows:graphNeeds(plan,rows)};
}
