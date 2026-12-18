import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {exec,ff,probe} from './render.mjs';
import {MOBILE_OUTPUT,STACK_V2_CAPTION_HEIGHT} from './dist/output-options.js';
import {pythonFor} from './runtime-paths.mjs';
import {nativeVideoSize,nativeWindow} from './dist/output-options.js';

const round2=x=>2*Math.round(x/2), limit=(x,a,b)=>Math.min(b,Math.max(a,x));
const median=values=>values.toSorted((a,b)=>a-b)[Math.floor(values.length/2)];
const valid=f=>Array.isArray(f)&&f.length===3&&f.every(v=>Number.isFinite(v)&&v>0&&v<1);
const defaultFace=[.21,.50,.38];
export function cameraWindow(face,nativeAspect){
  // A native wide shot has already been framed and accepted. Never run
  // the historical 4:3 -> 16:9 face-tracking crop on it a second time.
  if(nativeAspect==='16:9')return nativeWindow(nativeAspect);
  const f=valid(face)?face:defaultFace;
  return {width:1024,height:576,x:0,y:round2(limit(f[2]*768-f[0]*512-105,0,192))};
}
export function roundPortrait(faces,diameter,nativeAspect){
  const {width,height}=nativeVideoSize(nativeAspect);
  const usable=faces.filter(valid),f=usable.length?[0,1,2].map(i=>median(usable.map(v=>v[i]))):defaultFace;
  const span=round2(limit(f[0]*width*1.96,260,Math.min(662,width,height)));
  return {span,x:round2(limit(f[1]*width-span/2,0,width-span)),y:round2(limit(f[2]*height-span*.55,0,height-span)),diameter};
}
export function verticalSlots(w,h){
  const width=MOBILE_OUTPUT.width,out=MOBILE_OUTPUT.height;
  const page=round2(limit(width*h/w,290,590)),captionTop=out-STACK_V2_CAPTION_HEIGHT,person=captionTop-page;
  const native={width:1024,height:768};
  const cw=Math.min(native.width,round2(native.height*width/person));
  const ch=Math.min(native.height,round2(native.width*person/width));
  return {width,page,person,captionTop,out,crop:{width:cw,height:ch,x:round2((native.width-cw)/2),y:round2((native.height-ch)/2)}};
}

async function presenterFaces(dir,video,anchor,frames){
  const script=fileURLToPath(new URL('./shot-qc.py',import.meta.url));
  const resolved=[script,anchor?resolve(dir,anchor):'-',resolve(dir,video)];
  try{
    const bin=pythonFor('qc');
    const input=[...resolved,String(frames),JSON.stringify([.02,.21,.45,.70,.90,.98])];
    const result=JSON.parse((await exec(bin,input,{windowsHide:true,timeout:16000,maxBuffer:18000})).stdout.trim().split(/\r?\n/u).at(-1));
    const seen=result.samples.map(v=>v.face).filter(valid);
    return {anchorDetected:valid(result.anchor),face:valid(result.anchor)?result.anchor:seen.length?[0,1,2].map(i=>median(seen.map(f=>f[i]))):defaultFace,
      samples:seen,confidence:seen.length>=3?'sampled':'fallback'};
  }catch{return {face:defaultFace,samples:[],confidence:'fallback'};}
}

// Use the production anchor detector for a still without a video.
export function previewFace(dir,anchor){return presenterFaces(dir,anchor,anchor,1);}

const QW=320,QH=180;
export function paperRegions(rgb){
  const pixels=new Uint8Array(QW*QH),tone=new Float32Array(pixels.length);
  for(let p=0;p<pixels.length;p++)tone[p]=.2126*rgb[3*p]+.7152*rgb[3*p+1]+.0722*rgb[3*p+2];
  for(let y=1;y<QH-1;y++)for(let x=1;x<QW-1;x++){
    const p=y*QW+x;
    const edge=Math.max(Math.abs(tone[p]-tone[p-1]),Math.abs(tone[p]-tone[p+1]),Math.abs(tone[p]-tone[p-QW]),Math.abs(tone[p]-tone[p+QW]));
    if(edge>13)pixels[p]=1;
  }
  const color='0x'+[rgb[0],rgb[1],rgb[2]].map(x=>x.toString(16).padStart(2,'0')).join('');
  const score=(x,y,d)=>{
    let count=0,val=0;const cx=(x+d/2)/4,cy=(y+d/2)/4,r=(d+10)/8;
    for(let v=Math.max(1,Math.floor(cy-r));v<Math.min(QH-1,Math.ceil(cy+r));v++)for(let u=Math.max(1,Math.floor(cx-r));u<Math.min(QW-1,Math.ceil(cx+r));u++){
      if((u-cx)**2+(v-cy)**2>r*r)continue;
      count++;val+=pixels[v*QW+u];
    }
    return val/Math.max(1,count);
  };
  return {score,color};
}
export function pipPlacementV2(paper,corner='auto',captions=true){
  const pref=(x,y)=>({left:x<640,top:y<360});
  const pad=20,yMax=captions?615:690;
  for(const d of [154,136,116]){
    const spots=[];
    for(let y=pad;y<=yMax-d;y+=16)for(let x=pad;x<=1260-d;x+=16){
      // Use perimeter space; do not cover a headline in the visual center or the upper-right AI label.
      if(x>210&&x<1050-d&&y>76&&y<yMax-d-40)continue;
      if(x+d>1100&&y<46)continue;
      const coords=pref(x+d/2,y+d/2),side=corner.endsWith(coords.left?'left':'right')&&corner.startsWith(coords.top?'top':'bottom');
      const overlap=paper.score(x,y,d);
      const clearance=Math.min(x,y,1280-x-d,yMax-y-d);
      spots.push({x,y,d,overlap,rank:overlap+(corner!=='auto'&&!side ? .018 : 0)+clearance*.00012});
    }
    spots.sort((a,b)=>a.rank-b.rank);
    if(spots[0]&&spots[0].overlap<.016)return {...spots[0],paper:paper.color,policy:'blank-circle'};
  }
  // A dense slide retains all its content, with a narrow margin only when there is no safe patch.
  return {x:1130,y:captions?474:538,d:124,paper:paper.color,policy:'reserved-margin',deckWidth:1118};
}
const cornerOrder=['bottom-right','bottom-left','top-right','top-left'];
export function pipPlacement(paper,preferred='auto',captions=true){
  const margin=22,top=48,bottom=captions?616:696;
  const choose=d=>cornerOrder.map((corner,i)=>{
    const x=corner.endsWith('left')?margin:1280-margin-d;
    const y=corner.startsWith('top')?top:bottom-d;
    return {x,y,d,corner,overlap:paper.score(x,y,d),tie:corner===preferred?-1:i};
  }).sort((a,b)=>a.overlap-b.overlap||a.tie-b.tie)[0];
  // Keep a consistent size whenever the four corners allow it. A dense page stays
  // full screen; a smaller badge in its least obstructed corner is the only fallback.
  for(const d of [154,136,116]){
    const best=choose(d);
    if(best.overlap<.016)return {...best,paper:paper.color,policy:'corner-clear'};
  }
  return {...choose(116),paper:paper.color,policy:'corner-least-cover'};
}
function bounds(face,cam,source){
  const scale=1280/cam.width;
  const x=(face[1]*source.width-cam.x)*scale,y=(face[2]*source.height-cam.y)*scale,s=face[0]*source.width*scale;
  return [{x:x-s*.68,y:y-s*.74,w:s*1.36,h:s*1.40},
    {x:x-s*1.19,y:y+s*.48,w:s*2.38,h:Math.max(0,725-y-s*.48)}];
}
const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
export function hostSlot(detection,cam,ratio=16/9,side='auto',kind='slide',nativeAspect){
  const source=nativeVideoSize(nativeAspect);
  const obstacle=[detection.face,...detection.samples].flatMap(f=>bounds(f,cam,source));
  const sides=side==='auto'?(detection.face[1]>.5?['left','right']:['right','left']):[side];
  const widths=kind==='slide'?[440,404,372,340,304,270,236,200,168,136]:[322,298,276,252,226,202,176,146];
  for(const width of widths){
    const h=round2(kind==='slide'?Math.min(width/ratio,350):Math.min(215,width*.62));
    for(const edge of sides)for(const y of [62,100,146,198]){
      const x=edge==='left'?30:1250-width,spot={x,y,w:width,h,side:edge};
      if(!obstacle.some(b=>overlaps(spot,b)))return {...spot,safe:true};
    }
  }
  // Do not put graphics on the speaker if even a compact overlay will not fit.
  return null;
}
// Keep the complete frame. A tall inset needs no side mattes inside a landscape safe zone.
export function fitInsideSlot(slot,ratio){
  if(!slot||!(ratio>0)||!Number.isFinite(ratio))return slot;
  const w=Math.max(2,Math.min(slot.w,round2(slot.h*ratio)));
  const h=Math.max(2,Math.min(slot.h,round2(slot.w/ratio)));
  return {...slot,x:slot.x+round2((slot.w-w)/2),y:slot.y+round2((slot.h-h)/2),w,h};
}
export async function layoutFor(dir,{visual,avatar,anchor,layout,frames,captions,corner,layered,cornerOnly,tightInset=false,nativeAspect}){
  if(layout==='stack'){
    const src=(await probe(dir,visual)).streams.find(s=>s.codec_type==='video');
    return verticalSlots(src.width,src.height);
  }
  if(layout==='board'||(!layered&&layout==='split'))return {};
  const detection=await presenterFaces(dir,avatar,anchor,frames);
  if(layout==='pip'){
    const out=await ff(dir,['-i',visual,'-vf',`scale=${QW}:${QH}:force_original_aspect_ratio=decrease,pad=${QW}:${QH}:(ow-iw)/2:(oh-ih)/2:color=white,format=rgb24`,
      '-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    const place=(cornerOnly?pipPlacement:pipPlacementV2)(paperRegions(out.stdout),corner,captions);
    return {...place,crop:roundPortrait(detection.samples.length?detection.samples:[detection.face],place.d,nativeAspect),confidence:detection.confidence};
  }
  const cam=cameraWindow(detection.face,nativeAspect);
  if(layered)return {cam,left:hostSlot(detection,cam,1,'left','layer',nativeAspect),right:hostSlot(detection,cam,1,'right','layer',nativeAspect),confidence:detection.confidence};
  const src=(await probe(dir,visual)).streams.find(s=>s.codec_type==='video');
  const ratio=src.width/src.height,slot=hostSlot(detection,cam,ratio,'auto','slide',nativeAspect);
  return {cam,slot:tightInset?fitInsideSlot(slot,ratio):slot,confidence:detection.confidence};
}
