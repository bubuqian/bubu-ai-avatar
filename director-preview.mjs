import {constants} from 'node:fs';
import {copyFile,mkdtemp} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {renderHtmlAnimation} from './animation-html.mjs';
import {EXPLAINER_VERSION,EXPLAINER_LAYOUTS} from './dist/explainer-options.js';
import {PROFILE,withTailAnchor,normalizePlan} from './profile.mjs';
import {ff,probe,normalizeAudio,renderScene,finish} from './render.mjs';
import {layoutFor} from './presentation-layout.mjs';
import {nativeVideoSize,nativeWindow} from './dist/output-options.js';

// Callers resolve approved media and create a private per-request folder. No prompt,
// browser code, or scene field may select a file on this machine.
const {fps,lectureWidth,lectureHeight}=PROFILE;
const invalid=()=>Error('预演画面或时长配置无效。 / Invalid preview source or timing.');
const absolute=file=>typeof file==='string'&&isAbsolute(file);
function frameCount(seconds){
  const frames=Math.round(seconds*fps);
  if(!Number.isFinite(seconds)||frames<fps*PROFILE.minSeconds||frames>Math.ceil(PROFILE.maxSeconds*fps)||
    Math.abs(frames/fps-seconds)>.0005)throw invalid();
  return frames;
}

const rate=4,cols=96,rows=54,pixels=cols*rows,stride=pixels*4;

// Circle detection and the visible camera both use the inference raster.
// Convert its centre to the 16:9 composite, excluding the surrounding shoulders.
// Only area fractions leave the renderer; never emit face coordinates.
async function presenterZone(dir,avatar,anchor,layout,frames,nativeAspect){
  if(layout.confidence==='sampled'){
    const {crop,confidence}=await layoutFor(dir,{avatar,anchor,frames,visual:avatar,layout:'pip',nativeAspect});
    if(confidence==='sampled'){
      const unit=cols/layout.cam.width,cx=(crop.x+crop.span/2-layout.cam.x)*unit,cy=(crop.y+crop.span*.55-layout.cam.y)*unit;
      const half=crop.span*unit*.245;
      return {cx,cy,half,measured:true};
    }
  }
  const left=layout.left?layout.left.x+layout.left.w:0,right=layout.right?.x??lectureWidth;
  return {cx:(left+right)*cols/(2*lectureWidth),cy:18,half:10,measured:false};
}

// Sample the animation by itself so the portrait and subtitles cannot hide
// a blank layer or mimic motion. A still illustration remains visible.
export function measureDirectorLayer(rgba,zone=null){
  const alpha=!!zone;
  const sampled=rgba.length/stride;
  if(!sampled||!Number.isInteger(sampled))throw invalid();
  let coverage=0,motion=0,opaque=false,centerCoverage=0,captionCoverage=0;
  let empty=0,gap=0,longestGap=0,obstruction=0,longestObstruction=0,moving=0,subjectCoverage=0;
  const subject=new Uint8Array(pixels);
  let count=0;
  if(zone)for(let p=0;p<pixels;p++){
    const dx=(p%cols+.5-zone.cx)/zone.half,dy=(Math.floor(p/cols)+.5-zone.cy)/(zone.half*1.18);
    if(dx*dx+dy*dy<=1){subject[p]=1;count++;}
  }
  for(let offset=0;offset<rgba.length;offset+=stride){
    let changed=0,ink=0,solid=0,center=0,caption=0,covered=0;
    for(let i=offset;i<offset+stride;i+=4){
      const a=rgba[i+3];
      // On a board, a flat background alone is not content, regardless of color.
      if(alpha?a>20:Math.max(Math.abs(rgba[i]-rgba[offset]),
        Math.abs(rgba[i+1]-rgba[offset+1]),Math.abs(rgba[i+2]-rgba[offset+2]))>20)ink++;
      if(a>235)solid++;
      // Rough safe-zone hints only; a real presenter can be off-center.
      if(alpha&&a>128){
        const pixel=(i-offset)/4,x=pixel%cols,y=Math.floor(pixel/cols);
        covered+=subject[pixel];
        if(x>=36&&x<60&&y>=4&&y<32)center++;
        if(x>=12&&x<84&&y>=45)caption++;
      }
      if(offset){
        const last=i-stride,b=rgba[last+3];
        if(Math.abs(a-b)>14||Math.abs(a*rgba[i]-b*rgba[last])>3570||
          Math.abs(a*rgba[i+1]-b*rgba[last+1])>3570||Math.abs(a*rgba[i+2]-b*rgba[last+2])>3570)changed++;
      }
    }
    const hidden=ink/pixels<.001,ratio=covered/Math.max(1,count);
    if(hidden)empty++;
    gap=hidden?gap+1:0;
    longestGap=Math.max(longestGap,gap);
    obstruction=ratio>(zone?.measured ? .15 : .35)?obstruction+1:0;
    longestObstruction=Math.max(longestObstruction,obstruction);
    if(changed/pixels>=.001)moving++;
    coverage=Math.max(coverage,ink/pixels);
    subjectCoverage=Math.max(subjectCoverage,ratio);
    motion=Math.max(motion,changed/pixels);
    centerCoverage=Math.max(centerCoverage,center/(24*28));
    captionCoverage=Math.max(captionCoverage,caption/(72*9));
    if(alpha&&solid/pixels>.95)opaque=true;
  }
  // A quick entrance, a held payoff or a short fade is fine. A long empty
  // interval or sustained obstruction merits human review, not a blind retry.
  const suspect=empty/sampled>.6||longestGap>=Math.max(2*rate,sampled*.45)||longestObstruction>=3;
  return {blank:coverage<.001,static:motion<.001,opaque,coverage,motion,sampled,suspect,
    visibleRatio:1-empty/sampled,longestGapSeconds:longestGap/rate,movingSamples:moving,
    ...(alpha?{centerCoverage,captionCoverage,subjectCoverage,measured:zone.measured,
      obstructionSeconds:longestObstruction/rate}:{})};
}

async function layerChecks(dir,file,zone){
  const {stdout:rgba}=await ff(dir,['-i',file,'-an','-vf',`fps=${rate},scale=${cols}:${rows}:flags=area,format=rgba`,
    '-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:stride*62,timeout:30000});
  return measureDirectorLayer(rgba,zone);
}

async function narration(dir,audio,frames,board){
  const timing=await normalizeAudio(dir,audio,'narration');
  if(timing.frames===frames)return timing;
  const padded=withTailAnchor(timing,!board);
  if(padded.frames!==frames)throw Error('预演时长与音轨不匹配。 / Preview duration does not match the approved narration.');
  const aligned='tail-aligned.wav';
  await ff(dir,['-i',timing.aligned,'-af',`apad=whole_len=${frames*PROFILE.sampleRate/fps}`,'-c:a','pcm_s16le',aligned]);
  return {...padded,aligned};
}

async function portraitClip(dir,anchor,frames,nativeAspect){
  const video='portrait.mp4';
  const {width,height}=nativeVideoSize(nativeAspect),box=nativeWindow(nativeAspect);
  // Fit to the visible window and pad only the inference overscan. Production
  // removes those same pixels so the approved framing is never rescaled twice.
  const fit=`scale=${box.width}:${box.height}:flags=lanczos,pad=${width}:${height}:${box.x}:${box.y}`;
  await ff(dir,['-framerate',String(fps),'-i',anchor,'-an','-vf',
    `${fit},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop=${frames}`,
    '-frames:v',String(frames),'-c:v','libx264','-threads','2','-preset','ultrafast','-crf','14',video]);
  return video;
}

// Use the production renderer and audio alignment, but never load a supplied
// shot path or call a video model. A preview is not an adopted art candidate.
export async function previewGraphic({dir,anchor,draft,scene,timing}){
  if(scene.animationHtml||scene.broll||!absolute(dir))throw invalid();
  const project=normalizePlan({...draft,scenes:[scene]});
  const take=project.scenes[0];
  if(!take.graphic||!['board','layered'].includes(take.layout))throw invalid();
  if(take.layout==='layered'){
    if(!absolute(anchor))throw invalid();
    take.avatar=await portraitClip(dir,anchor,timing.frames,project.nativeAspect);
  }
  const part=await renderScene(dir,take,project,timing,{anchorFrame:anchor});
  const {out}=await finish(dir,[part],[timing],project.mode);
  return {output:join(dir,out),kind:take.graphic.kind,count:take.graphic.items.length,stillPresenter:take.layout==='layered'};
}

// Share the same face observer, crop and protected body bounds as the final
// cut. Only return safe boxes in the final 1280×720 canvas, never face data.
export async function directorSafeAreas({dir,anchor,nativeAspect}){
  if(!absolute(dir)||!absolute(anchor))throw invalid();
  const work=await mkdtemp(join(dir,'safe-areas-')),frames=12;
  const avatar=await portraitClip(work,anchor,frames,nativeAspect);
  const {left,right,confidence}=await layoutFor(work,{avatar,anchor,layout:'layered',frames,layered:true,nativeAspect});
  const square=slot=>{
    if(!slot?.safe)return null;
    const size=Math.min(slot.w,slot.h);
    return {x:slot.x+Math.floor((slot.w-size)/2),y:slot.y+Math.floor((slot.h-size)/2),w:size,h:size};
  };
  return {left:square(left),right:square(right),confidence};
}

export async function previewDirectorScene({dir,anchor,audio,scene,html,seconds,output,captions=true,aiLabel=true,nativeAspect}){
  const frames=frameCount(seconds),kind=scene?.explainerKind;
  if(!Object.hasOwn(EXPLAINER_LAYOUTS,kind)||![dir,audio,output].every(absolute)||
    !/\.mp4$/iu.test(output)||kind!=='board'&&!absolute(anchor))throw invalid();
  const work=await mkdtemp(join(dir,'rehearsal-'));
  const timing=await narration(work,audio,frames,kind==='board');
  const take={id:'01',layout:EXPLAINER_LAYOUTS[kind],language:scene.language,text:scene.text,
    audio:scene.audio,captionTrack:scene.captionTrack};
  const project={mode:'lecture',explainer:{version:EXPLAINER_VERSION},captions,aiLabel,nativeAspect};
  let captureMode='still',checks=null;
  if(kind!=='host'){
    const alpha=kind==='overlay';
    take.broll=join(work,alpha?'layer.mov':'board.mp4');
    if(alpha)take.animation={start:0,end:null,fit:'hold',layer:'transparent'};
    const captured=await renderHtmlAnimation({html,output:take.broll,alpha,seconds:timing.seconds,
      width:lectureWidth,height:lectureHeight,fps});
    captureMode=captured.captureMode;
  }
  if(kind!=='board')take.avatar=await portraitClip(work,anchor,frames,nativeAspect);
  const layoutResult={};
  const part=await renderScene(work,take,project,timing,{anchorFrame:anchor,layoutResult});
  if(kind!=='host'){
    const zone=kind==='overlay'?await presenterZone(work,take.avatar,anchor,layoutResult,frames,nativeAspect):null;
    checks=await layerChecks(work,take.broll,zone);
  }
  const {out}=await finish(work,[part],[timing],project.mode);
  await copyFile(join(work,out),output,constants.COPYFILE_EXCL);
  return {frames,seconds:timing.seconds,captureMode,checks};
}

// Local-only contact sheet. Sending this image to a model requires separate
// consent at the caller. It contains the actual composite, never the sound.
export async function reviewFrames({dir,video,seconds}){
  if(!absolute(dir)||!absolute(video))throw invalid();
  const frames=frameCount(seconds);
  const stream=(await probe(dir,video)).streams.find(s=>s.codec_type==='video');
  if(!stream||Number(stream.nb_frames)!==frames||stream.avg_frame_rate!==fps+'/1')throw invalid();
  const selected=[.12,.38,.64,.91].map(fraction=>Math.round(fraction*(frames-1)));
  const select=selected.map(frame=>`eq(n,${frame})`).join('+');
  const {stdout:image}=await ff(dir,['-i',video,'-an','-vf',
    `select='${select}',scale=576:324:flags=lanczos,setsar=1,tile=2x2`,
    '-frames:v','1','-c:v','mjpeg','-q:v','2','-f','image2pipe','pipe:1'],{encoding:'buffer',timeout:30000});
  if(!image.length)throw invalid();
  return {image,times:selected.map(n=>Number((n/fps).toFixed(3)))};
}
