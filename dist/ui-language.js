import {UI_MESSAGES} from './ui-messages.js';

const storageKey='avatar-studio.ui-language.v1';
const supported=value=>value==='en'?'en':'zh';
function savedLanguage(){
  // Shared imports also run in Node, where localStorage is not the browser preference.
  try{const saved=globalThis.window?.localStorage?.getItem(storageKey);return saved==='en'||saved==='zh'?saved:null;}catch{return null;}
}
let personalLanguage=savedLanguage();
let language=personalLanguage||'zh';
const copyKeys=new Map(Object.entries(UI_MESSAGES).map(([key,message])=>[message.zh,key]));
const live=new WeakMap();
export const uiLanguage=()=>language;
export const uiLocale=()=>language==='en'?'en-US':'zh-CN';
export const keyForCopy=copy=>copyKeys.get(copy);
export function t(key,params={},fallback=''){
  const text=UI_MESSAGES[key]?.[language]??fallback;
  return text.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/gu,(token,name)=>Object.hasOwn(params,name)?String(params[name]??''):token);
}
// Only pass application-owned copy to this helper, not project names or generated text.
export const uiCopy=source=>t(keyForCopy(source),{},source??'');
export function jobStep(job){
  if(!job)return '';
  const params=job.stepArgs||{};
  const step=job.step||'';
  const id=job.stepId;
  if(UI_MESSAGES[id])return t(id,{...params,...(id==='jobs.qualityPending'?{suffix:params.previous?t('jobs.qualityPrevious'):''}:{}),
    ...(id==='jobs.audioBatchStep'?{label:t(params.labelId,{},params.label)}:{})});
  if(language==='zh')return step;
  const known=keyForCopy(step);
  if(known)return t(known);
  const phases={reference:'jobs.loadPhoto',waiting:'jobs.waiting',queued:'jobs.queued',saving:'jobs.saveMedia',reconnect:'jobs.reconnect'};
  const states={done:'jobs.done',error:'jobs.errorState',paused:'jobs.errorState',review:'jobs.reviewState',running:'jobs.running'};
  return t(phases[job.phase]||states[job.status],{},step);
}
export function apiError(body={},status){
  const original=typeof body?.error==='string'?body.error:'';
  const key=body?.errorId;
  const error=Error(original||String(status||''));
  error.status=status;
  error.diagnostic=original;
  error.uiText=()=>UI_MESSAGES[key]?t(key,body.errorArgs||{}):
    language==='zh'&&original?original:t('errors.request')+(status?' (HTTP '+status+')':'')+
      (original?' · '+t('errors.originalDiagnostic')+': '+original:'');
  Object.defineProperty(error,'message',{get:error.uiText,configurable:true});
  return error;
}
function updateLive(el){
  for(const writer of live.get(el)?.values()||[])writer(el);
}
export function bindView(el,writer,slot='view'){
  const bindings=live.get(el)||new Map();
  bindings.set(slot,writer);
  live.set(el,bindings);
  el.setAttribute('data-i18n-live','');
  writer(el);
  return el;
}
export function setText(el,value){
  if(!el)return el;
  if(typeof value==='function'){
    const own=Array.from(el.childNodes).find(node=>node.nodeType===Node.TEXT_NODE)||el.appendChild(document.createTextNode(''));
    return bindView(el,node=>{if(own.parentNode===node){const next=String(value()??'');if(own.data!==next)own.data=next;}},'text');
  }
  const slots=live.get(el);slots?.delete('text');
  if(!slots?.size){live.delete(el);el.removeAttribute('data-i18n-live');}
  el.textContent=value??'';
  return el;
}
export function bindCopy(el,source){
  const key=keyForCopy(source);
  return setText(el,key?()=>t(key):source);
}
export function bindAttr(el,name,value){return bindView(el,node=>{node.setAttribute(name,value());},'attr:'+name);}
export function copyBoundText(target,source){
  return setText(target,()=>{updateLive(source);return source.textContent;});
}
export function uiOption(source,value){
  const option=document.createElement('option');
  option.value=value;
  return bindCopy(option,source);
}
export function paintStatic(root){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_COMMENT);
  for(let tag=walker.nextNode();tag;tag=walker.nextNode()){
    const marker=/^i18n:([\w.-]+)$/u.exec(tag.data);
    const target=tag.nextSibling;
    if(!marker||target?.nodeType!==Node.TEXT_NODE)continue;
    const source=UI_MESSAGES[marker[1]]?.zh;
    if(!source)continue;
    const [,before,after]=/^(\s*)[\s\S]*?(\s*)$/u.exec(target.data);
    target.data=before+t(marker[1])+after;
  }
  for(const node of root.querySelectorAll('[data-i18n-placeholder],[data-i18n-aria-label],[data-i18n-alt],[data-i18n-title]')){
    for(const attr of ['placeholder','aria-label','alt','title']){
      const key=node.getAttribute('data-i18n-'+attr);
      if(key&&UI_MESSAGES[key])node.setAttribute(attr,t(key));
    }
  }
  for(const template of root.querySelectorAll('template'))paintStatic(template.content);
}
export function selectUiLanguage(value,{remember=true}={}){
  const newLanguage=supported(value);
  language=newLanguage;
  if(remember){
    personalLanguage=newLanguage;
    try{globalThis.window?.localStorage?.setItem(storageKey,newLanguage);}catch{}
  }
  if(typeof document==='undefined')return;
  document.documentElement.lang=uiLocale();
  document.title=t('app.title');
  paintStatic(document);
  document.querySelectorAll('[data-i18n-live]').forEach(updateLive);
  document.querySelectorAll('[data-ui-language]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.uiLanguage===language)));
  document.dispatchEvent(new Event('avatar-ui-language'));
}
export function useSetupUiLanguage(value){
  if(!personalLanguage&&(value==='en'||value==='zh')&&value!==language)selectUiLanguage(value,{remember:false});
}
export function installUiLanguage(){
  selectUiLanguage(language,{remember:false});
  document.querySelectorAll('[data-ui-language]').forEach(button=>button.addEventListener('click',()=>selectUiLanguage(button.dataset.uiLanguage)));
}
