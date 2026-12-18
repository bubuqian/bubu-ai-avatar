// Measure a single authorized local file, without importing it or returning metadata tags.
import {execFile} from 'node:child_process';
import {open,readFile,lstat,realpath} from 'node:fs/promises';
import {extname,basename} from 'node:path';
import {promisify} from 'node:util';
import {anchorAspect} from './dist/output-options.js';
import {ANCHOR_RULES} from './profile.mjs';
import {localMediaPath} from './agent-client.mjs';

const run=promisify(execFile);
const video=/\.(mp4|webm|mov)$/iu;
const stillFormats={'.png':'png_pipe','.jpg':'jpeg_pipe','.jpeg':'jpeg_pipe','.webp':'webp_pipe'};
const audio=/\.(mp3|wav|m4a)$/iu;
const pos=x=>Number.isFinite(Number(x))&&Number(x)>0?Number(x):null;
const duration=(stream,format)=>stream?(pos(stream.duration)??pos(format?.duration)):null;
// FFprobe may auto-select image2 for JPEGs. Never allow image2 to resolve
// patterns to neighbouring files. Verify the signature before forcing a
// single-file demuxer, then let FFprobe measure the actual dimensions.
async function matchesStill(file,format){
  const handle=await open(file,'r');
  try{
    const head=Buffer.alloc(12);
    if((await handle.read(head,0,head.length,0)).bytesRead!==head.length)return false;
    if(format==='jpeg_pipe')return head.toString('hex',0,3)==='ffd8ff';
    if(format==='png_pipe')return head.toString('hex',0,8)==='89504e470d0a1a0a';
    return format==='webp_pipe'&&head.toString('latin1',0,4)==='RIFF'&&head.toString('latin1',8,12)==='WEBP';
  }finally{await handle.close();}
}
const localInput=['-v','error','-protocol_whitelist','file','-format_whitelist'];
const inputLimits=[...localInput,'mov,matroska,webm,wav,mp3'];
// WebM/Opus often exposes only the video/container duration. Measure decoded
// audio, not the length of the picture. Bound the fallback for large inputs.
async function measureAudio(file,rate){
  if(!pos(rate))return null;
  try{
    const {stdout}=await run(await probeBin(),[...inputLimits,'-select_streams','a:0',
      '-show_entries','frame=nb_samples','-of','csv=p=0','-i',file],
    {windowsHide:true,timeout:20000,maxBuffer:1024*1024});
    const rows=stdout.trim().split(/\r?\n/u);
    if(!rows.every(n=>/^\d+$/u.test(n)))return null;
    return pos(rows.reduce((sum,n)=>sum+Number(n),0)/rate);
  }catch{return null;}
}
async function probeBin(){
  if(process.env.AVATAR_FFPROBE)return process.env.AVATAR_FFPROBE;
  if(process.platform==='win32'){
    const config=await readFile(new URL('./avatar-studio.local.json',import.meta.url),'utf8').catch(()=>null);
    if(config){
      const bin=JSON.parse(config).variables?.AVATAR_FFPROBE;
      if(localMediaPath(bin)&&basename(bin).toLowerCase()==='ffprobe.exe')return bin;
    }
  }
  return 'ffprobe';
}
export async function mediaInfo({file,consent},lang='en'){
  const fail=(zh,en)=>{throw Error(lang==='zh'?zh:en)};
  if(consent!==true)fail('请先确认有权检查这份本机素材。','Confirm permission to inspect this file first.');
  const extension=typeof file==='string'?extname(file).toLowerCase():'';
  const still=stillFormats[extension];
  if(!localMediaPath(file)||!(still||audio.test(file)||video.test(file)))
    fail('请提供本地图片、录音或视频的绝对路径。','Supply the absolute local path to a supported picture, recording or video.');
  const kind=still?'image':video.test(file)?'video':'audio';
  const stat=await lstat(file).catch(()=>null);
  if(!stat?.isFile()||!stat.size||stat.size>(kind==='video'?512:192)*1024*1024||!localMediaPath(await realpath(file).catch(()=>'')))
    fail('请检查本机素材的路径、权限和文件大小。','Check the local file, its size and read permissions.');
  if(still&&!await matchesStill(file,still).catch(()=>false))
    fail('图片内容与扩展名不符或文件已损坏，请使用原始 JPEG、PNG 或 WebP。',
      'The image is damaged or its contents do not match the extension. Use the original JPEG, PNG or WebP.');
  const limits=still?[...localInput,still,'-f',still]:inputLimits;
  let data;
  try{
    const {stdout}=await run(await probeBin(),[...limits,
      '-show_entries','stream=codec_type,width,height,duration,avg_frame_rate,sample_rate,channels:stream_disposition=attached_pic:format=duration',
      '-of','json','-i',file],{windowsHide:true,timeout:30000,maxBuffer:256*1024});
    data=JSON.parse(stdout);
  }catch(e){
    if(e.code==='ENOENT')fail('缺少 ffprobe，请检查 FFmpeg 配置。','ffprobe is missing. Check the FFmpeg setup.');
    fail('无法读取素材信息，请检查文件和格式。','Cannot inspect this media file. Check the file and format.');
  }
  const v=data.streams?.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  const a=data.streams?.find(s=>s.codec_type==='audio');
  if(kind==='audio'?!a:!v?.width||!v?.height)
    fail('文件内容与所选素材类型不符。','Media contents do not match the file type.');
  const result={kind,measuredBy:'ffprobe',extension};
  if(kind!=='audio')Object.assign(result,{width:v.width,height:v.height});
  if(kind==='image'){
    const short=Math.min(v.width,v.height);
    return {...result,photoSizeOK:short>=ANCHOR_RULES.sourceMin,
      anchorSizeOK:short>=ANCHOR_RULES.approvedMin&&Boolean(anchorAspect(v.width,v.height)),
      ...(anchorAspect(v.width,v.height)&&anchorAspect(v.width,v.height)!=='4:3'?{nativeAspect:anchorAspect(v.width,v.height)}:{})};
  }
  const audioSeconds=kind==='video'&&a?(pos(a.duration)??await measureAudio(file,a.sample_rate)):duration(a,data.format);
  if(kind==='video'){
    const [n,d]=(v.avg_frame_rate||'').split('/').map(Number);
    result.fps=pos(n/d);
  }
  return {...result,seconds:kind==='audio'?audioSeconds:duration(v,data.format),hasAudio:!!a,
    audioSeconds,channels:pos(a?.channels),sampleRate:pos(a?.sample_rate),
    voiceDurationOK:audioSeconds>=4&&audioSeconds<=15};
}

// The editor and external agents share the same trim/verify endpoint. Never
// infer motion guidance or silently choose an excerpt from a long recording.
export async function importVoiceRef(ctx,{voiceRef,voiceClip}){
  const fail=(zh,en)=>{throw Error(ctx.lang==='zh'?zh:en)};
  if(!video.test(voiceRef)){
    if(voiceClip||!audio.test(voiceRef))fail('请用录音或自拍视频作为音色参考。','Use a recording or selfie video as the voice reference.');
    return ctx.asset(voiceRef);
  }
  const info=await mediaInfo({file:voiceRef,consent:true},ctx.lang);
  if(!info.hasAudio)fail('自拍视频没有声音，请换一段有本人说话的录制。','There is no audio. Choose a video with your voice.');
  const {start,seconds}=voiceClip??{start:0,seconds:info.audioSeconds};
  if(!Number.isFinite(start)||start<0||!Number.isFinite(seconds)||seconds<4||seconds>15||
    (info.audioSeconds!==null&&start+seconds>info.audioSeconds+.03))
    fail('请在自拍视频中选择 4–15 秒只有本人说话的片段，确认起点和长度。','Select 4–15 seconds of solo speech within the video and confirm the start and length.');
  const source=await ctx.asset(voiceRef);
  const ref=await ctx.api('video-reference',{source,mode:'voice',start,duration:seconds});
  if(!/^a-[a-f0-9]{16}\.wav$/u.test(ref?.asset))fail('未取得有效的音色参考。','No valid voice reference returned.');
  return ref.asset;
}
