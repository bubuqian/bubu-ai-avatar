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
