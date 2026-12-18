import {execFile} from 'node:child_process';
import {constants} from 'node:fs';
import {copyFile,mkdtemp,rmdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {promisify} from 'node:util';

const exec=promisify(execFile);
export const ANIMATION_FPS=24;
export const ANIMATION_INTERVAL_LIMIT=3600;
const FRAME=1/ANIMATION_FPS,EPS=0.00001,MAX_RENDER=ANIMATION_FPS*60;
const visibleNumber=n=>Number(n.toFixed(3)).toString();
const localized=(id,message)=>Object.assign(Error(message),{uiId:'animation.'+id});
const inputConstraints=['-protocol_whitelist','file','-format_whitelist','mov,matroska,webm'];
const timingFlags=['-video_track_timescale','24000','-movie_timescale','24000','-movflags','+faststart'];
const encode=['-c:v','libx264','-preset','veryfast','-crf','17','-bf','0','-pix_fmt','yuv420p','-threads','4',...timingFlags];
const videoOnly=['-map','0:v:0','-an','-sn','-dn'];
const frameFilters=`fps=${ANIMATION_FPS}:start_time=0:eof_action=pass,scale=w='min(iw,1920)':h='min(ih,1920)':force_original_aspect_ratio=decrease:force_divisible_by=2`;

export function parseAnimationClip(input){
  if(input==null)return null;
  if(typeof input!=='object'||Array.isArray(input))throw localized('rangeInvalid','动画区间配置无效。');
  const start=input.start===undefined?0:input.start, end=input.end??null, fit=input.fit??'hold';
  if(!Number.isFinite(start)||start<0||start>ANIMATION_INTERVAL_LIMIT||
    end!==null&&(!Number.isFinite(end)||end>ANIMATION_INTERVAL_LIMIT||end-start+EPS<FRAME)){
    throw localized('rangeInvalid','动画区间需在 0–3600 秒内，结束至少比开始晚一帧。');
  }
  if(fit!=='hold'&&fit!=='loop')throw localized('rangeInvalid','动画播完后只能停在末帧或循环所选区间。');
  const {layer='auto',at=0,until=null}=input;
  if(!['auto','transparent'].includes(layer))throw localized('layerInvalid','透明 HTML 需要知识讲解或智能自由编排的人物叠层。');
  const clip={start,end,fit};
  if(layer==='transparent')clip.layer=layer;
  if(at!==0||until!==null){
    overlayWindow({at,until},ANIMATION_INTERVAL_LIMIT);
    if(at!==0)clip.at=at;
    if(until!==null)clip.until=until;
  }
  return clip;
}

// Destination timeline [at,until) is independent of the original material's [start,end).
export function htmlSourceEnd({start,end},duration,seconds){
  const stop=end??duration??(start+seconds);
  if(stop-start<.25||duration!=null&&stop>duration+EPS)
    throw localized('rangeInvalid','动画区间超出了素材时长或不足 0.25 秒 / Invalid animation range or shorter than 0.25 s');
  if(stop-start>seconds+EPS)
    throw localized('rangeTooLong','动画区间比该段成片长，请先调整入点或出点 / Shorten the animation range to fit the scene');
  return stop;
}
export function overlayWindow({at=0,until=null},seconds){
  const end=until===null?seconds:until;
  if(!Number.isFinite(seconds)||!Number.isFinite(at)||!Number.isFinite(end)||at<0||
    end>seconds+.001||end>ANIMATION_INTERVAL_LIMIT||Math.min(end,seconds)-at+EPS<FRAME)
    throw localized('windowInvalid','叠层的显示时间必须在本段内，并至少持续一帧。');
  const frame=t=>Math.max(0,Math.ceil(t*ANIMATION_FPS-EPS));
  return {startFrame:frame(at),endFrame:frame(Math.min(end,seconds))};
}

async function readVideo(cwd,path){
  const {stdout}=await exec(process.env.AVATAR_FFPROBE||'ffprobe',['-v','error',...inputConstraints,
    '-show_entries','stream=codec_type,duration,avg_frame_rate,nb_frames:format=duration','-of','json',resolve(cwd,path)],
    {cwd,windowsHide:true,maxBuffer:512*1024,timeout:20_000});
  return JSON.parse(stdout);
}

// Media length is separate from the editorial interval. Open-ended clips use the full measured video tail.
export async function inspectVideoAnimationClip(cwd,source,input){
  const clip=parseAnimationClip(input)||{start:0,end:null,fit:'hold'};
  let metadata;
  try{metadata=await readVideo(cwd,source);}catch{throw localized('videoInvalid','无法读取动画视频时长，请上传有效的 MP4、WebM 或 MOV。');}
  const video=metadata.streams?.find(s=>s.codec_type==='video');
  const duration=[Number(video?.duration),Number(metadata.format?.duration)].find(n=>Number.isFinite(n)&&n>0);
  if(!video||duration===undefined)throw localized('videoInvalid','没有可用的视频流或视频时长。');
  const end=Math.min(clip.end??duration,duration);
  if(clip.end!==null&&clip.end>duration+EPS||end-clip.start+EPS<FRAME){
    throw localized('rangeInvalid',`所选动画区间超出视频的 ${visibleNumber(duration)} 秒范围，或不足一帧。`);
  }
  if(input!=null&&end>ANIMATION_INTERVAL_LIMIT+EPS)throw localized('rangeInvalid','视频超过一小时，请填写区间结束秒数。');
  return {duration,start:clip.start,end,seconds:end-clip.start,fit:clip.fit};
}

const ff=(cwd,args)=>exec(process.env.AVATAR_FFMPEG||'ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-n',
  '-filter_threads','2','-abort_on','empty_output',...args],{cwd,windowsHide:true,maxBuffer:512*1024,timeout:120_000});

export async function videoAnimationClip(cwd,source,clip,timing,output){
  const frames=timing?.frames;
  if(!Number.isSafeInteger(frames)||frames<1||frames>MAX_RENDER)throw Error('动画输出帧数无效。');
  const {start,seconds,fit}=await inspectVideoAnimationClip(cwd,source,clip??{});
  if(seconds>frames/ANIMATION_FPS+EPS){
    throw localized('rangeTooLong',`动画所选区间 ${visibleNumber(seconds)} 秒，超过此片段的 ${visibleNumber(frames/ANIMATION_FPS)} 秒；请缩短所选区间，不会自动截短或变速。`);
  }
  const scratch=await mkdtemp(join(cwd,'animation-clip-'));
  const cycle=join(scratch,'cycle.mp4'),result=join(scratch,'clip.mp4');
  try{
    const open=[...inputConstraints,'-ss',String(start),'-t',String(seconds),'-i',resolve(cwd,source),...videoOnly];
    if(fit==='hold'){
      await ff(cwd,[...open,'-vf',`${frameFilters},tpad=stop_mode=clone:stop=${frames}`,'-frames:v',String(frames),...encode,result]);
    }else{
      const cycleFrames=Math.min(frames,Math.max(1,Math.ceil((seconds-EPS)*ANIMATION_FPS)));
      // Cache just the selected range; packet-copy repeats the CFR cycle without buffering many decoded frames.
      await ff(cwd,[...open,'-vf',frameFilters,'-frames:v',String(cycleFrames),...encode,cycle]);
      await ff(cwd,[...inputConstraints,'-stream_loop','-1','-i',cycle,...videoOnly,'-c:v','copy',
        '-frames:v',String(frames),...timingFlags,result]);
    }
    const {streams=[]}=await readVideo(cwd,result);
    const take=streams.filter(s=>s.codec_type==='video');
    if(take.length!==1||streams.length!==1||Number(take[0].nb_frames)!==frames||take[0].avg_frame_rate!==`${ANIMATION_FPS}/1`){
      throw Error('动画区间的实际帧数或帧率未对齐，无法采用此素材。');
    }
    await copyFile(result,resolve(cwd,output),constants.COPYFILE_EXCL);
    return output;
  }finally{
    await Promise.all([cycle,result].map(file=>unlink(file).catch(()=>{})));
    await rmdir(scratch).catch(()=>{});
  }
}
