import {setText,t,bindAttr} from './ui-language.js';
const $=id=>document.getElementById('director-'+id);
const OFFICIAL='https://api.openai.com/v1';
const pref='avatar-studio-';
const read=(key,fallback='')=>{try{return localStorage.getItem(pref+key)??fallback;}catch{return fallback;}};
const remember=(key,value)=>{try{localStorage.setItem(pref+key,value);}catch{}};
const option=(select,value,copy)=>{
  const opt=document.createElement('option');
  opt.value=value;
  setText(opt,copy);
  select.add(opt);
};
const supportedId=id=>/^[\p{L}\p{N}_][\p{L}\p{N}_+.:/@-]{0,191}$/u.test(id);
const safeUrl=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!/[?#@%\\\s]/u.test(s);}catch{return false;}};
const effortCopy=id=>['on','off'].includes(id)?t('ai.'+id):id;
const MANUAL=':manual';
const overrides=['none','minimal','low','medium','high','xhigh','max'];
export function directorRequest({provider,key,model,baseUrl,apiEffort,apiProtocol,codexEffort,codexModel}){
  if(provider==='rules')return {provider};
  return provider==='api'?{provider,key,model,baseUrl,apiEffort,apiProtocol}:{provider,codexModel,codexEffort};
}

export function mountAISettings({request,changed,defaultModel}){
  const dialog=document.getElementById('app-settings');
  const mode=$('mode'),base=$('base-url'),token=$('key'),manual=$('model'),protocol=$('protocol');
  const refresh=$('refresh'),test=$('test'),status=$('status');
  let current=0,timer,loading=false,testing=false;
  const cli={model:$('codex-model'),effort:$('codex-effort'),rows:[],source:'cli'};
  const api={model:$('api-model'),effort:$('api-effort'),rows:[],source:''};
  const connection=()=>mode.value==='api'?api:cli;
  const address=()=>base.value.trim();
  const official=()=>address().replace(/\/+$/u,'')===OFFICIAL;
  const configured=()=>mode.value==='api'?safeUrl(address())&&(!official()||!!token.value.trim()):mode.value==='codex';
  const modelId=()=>api.model.value===MANUAL?manual.value.trim():api.model.value;
  const effectiveProtocol=()=>protocol.value==='auto'&&api.source==='lmstudio'?'lmstudio':protocol.value;
  function config(){
    if(mode.value==='rules')return {reason:'已关闭 AI，使用本地规则'};
    if(mode.value==='codex'){
      const codexModel=cli.model.value,codexEffort=cli.effort.value;
      return {provider:'codex',codexModel,codexEffort,label:['Codex CLI',codexModel,codexEffort==='default'?'':codexEffort].filter(Boolean).join(' · ')};
    }
    if(!safeUrl(address()))return {reason:t('ai.badUrl')};
    if(official()&&!token.value.trim())return {reason:'未填 API Key，使用本地规则'};
    const model=modelId()||(official()?defaultModel():'');
    if(!supportedId(model))return {reason:t('ai.badModel')};
    return {provider:'api',baseUrl:address(),key:token.value.trim(),model,apiProtocol:effectiveProtocol(),
      apiEffort:api.effort.value,label:'API · '+model};
  }
  const selected=c=>{
    const id=c===cli?c.model.value:modelId()||(official()?defaultModel():'');
    return c.rows.find(r=>id?r.id===id:c===cli&&r.isDefault);
  };
  function renderEfforts(c,previous){
    const row=selected(c);
    const fallback=c===cli?['low','medium','high','xhigh']:effectiveProtocol()==='lmstudio'?['off','on','low','medium','high']:overrides;
    const ids=row&&row.confidence!=='unknown'?row.efforts:[...fallback];
    // Keep a previously selected level during discovery; a returned list is authoritative.
    if(!c.rows.length&&!ids.includes(previous)&&
      (c===cli?[...overrides,'ultra','persistent']:[...overrides,'off','on']).includes(previous))ids.push(previous);
    const def=row?.defaultEffort;
    c.effort.replaceChildren();
    option(c.effort,'default',()=>t('ai.default')+(def?' · '+effortCopy(def):''));
    for(const id of ids)option(c.effort,id,()=>effortCopy(id));
    if(ids.includes(previous))c.effort.value=previous;
    c.effort.disabled=!ids.length;
  }
  function renderModels(c,wanted,effort){
    const list=c.model;
    list.replaceChildren();
    if(c===cli){
      const def=c.rows.find(row=>row.isDefault);
      option(list,'',()=>t('ai.default')+(def?' · '+def.id:''));
    }else{
      option(list,'',()=>official()?t('ai.default')+' · '+(defaultModel()||'OpenAI'):t('ai.choose'));
    }
    for(const row of c.rows)option(list,row.id,()=>row.id+(row.loaded?' · '+t('ai.loaded'):''));
    if(c===api)option(list,MANUAL,()=>t('ai.manual'));
    if(wanted&&supportedId(wanted)&&!c.rows.some(row=>row.id===wanted)){
      // Preserve a stored selection even before discovery. Don't silently switch to another model.
      if(c===cli)option(list,wanted,()=>wanted+(c.rows.length?' · '+t('ai.unlisted'):''));
      else{manual.value=wanted;wanted=MANUAL;}
    }
    if(wanted&&Array.from(list.options).some(o=>o.value===wanted))list.value=wanted;
    if(c===api)$('manual').hidden=list.value!==MANUAL;
    renderEfforts(c,effort);
  }
  const note=()=>{
    if(mode.value==='rules')return t('ai.rulesNote');
    if(mode.value==='codex')return t(cli.rows.length&&cli.model.value&&!selected(cli)?'ai.missingCli':
      ['ultra','persistent'].includes(cli.effort.value)?'ai.special':'ai.cliNote2');
    const row=selected(api);
    if(row?.confidence==='hint')return t('ai.hint');
    if(row?.confidence==='unknown'||(!row&&(modelId()||official())))return t('ai.unknown');
    if(row&&!row.efforts.length)return t('ai.noEffort');
    return '';
  };
  function show(){
    $('codex-settings').hidden=mode.value!=='codex';
    $('api-settings').hidden=mode.value!=='api';
    $('checks').hidden=mode.value==='rules';
    $('lan').hidden=!/^http:\/\//iu.test(address());
    setText($('mode-note'),note);
    refresh.disabled=testing||loading||!configured();
    test.disabled=testing||loading||!!config().reason;
    $('clear').disabled=!token.value;
  }
  function say(copy='',bad=false){
    status.classList.toggle('error',bad);
    setText(status,copy);
  }
  function save(){
    remember('director-mode',mode.value);
    remember('codex-model',cli.model.value);
    remember('codex-effort',cli.effort.value);
    if(mode.value==='api'&&safeUrl(address())){
      const id=modelId();
      remember('ai-api-settings',JSON.stringify({url:address(),protocol:protocol.value,
        model:supportedId(id)&&id!==token.value?id:'',effort:api.effort.value,source:api.source}));
    }
  }
  function invalidate(){
    current++;
    clearTimeout(timer);
    loading=false;
    say();
    show();
    changed();
  }
  function update(){invalidate();save();}
  function defer(){
    if(configured()&&dialog.open)timer=setTimeout(discover,500);
  }
  async function discover(){
    clearTimeout(timer);
    if(!configured()||testing)return;
    const c=connection(),id=++current;
    loading=true;show();say(()=>t('ai.discovering'));
    try{
      const data=await request('/api/ai/models',{provider:mode.value,...(c===api?{
        baseUrl:address(),key:token.value.trim(),apiProtocol:protocol.value}:{})});
      if(id!==current)return;
      const before=config();
      const wanted=c===cli?cli.model.value:modelId();
      c.source=data.source;c.rows=data.models;
      renderModels(c,wanted,c.effort.value);
      const after=config();
      if(['model','codexModel','apiProtocol','apiEffort','codexEffort'].some(k=>before[k]!==after[k]))changed();
      save();
      say(()=>t('ai.found',{n:data.models.length,source:({cli:'Codex CLI',api:'API',lmstudio:'LM Studio'})[data.source]||'API'}));
    }catch(e){if(id===current)say(()=>e.message,true);}
    finally{if(id===current){loading=false;show();}}
  }
  async function check(){
    clearTimeout(timer);
    if(testing||loading||config().reason)return;
    const id=++current;
    testing=true;show();say(()=>t('ai.testing'));
    try{
      const result=await request('/api/ai/test',directorRequest(config()));
      if(id===current)say(()=>t('ai.success',{engine:result.engine}));
    }catch(e){if(id===current)say(()=>e.message,true);}
    finally{testing=false;show();}
  }
  const savedMode=read('director-mode');
  // An external agent needs no provider in the browser. Preserve existing choices.
  mode.value=['api','codex','rules'].includes(savedMode)?savedMode:'rules';
  let saved={};
  try{const s=JSON.parse(read('ai-api-settings'));if(s&&typeof s.url==='string'&&safeUrl(s.url))saved=s;}catch{}
  base.value=saved.url||OFFICIAL;
  if(Array.from(protocol.options).some(o=>o.value===saved.protocol))protocol.value=saved.protocol;
  api.source=saved.source==='lmstudio'?'lmstudio':'';
  renderModels(cli,read('codex-model'),read('codex-effort'));
  renderModels(api,saved.model,saved.effort);
  bindAttr(manual,'placeholder',()=>t('ai.manual'));
  function open(){
    dialog.showModal();
    renderModels(api,modelId()||api.model.value,api.effort.value);
    show();
    if(!testing&&!loading&&!connection().rows.length&&(mode.value==='codex'||token.value))void discover();
  }
  document.getElementById('open-settings').onclick=open;
  dialog.addEventListener('close',()=>clearTimeout(timer));
  mode.onchange=()=>{
    update();
    if(!connection().rows.length&&(mode.value==='codex'||token.value))void discover();
  };
  base.oninput=()=>{
    const hadToken=!!token.value;
    token.value='';api.rows=[];api.source='';manual.value='';
    renderModels(api,'','default');
    update();
    if(hadToken)say(()=>t('ai.changed'));
    // Do not contact a new server without a token until the address is committed.
  };
  base.onchange=()=>{if(!token.value)defer();};
  token.oninput=()=>{
    api.rows=[];
    renderModels(api,modelId(),api.effort.value);
    invalidate();
    if(token.value.trim())defer();
  };
  $('clear').onclick=()=>{token.value='';token.oninput();token.focus();};
  protocol.onchange=()=>{
    api.rows=[];api.source='';
    renderModels(api,modelId(),api.effort.value);
    update();defer();
  };
  for(const c of [api,cli]){
    c.model.onchange=()=>{
      if(c===api)$('manual').hidden=api.model.value!==MANUAL;
      renderEfforts(c,'default');update();
    };
    c.effort.onchange=update;
  }
  manual.oninput=()=>{renderEfforts(api,'default');update();};
  refresh.onclick=discover;
  test.onclick=check;
  show();
  return {config};
}
