// The audio, spoken text and video prompts stay immutable. This is post-production metadata.
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {captionLines} from './render-text.mjs';
import {captureContext,matchingTrack,captionIssue,toSrt} from './dist/caption-tools.js';

const run=promisify(execFile);
const invalid=()=>Object.assign(Error('字幕时间重叠、越界或文字过长，请重新对齐。'),{uiId:'captions.invalid'});
const ms=t=>Math.round(1000*t);

// Preserve the approved proportional fallback exactly for existing projects.
export function proportionalCues(text,portrait,seconds){
  const lines=captionLines(text,portrait?16:22),total=lines.reduce((n,s)=>n+[...s].length,0);
  let at=0;
  return lines.map(text=>{
    const start=at;
    at+=seconds*[...text].length/total;
    return {start,end:at,text};
  });
}

export function normalizeCaptions(track,scene,portrait=false,{optional=false}={}){
  // Expired editor drafts are retained in the project but never used for a different take.
  if(!matchingTrack(track,captureContext(scene,Boolean(portrait))))return undefined;
  if(captionIssue(track)){
    if(optional)return undefined;
    throw invalid();
  }
  return {v:1,...captureContext(scene,Boolean(portrait)),style:track.style,durationMs:track.durationMs,
    cues:track.cues.map(({start,end,text,translation})=>({start,end,text:text.trim(),
      ...(translation?.trim()?{translation:translation.trim()}:{})}))};
}

export function renderedCaptions(scene,portrait,seconds){
  const track=normalizeCaptions(scene.captionTrack,scene,portrait);
  if(!track)return {style:['warm','contrast'].includes(scene.autoCaptionStyle)?scene.autoCaptionStyle:'classic',
    cues:proportionalCues(scene.text,portrait,seconds)};
  // Aligned audio can be longer than the original track because of tail padding.
  if(track.durationMs>ms(seconds))throw invalid();
  return {style:track.style,cues:track.cues.map(c=>({...c,start:c.start/1000,end:c.end/1000}))};
}

// 10 ms bins of decoded 48 kHz mono PCM. This only finds acoustic pauses;
// it is intentionally not marketed as word recognition or forced phoneme alignment.
function speechWindows(pcm,duration){
  const powers=[];
  for(let from=0;from<pcm.length;from+=960){
    let sum=0;
    const to=Math.min(from+960,pcm.length);
    for(let j=from;j<to;j+=2)sum+=pcm.readInt16LE(j)**2;
    powers.push(Math.sqrt(sum/((to-from)/2)));
  }
  const sorted=[...powers].sort((a,b)=>a-b);
  const peak=sorted[Math.floor(sorted.length*.98)];
  if(!peak||peak<5)throw invalid();
  const floor=sorted[Math.floor(sorted.length*.12)];
  const gate=Math.max(5,peak*.025,Math.min(floor*2.5,peak*.15));
  const windows=[];
  for(let i=0;i<powers.length;i++){
    if(powers[i]<gate)continue;
    const prior=windows.at(-1),start=i*10,end=Math.min(duration,start+10);
    if(prior&&start-prior.end<140)prior.end=end;
    else windows.push({start,end});
  }
  // Isolated clicks must not create a pause boundary.
  return windows.filter(({start,end})=>end-start>=40);
}

function pauseCuts(weights,windows){
  const active=windows.reduce((t,w)=>t+w.end-w.start,0);
  const duration=windows.at(-1).end-windows[0].start;
  const total=weights.reduce((a,b)=>a+b,0);
  const minLength=Math.min(100,Math.floor(duration/weights.length));
  if(minLength<50||active<100)throw invalid();
  const cuts=[windows[0].start];
  let count=0,snaps=0;
  for(let i=0;i<weights.length-1;i++){
    count+=weights[i];
    const target=active*count/total;
    const tolerance=Math.min(500,active*Math.min(weights[i],weights[i+1])*.4/total);
    let nearest=Infinity,snap=null,cursor=0,linear=null;
    for(let j=0;j<windows.length;j++){
      const w=windows[j],next=windows[j+1],until=cursor+w.end-w.start;
      if(linear===null&&until>=target)linear=w.start+target-cursor;
      const distance=Math.abs(until-target);
      if(next&&distance<=tolerance&&distance<nearest){
        nearest=distance;
        snap=(w.end+next.start)/2;
      }
      cursor=until;
    }
    const low=cuts.at(-1)+minLength,high=windows.at(-1).end-minLength*(weights.length-i-1);
    const cut=Math.min(high,Math.max(low,Math.round(snap??linear)));
    if(snap!==null&&cut===Math.round(snap))snaps++;
    cuts.push(cut);
  }
  cuts.push(windows.at(-1).end);
  return {cuts,snaps};
}

export function trackFromPcm(pcm,context){
  if(!Buffer.isBuffer(pcm)||!pcm.length||pcm.length%2||pcm.length>15*96000||
    !context.text||context.text.length>240||!context.audio)throw invalid();
  const durationMs=Math.round(pcm.length/96);
  const windows=speechWindows(pcm,durationMs);
  const lines=captionLines(context.text,context.portrait?16:22);
  if(!windows.length||!lines.length||lines.length>64)throw invalid();
  const {cuts,snaps}=pauseCuts(lines.map(s=>[...s].length),windows);
  const cues=lines.map((text,i)=>({start:cuts[i],end:cuts[i+1],text}));
  const track={v:1,...context,style:'classic',durationMs,cues};
  if(captionIssue(track))throw invalid();
  return {track,snaps};
}

export async function alignCaptions(audioPath,body){
  const context=captureContext(body,body.portrait===true);
  if(!context.text||context.text.length>240||typeof context.audio!=='string'||!context.audio)throw invalid();
  // Use the normal production duration gate, without creating any aligned files.
  const {framePlan,PROFILE}=await import('./profile.mjs');
  const {stdout}=await run(process.env.AVATAR_FFMPEG||'ffmpeg',[
    '-nostdin','-v','error','-threads','1','-protocol_whitelist','file,pipe','-i',audioPath,'-map','0:a:0','-vn',
    '-t',String(PROFILE.maxSeconds+1),'-ar','48000','-ac','1','-f','s16le','pipe:1'
  ],{encoding:'buffer',windowsHide:true,timeout:20000,maxBuffer:2*1024*1024});
  framePlan(stdout.length/2);
  return trackFromPcm(stdout,context);
}

// Always read the saved timings from the requested render, not mutable editor state.
// Accumulate frame counts, not rounded seconds, to avoid drift on long videos.
export async function projectSrt(dir,plan,scenes=plan.scenes){
  const cues=[];
  let frame=0;
  for(const scene of scenes){
    if(typeof scene.id!=='string'||!/^\d\d$/u.test(scene.id))throw invalid();
    const {frames}=JSON.parse(await readFile(join(dir,'voice-'+scene.id+'.json'),'utf8'));
    if(!Number.isSafeInteger(frames)||frames<=0||frames>362)throw invalid();
    const track=renderedCaptions(scene,plan.outputFormat==='portrait',frames/24);
    for(const c of track.cues){
      const start=ms(frame/24+c.start),end=ms(frame/24+c.end);
      if(end>start)cues.push({...c,start,end});
    }
    frame+=frames;
  }
  return toSrt(cues);
}
