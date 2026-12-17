import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PROFILE,PRODUCTION_REVIEW as RULE} from './profile.mjs';
import {shotTag,shotTake} from './quality.mjs';

const w=80,h=60,rate=8000;
function audioWindow(pcm){
  const levels=[];
  for(let i=0;i+320<=pcm.length;i+=320){
    let power=0;
    for(let j=0;j<320;j+=2)power+=(pcm.readInt16LE(i+j)/32768)**2;
    levels.push(Math.max(-96,10*Math.log10(power/160)));
  }
  const n=levels.findIndex(db=>db>RULE.speechFloor);
  return {peak:Math.max(-96,...levels),gap:(n<0?levels.length:n)*.02};
}
export function compareEdges(a,b){
  const flags=[],out={flags};
  if(a.image?.length===w*h&&b.image?.length===w*h){
    let sum=0,back=0,count=0;
    for(let i=0;i<w*h;i++){
      const delta=Math.abs(a.image[i]-b.image[i])/255;
      if(i%w<w*.18||i%w>w*.82){back+=delta;count++;}
      else sum+=delta;
    }
    out.center=sum/(w*h-count);out.back=back/count;
    if(out.center>RULE.seamLuma)flags.push('pose');
    if(out.back>RULE.backdropLuma)flags.push('background');
  }else flags.push(a.board||b.board?'cut':'noVideo');
  if(a.audio?.length&&b.audio?.length){
    // Compare the levels nearest the cut, including planned end padding.
    const left=audioWindow(Buffer.from(a.audio).swap16().reverse()),right=audioWindow(b.audio);
    out.gap=left.gap+right.gap;
    out.delta=Math.abs(left.peak-right.peak);
    if(out.gap>RULE.quietGap)flags.push('pause');
    if(Math.min(left.peak,right.peak)>RULE.speechFloor&&out.delta>RULE.gainStep)flags.push('gain');
  }else flags.push('noAudio');
  return out;
}
let scanning=false;
export async function analyzeSeams({dir,scenes,job,ff,cut}){
  if(scanning)throw Object.assign(Error('正在检测接缝'),{uiId:'jobs.seamBusy'});
  scanning=true;
  try{
    const selected=job.quality?.revisions?.find(v=>v.output===(cut?.sourceOutput||job.output))?.selections;
    if(!selected)throw Object.assign(Error('没有该版本的选片记录'),{uiId:'jobs.seamUnavailable'});
    const cuts=[];let last,offset=0;
    for(let i=0;i<scenes.length;i++){
      const s=scenes[i],n=selected[s.id];
      if(!/^\d\d$/u.test(s.id)||!Number.isSafeInteger(n)||n<1||n>99)throw Error('Invalid take');
      const {frames}=JSON.parse(await readFile(join(dir,'voice-'+s.id+'.json'),'utf8'));
      if(!Number.isInteger(frames)||frames<=0||frames>362)throw Error('Invalid take duration');
      const seconds=frames/PROFILE.fps;
      const grab=async(file,at,options)=>{
        try{
          return (await ff(dir,['-threads','1','-ss',String(Math.max(at,0)),'-i',file,...options,'pipe:1'],
            {encoding:'buffer',timeout:12000,maxBuffer:60000})).stdout;
        }catch{return null;}
      };
      const edge=async end=>{
        const board=s.layout==='board',file=s.avatar?/^a-[0-9a-f]{16}\.(mov|webm|mp4)$/u.test(s.avatar)&&join(dir,'..','..','assets',s.avatar):shotTag(s.id,n)+'-raw.mp4';
        const image=!board&&file?await grab(file,end?seconds-1.1/PROFILE.fps:0,['-an','-frames:v','1','-vf','scale=80:60:flags=area','-pix_fmt','gray','-f','rawvideo']):null;
        const audio=await grab(shotTake(s.id,n),end?seconds-.75:0,['-t','0.75','-vn','-ac','1','-ar',String(rate),'-f','s16le']);
        return {board,image,audio};
      };
      if(i)cuts.push({from:scenes[i-1].id,to:s.id,at:offset,...compareEdges(last,await edge(false))});
      if(i<scenes.length-1)last=await edge(true);
      offset+=seconds;
    }
    return {cuts,output:cut?.output||job.output};
  }finally{scanning=false;}
}
