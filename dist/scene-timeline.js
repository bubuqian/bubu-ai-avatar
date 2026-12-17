import {timelineTools,timelineSummary} from './timeline-tools.js';
import {uiLanguage} from './ui-language.js';
const MAX_VISIBLE=10;
const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
let timelineSerial=0;
const statusSymbols={draft:'○',pending:'○',ready:'◆',audio:'♫',stale:'↻',running:'◌',working:'◌',review:'◷',done:'✓',pass:'✓',approved:'✓',error:'!',failed:'!',blocked:'!'};

function element(tag,className,text){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!==undefined)node.textContent=text;
  return node;
}
function button(className,text){
  const node=element('button',className,text);node.type='button';return node;
}

// Previews only receive summaries. The main editor explicitly opts into editing.
export function makeSceneTimeline({root,t,onSelect,tools=null}){
  const message=(key,params,fallback)=>t(key,params,fallback);
  const rail=element('div','scene-timeline-rail');
  const previous=button('scene-timeline-arrow scene-timeline-previous','‹');
  const next=button('scene-timeline-arrow scene-timeline-next','›');
  const cards=element('div','scene-timeline-cards');
  const range=element('p','scene-timeline-range');
  const details=element('div','scene-timeline-details');
  details.id=`scene-timeline-details-${++timelineSerial}`;
  details.setAttribute('role','tooltip');details.hidden=true;
  range.setAttribute('aria-live','polite');range.setAttribute('aria-atomic','true');
  cards.setAttribute('role','list');
  const title=element('strong','timeline-heading');
  const overview=element('span','timeline-overview');
  const header=element('div','timeline-header');
  const extra=tools&&timelineTools({tools,root,t,getCurrent:()=>selected,onSelect,render});
  header.append(title,overview);if(extra)header.append(extra.bar);
  rail.append(previous,range,next);header.append(rail);
  root.classList.add('scene-timeline');root.setAttribute('role','navigation');
  root.replaceChildren(header,cards,details);
  if(extra)root.append(extra.batch,extra.status);

  let items=[],selected=-1,start=0,capacity=MAX_VISIBLE,activeInfo=null,pinned=false,over=null;
  const cells=new Map();
  let hoverTimer,dragged=null;
  const boundedStart=value=>items.length?Math.floor(Math.min(Math.max(0,value),items.length-1)/capacity)*capacity:0;
  const contains=(index,base=start,size=capacity)=>index>=base&&index<base+size;
  const ensureSelection=()=>{if(selected>=0&&!contains(selected))start=boundedStart(selected);};

  function dismiss(){
    clearTimeout(hoverTimer);
    if(activeInfo!==null){
      cells.get(activeInfo)?.info.setAttribute('aria-expanded','false');
      cells.get(activeInfo)?.pick.removeAttribute('aria-describedby');
    }
    details.hidden=true;details.replaceChildren();activeInfo=null;pinned=false;
  }
  function showDetails(i){
    const cell=cells.get(i),item=items[i];
    if(!cell||!item){dismiss();return;}
    if(activeInfo!==null&&activeInfo!==i)dismiss();
    const draft=tools?.getDraft();
    const summary=timelineSummary(item,draft?.scenes[i],draft,t);
    const thumbnail=details.querySelector('img');
    if(!summary.image)thumbnail?.remove();
    else if(thumbnail?.dataset.asset!==summary.image){
      thumbnail?.remove();
      const img=element('img','timeline-thumbnail');
      img.dataset.asset=summary.image;img.src='/assets/'+summary.image;img.alt='';
      img.onerror=()=>{img.hidden=true;};details.prepend(img);
    }
    let description=details.querySelector('span');
    if(!description){description=element('span');details.append(description);}
    if(description.textContent!==summary.text)description.textContent=summary.text;
    activeInfo=i;cell.info.setAttribute('aria-expanded','true');cell.pick.setAttribute('aria-describedby',details.id);
    details.hidden=false;
    const frame=root.getBoundingClientRect(),rect=cell.node.getBoundingClientRect();
    const left=Math.max(0,Math.min(frame.width-details.offsetWidth,rect.left-frame.left));
    details.style.left=`${left}px`;details.style.top=`${rect.bottom-frame.top+5}px`;
  }
  function makeCell(i){
    const node=element('div','scene-timeline-cell'),pick=button('scene-timeline-card');
    const top=element('span','scene-timeline-card-top'),number=element('span','scene-timeline-number');
    const duration=element('span','scene-timeline-duration'),title=element('span','scene-timeline-title');
    const info=button('scene-timeline-info');info.setAttribute('aria-controls',details.id);info.setAttribute('aria-expanded','false');
    info.setAttribute('aria-label',message('timeline.info',{},'片段摘要'));
    node.setAttribute('role','listitem');pick.dataset.sceneIndex=String(i);
    top.append(number);pick.append(top,title,duration);node.append(pick,info);
    if(extra){
      const invoke=e=>{
        if(!extra.draggable)return;
        e.preventDefault();dismiss();extra.openMenu(i);
      };
      pick.addEventListener('contextmenu',invoke);
      pick.addEventListener('dragstart',e=>{
        if(!extra.draggable||tools.locked())return e.preventDefault();
        dismiss();dragged={i,target:tools.getDraft().scenes[i]};
        e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i+1));
      });
      pick.addEventListener('dragend',endDrag);
      node.addEventListener('dragover',e=>{
        if(!dragged||dragged.i===i)return;
        e.preventDefault();e.dataTransfer.dropEffect='move';node.dataset.drop=dragged.i<i?'after':'before';
      });
      node.addEventListener('dragleave',e=>{if(!node.contains(e.relatedTarget))delete node.dataset.drop;});
      node.addEventListener('drop',e=>{
        if(!dragged)return;
        e.preventDefault();const {i:from,target}=dragged;endDrag();
        if(from!==i&&target===tools.getDraft().scenes[from])extra.command('move',from,i);
      });
    }
    const keyboardFocus=()=>node.contains(document.activeElement)&&document.activeElement.matches(':focus-visible');
    pick.addEventListener('click',e=>{
      dismiss();
      if(extra&&(extra.selecting||e.ctrlKey||e.metaKey||e.shiftKey))extra.toggle(i,e.shiftKey);
      else onSelect(i);
    });
    // Tooltip pointer hover is mouse/pen-only; touch users can tap the status/info icon without selecting this scene.
    node.addEventListener('pointerenter',e=>{
      if(dragged||e.pointerType==='touch')return;
      over=i;clearTimeout(hoverTimer);
      if(!pinned)hoverTimer=setTimeout(()=>{if(over===i&&!pinned&&!dragged&&node.isConnected)showDetails(i);},500);
    });
    node.addEventListener('pointerleave',()=>{
      if(over===i)over=null;
      if(!pinned&&activeInfo===i&&!keyboardFocus())dismiss();
    });
    node.addEventListener('focusin',()=>{if(!pinned&&keyboardFocus())showDetails(i);});
    node.addEventListener('focusout',e=>{if(!node.contains(e.relatedTarget)&&!pinned&&activeInfo===i&&over!==i)dismiss();});
    info.addEventListener('click',()=>{
      if(activeInfo===i&&pinned){dismiss();return;}
      showDetails(i);pinned=true;
    });
    return {node,pick,number,duration,title,info};
  }
  function endDrag(){dragged=null;for(const cell of cells.values())delete cell.node.dataset.drop;}
  function render(){
    title.textContent=tr('时间轴','Timeline');extra?.update();
    const done=items.filter(s=>s.status==='done').length;
    const review=items.filter(s=>['error','review','stale'].includes(s.status)).length;
    overview.textContent=extra?[tr(done+' 已完成',done+' done'),review?tr(review+' 待处理',review+' to review'):''].filter(Boolean).join(' · '):'';
    overview.hidden=!extra;
    const end=Math.min(start+capacity,items.length);
    const first=items.length?start+1:0;
    const nextRange=message('timeline.count',{first,last:end,start:first,end,total:items.length},'{first}–{last} / 共 {total} 段');
    if(range.textContent!==nextRange)range.textContent=nextRange;
    root.setAttribute('aria-label',message('timeline.label',{},'片段时间轴'));
    previous.setAttribute('aria-label',message('timeline.previous',{},'显示前一组片段'));
    next.setAttribute('aria-label',message('timeline.next',{},'显示后一组片段'));
    previous.disabled=start===0;next.disabled=end>=items.length;
    cards.style.setProperty('--scene-timeline-columns',capacity);
    for(const [i,cell] of cells){
      if(i>=start&&i<end)continue;
      if(activeInfo===i)dismiss();if(over===i)over=null;
      cell.node.remove();cells.delete(i);
    }
    let cursor=cards.firstChild;
    for(let i=start;i<end;i++){
      const item=items[i],cell=cells.get(i)||makeCell(i);
      cells.set(i,cell);
      if(cursor!==cell.node)cards.insertBefore(cell.node,cursor);
      cursor=cell.node.nextSibling;
      const count=String(item.number??i+1).padStart(2,'0'),duration=String(item.duration??'—'),title=String(item.title??''),
        status=Object.hasOwn(statusSymbols,item.status)?item.status:'draft',label=String(item.statusLabel??'');
      cell.number.textContent=count;cell.duration.textContent=duration;cell.title.textContent=title;
      cell.pick.setAttribute('aria-current',String(selected===i));
      if(extra){
        cell.pick.draggable=extra.draggable;
        if(extra.selecting)cell.pick.setAttribute('aria-pressed',String(extra.isMarked(i)));
        else cell.pick.removeAttribute('aria-pressed');
      }
      cell.pick.setAttribute('aria-label',[count,title,duration,label].filter(Boolean).join(' · '));
      cell.info.textContent=statusSymbols[status];cell.info.dataset.status=status;
      cell.info.setAttribute('aria-label',[message('timeline.info',{},'片段摘要'),count,label].filter(Boolean).join(' · '));
    }
    if(activeInfo!==null)showDetails(activeInfo);
  }
  function page(direction){
    dismiss();start=boundedStart(start+direction*capacity);render();
  }
  previous.addEventListener('click',()=>page(-1));next.addEventListener('click',()=>page(1));
  const outside=e=>{if(activeInfo!==null&&!root.contains(e.target))dismiss();};
  const onKey=e=>{if(e.key==='Escape'&&activeInfo!==null)dismiss();};
  document.addEventListener('pointerdown',outside);
  root.addEventListener('keydown',onKey);

  function setCapacity(){
    if(!cards.clientWidth)return;
    const styles=getComputedStyle(cards),gap=parseFloat(styles.columnGap)||0;
    const min=parseFloat(styles.getPropertyValue('--scene-timeline-card-min'))||78;
    const nextCapacity=Math.max(1,Math.min(MAX_VISIBLE,Math.floor((cards.clientWidth+gap)/(min+gap))));
    if(nextCapacity===capacity)return;
    const wasVisible=contains(selected);capacity=nextCapacity;start=boundedStart(start);
    if(wasVisible)ensureSelection();render();
  }
  const resize=new ResizeObserver(setCapacity);resize.observe(cards);
  return {
    update({items:nextItems,selected:nextSelected,reset=false}){
      const selectionChanged=nextSelected!==selected;
      items=Array.isArray(nextItems)?nextItems:[];selected=Number.isSafeInteger(nextSelected)?nextSelected:-1;
      if(reset)dismiss();
      start=boundedStart(reset?0:start);
      if(reset||selectionChanged)ensureSelection();
      render();setCapacity();
    },
    command:(key,index,value)=>extra?.command(key,index,value),
    selectedIndices:()=>extra?.indices()||[],
    destroy(){dismiss();extra?.destroy();resize.disconnect();document.removeEventListener('pointerdown',outside);root.removeEventListener('keydown',onKey);root.replaceChildren();}
  };
}
