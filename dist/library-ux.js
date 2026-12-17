import {PROJECT_TYPES} from './project-types.js';
import {bindAttr,setText,t,uiLanguage,uiLocale} from './ui-language.js';

const copy=(zh,en)=>uiLanguage()==='en'?en:zh;
const $=id=>document.getElementById(id);
const starKey=id=>'avatar-studio.library.favorite.v1:'+id;
const labels={
  plan:['待编排','Needs a plan','确认讲解编排','Confirm the storyboard'],
  script:['草稿','Draft','补充台词','Finish the script'],
  audio:['待配音','Audio needed','制作或采用音轨','Prepare or approve audio'],
  portrait:['待定妆','Portrait needed','验收定妆照','Approve the portrait'],
  consent:['待确认','Consent needed','确认素材授权','Confirm consent'],
  ready:['待生成','Ready','检查素材并生成','Check inputs and generate'],
  partial:['制作中','In progress','继续制作剩余片段','Finish remaining scenes'],
  running:['正在运行','Running','查看任务进度','See job progress'],
  stale:['待更新','Changed','核对有改动的片段','Review edited scenes'],
  review:['待复核','Needs review','选择或重跑候选','Select or rerun takes'],
  error:['需处理','Needs attention','检查中断或失败的任务','Check failed or interrupted jobs'],
  done:['片段已齐','Scenes ready','验收或拼接全片','Review or assemble the video'],
  unknown:['未同步','Not synced','打开项目查看详情','Open for details']
};
const dataOf=item=>item.overview||{};
const stateOf=item=>Object.hasOwn(labels,dataOf(item).state)?dataOf(item).state:'unknown';
const wording=(item,next=false)=>{
  const [zh,en,action,step]=labels[stateOf(item)];
  return next?copy(action,step):copy(zh,en);
};
const groups={
  draft:[['准备中','Preparing'],['plan','script','audio','portrait','consent']],
  ready:[['待生成','Ready to generate'],['ready','partial']],
  running:[['正在运行','Running'],['running']],
  attention:[['需要复核','Needs attention'],['stale','review','error']],
  done:[['片段已齐','Scenes ready'],['done']]
};
function el(tag,cls,value){
  const element=document.createElement(tag);
  if(cls)element.className=cls;
  if(value!==undefined)setText(element,value);
  return element;
}
function button(cls,value,onClick){
  const node=el('button',cls,value);node.type='button';node.onclick=onClick;return node;
}
function selectFilter(id,options,onChange){
  const node=el('select');node.id=id;
  options.forEach(([key,text])=>{const option=el('option','',text);option.value=key;node.append(option);});
  bindAttr(node,'aria-label',options[0][1]);node.onchange=onChange;
  return node;
}
const heroAsset=/^a-[a-f0-9]{16}\.(png|jpg|webp)$/u;
const film=/^\/(media\/j-[a-f0-9]{16}\/final(-r\d{2,3})?|studio-media\/p-[a-f0-9]{24}\/j-[a-f0-9]{16}\/v-[a-f0-9]{16}\/final|assets\/a-[a-f0-9]{16})\.mp4$/u;
function poster(item){
  const cover=el('div','lib-cover'),info=dataOf(item);
  cover.dataset.type=item.type;
  const mark=el('div','lib-mark');mark.setAttribute('aria-hidden','true');
  // Use type-specific CSS artwork as a fallback. No thumbnail generation or video players at load.
  for(let i=0;i<5;i++)mark.append(el('i'));
  cover.append(mark);
  if(heroAsset.test(info.cover)){
    const image=el('img');image.alt='';image.loading='lazy';image.decoding='async';
    image.onerror=()=>image.remove();image.src='/assets/'+info.cover;cover.append(image);
  }
  cover.append(el('span','lib-type',()=>t('type.'+item.type)));
  return cover;
}
function playback(item){
  const dialog=el('dialog','lib-player'),heading=el('h2','',item.title),v=el('video');
  heading.id='library-play-title';
  dialog.setAttribute('aria-labelledby',heading.id);
  v.src=dataOf(item).movie;v.playsInline=true;v.preload='metadata';v.controls=true;
  const head=el('div','row'),note=el('p','quiet',()=>copy('显示上次成片，不包含之后的草稿变动。','Showing a saved video, excluding later draft changes.'));
  v.onerror=()=>{if(dialog.open)setText(note,()=>copy('找不到成片或浏览器无法播放。','The saved video is missing or not supported.'));};
  head.append(heading,button('secondary',()=>copy('关闭','Close'),()=>dialog.close()));
  dialog.append(head,note,v);
  dialog.onclose=()=>{v.pause();v.removeAttribute('src');v.load();dialog.remove();};
  $('project-library').append(dialog);dialog.showModal();
}
function formatTime(seconds){
  const n=Math.max(1,Math.round(seconds));
  return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
}
function subtitle(item,trash){
  const info=dataOf(item);
  const summary=el('div','lib-meta');
  const updated=el('time','',()=>t(trash?'project.trashedAt':'project.updatedAt',{
    date:new Date((trash&&item.trashedAt)||item.updated).toLocaleString(uiLocale(),{month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})}));
  updated.dateTime=(trash&&item.trashedAt)||item.updated;
  const cast=info.look||(()=>info.portrait?copy('已选定妆照','Approved portrait'):copy('未选定妆照','No portrait'));
  const stamp=el('p','lib-stamp',()=>[t('project.segmentCount',{count:item.scenes}),
    info.seconds>0?(info.measured?'':copy('约 ','~'))+formatTime(info.seconds):'',
    typeof cast==='string'?cast:cast()].filter(Boolean).join(' · '));
  summary.append(stamp,updated);
  return summary;
}
function progress(item){
  const info=dataOf(item),count=item.scenes;
  const box=el('div','lib-progress'),line=el('div','lib-progress-heading');
  const status=el('span','lib-state',()=>wording(item));
  status.dataset.state=stateOf(item);
  line.append(status);
  if(!(count>0&&Number.isInteger(info.done))){box.append(line);return box;}
  const bar=el('progress'),voice=info.done===0&&info.voiced>0&&info.voiced<count;
  bar.max=count;bar.value=voice?info.voiced:info.done;
  const value=()=>copy(voice?'音轨 ':'片段 ',voice?'Audio ':'Scenes ')+bar.value+' / '+count;
  bindAttr(bar,'aria-label',value);line.append(el('span','lib-count',value));
  box.append(line,bar);return box;
}
function toggleActions(card,item,actions,duplicate,archived){
  const menu=el('details','lib-menu'),summary=el('summary','','•••');
  const name=()=>copy('项目操作：','Project actions: ')+item.title;
  bindAttr(summary,'aria-label',name);bindAttr(summary,'title',name);
  const opts=el('div','lib-options');
  const [edit,...rest]=[...actions.children];
  const main=el('div','lib-actions');
  const clip=dataOf(item).movie;
  if(edit)main.append(edit);
  if(film.test(clip))main.append(button('lib-watch secondary',()=>copy('查看成片','View video'),()=>playback(item)));
  const clone=button('lib-copy text-button',()=>copy('复制为新项目','Duplicate as new'),()=>duplicate(item));
  opts.append(clone,...rest);menu.append(summary,opts);
  menu.addEventListener('toggle',()=>{
    if(menu.open)for(const open of $('project-list').querySelectorAll('.lib-menu[open]'))if(open!==menu)open.open=false;
  });
  menu.onkeydown=e=>{if(e.key==='Escape'){menu.open=false;summary.focus();}};
  opts.onclick=e=>{if(e.target.closest('button')){menu.open=false;summary.focus();}};
  if(!archived)card.append(el('p','lib-next',()=>copy('下一步 · ','Next · ')+wording(item,true)));
  main.append(menu);
  card.append(main);
}

export function libraryTools({render,refresh,duplicate}){
  const panel=$('project-library'),filters=panel.querySelector('.project-filters');
  const views=filters.querySelector('.project-views'),extra=el('div','lib-filters');
  const type=selectFilter('library-type',[['',()=>copy('全部类型','All types')],...Object.keys(PROJECT_TYPES).map(k=>[k,()=>t('type.'+k)])],render);
  const state=selectFilter('library-state',[['',()=>copy('全部状态','All stages')],...Object.keys(groups).map(k=>[k,()=>copy(...groups[k][0])])],render);
  let starsOnly=false;
  const stars=button('lib-stars',()=>copy('★ 收藏','★ Saved'),()=>{
    starsOnly=!starsOnly;stars.setAttribute('aria-pressed',String(starsOnly));render();
  });
  stars.id='library-favorites';stars.setAttribute('aria-pressed','false');
  const matches=el('small','lib-matches');matches.setAttribute('role','status');
  const refreshButton=button('text-button lib-refresh',()=>copy('刷新','Refresh'),refresh);
  const reset=button('text-button lib-reset',()=>copy('清除筛选','Clear filters'),()=>{
    type.value='';state.value='';starsOnly=false;stars.setAttribute('aria-pressed','false');
    $('project-search').value='';render();$('project-search').focus();
  });
  views.append(stars);
  extra.append(type,state,reset,matches,refreshButton);
  filters.append(extra);
  const current=new Map();
  function favorite(id){
    if(!current.has(id))try{current.set(id,localStorage.getItem(starKey(id))==='1');}catch{current.set(id,false);}
    return Boolean(current.get(id));
  }
  function star(item){
    const control=button('lib-star',null,()=>{
      const flag=!favorite(item.id);
      try{
        if(flag)localStorage.setItem(starKey(item.id),'1');else localStorage.removeItem(starKey(item.id));
      }catch{
        setText($('project-library-status'),()=>copy('本浏览器无法保存收藏。','Favorites are unavailable in this browser.'));return;
      }
      current.set(item.id,flag);
      if(starsOnly&&!flag){render();stars.focus();}else sync();
    });
    const name=()=>copy('收藏：','Favorite: ')+item.title;
    function sync(){
      const saved=favorite(item.id);
      control.setAttribute('aria-pressed',String(saved));control.textContent=saved?'★':'☆';
      bindAttr(control,'aria-label',name);bindAttr(control,'title',()=>saved?copy('取消收藏','Remove favorite'):copy('收藏','Favorite'));
    }
    sync();return control;
  }
  function filter(item){
    return (!type.value||item.type===type.value)&&(!state.value||groups[state.value][1].includes(stateOf(item)))&&
      (!starsOnly||favorite(item.id));
  }
  function summary(total,found){
    reset.hidden=!(type.value||state.value||starsOnly||$('project-search').value.trim());
    setText(matches,()=>copy('显示 '+found+' / '+total+' 个项目',found+' of '+total+' projects'));
    return !reset.hidden;
  }
  function decorate(card,item,heading,actions,view){
    const strip=poster(item),body=el('div','lib-body');
    if(view!=='trash')strip.append(star(item));
    bindAttr(heading,'title',()=>item.title);
    body.append(heading,subtitle(item,view==='trash'),progress(item));
    if(view==='trash')body.append(actions);
    else toggleActions(body,item,actions,duplicate,view==='archive');
    card.append(strip,body);
  }
  document.addEventListener('pointerdown',event=>{
    for(const menu of panel.querySelectorAll('.lib-menu[open]'))if(!menu.contains(event.target))menu.open=false;
  });
  document.addEventListener('avatar-ui-language',()=>{if(!panel.hidden&&$('project-search').value.trim())render();});
  window.addEventListener('storage',e=>{
    if(e.key===null||e.key.startsWith('avatar-studio.library.favorite.v1:')){
      current.clear();if(!panel.hidden)render();
    }
  });
  return {filter,summary,decorate};
}
