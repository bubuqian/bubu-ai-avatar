import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

const stages=Object.freeze({load:'正在加载 VoxCPM2 模型',synth:'正在合成这段台词',save:'正在整理并保存音轨'});
export function watchPhases(stdout,notify,prefix,stages){
  const order=Object.keys(stages);
  let pending='',chain=Promise.resolve(),failure,last=-1;
  const receive=chunk=>{
    const lines=(pending+String(chunk)).split(/\r?\n/u);pending=lines.pop();
    for(const line of lines){
      if(!line.startsWith(prefix))continue;
      const stage=line.slice(prefix.length),index=order.indexOf(stage);
      if(index<=last)continue;
      last=index;
      chain=chain.then(()=>notify(stage,stages[stage])).catch(e=>{failure??=e;});
    }
    if(pending.length>512)pending='';
  };
  stdout?.on('data',receive);
  return async()=>{stdout?.off('data',receive);await chain;if(failure)throw failure;};
}
export const watchVoicePhases=(stdout,notify)=>watchPhases(stdout,notify,'AVATAR_VOICE_PHASE:',stages);

// The worker owns one model for this batch only. Persist each completed line
// and recheck GPU availability before letting it start the next one.
export async function streamVoiceBatch(bin,argv,{cwd,items,phase,commit,checkNext,timeout=300000,signal}){
  signal?.throwIfAborted();
  const child=spawn(bin,[...argv,'--batch'],{cwd,windowsHide:true});
  const closed=new Promise(resolve=>child.once('close',resolve));
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
  let failure,diagnostic='',timer,i=0;
  const stop=error=>{
    failure??=error;
    child.stdin.destroy();
    if(child.exitCode===null&&!child.killed)child.kill('SIGKILL');
  };
  const abort=()=>stop(signal.reason);
  const arm=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>stop(Error('语音合成超时 / Voice synthesis timed out')),timeout);
  };
  signal?.addEventListener('abort',abort,{once:true});
  child.on('error',e=>{failure??=e;});
  child.stdin.on('error',stop);
  child.stderr.setEncoding('utf8').on('data',s=>{diagnostic=(diagnostic+s).slice(-2200);});
  arm();
  try{
    for await(const line of lines){
      if(failure)throw failure;
      const stage=/^AVATAR_VOICE_PHASE:(load|synth|save)$/u.exec(line)?.[1];
      if(stage&&i<items.length)await phase(stage,stages[stage],i);
      if(!line.startsWith('AVATAR_VOICE_RESULT:'))continue;
      const {scene,report}=JSON.parse(line.slice('AVATAR_VOICE_RESULT:'.length));
      if(!items[i]||scene!==items[i].id||report?.model_reused!==(i>0)||
        !Number.isFinite(report.load_seconds)||report.load_seconds<0||(i>0&&report.load_seconds!==0)||
        !Number.isFinite(report.synth_seconds)||report.synth_seconds<=0)
        throw Error('音轨批次与任务不一致 / Unexpected voice batch result');
      await commit(items[i],report);
      i++;
      if(i<items.length){
        await checkNext();
        if(failure)throw failure;
        arm();
        child.stdin.write('+');
      }
    }
    const code=await closed;
    if(failure)throw failure;
    if(code!==0||i!==items.length)throw Error(diagnostic||'音轨批次中断 / Voice batch interrupted');
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
    lines.close();
    if(child.exitCode===null&&child.signalCode===null)stop(failure);
    await closed;
  }
}
