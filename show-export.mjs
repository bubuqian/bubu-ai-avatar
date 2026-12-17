// Explicit post-only export. This module has no model or queue dependency.
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {lstat,mkdir,rename,unlink} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {PROJECT_ID} from './dist/project-types.js';

const run=promisify(execFile),formats={'.mp4':'mov','.mov':'mov','.webm':'matroska','.png':'png_pipe','.jpg':'jpeg_pipe','.webp':'webp_pipe'};
const clip=/^a-[a-f0-9]{16}\.(mp4|mov|webm)$/u,logo=/^a-[a-f0-9]{16}\.(png|jpg|webp)$/u;
const errors={
  media:'请检查片头片尾和标志文件。 / Check intro, outro and logo files.',
  source:'请选本项目已完成的整片。 / Choose a finished full job from this project.',
  render:'导出未通过，请检查素材和 FFmpeg。 / Check source media and FFmpeg.',
  busy:'已有栏目导出正在进行。 / Another series export is in progress.',
  rights:'需明确确认导出和素材权限。 / Confirm export and media rights.',
};
function fail(code){throw Object.assign(Error(errors[code]),{uiId:'shows.'+code});}
export function mediaSettings(raw){
  if(raw===undefined)return undefined;
  if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('media');
  const result={};
  for(const k of ['intro','outro','logo']){
    if(!Object.hasOwn(raw,k)||raw[k]==='')continue;
    if(typeof raw[k]!=='string'||!(k==='logo'?logo:clip).test(raw[k]))fail('media');
    result[k]=raw[k];
  }
  if(result.logo){
    result.corner=raw.corner??'top-right';
    if(!['top-left','top-right','bottom-left','bottom-right'].includes(result.corner))fail('media');
  }
  return Object.keys(result).length?result:undefined;
}
// Force the expected local demuxer. Never accept a user URL, playlist,
// ffconcat file or arbitrary filename as a media input.
const input=file=>['-protocol_whitelist','file','-f',formats[extname(file)],'-i',file];
async function inspect(file,role,signal){
  const code=role==='body'?'source':'media';
  try{
    const stat=await lstat(file);
    if(!stat.isFile()||stat.isSymbolicLink()||role==='logo'&&stat.size>32*1024*1024)fail(code);
    const {stdout}=await run(process.env.AVATAR_FFPROBE||'ffprobe',[
      '-v','error','-show_streams','-show_format','-of','json',...input(file)
    ],{windowsHide:true,signal,timeout:15000,maxBuffer:512000});
    const meta=JSON.parse(stdout),v=meta.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
    if(!v||v.width<2||v.height<2||v.width*v.height>16777216)fail(code);
    if(role==='logo')return {file,index:v.index};
    const main=role==='body',audio=meta.streams.find(s=>s.codec_type==='audio');
    const seconds=Number(v.duration)||Number(meta.format.duration);
    if(!Number.isFinite(seconds)||seconds<=0||seconds>(main?3600:30.01))fail(code);
    const frames=main&&Number(v.nb_frames)>0?Number(v.nb_frames):Math.round(seconds*24);
    if(!Number.isSafeInteger(frames)||frames<1||main&&(v.width%2||v.height%2||Math.abs(seconds-frames/24)>.05))fail(code);
    const offset=audio?Math.round(48000*((Number(audio.start_time)||0)-(Number(v.start_time)||0))):0;
    if(!Number.isSafeInteger(offset)||Math.abs(offset)>48000*60)fail(code);
    return {role,file,index:v.index,width:v.width,height:v.height,frames,audio:audio?.index,audioSeconds:Number(audio?.duration),offset};
  }catch{fail(code);}
}
export async function inspectShowMedia(root,media,signal){
  const entries={};
  for(const key of ['intro','outro','logo'])if(media?.[key])
    entries[key]=await inspect(join(root,'assets',media[key]),key,signal);
  return entries;
}

function fit(w,h){
  return "scale=w='max(2,trunc(min("+w+","+h+"*dar)/2)*2)':h='max(2,trunc(min("+h+","+w+"/dar)/2)*2)',setsar=1";
}
async function compose(dir,body,parts,corner,signal){
  const clips=[parts.intro,body,parts.outro].filter(Boolean),w=body.width,h=body.height;
  const images=parts.logo?[...clips,parts.logo]:clips;
  const graph=[],v=[],a=[];
  let frames=0;
  for(const [i,p] of clips.entries()){
    frames+=p.frames;
    const video='['+i+':'+p.index+']setpts=PTS-STARTPTS,fps=24,'+
      (p===body?'setsar=1':fit(w,h)+',pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2:black')+
      ',format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=end_frame='+p.frames+',setpts=N/(24*TB)';
    if(p===body&&parts.logo){
      const x=corner.endsWith('right')?'W-w-':'',y=corner.startsWith('bottom')?'H-h-':'';
      const pad=Math.max(4,Math.round(.03*Math.min(w,h)));
      graph.push(video+'[main]','['+clips.length+':'+parts.logo.index+']trim=end_frame=1,setpts=PTS-STARTPTS,'+
        fit(Math.floor(w*.18),Math.floor(h*.12))+',format=rgba[mark]',
        '[main][mark]overlay='+x+pad+':'+y+pad+':eof_action=repeat[v'+i+']');
    }else graph.push(video+'[v'+i+']');
    const sound=p.audio===undefined?'anullsrc=r=48000:cl=stereo':
      '['+i+':'+p.audio+']aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=N/SR/TB'+
      (p.offset>0?',adelay='+p.offset+'S:all=1':p.offset<0?',atrim=start_sample='+(-p.offset):'')+',apad';
    graph.push(sound+',atrim=end_sample='+(p.frames*2000)+',asetpts=N/SR/TB[a'+i+']');
    v.push('[v'+i+']');a.push('[a'+i+']');
  }
  graph.push(v.join('')+'concat=n='+clips.length+':v=1:a=0,setpts=N/(24*TB)[picture]',
    a.join('')+'concat=n='+clips.length+':v=0:a=1,asetpts=N/SR/TB[sound]');
  const key='e-'+randomBytes(12).toString('hex'),name=key+'.mp4',tmp=join(dir,key+'.working.mp4');
  await mkdir(dir,{recursive:true});
  try{
    await run(process.env.AVATAR_FFMPEG||'ffmpeg',['-nostdin','-v','error','-n',
      ...images.flatMap(i=>input(i.file)),'-filter_complex_threads','2','-filter_complex',graph.join(';'),
      '-map','[picture]','-map','[sound]','-map_metadata','-1','-map_chapters','-1','-c:v','libx264',
      '-threads','4','-pix_fmt','yuv420p','-preset','veryfast','-crf','16','-r','24','-c:a','aac','-ar','48000',
      '-b:a','192k','-movflags','+faststart',tmp],{windowsHide:true,signal,timeout:900000,maxBuffer:512000});
    const verified=await inspect(tmp,'body',signal);
    if(verified.frames!==frames||verified.width!==w||verified.height!==h||verified.audio===undefined||
      !Number.isFinite(verified.audioSeconds)||Math.abs(verified.audioSeconds-frames/24)>1/24)fail('render');
    signal?.throwIfAborted();
    await rename(tmp,join(dir,name));
    return {output:'/show-exports/'+name,frames,seconds:frames/24,offsetSeconds:(parts.intro?.frames||0)/24};
  }catch{
    await unlink(tmp).catch(()=>{});
    fail('render');
  }
}

export function showExporter({root,projects,shows,statusFile,editions}){
  let running=false;
  return async ({projectId,jobId,showId,showRev,source,approved},signal)=>{
    if(running)fail('busy');
    if(approved!==true)fail('rights');
    if(typeof projectId!=='string'||!PROJECT_ID.test(projectId)||typeof jobId!=='string'||!/^j-[a-f0-9]{16}$/u.test(jobId))fail('source');
    running=true;
    try{
      const show=await shows({action:'read',id:showId,rev:showRev});
      if(!show.media)fail('media');
      const project=await projects.read(projectId),job=await statusFile(jobId);
      if(project.id!==projectId||project.trashedAt||project.archivedAt||job.projectId!==projectId||job.id!==jobId||
         job.kind!=='full'||job.partial||job.status!=='done'||!job.output)fail('source');
      const selected=await editions.activeOutput(projectId,jobId);
      if(source!==undefined&&source!==(selected||job.output))fail('source');
      let file;
      if(selected&&selected.startsWith('/studio-media/')){
        const m=/^\/studio-media\/(p-[a-f0-9]{24})\/(j-[a-f0-9]{16})\/(v-[a-f0-9]{16})\/final\.mp4$/u.exec(selected);
        if(!m||m[1]!==projectId||m[2]!==jobId)fail('source');
        file=await editions.media(projectId,jobId,m[3],'final.mp4');
      }else{
        const m=/^\/media\/(j-[a-f0-9]{16})\/(final(?:-r\d{2,3})?\.mp4)$/u.exec(selected||job.output);
        if(!m||m[1]!==jobId)fail('source');
        file=join(root,'jobs',jobId,m[2]);
      }
      const body=await inspect(file,'body',signal),parts=await inspectShowMedia(root,show.media,signal);
      return await compose(join(root,'show-exports'),body,parts,show.media.corner,signal);
    }finally{running=false;}
  };
}
