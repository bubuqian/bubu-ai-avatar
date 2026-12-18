import {PROFILE,VIDEO_QC} from './profile.mjs';
import {nativeVideoSize} from './dist/output-options.js';

export const shotTag=(id,n)=>`scene-${id}${n===1?'':`-a${String(n).padStart(2,'0')}`}`;
export const shotTake=(id,n)=>`take-${id}${n===1?'':`-a${String(n).padStart(2,'0')}`}.mp4`;
export const shotSeed=n=>(PROFILE.videoSeed+n-1)>>>0;
const finiteFace=a=>Array.isArray(a)&&a.length===3&&a.every(x=>Number.isFinite(x)&&x>0&&x<1);
const median=xs=>{const s=[...xs].sort((a,b)=>a-b),i=s.length>>1;return (s.length%2?s[i]:(s[i-1]+s[i])/2);};
const pct=x=>Math.round(x*1000)/10;

export function technicalQC(metadata,timing,nativeAspect){
  const expected=nativeVideoSize(nativeAspect);
  const v=metadata?.streams?.find(s=>s.codec_type==='video'),frames=Number(v?.nb_frames),duration=Number(v?.duration);
  if(!v||v.width!==expected.width||v.height!==expected.height||v.avg_frame_rate!=='24/1'||
    (Number.isFinite(frames)?frames<timing.frames:!Number.isFinite(duration)||duration+1/24<timing.seconds)){
    return {status:'fail',usable:false,retry:true,reasons:['片段尺寸、帧率或可用帧数不符合锁定音轨。']};
  }
  if(timing.tail?.applied&&(Number.isFinite(frames)?frames!==timing.frames:Math.abs(duration-timing.seconds)>=0.5/24)){
    return {status:'fail',usable:false,retry:true,reasons:['首尾帧片段的实际帧数未对齐锁定尾帧，不能剪掉多出的结尾后采用。']};
  }
  return null;
}
export function geometryQC(observation){
  const anchor=observation?.anchor;
  const samples=Array.isArray(observation?.samples)?observation.samples.filter(s=>finiteFace(s?.face)):[];
  if(!finiteFace(anchor)||samples.length<VIDEO_QC.minFaceSamples){
    return {status:'review',usable:true,retry:false,reasons:[!finiteFace(anchor)?'定妆照未找到唯一明确正脸，无法自动对照构图。':'人脸有效抽样不足，请人工核对。'],samples:samples.length};
  }
  const [width,x,y]=anchor, tracks=samples.map(s=>[s.face[0]/width,s.face[1]-x,s.face[2]-y]);
  const summary=[0,1,2].map(i=>median(tracks.map(a=>a[i])));
  const reasons=[];
  const repeated=check=>tracks.filter(check).length>=VIDEO_QC.minFailedSamples;
  if(repeated(t=>t[0]>VIDEO_QC.maxScale)||repeated(t=>t[0]<VIDEO_QC.minScale)){
    reasons.push(`脸部大小明显偏离定妆照（中位约为参考的 ${pct(summary[0])}%）。`);
  }
  if(repeated(t=>Math.abs(t[1])>VIDEO_QC.maxX)||repeated(t=>Math.abs(t[2])>VIDEO_QC.maxY)){
    reasons.push(`人物位置明显漂移（中位横向 ${pct(summary[1])}%、纵向 ${pct(summary[2])}% 画幅）。`);
  }
  return {status:reasons.length?'fail':'pass',usable:true,retry:reasons.length>0,reasons,
    samples:samples.length,metrics:{scale:pct(summary[0]),x:pct(summary[1]),y:pct(summary[2])}};
}
export function autoRetry(review,attempt){
  return review?.retry===true&&attempt<=VIDEO_QC.autoRetries;
}
export function canAdopt(review,confirmed=false){
  return review?.usable===true&&(review.status==='pass'||confirmed===true&&['review','fail'].includes(review.status));
}
export const qualityCounts=q=>Object.values(q?.rows||{}).reduce((acc,row)=>{
  if(row.selected)acc.selected++;else acc.pending++;
  acc.retries+=row.attempts.filter(t=>t.auto).length;
  return acc;
},{selected:0,pending:0,retries:0});
