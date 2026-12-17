import {hasApprovedAudio,voiceContext} from './audio-review.js';
import {uiLanguage} from './ui-language.js';
import {usesNativeGraphics} from './presentation-options.js';
export const estimateFor=s=>{
  if(Number.isFinite(s.estimateSeconds??s.estimate))return s.estimateSeconds??s.estimate;
  const line=voiceContext(s).text;if(!line)return null;
  const han=(line.match(/\p{Script=Han}/gu)||[]).length,words=(line.match(/[\p{Script=Latin}\p{N}]+/gu)||[]).length;
  return Math.max(1,han/4+words/2.7+(line.match(/[，。！？,.!?]/gu)||[]).length*.17);
};

// Preserve v1.0 job hashes exactly, including the order of optional fields.
// These only drive UX. The server separately checks the approved production recipe.
export const pictureChoice=s=>s.videoSource==='reuse'||(s.videoSource!=='new'&&s.avatar)?'reuse':'new';
export const directionMode=s=>['manual','ai'].includes(s.directionMode)?s.directionMode:
  (s.actionPlan||s.actionDraft?.length||(s.motion&&s.motion!=='steady')?'manual':'ai');
const fingerprint=values=>{
  const serialized=JSON.stringify(values);
  let h=2166136261;for(let i=0;i<serialized.length;i++)h=Math.imul(h^serialized.charCodeAt(i),16777619);
  return (h>>>0).toString(16);
};
export const presenterFingerprint=(data,s)=>fingerprint([data.mode,data.stage,data.anchor,data.motionRef,data.tailAnchor,s.layout==='board',s.audio,s.avatar,
  pictureChoice(s),s.text,s.language,s.motion,directionMode(s),s.actionPlan,s.performancePlan]);
export const takeFingerprint=(data,s)=>fingerprint([data.mode,data.presentation||null,data.explainer||null,data.stage,data.anchor,data.motionRef,data.tailAnchor,
    data.captions,data.aiLabel,data.outputFormat,data.portraitAlign,data.portraitFraming,s.text,s.language,s.motion,s.layout,
    s.avatar,pictureChoice(s),s.audio,s.broll,s.animation,s.animationHtml,s.visual,s.pages,s.graphic,s.corner,directionMode(s),s.actionPlan,s.performancePlan,
    ...(s.captionTrack?[s.captionTrack]:[]),...(usesNativeGraphics(data.graphicStyle)?[data.graphicStyle]:[]),
    ...(data.themeScope==='show'&&usesNativeGraphics(data.graphicStyle)?['bubu-theme@1']:[])]);

export function changeImpact(data,s,state){
  const {job,row,old}=state||{},take=s.timelineTake;
  const chosen=row?.attempts?.find(a=>a.n===row.selected);
  if(job?.status==='running')return old?'runningOld':'running';
  if(!s.text?.trim())return 'script';
  if(!hasApprovedAudio(s))return 'audio';
  if(data.mode==='lecture'&&s.layout==='board')return 'board';
  if(pictureChoice(s)==='reuse')return s.avatar?'reuse':'missingClip';
  if(!data.anchorApproved||!data.anchor)return 'anchor';
  if(!chosen||!take||!['done','review'].includes(job?.status))return 'new';
  if(!old)return row.rerunnable?'variation':'done';
  return take.picture===presenterFingerprint(data,s)?'post':'perform';
}

// Coalesce keystrokes only for the same focused field. Bound the undo stack by size
// as well as count. Job receipt changes never become redoable submissions.
export function editHistory({now=Date.now,limit=35,budget=5_000_000}={}){
  const past=[],future=[];
  let last=null,lastField,lastAt=0;
  function trim(list){
    let bytes=0;
    for(let i=list.length-1;i>=0;i--){
      bytes+=list[i].json.length;
      if(bytes>budget||list.length-i>limit){list.splice(0,i+1);break;}
    }
  }
  const snap=(draft,index)=>({json:JSON.stringify(draft),index});
  const stamp=d=>JSON.stringify([d.voiceBatch?.id,d.stillTasks,d.presentation?.deckId,d.explainer?.version,d.deckWork?.deckId,
    d.scenes.map(s=>[s.timelineTake?.id,s.voicePending?.id,s.voiceLast?.id]).filter(v=>v.some(Boolean)).sort()]);
  function reset(draft,index){past.length=future.length=0;last=snap(draft,index);lastField=null;}
  function record(draft,index,field,backup){
    const current=snap(draft,index),at=now();
    if(!last){reset(draft,index);return;}
    if(last.json===current.json){last.index=index;return;}
    const before=backup||JSON.parse(last.json);
    // The first accepted presentation permanently locks its mode on disk.
    // Its planning backup is exportable, but is not a valid undo target.
    const locksMode=!before.presentation?.mode&&draft.presentation?.mode;
    if(locksMode||(!backup&&stamp(before)!==stamp(draft))){reset(draft,index);return;}
    if(backup||!field||lastField!==field||at-lastAt>700){
      past.push(backup?snap(backup,last.index):last);trim(past);
    }
    last=current;lastField=field;lastAt=at;future.length=0;
  }
  function move(redo){
    const from=redo?future:past,to=redo?past:future;
    if(!from.length)return;
    to.push(last);trim(to);last=from.pop();lastField=null;
    return {draft:JSON.parse(last.json),index:last.index};
  }
  return {record,reset,move,select(index){if(last)last.index=index;lastField=null;},
    get canUndo(){return Boolean(past.length);},get canRedo(){return Boolean(future.length);}};
}

// Only a project title belongs in a download name. Do not derive names from
// transcripts, prompts, revision briefs, paths or arbitrary metadata.
function exportTitle(raw){
  if(typeof raw!=='string'||raw.length>512)return '';
  const title=raw.normalize('NFKC').trim();
  const pathLike=/\\|\/\/|(?:^|\s)(?:[a-z]:|\.{0,2})\/\S/iu;
  const privateText=/[\w.+-]+@[\w.-]+\.\w+|\b(?:api[_ -]?key|token|password|secret)\s*[:=]|\bbearer\s+|\bsk-[\w-]{12,}/iu;
  if(pathLike.test(title)||privateText.test(title))return '';
  const clean=title.replace(/[^\p{L}\p{M}\p{N}\p{So}\u200d ._·-]+/gu,' ')
    .replace(/\.{2,}/gu,' ').replace(/ +/gu,' ').replace(/^[ ._-]+|[ ._-]+$/gu,'');
  if(/^(?:con(?:in|out)?|prn|aux|nul|com\d|lpt\d)(?:$|[ .])/iu.test(clean))return '';
  // Leave room for version, timestamp and extension on UTF-16 and UTF-8
  // filesystems. Do not split a combined character or joined emoji.
  let safe='';
  for(const {segment} of new Intl.Segmenter('en',{granularity:'grapheme'}).segment(clean)){
    if(safe.length+segment.length>56)break;
    safe+=segment;
  }
  return /[\p{L}\p{N}\p{So}]/u.test(safe)?safe.replace(/[ ._-]+$/gu,''):'';
}

function exportStamp(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/u.test(value))return '';
  const created=new Date(value);
  if(!Number.isFinite(created.getTime()))return '';
  return created.toISOString().slice(0,19).replace('T','_').replaceAll(':','-')+'Z';
}

function exportStem(job,fallback){
  const en=uiLanguage()==='en';
  const title=exportTitle(job?.title)||exportTitle(fallback)||(en?'Untitled':'未命名视频');
  const label=job?.partial===true?(en?'Selected segments':'选段合辑'):
    job?.kind==='test'?(en?'Segment':'片段'):(en?'Full video':'全片');
  const created=exportStamp(job?.created)||(en?'Undated':'日期未知');
  const id=typeof job?.id==='string'&&/^j-[a-f0-9]{16}$/u.test(job.id)?job.id:'';
  const output=job?.studioAdopted||job?.output;
  // The original can be pinned to an earlier cut. Follow the actual selected
  // download, not quality.revisions.length or the most recent attempt.
  let version='';
  if(id&&typeof output==='string'){
    const studio=/^\/studio-media\/p-[a-f0-9]{24}\/(j-[a-f0-9]{16})\/v-([a-f0-9]{16})\/(?:final|take-\d\d)\.mp4$/u.exec(output);
    const normal=/^\/media\/(j-[a-f0-9]{16})\/final(?:-r(\d{2,3}))?\.mp4$/u.exec(output);
    if(studio?.[1]===id)version='v-'+studio[2].slice(-8);
    else if(normal?.[1]===id)version='r'+(normal[2]||'01');
  }
  return [title,label,created,id.slice(-8),version].filter(Boolean).join('_');
}
export const videoFilename=(job,titleFallback)=>exportStem(job,titleFallback)+'.mp4';
export const srtFilename=(job,titleFallback)=>exportStem(job,titleFallback)+'.srt';
