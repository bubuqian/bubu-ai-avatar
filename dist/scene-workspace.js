import {bindAttr,setText,t} from './ui-language.js';

export const SCENE_TABS=Object.freeze(['dialogue','audio','performance','visual','captions','preview']);
export const sceneNumber=index=>String(index+1).padStart(2,'0');
export const excerpt=(value,limit=90)=>{
  const line=String(value||'').trim().replace(/\s+/gu,' '),chars=Array.from(line);
  return chars.length>limit?chars.slice(0,limit-1).join('')+'…':line;
};
export function releasePlayback(root){
  for(const element of root.querySelectorAll('video,audio')){
    if(!element.hasAttribute('src'))continue;
    element.pause();element.removeAttribute('src');element.load();
  }
}
export function previewControl(parent,url,mime){
  const start=setText(document.createElement('button'),()=>t('timeline.loadPreview'));
  start.type='button';start.className='secondary';
  start.onclick=()=>{
    const player=document.createElement(mime);player.controls=true;player.preload='none';
    if(mime==='video')player.playsInline=true;
    player.src=url;start.replaceWith(player);player.focus();void player.play().catch(()=>{});
  };
  parent.append(start);
}
export function mountSceneTabs(row,initial,onChange){
  const tabs=document.createElement('div'),panels={};
  tabs.className='scene-editor-tabs';tabs.setAttribute('role','tablist');bindAttr(tabs,'aria-label',()=>t('timeline.editorTabs'));
  const move=(target,selector)=>{const el=row.querySelector(selector);if(el)target.append(el);};
  const controls={};
  for(const key of SCENE_TABS){
    const panel=document.createElement('div'),control=document.createElement('button');
    panel.id=`scene-editor-${key}`;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',panel.id+'-tab');panel.dataset.scenePanel=key;
    control.id=panel.id+'-tab';control.type='button';control.setAttribute('role','tab');control.setAttribute('aria-controls',panel.id);control.dataset.sceneTab=key;
    setText(control,()=>t('timeline.tab.'+key));control.onclick=()=>select(key);
    control.onkeydown=(event)=>{
      const i=SCENE_TABS.indexOf(key),next={ArrowLeft:SCENE_TABS[(i+SCENE_TABS.length-1)%SCENE_TABS.length],ArrowRight:SCENE_TABS[(i+1)%SCENE_TABS.length],Home:SCENE_TABS[0],End:SCENE_TABS.at(-1)}[event.key];
      if(next){event.preventDefault();select(next);controls[next].focus();}
    };
    controls[key]=control;panels[key]=panel;tabs.append(control);
  }
  const {dialogue,audio,visual}=panels;
  dialogue.append(row.querySelector('textarea[data-key="text"]').closest('label'),row.querySelector('[data-key="language"]').closest('label'));
  move(panels.performance,'.performance-editor');move(panels.performance,'.prompt-card');move(audio,'.audio-choice');
  move(visual,'.scene-fields');move(visual,'.picture-choice');move(visual,'.visual');move(visual,'.presentation-shot-source');
  row.append(tabs,...SCENE_TABS.map(k=>panels[k]));
  function select(value){
    for(const key of SCENE_TABS){const active=key===value;panels[key].hidden=!active;
      controls[key].setAttribute('aria-selected',String(active));controls[key].tabIndex=active?0:-1;}
    onChange(value);
  }
  select(SCENE_TABS.includes(initial)?initial:'dialogue');return panels;
}
