import {ff,probe} from './render.mjs';

export const referenceModes=Object.freeze({
  voice:{extension:'.wav',min:4,max:15},
  motion:{extension:'.mp4',min:2,max:15},
  photo:{extension:'.png'},
});
const mediaDuration=(stream,format)=>[stream?.duration,format?.duration].map(Number).find(n=>Number.isFinite(n)&&n>0);
const second=n=>n.toFixed(3);
export async function makeVideoReference(cwd,source,target,{mode,start,duration}){
  if(!Object.hasOwn(referenceModes,mode))throw Error('未知的参考素材处理方式');
  if(typeof start!=='number'||!Number.isFinite(start)||start<0)throw Error('开始时间必须是非负秒数');
  const bounds=referenceModes[mode];
  if(mode!=='photo'&&(typeof duration!=='number'||!Number.isFinite(duration)||duration<bounds.min||duration>bounds.max))
    throw Error(`${mode==='voice'?'音色采样':'动作视频'}时长须为 ${bounds.min}–${bounds.max} 秒`);
  const raw=await probe(cwd,source);
  const v=raw.streams.find(s=>s.codec_type==='video'&&s.disposition?.attached_pic!==1);
  if(!v)throw Error('没有找到可用的视频画面');
  const a=raw.streams.find(s=>s.codec_type==='audio');
  if(mode==='voice'&&!a)throw Error('这段视频没有音轨。请换一段保留现场声音的录制。');
  const available=mediaDuration(mode==='voice'?a:v,raw.format);
  if(available&&((mode==='photo'?start>=available:start+duration>available+.03)))
    throw Error(`所选时间超过${mode==='voice'?'音轨':'视频'}长度（${available.toFixed(2)} 秒），请调整开始时间或长度。`);
  // Seeking even to zero can skip one AAC packet, turning a 4s clip into
  // 3.979s and discarding the first consonant. Decode from the actual start.
  const inputs=mode==='voice'&&start===0?['-i',source]:['-ss',second(start),'-i',source];
  if(mode==='voice'){
    await ff(cwd,[...inputs,'-t',second(duration),'-map',`0:${a.index}`,'-vn','-sn','-dn','-map_metadata','-1',
      '-ac','1','-ar','48000','-c:a','pcm_s16le',target]);
    const out=(await probe(cwd,target)).streams[0];
    const seconds=Number(out.duration);
    if(out.codec_name!=='pcm_s16le'||out.channels!==1||Number(out.sample_rate)!==48000||!Number.isFinite(seconds)||Math.abs(seconds-duration)>.04)
      throw Error('提取到的音频长度不足，请缩短片段或移开视频片尾。');
    return {seconds};
  }
  if(mode==='photo'){
    await ff(cwd,[...inputs,'-map',`0:${v.index}`,'-frames:v','1','-an','-map_metadata','-1','-c:v','png',target]);
    const out=(await probe(cwd,target)).streams[0];
    if(!out?.width||!out.height)throw Error('没有取到这一帧，请把时间往前移一点。');
    return {width:out.width,height:out.height,seconds:start};
  }
  const frames=Math.round(duration*24);
  await ff(cwd,[...inputs,'-map',`0:${v.index}`,'-an','-sn','-dn','-map_metadata','-1','-vf',
    'fps=24,scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=32,setsar=1',
    '-frames:v',String(frames),'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-threads','4','-movflags','+faststart',target]);
  return inspectMotionReference(cwd,target);
}

export async function inspectMotionReference(cwd,path){
  const meta=await probe(cwd,path);
  const v=meta.streams.find(s=>s.codec_type==='video');
  const frames=Number(v?.nb_frames);
  if(!v||v.avg_frame_rate!=='24/1'||!Number.isInteger(frames)||frames<48||frames>360||v.width>640||v.height>640||meta.streams.some(s=>s.codec_type==='audio'))
    throw Error('动作参考须先在应用内剪成 2–15 秒、24 fps 的无声片段；如遇到片尾不足，请往前移一点。');
  return {seconds:frames/24,frames,width:v.width,height:v.height};
}
