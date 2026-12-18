import {VISUAL_TEMPLATES,visualTemplate} from './presentation-options.js';

function element(tag,name,text){
  const node=document.createElement(tag);
  node.className='lg-'+name;
  if(text!==undefined)node.textContent=text;
  return node;
}

function button(name,text,action){
  const node=element('button',name,text);
  node.type='button';
  node.onclick=action;
  return node;
}

// Use the exact sheet geometry from release/render-gallery.mjs. The printed
// numbers have gaps, so crop by array position, never by the displayed ID.
function thumbnail(index,language){
  const slot=index%12;
  const x=32+(slot%3)*372,y=80+Math.floor(slot/3)*264;
  const image=element('span','thumbnail');
  image.style.backgroundImage='url("/docs/gallery-'+language+'-'+(1+Math.floor(index/12))+'.jpg")';
  image.style.backgroundSize=(100*1160/352)+'% '+(100*1180/198)+'%';
  image.style.backgroundPosition=(100*x/(1160-352))+'% '+(100*y/(1180-198))+'%';
  return image;
}

// The gallery sends a preference to the Agent. No changes to the editor's
// project, approvals, graph or queue are made from this view.
export function liveGallery(container,{ui,selected,onChoose}){
  const lang=ui==='zh'?'zh':'en';
  const tr=(zh,en)=>lang==='zh'?zh:en;
  const themes=VISUAL_TEMPLATES;
  const label=t=>t.number+' · '+t[lang];
  const root=element('section','gallery');
  root.lang=lang==='zh'?'zh-CN':'en';
  const top=element('div','toolbar');
  const notice=element('span','notice');
  notice.setAttribute('role','status');
  const search=element('input','search');
  search.type='search';
  search.placeholder=tr('按名称或编号查找','Find by name or number');
  search.setAttribute('aria-label',search.placeholder);
  top.append(notice,search);
  const grid=element('div','grid');
  const empty=element('p','empty',tr('没有匹配的模板，试试其他名称或编号。','No matches. Try another name or number.'));
  empty.hidden=true;
  const modal=element('dialog','modal');
  const title=element('strong','title');
  const stage=element('div','stage');
  const guide=element('p','guide');
  const close=button('close','×',closePreview);
  close.setAttribute('aria-label',tr('关闭预览','Close preview'));
  close.autofocus=true;
  const heading=element('div','heading');
  heading.append(title,close);
  const actions=element('div','actions');
  const warning=element('span','warning');
  warning.setAttribute('role','alert');
  let chosen=visualTemplate(selected)?.id,shown=0,pending=null,disposed=false,failed=false;
  let visible=themes;
  const confirm=button('choose','',()=>choose(visible[shown]));
  const prev=button('prev',tr('上一套','Previous'),()=>show(shown-1));
  const next=button('next',tr('下一套','Next'),()=>show(shown+1));
  actions.append(prev,next,confirm);
  modal.append(heading,stage,guide,warning,actions);

  const cards=themes.map((theme,index)=>{
    const card=element('article','card');
    card.dataset.id=theme.id;
    const preview=button('preview','',()=>show(visible.indexOf(theme)));
    preview.setAttribute('aria-label',tr('预览动效：','Preview motion: ')+label(theme));
    preview.setAttribute('aria-haspopup','dialog');
    preview.append(thumbnail(index,lang),element('span','play',tr('预览','Preview')));
    const foot=element('div','caption');
    const pick=button('choose','',()=>choose(theme));
    foot.append(element('span','number',theme.number),element('strong','name',theme[lang]),pick);
    card.append(preview,foot);
    grid.append(card);
    return {card,pick,theme};
  });
  root.append(top,grid,empty,modal);
  container.replaceChildren(root);

  function drawChoice(node,theme){
    const active=chosen===theme.id;
    node.disabled=Boolean(pending)||active;
    const text=pending===theme.id?tr('发送中…','Sending…'):
      active?tr('已选','Selected'):tr('选用','Choose');
    node.textContent=text;
    node.setAttribute('aria-label',text+' '+label(theme));
  }
  function paint(){
    const current=visualTemplate(chosen);
    const error=tr('未能同步选择，请重试或把编号发给助手。','Could not send your choice. Retry or tell your agent the number.');
    notice.classList.toggle('lg-error',failed);
    notice.textContent=failed?error:current?tr('已选：','Selected: ')+label(current):
      tr('共 '+themes.length+' 套 · 选用后同步给助手',themes.length+' themes · Send your choice to your agent');
    warning.textContent=failed?error:'';
    for(const {card,pick,theme} of cards){
      card.dataset.selected=String(theme.id===chosen);
      drawChoice(pick,theme);
    }
    if(modal.open)drawChoice(confirm,visible[shown]);
  }
  async function choose(theme){
    if(disposed||pending||chosen===theme.id)return;
    failed=false;
    pending=theme.id;
    paint();
    try{
      const ok=await onChoose(theme.id);
      if(disposed)return;
      if(ok===true){
        chosen=theme.id;
        if(modal.open&&visible[shown]===theme)closePreview();
      }else failed=true;
    }catch{failed=true;}
    finally{
      pending=null;
      if(!disposed)paint();
    }
  }
  search.oninput=()=>{
    const key=search.value.trim().toLowerCase();
    visible=[];
    for(const {card,theme} of cards){
      card.hidden=![theme.zh,theme.en,theme.number].some(s=>s.toLowerCase().includes(key));
      if(!card.hidden)visible.push(theme);
    }
    empty.hidden=visible.length!==0;
  };
  function show(index){
    if(disposed||!visible.length)return;
    shown=(index+visible.length)%visible.length;
    const theme=visible[shown];
    title.textContent=label(theme);
    modal.setAttribute('aria-label',title.textContent);
    guide.textContent=theme[lang+'Guide'];
    prev.disabled=next.disabled=visible.length===1;
    const frame=element('iframe','frame');
    frame.title=tr('模板动效：','Animated preview: ')+label(theme);
    frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy='no-referrer';
    frame.tabIndex=-1;
    frame.src='/api/templates/'+encodeURIComponent(theme.id)+'/preview';
    stage.replaceChildren(frame);
    if(!modal.open)modal.showModal();
    drawChoice(confirm,theme);
  }
  function closePreview(){
    stage.replaceChildren();
    if(modal.open)modal.close();
  }
  modal.oncancel=closePreview;
  modal.onclose=()=>{if(!modal.open)stage.replaceChildren();};
  modal.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      if(visible.length>1)show(shown+(e.key==='ArrowLeft'?-1:1));
    }
  };
  const pause=()=>{if(document.hidden)closePreview();};
  document.addEventListener('visibilitychange',pause);
  paint();
  return {
    sync(id){
      const value=visualTemplate(id)?.id;
      if(disposed||pending||chosen===value)return;
      chosen=value;failed=false;paint();
    },
    destroy(){
      disposed=true;
      document.removeEventListener('visibilitychange',pause);
      closePreview();
      root.remove();
    }
  };
}
