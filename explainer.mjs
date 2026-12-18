import {MANUSCRIPT_PROFILE} from './profile.mjs';
import {estimateSeconds,manuscriptInput,ruleManuscript} from './manuscript.mjs';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';
import {normalizeGraphic} from './dist/graphic-options.js';

export {EXPLAINER_VERSION};
export const EXPLAINER_LIMITS=Object.freeze({resources:6000,title:48,body:130,source:240});
const kinds=new Set(['host','overlay','board']);
const controls=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
const spoken=s=>/[\p{L}\p{N}]/u.test(s);
const paused=/(?:[，。！？；、：!?;]|(?<!\p{N})[,:]|[,:](?!\p{N})|\.(?=\s|$))\s*/u;
const procedural=/步骤|对比|比较|接下来|\b(?:step\s+(?:one|two|three|[0-9]+)|compare|comparison|versus)\b/iu;
const seconds=s=>Math.round(estimateSeconds(s)*10)/10;

function boundedText(value,max,label,{singleLine=false,allowAngle=false}={}){
  if(value===undefined||value===null)return '';
  if(typeof value!=='string'||controls.test(value)||(!allowAngle&&/[<>]/u.test(value)))throw Error(`${label}须为纯文字`);
  const normalized=value.replace(/\r\n?/gu,'\n').trim();
  const result=singleLine?normalized.replace(/\s+/gu,' '):normalized;
  if(result.length>max)throw Error(`${label}不能超过 ${max} 字`);
  return result;
}

export function planExplainer(raw){
  const input=manuscriptInput({text:raw?.text,language:raw?.language});
  // These notes belong to the editor. Validate their size but never send, fetch,
  // interpret, cite or automatically turn them into claims in this local draft.
  boundedText(raw?.resources,EXPLAINER_LIMITS.resources,'参考资料',{allowAngle:true});
  const {scenes}=ruleManuscript(input);
  return {version:EXPLAINER_VERSION,scenes:scenes.map(({text,language,estimateSeconds},i)=>{
    if(i===0||i===scenes.length-1)return {text,language,kind:'host',title:'',body:'',source:'',estimateSeconds};
    const phrases=text.split(paused).map(p=>p.trim()).filter(p=>spoken(p)&&!/[\p{N}%％]/u.test(p));
    // Suggest only verbatim points or neutral placeholders. Numbers remain
    // in speech: an isolated fragment can strip their units or denominator.
    // An editor can explicitly add sourced figures during scene review.
    const kind=procedural.test(text)?'board':'overlay';
    const title=phrases.find(p=>p.length<=EXPLAINER_LIMITS.title)||(language==='en'?'Key point':'本段要点');
    const body=kind==='board'?(phrases.find(p=>p!==title&&p.length<=EXPLAINER_LIMITS.body)||''):'';
    return {text,language,kind,title,body,source:'',estimateSeconds};
  })};
}

export function validateExplainerStoryboard(raw,{planning=false}={}){
  const limits=MANUSCRIPT_PROFILE;
  if(raw?.version!==EXPLAINER_VERSION||!Array.isArray(raw.scenes)||!raw.scenes.length||raw.scenes.length>limits.maxScenes){
    throw Error(`知识讲解分镜版本无效，或片段数量不在 1–${limits.maxScenes} 之间`);
  }
  const scenes=raw.scenes.map((scene,i)=>{
    const name=`片段 ${i+1}`;
    if(!kinds.has(scene?.kind)||!['zh','en'].includes(scene.language))throw Error(`${name}：请选择支持的画面形式和播讲语言`);
    const text=boundedText(scene.text,limits.maxSceneChars,`${name}台词`);
    // Keep automatic planning conservative, but don't reject a user's script
    // before they can hear or supply their own recording.
    if(!spoken(text)||planning&&estimateSeconds(text)>limits.estimatedMaxSeconds)throw Error(name+'：请填写台词，过长时按自然停顿拆分');
    const title=boundedText(scene.title||scene.graphic?.title,EXPLAINER_LIMITS.title,`${name}画面标题`,{singleLine:true});
    const body=boundedText(scene.body,EXPLAINER_LIMITS.body,`${name}画面说明`,{singleLine:true});
    const source=boundedText(scene.source,EXPLAINER_LIMITS.source,`${name}依据`,{singleLine:true,allowAngle:true});
    if(scene.kind!=='host'&&!spoken(title))throw Error(`${name}：叠层和全屏图解需要画面标题`);
    if(scene.kind==='host'&&scene.graphic!=null)throw Error(name+'：图解请用人物叠层或全屏图解。 / Choose overlay or board for graphics.');
    const graphic=scene.graphic==null?null:normalizeGraphic({...scene.graphic,title},scene.language);
    return {text,language:scene.language,kind:scene.kind,title,body,source,estimateSeconds:seconds(text),...(graphic?{graphic}:{})};
  });
  if(scenes.reduce((n,s)=>n+s.text.length,0)>limits.maxChars)throw Error(`分镜台词总计不能超过 ${limits.maxChars} 字`);
  return {version:EXPLAINER_VERSION,scenes};
}
