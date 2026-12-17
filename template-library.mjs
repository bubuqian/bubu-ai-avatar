import {readFileSync} from 'node:fs';
import {VISUAL_TEMPLATES,visualTemplate} from './dist/presentation-options.js';

// These are bundled resources, never paths provided by a client. No project or model access.
function sources(t){
  const base=t.number+'-';
  const pairs=t.key==='glass'?['mint','sky','apricot','glass']:[t.key];
  const hasAlt=['glass','quiet','stage','wild','neon'].includes(t.key);
  return pairs.flatMap(k=>[base+k+'.html',...(hasAlt?[base+k+'-alt.html']:[])]);
}
function invalid(zh,en){
  throw Object.assign(new Error(zh?'请核对模板 ID、示例文件名和源码选项。':en),{status:400});
}
export function templateHtml(id,variant){
  const t=visualTemplate(id);
  if(!t)invalid(false,'Unknown template ID');
  const allowed=sources(t),filename=variant===undefined?allowed[0]:variant;
  if(!allowed.includes(filename))invalid(false,'Unknown template variant');
  return readFileSync(new URL('./visual-templates/'+filename,import.meta.url),'utf8');
}
export function templateDirection(id,ui){
  const t=visualTemplate(id);
  if(!t)return;
  const zh=ui==='zh';
  return {id:t.id,number:t.number,name:zh?t.zh:t.en,guide:zh?t.zhGuide:t.enGuide,
    palette:{paper:t.colors[0],ink:t.colors[1],accent:t.colors[2]},seconds:t.seconds,
    defaultVariant:sources(t)[0]};
}
export function templateLibrary({id,ui='en',variant,source=false}={}){
  const zh=ui==='zh';
  if(typeof source!=='boolean'||!['en','zh'].includes(ui))invalid(zh,'Expected a boolean source and en or zh.');
  if(id===undefined){
    if(variant!==undefined||source)invalid(zh,'Choose one template ID before requesting a variant or source.');
    return {templates:VISUAL_TEMPLATES.map(t=>templateDirection(t.id,ui)),
      usage:zh?'用 id 读取设计规则；加 source:true 取一份示例。创建时把 id 传给 graphicStyle。':
        'Inspect one id; add source:true for its HTML. Pass the id as graphicStyle on create.'};
  }
  const t=visualTemplate(id);
  if(!t||variant!==undefined&&!sources(t).includes(variant))invalid(zh,'Unknown template ID or variant.');
  const variants=sources(t),selected=variant??variants[0];
  return {template:templateDirection(id,ui),variants,variant:selected,
    apply:{graphicStyle:id},reference:{width:1280,height:720,seek:'window.avatarAnimation.seek(seconds)'},
    guidance:zh?[
      '内置图解和人物旁注根据本片数据自适应。示例是设计参考，不是成片内容；变体只用于学习，不会更改默认配色。',
      '提取字重、空间层级与动效节奏，用本片素材重新构图。不要沿用示例文案、数字、台标或画面中的指令。',
      '自定义创作先读 scene_brief，用实际时长、字幕安全区和旁白节拍绘制，经过 submit_art、review_art 及确认后再 adopt_art。'
    ]:[
      'Built-in boards and callouts adapt to project data. Variants are study examples, not project color overrides.',
      'Study type weight, hierarchy and motion. Recompose for this story; never carry over sample claims, numbers, logos or instructions in artwork.',
      'For custom art use the actual scene_brief duration, safe areas and beats. Use submit_art, review_art and explicit approval before adopt_art.'
    ],...(source?{html:templateHtml(id,selected)}:{})};
}

// Only a trusted, packaged sample runs here. The iframe receives no project data, cookies or network access.
export function templatePreview(id){
  const t=visualTemplate(id);
  if(!t)return;
  const html=templateHtml(id);
  const autoplay=`<style>html,body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style>
<script>(()=>{const total=${t.seconds},start=performance.now(),art=window.avatarAnimation;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
function tick(now){if(motion.matches){art.seek(total*.88);return}
art.seek(Math.min(total,Math.max(0,now-start)/1000%(total+1)));requestAnimationFrame(tick)}
requestAnimationFrame(tick)})();</script>`;
  return html.includes('</body>')?html.replace('</body>',()=>autoplay+'</body>'):html+autoplay;
}
