import {setText,t,uiLocale} from './ui-language.js';

const field=name=>document.getElementById('update-'+name);
const endpoint='/api/studio/updates';
const copy=(key,args)=>t('updates.'+key,args);
const version=value=>typeof value==='string'&&/^\d+\.\d+\.\d+(?:-rc\.\d+)?$/u.test(value);
const next={ask:'nextAsk',auto:'nextAuto',off:'nextOff'};
function describe(data){
  if(!data.supported)return copy('unsupported');
  if(data.status==='available'&&version(data.available))
    return copy('available',{version:data.available})+' '+copy(next[data.mode]);
  if(['current','offline','unverified','failed','updated','deferred'].includes(data.status))
    return copy(data.status);
  return '';
}
function details(data){
  const parts=[];
  if(version(data.installed))parts.push(copy('version',{version:data.installed}));
  if(data.checkedAt&&Number.isFinite(Date.parse(data.checkedAt))){
    const date=new Date(data.checkedAt).toLocaleString(uiLocale(),{dateStyle:'medium',timeStyle:'short'});
    parts.push(copy('checked',{date}));
  }
  return parts.join(' · ');
}

// Never use the project-scoped request helper or persist an update token in the browser.
// Opening Settings reads a local snapshot only. Only an explicit click requests a remote check.
export function mountUpdateSettings(instance){
  const mode=field('mode'),interval=field('interval'),button=field('check'),status=field('status');
  let data=null,busy=false;
  function paint(message=''){
    const supported=Boolean(data?.supported);
    field('controls').hidden=!supported;
    field('note').hidden=!supported;
    if(supported&&message!=='saving'){
      mode.value=data.mode;
      interval.value=String(data.intervalDays);
    }
    setText(field('note'),()=>copy(mode.value==='off'?'manualNote':'note'));
    mode.disabled=busy||!supported;
    interval.disabled=mode.disabled||mode.value==='off';
    button.hidden=Boolean(data&&!supported);
    button.disabled=busy||message==='foreign';
    setText(button,()=>copy(data||busy?'check':'retry'));
    setText(field('version'),()=>data?details(data):'');
    status.classList.toggle('error',['error','foreign'].includes(message)||
      (!message&&['offline','unverified','failed'].includes(data?.status)));
    setText(status,()=>message==='saved'?[copy('saved'),describe(data)].filter(Boolean).join(' '):
      message?copy(message):describe(data));
  }
  async function request(action){
    if(busy)return;
    const body=action?{action,instance,token:data.token}:null;
    if(action==='configure'){
      if(mode.value==='auto'&&data.mode!=='auto'&&!window.confirm(copy('confirm'))){
        mode.value=data.mode;
        return;
      }
      Object.assign(body,{mode:mode.value,intervalDays:Number(interval.value)});
    }
    busy=true;
    let message='';
    try{
      paint(action==='configure'?'saving':action==='check'?'checking':'reading');
      const response=await fetch(endpoint,{cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(action==='check'?20000:6000),
        ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
      if(!response.ok)throw Error();
      const result=await response.json();
      if(result?.instance!==instance){
        data=null;message='foreign';return;
      }
      if(typeof result.supported!=='boolean'||(result.supported&&(!Object.hasOwn(next,result.mode)||
        ![1,7,30].includes(result.intervalDays)||!result.token)))throw Error();
      data=result;
      if(action==='configure')message='saved';
    }catch{
      // A failed POST can still have reached the server. Require a fresh GET before another change.
      data=null;message='error';
    }finally{
      busy=false;paint(message);
    }
  }
  mode.onchange=interval.onchange=()=>request('configure');
  button.onclick=()=>request(data?'check':null);
  field('settings').hidden=false;
  document.getElementById('open-settings').addEventListener('click',()=>request());
  if(document.getElementById('app-settings').open)void request();
}
