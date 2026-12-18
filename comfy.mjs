import {createReadStream} from 'node:fs';
import {open,rename,stat} from 'node:fs/promises';
import {basename} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {randomUUID} from 'node:crypto';
import {nativeVideoSize,nativePhotoSize} from './dist/output-options.js';
import {PROFILE,videoPrompt,imagePrompt,backgroundPrompt} from './profile.mjs';

export function localComfyOrigin(value){
  const endpoint=new URL(value);
  if(endpoint.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname)||
    endpoint.username||endpoint.password||endpoint.pathname!=='/'||endpoint.search||endpoint.hash)
    throw Error('布布 AI 数字人只接受不含账号、查询或路径的本机 ComfyUI HTTP 地址');
  return endpoint.origin;
}
export const ORIGIN=localComfyOrigin(process.env.AVATAR_COMFY_URL||'http://127.0.0.1:8188');
const node=(class_type,inputs)=>({class_type,inputs});
const ref=id=>[String(id),0];
export function videoGraph({nativeAspect,scene,image,audio,length,prefix,motionClip='',seed=PROFILE.videoSeed,tailAnchor=false,promptVersion}){
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xFFFFFFFF)throw Error('视频种子无效');
  const graph={
    92:node('SaveVideo',{filename_prefix:prefix,format:'auto','format.codec':'auto',codec:'auto',video:ref(130)}),
    119:node('VAELoader',{vae_name:PROFILE.videoVae}),120:node('VAELoader',{vae_name:PROFILE.audioVae}),
    122:node('VAEDecode',{samples:ref(125),vae:ref(119)}),123:node('KSamplerSelect',{sampler_name:'euler'}),
    124:node('BasicScheduler',{scheduler:'simple',steps:PROFILE.videoSteps,denoise:1,model:ref(143)}),
    125:node('SamplerCustomAdvanced',{noise:ref(129),guider:ref(126),sampler:ref(123),sigmas:ref(124),latent_image:['136',1]}),
    126:node('BasicGuider',{model:ref(143),conditioning:ref(136)}),
    127:node('UNETLoader',{unet_name:PROFILE.checkpoint,weight_dtype:'default'}),
    128:node('CLIPLoader',{clip_name:PROFILE.videoEncoder,type:'minimax',device:'default'}),
    129:node('RandomNoise',{noise_seed:seed,control_after_generate:'fixed'}),
    130:node('CreateVideo',{fps:24,bit_depth:8,color_space:'sRGB',codec:'none',images:ref(122),audio:['136',2]}),
    136:node('MiniMaxH3AudioConditioningT8',{prompt:ref(138),...nativeVideoSize(nativeAspect),length,ref_image_size:'match',clip:ref(128),
      audio_vae:ref(120),video_vae:ref(119),task_type:'Hybrid',audio_mode:'lock_source',audio_denoise_strength:0,
      add_source_as_reference:true,prompt_primary_audio_ordinal:1,strict_prompt_tags:true,reference_video_policy:'official_2_to_15s',
      drive_audio:ref(199),final_audio:ref(199),first_frame:ref(137)}),
    137:node('LoadImage',{image,upload:'image'}),138:node('PrimitiveStringMultiline',{value:videoPrompt(scene,{motionReference:Boolean(motionClip),version:promptVersion})}),
    141:node('MiniMaxH3SigmaShift',{shift_video:12,shift_audio:3,model:ref(127)}),
    142:node('ModelAttentionBackend',{attention:PROFILE.computeBackend,model:ref(141)}),
    143:node('BlockSparseAttention',{selection:'vsa','selection.keep_percent':10,start_percent:0,end_percent:1,dense_blocks:'',min_tokens:12288,
      extra_tokens:256,sink_conditioning:'exact_kv_and_rows',verbose:false,model:ref(142)}),
    199:node('LoadAudio',{audio}),
  };
  if(tailAnchor)graph['136'].inputs.last_frame=ref(137);
  if(motionClip){
    graph['200']=node('LoadVideo',{file:motionClip});
    graph['201']=node('GetVideoComponents',{video:ref(200)});
    graph['136'].inputs['ref_videos.ref_video_0']=ref(201);
  }
  return graph;
}
function stillGraph({aspect,prompt,prefix,photo,background,seed=PROFILE.imageSeed}){
  if(!Number.isSafeInteger(seed)||seed<0)throw Error('生图种子无效');
  const graph={1:node('UNETLoader',{unet_name:PROFILE.imageModel,weight_dtype:'default'}),2:node('CLIPLoader',{clip_name:PROFILE.imageEncoder,type:'minimax',device:'default'}),
    3:node('VAELoader',{vae_name:PROFILE.imageVae}),4:node('MiniMaxH3ImageConditioning',{clip:ref(2),vae:ref(3),prompt,...nativePhotoSize(aspect)}),
    5:node('ConditioningZeroOut',{conditioning:ref(4)}),6:node('KSampler',{model:ref(1),positive:ref(4),negative:ref(5),latent_image:['4',1],
      seed,steps:PROFILE.imageSteps,cfg:1,sampler_name:'euler',scheduler:'simple',denoise:1}),
    7:node('VAEDecode',{samples:ref(6),vae:ref(3)}),8:node('SaveImage',{images:ref(7),filename_prefix:prefix})};
  if(photo){graph[9]=node('LoadImage',{image:photo});graph[4].inputs['images.image_1']=ref(9);}
  if(background){
    graph[10]=node('LoadImage',{image:background});graph[4].inputs['images.image_2']=ref(10);
    // In a new two-image composition, read both as visual context rather than
    // anchoring the empty room as a latent copy. The VAE still decodes the output.
    delete graph[4].inputs.vae;
  }
  return graph;
}
export function imageGraph({stage,photo,background,backgroundDetails,framing,photoStyle,prefix,seed,extendBody}){
  if(!photo)throw Error('制作定妆照需要一张人物原照');
  return stillGraph({aspect:framing?.aspect,photo,background,prefix,seed:seed??(background?PROFILE.anchorCompositeSeed:PROFILE.imageSeed),
    prompt:imagePrompt(stage,{background:Boolean(background),backgroundDetails,framing,photoStyle,extendBody})});
}
export const backgroundGraph=({brief,prefix,seed,photoStyle,aspect})=>stillGraph({prefix,seed,aspect,prompt:backgroundPrompt(brief,photoStyle,aspect)});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const types=graph=>[...new Set(Object.values(graph).map(n=>n.class_type))];
export async function api(path, body){
  const result=await fetch(ORIGIN+path,{redirect:'error',signal:AbortSignal.timeout(12000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(!result.ok){const msg=(await result.text()).slice(0,1500);const e=Error(`ComfyUI ${path} ${result.status}: ${msg}`);e.http=result.status;throw e;}
  return result.json();
}
export async function queueIdle(){
  const q=await api('/queue');
  if(!Array.isArray(q?.queue_pending)||!Array.isArray(q?.queue_running))
    throw Error('无法核实 ComfyUI 队列 / Cannot verify the ComfyUI queue.');
  return q.queue_pending.length===0&&q.queue_running.length===0;
}
export async function checkGraph(graph,cache=new Map()){
  const classes=types(graph), all={};
  for(let i=0;i<classes.length;i+=5){
    const group=await Promise.all(classes.slice(i,i+5).map(t=>{
      if(!cache.has(t))cache.set(t,api('/object_info/'+encodeURIComponent(t)));
      return cache.get(t);
    }));
    Object.assign(all,...group);
  }
  const missing=classes.filter(t=>!all[t]);
  const invalid=[];
  for(const n of Object.values(graph)){
    const ns=all[n.class_type];if(!ns)continue;
    for(const [field,x] of Object.entries(n.inputs)){
      const key=field.split('.')[0];
      const spec=ns.input?.required?.[key]??ns.input?.optional?.[key];
      const configurable=['unet_name','clip_name','vae_name','attention','audio_mode'].includes(field);
      if(!spec&&(configurable||['first_frame','last_frame','drive_audio','final_audio','ref_videos'].includes(key))){
        invalid.push(n.class_type+'.'+key);continue;
      }
      if(!configurable)continue;
      const options=Array.isArray(spec?.[0])?spec[0]:spec?.[1]?.options;
      if(Array.isArray(options)&&!options.includes(x))invalid.push(`${n.class_type}.${field}=${x}`);
    }
  }
  return {missing,invalid};
}
export async function upload(path,name=basename(path)){
  const {size}=await stat(path);if(size>60*1024*1024)throw Error('单个 ComfyUI 输入超过 60 MB');
  // Stream the one file. Audio uses ComfyUI's standard upload/input namespace too.
  if(!/^[a-zA-Z0-9_.-]+$/u.test(name))throw Error('上传名称无效');
  const boundary=`avatar-${randomUUID()}`;
  const front=`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`;
  const back=`\r\n--${boundary}--\r\n`;
  async function* chunks(){yield front;yield*createReadStream(path);yield back;}
  const r=await fetch(ORIGIN+'/upload/image',{method:'POST',redirect:'error',body:Readable.from(chunks()),duplex:'half',signal:AbortSignal.timeout(60000),headers:{
    'Content-Type':`multipart/form-data; boundary=${boundary}`,'Content-Length':String(Buffer.byteLength(front)+size+Buffer.byteLength(back))}});
  if(!r.ok)throw Error(`ComfyUI 接收素材失败 (${r.status}): ${(await r.text()).slice(0,360)}`);
  const item=await r.json();return [item.subfolder,item.name].filter(Boolean).join('/');
}
// Only the two samplers used by our graphs represent denoising steps. Other
// nodes (e.g. VAE decode) can also send progress on this same connection.
function samplerSteps(graph,node){
  const sampler=graph?.[node];
  if(sampler?.class_type==='KSampler')return sampler.inputs?.steps;
  if(sampler?.class_type==='SamplerCustomAdvanced'){
    const scheduler=graph[sampler.inputs?.sigmas?.[0]];
    if(scheduler?.class_type==='BasicScheduler')return scheduler.inputs?.steps;
  }
}
function observeSamples(graph,clientId,promptId,onSample){
  if(typeof onSample!=='function'||typeof globalThis.WebSocket!=='function')return;
  let socket,active,steps,last=null,closed=false;
  // A display-only callback must never change the result of a submitted prompt.
  const report=sample=>{try{onSample(sample);}catch{}};
  const clear=()=>{if(last!==null){last=null;report(null);}};
  const stop=()=>{
    if(closed)return;
    closed=true;
    clear();
    try{socket?.close();}catch{}
  };
  try{
    const url=new URL(ORIGIN+'/ws');
    url.protocol=url.protocol==='https:'?'wss:':'ws:';
    url.searchParams.set('clientId',clientId);
    socket=new WebSocket(url);
    socket.onerror=socket.onclose=stop;
    socket.onmessage=event=>{
      const id=promptId();
      if(closed||!id||typeof event.data!=='string')return;
      let message;
      try{message=JSON.parse(event.data);}catch{return;}
      if(message?.data?.prompt_id!==id)return;
      const {node,value,max}=message.data;
      if(message.type==='executing'){
        if(node===null)return stop();
        if(typeof node!=='string'||node===active)return;
        clear();
        active=node;
        steps=samplerSteps(graph,node);
      }else if(message.type==='progress'){
        if(node!==active||!Number.isSafeInteger(max)||max<=0||max!==steps||
          !Number.isSafeInteger(value)||value<0||value>max||(last!==null&&value<=last))return;
        last=value;
        report({value,max,node});
      }else if(['execution_success','execution_error','execution_interrupted'].includes(message.type))stop();
    };
    return stop;
  }catch{stop();}
}
export async function compute(graph,{existing='',onSubmit=async()=>{},onWait=async()=>{},onState=async()=>{},onSample}={}){
  // A resumed prompt has no client session owned by this call.
  if(existing)return pollPrompt(existing,onState);
  // Never clear, interrupt or reset the shared queue for this workbench.
  for(let n=0;!await queueIdle();n++) {if(n===180)throw Error('共享队列 15 分钟未空闲，请稍后恢复');await onWait();await sleep(5000);}
  const clientId=randomUUID();
  let id;
  // Start the optional handshake without waiting for it. Ignore events until
  // /prompt supplies the authoritative ID; only HTTP polling decides success.
  const stop=observeSamples(graph,clientId,()=>id,onSample);
  try{
    id=(await api('/prompt',{prompt:graph,client_id:clientId})).prompt_id;
    if(!id)throw Error('ComfyUI 未返回任务 ID');
    await onSubmit(id);
    return await pollPrompt(id,onState);
  }finally{stop?.();}
}
async function pollPrompt(id,onState){
  const since=Date.now();let absent=0,unreachable=0,lastState='';
  const state=async next=>{if(next!==lastState){lastState=next;await onState(next);}};
  while(Date.now()-since<60*60_000){
    let h,q;
    try{
      h=(await api('/history/'+id))[id];
      if(!h)q=await api('/queue');
      unreachable=0;
    }catch(e){
      if(!['TimeoutError','AbortError','TypeError'].includes(e.name)&&!(e.http>=500||e.http===429))throw e;
      if(++unreachable>=8)throw Error(`ComfyUI 暂时无法查询任务 ${id}；没有重新提交或终止任务，可稍后恢复查看。`);
      await state('reconnect');
      await sleep(2500);
      continue;
    }
    if(h){
      if(h.status?.status_str!=='success'){
        const reason=JSON.stringify(h.status?.messages?.at(-1)??h.status?.status_str??'unknown').slice(-950);
        const error=Error('ComfyUI 任务 '+id+' 失败：'+reason);
        // A timeout, missing history or ambiguous response is not permission to resubmit.
        if(h.status?.status_str==='error')error.failedPrompt=id;
        throw error;
      }
      const clocks=Object.fromEntries(h.status.messages);
      const seconds=(clocks.execution_success?.timestamp-clocks.execution_start?.timestamp)/1000;
      const file=Object.values(h.outputs).flatMap(o=>[...(o.images||[]),...(o.videos||[]),...(o.gifs||[])]).find(x=>x.type==='output');
      if(!file)throw Error(`任务 ${id} 没有输出媒体`);
      return {id,file,seconds:Number.isFinite(seconds)?seconds:null};
    }
    const running=q.queue_running.some(task=>task[1]===id),queued=q.queue_pending.some(task=>task[1]===id);
    const exists=running||queued;
    if(!exists&&++absent>=4)throw Error(`任务 ${id} 不在队列或历史中；不会自动重跑。先检查 ComfyUI 输出目录`);
    if(exists){absent=0;await state(running?'generating':'queued');}
    await sleep(2200);
  }
  throw Error(`任务 ${id} 等待超时；不终止共享队列，可恢复查看`);
}
export async function download(file,dest){
  const r=await fetch(ORIGIN+'/view?'+new URLSearchParams({filename:file.filename,subfolder:file.subfolder||'',type:'output'}),{redirect:'error',signal:AbortSignal.timeout(120000)});
  if(!r.ok||!r.body)throw Error(`ComfyUI 输出文件无法读取 (${r.status})`);
  const temp=dest+'.'+randomUUID()+'.part';
  const handle=await open(temp,'wx');await pipeline(Readable.fromWeb(r.body),handle.createWriteStream());
  await rename(temp,dest);
}
