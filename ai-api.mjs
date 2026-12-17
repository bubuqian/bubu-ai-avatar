// Transport for planning only. Never log an upstream body, URL or Authorization value.
import {UI_MESSAGES} from './dist/ui-messages.js';
export const DEFAULT_ACTION_MODEL='gpt-6.2-astra';
export const OFFICIAL='https://api.openai.com/v1';
const protocols=['auto','responses','chat','compat','lmstudio'];
const efforts=['none','minimal','low','medium','high','xhigh','max','off','on'];
const validId=s=>typeof s==='string'&&/^[\p{L}\p{N}_][\p{L}\p{N}_+.:/@-]{0,191}$/u.test(s);
function fail(name){
  const uiId='ai.'+name;
  throw Object.assign(Error(UI_MESSAGES[uiId]?.zh||'AI 接口未能完成请求'),{uiId});
}
export function endpoint(raw){
  const input=(raw.baseUrl??OFFICIAL);
  if(typeof input!=='string'||input.length>512||!/^https?:\/\/[^/?#]+(?:\/[a-z0-9_.~/-]*)?$/iu.test(input.trim())
    ||/[\s\\@?#%]|\/\.\.?(?:\/|$)/u.test(input.trim()))fail('badUrl');
  let url;
  try{url=new URL(input.trim());}catch{fail('badUrl');}
  const {hostname:host,origin}=url;
  const local=/^(?:localhost|127\..+|10\..+|192\.168\..+|172\.(?:1[6-9]|2\d|3[01])\..+|\[::1\]|\[f[cd][0-9a-f]{2}:.*\])$/iu.test(host)
    &&(!host.includes('.')||/^\d+\.\d+\.\d+\.\d+$/u.test(host));
  if((url.protocol!=='https:'&&!local)||/^(?:0\.|169\.254\.|\[fe[89ab]|\[::ffff:)/iu.test(host))fail('badUrl');
  const path=url.pathname.replace(/\/+$/u,'').replace(/^\/api\/v1\/chat$/u,'/api/v1').replace(/\/(?:models|chat\/completions|responses)$/u,'')||'/v1';
  // Public gateways also use /api/v1. That path alone doesn't imply LM Studio.
  const native=local&&path==='/api/v1';
  const base=origin+path;
  const official=base===OFFICIAL;
  const key=typeof raw.key==='string'?raw.key.trim():'';
  if((!key&&official)||key.length>2048||/[^\x21-\x7e]/u.test(key))fail('badKey');
  const protocol=raw.apiProtocol??'auto';
  if(!protocols.includes(protocol))fail('badProtocol');
  return {base,key,official,local,native,protocol,studioBase:origin+'/api/v1'};
}

async function request(url,key,fetcher,body){
  const headers={Accept:'application/json'};
  if(key)headers.Authorization='Bearer '+key;
  if(body)headers['Content-Type']='application/json';
  const opts={method:body?'POST':'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(body?240000:10000),
    headers,...(body?{body:JSON.stringify(body)}:{})};
  let res;
  try{res=await fetcher(url,opts);}
  catch(e){fail(e.name==='TimeoutError'?'timeout':'network');}
  if(!res.ok){
    await res.body?.cancel?.().catch(()=>{});
    fail(({400:'incompatible',401:'auth',403:'forbidden',404:'missing',405:'missing',422:'incompatible',429:'limit'})[res.status]||'upstream');
  }
  try{
    if(!res.body)return await res.json();
    let total=0;
    const chunks=[];
    for await(const chunk of res.body){
      total+=chunk.length;
      if(total>4*1024*1024)fail('invalidReply');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }catch(e){fail(e.name==='TimeoutError'?'timeout':'invalidReply');}
}

function hints(id){
  // A conservative subset for recognizable IDs. Do not present these as verified endpoint capabilities.
  const family=id.toLowerCase().replace(/^openai\//u,'');
  if(/^gpt-6\.3-astra\b/u.test(family))return ['low','medium','high','xhigh','max'];
  if(/^gpt-6(?:\.|-(?:astra|sol))/u.test(family))return ['low','medium','high','xhigh'];
  if(/^gpt-5\.[2-9]\b/u.test(family))return ['none','low','medium','high','xhigh'];
  if(/^gpt-5\.1\b/u.test(family))return ['none','low','medium','high'];
  if(/^gpt-5(?:$|-(?:mini|nano|\d))/u.test(family))return ['minimal','low','medium','high'];
  if(/^(?:o[34]\b|gpt-oss-)/u.test(family))return ['low','medium','high'];
  return [];
}
export function catalogRows(data,{native=false,key=''}={}){
  const rows=Array.isArray(data)?data:data?.data??data?.models;
  if(!Array.isArray(rows))fail('invalidReply');
  const models=new Map();
  for(const row of rows){
    if(!row||typeof row!=='object'||['embedding','decision','reranker'].includes(row.type))continue;
    const id=row.id??row.key;
    if(!validId(id)||models.has(id)||(key&&id.includes(key))||/(?:^|\/)(?:text-embedding-|whisper-|tts-|dall-e-|gpt-image-|omni-moderation-)/iu.test(id))continue;
    const r=row.capabilities?.reasoning??row.reasoning;
    const choices=r?.allowed_options??r?.efforts??row.supported_reasoning_efforts??row.supportedReasoningEfforts
      ??row.reasoning_efforts??row.reasoning_effort?.enum??row.capabilities?.reasoning_efforts;
    const known=Array.isArray(choices)||native||r===false||row.supports_reasoning===false;
    const allowed=Array.isArray(choices)?choices.map(v=>v?.reasoningEffort??v?.id??v).filter(v=>efforts.includes(v)):[];
    const options=known?[...new Set(allowed)]:hints(id);
    const def=r?.default??row.default_reasoning_effort??row.defaultReasoningEffort;
    models.set(id,{id,efforts:options,confidence:known?'reported':options.length?'hint':'unknown',
      ...(options.includes(def)?{defaultEffort:def}:{}),isDefault:row.is_default===true||row.isDefault===true,
      ...(native?{loaded:Boolean(row.loaded_instances?.length)}:{})});
    if(models.size>=2000)break;
  }
  return [...models.values()];
}

export async function apiCatalog(raw,fetcher=fetch){
  const {base,key,local,native,protocol,studioBase}=endpoint(raw);
  // Only query LM Studio's native path on its conventional LAN port, or on explicit selection.
  const lm=protocol==='lmstudio'||(native&&protocol==='auto');
  const detect=lm||(protocol==='auto'&&local&&new URL(base).port==='1234'&&base.endsWith(':1234/v1'));
  if(detect){
    try{
      const data=await request(studioBase+'/models',key,fetcher);
      if(Array.isArray(data?.models)){
        const models=catalogRows(data,{native:true,key});
        if(models.length)return {models,source:'lmstudio'};
      }
      if(lm)fail('noModels');
    }catch(e){
      if(lm||!['ai.missing','ai.invalidReply','ai.incompatible'].includes(e.uiId))throw e;
    }
  }
  const models=catalogRows(await request(base+'/models',key,fetcher),{key});
  if(!models.length)fail('noModels');
  return {models,source:'api'};
}

export function structuredApiRequest(input,model,{instructions,schema,name,maxOutput=1200},effort){
  if(!validId(model))fail('badModel');
  const chosen=effort??(model.startsWith('gpt-6')?'low':'default');
  return {model,instructions,input:JSON.stringify(input),store:false,max_output_tokens:maxOutput,
    ...(chosen==='default'?{}:{reasoning:{effort:chosen}}),
    text:{format:{type:'json_schema',name,strict:true,schema}}};
}
export function responseText(data){
  if(data?.status==='incomplete'||data?.choices?.[0]?.finish_reason==='length'||data?.stats?.stop_reason==='max_predicted_tokens')fail('incomplete');
  const chat=data?.choices?.[0]?.message;
  const messages=Array.isArray(data?.output)?data.output.filter(m=>m?.type==='message'):[];
  const blocks=messages.flatMap(m=>m.content||[]);
  if(chat?.refusal||blocks.some(c=>c?.type==='refusal'))fail('refused');
  const content=chat?.content??blocks.map(c=>typeof c==='string'?c:c?.type==='output_text'?c.text:'').filter(Boolean).join('\n');
  if(typeof content!=='string'||!content.trim())fail('invalidReply');
  // Some local instruct models wrap the entire JSON object in a Markdown fence.
  // Do not search arbitrary prose for an object or attempt to repair its contents.
  return content.trim().replace(/^```(?:json)?\s*(\{[\s\S]*\})\s*```$/iu,'$1');
}

export async function viaApi(input,raw,fetcher,envelope,images=[]){
  const {base,key,official,native,protocol,studioBase}=endpoint(raw);
  const model=raw.model||(official?DEFAULT_ACTION_MODEL:'');
  if(!validId(model)||(key&&model.includes(key)))fail('badModel');
  // Preserve the previous low setting only for old clients that didn't send the field.
  const effort=raw.apiEffort??(official&&model.startsWith('gpt-6')?'low':'default');
  if(effort!=='default'&&!efforts.includes(effort))fail('badEffort');
  const route=protocol!=='auto'?protocol:native?'lmstudio':official||/\/responses\/?$/u.test(raw.baseUrl||'')?'responses':'chat';
  const {instructions,schema,name,maxOutput=1200}=envelope;
  const graphicRules=name==='avatar_presentation'?
    '\nFor every graphic always include kind, title, summary, unit, animation and items. For non-original graphics use a nonempty title (max 38 characters), summary (max 84), unit (max 12) and 0 to 4 items with a nonempty label (max 22) and a value string (max 22). Use empty strings for unused fields, not null or omitted keys. No newlines, angle brackets, braces or backslashes in displayed strings. Use exact short source quotes.':'';
  const guided=instructions+graphicRules+'\nReturn only one JSON object, with no Markdown or commentary. Required JSON Schema:\n'+JSON.stringify(schema);
  const options=effort==='default'?{}:{reasoning_effort:effort};
  const limit=['high','xhigh','max','on'].includes(effort)?maxOutput+4096:maxOutput;
  let url,body;
  if(route==='responses'){
    url=base+'/responses';
    body=structuredApiRequest(input,model,{...envelope,maxOutput:limit},effort);
  }else if(route==='lmstudio'){
    if(effort!=='default'&&!['low','medium','high','on','off'].includes(effort))fail('badEffort');
    url=studioBase+'/chat';
    body={model,system_prompt:guided,input:JSON.stringify(input),store:false,max_output_tokens:limit,
      ...(effort==='default'?{}:{reasoning:effort})};
  }else{
    url=base+'/chat/completions';
    body={model,messages:[{role:'system',content:route==='compat'?guided:instructions},{role:'user',content:JSON.stringify(input)}],
      ...(official?{max_completion_tokens:limit,store:false}:{max_tokens:limit}),...options,
      ...(route==='compat'?{}:{response_format:{type:'json_schema',json_schema:{name,schema,strict:true}}})};
  }
  // Only the director supplies frames, out of band. Never retry a visual
  // review as a text-only request or route it to a different endpoint.
  if(images.length){
    if(route==='lmstudio')fail('visionUnsupported');
    const urls=images.map(jpeg=>'data:image/jpeg;base64,'+jpeg.toString('base64'));
    if(route==='responses'){
      body.input=[{role:'user',content:[{type:'input_text',text:body.input},
        ...urls.map(image_url=>({type:'input_image',image_url,detail:'auto'}))]}];
    }else{
      const user=body.messages[1];
      user.content=[{type:'text',text:user.content},...urls.map(url=>({type:'image_url',image_url:{url}}))];
    }
  }
  let data;
  try{data=await request(url,key,fetcher,body);}
  catch(error){
    if(images.length&&error.uiId==='ai.incompatible')fail('visionUnsupported');
    throw error;
  }
  return {text:responseText(data),engine:[official?'OpenAI API':'API',model,effort==='default'?'':effort].filter(Boolean).join(' · '),protocol:route};
}
