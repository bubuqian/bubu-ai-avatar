import {uiLanguage,t} from './ui-language.js';
import {hasApprovedAudio,voiceContext} from './audio-review.js';
import {matchingTrack,captureContext,captionIssue} from './caption-tools.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const gestures=['steady','emphasis','question','count'];
const isReuse=s=>s.videoSource==='reuse'||(s.videoSource!=='new'&&Boolean(s.avatar));
const isBoard=(draft,s)=>draft.mode==='lecture'&&s.layout==='board';
const portrait=draft=>draft.mode==='talk'?draft.outputFormat==='portrait':draft.presentation?.mode==='vertical';
const graphemes=new Intl.Segmenter('en',{granularity:'grapheme'});
const positions=line=>[...graphemes.segment(line)].map(g=>g.index)
  .filter(i=>i>0&&line.slice(0,i).trim()&&line.slice(i).trim());
const number=i=>String(i+1).padStart(2,'0');
const layouts=(draft,type)=>{
  if(draft.mode!=='lecture')return [];
  if(type==='presentation')return ['director','studio'].includes(draft.presentation?.mode)?['pip','host','split','board']:[];
  return type==='free'?['pip','host','split','board']:[];
};
function permittedLayout(draft,s,key){
  if(draft.presentation)return Boolean(s.pages?.length&&(s.graphic||s.broll));
  if(key==='host')return Boolean(s.visual?.title?.trim());
  return Boolean(s.visual?.title?.trim()||s.broll||s.animationHtml);
}
const warnings={
  invalid:['片段已变化，请重新选择。','Selection changed. Select the segments again.'],
  busy:['正在处理或有未确认的素材区间，请先完成当前操作。','Finish the current operation or pending trim first.'],
  locked:['知识讲解需回分镜修改内容。','Edit the storyboard to change explainer content.'],
  limit:['最多 30 段。','Maximum of 30 segments.'],
  last:['请至少保留一个片段。','Keep at least one segment.'],
  split:['请在两个文字之间点击，确保两段都有台词。','Click between characters. Both parts need dialogue.'],
  source:['已复用的视频无法自动拆分，请先切回新生成。','Switch reused footage to new footage before splitting.'],
  gesture:['仅对新生成人物且无单独表演编排的片段批改手势。','Choose new presenter clips without custom choreography.'],
  layout:['当前项目版式固定，或所选片段缺少该版式需要的素材。','This project has a fixed layout or a selected segment lacks the required visual.'],
  caption:['请先为所选片段对齐字幕，并确保字幕已开启。','Enable captions and align them on all selected segments first.'],
  voice:['所选片段中有空白台词或复用口播，请调整后再试。','Only select clips with dialogue and without reused presenter footage.'],
  video:['请先在每段确认音轨。','Approve the audio for each selected segment first.'],
  failed:['操作未完成，请检查项目状态后重试。','Action failed. Check the project and try again.']
};
const message=code=>code==='studioLayout'||code==='studioSplit'?t('animation.'+code):tr(...(warnings[code]||warnings.failed));
function issue(draft,type,indices,command,value){
  const {scenes}=draft;
  if(!indices.length||indices.some(i=>!Number.isInteger(i)||!scenes[i])||new Set(indices).size!==indices.length)return 'invalid';
  const selected=indices.map(i=>scenes[i]),s=selected[0];
  if(selected.some(s=>s.voicePending)&&!['move','before','after'].includes(command))return 'busy';
  if(command==='voice')return selected.some(s=>!voiceContext(s).text||isReuse(s))?'voice':'';
  if(command==='video')return selected.every(hasApprovedAudio)?'':'video';
  if(command==='gesture'){
    return !gestures.includes(value)||draft.motionRef||selected.some(scene=>isBoard(draft,scene)||isReuse(scene)||
      scene.actionPlan?.cues?.length||scene.actionDraft?.length||scene.performancePlan)?'gesture':'';
  }
  if(command==='caption'){
    return draft.captions===false||!['classic','warm','contrast'].includes(value)||selected.some(scene=>
      !hasApprovedAudio(scene)||!matchingTrack(scene.captionTrack,captureContext(scene,portrait(draft)))||captionIssue(scene.captionTrack))?'caption':'';
  }
  if(type==='explainer'||draft.explainer)return 'locked';
  if(draft.presentation?.mode==='studio'){
    if(command==='layout'&&selected.some(item=>item.animationHtml&&item.layout!==value))return 'studioLayout';
    if(command==='split'&&s.animationHtml)return 'studioSplit';
  }
  if(command==='layout')return layouts(draft,type).includes(value)&&selected.every(scene=>permittedLayout(draft,scene,value))?'':'layout';
  if(command==='delete')return scenes.length<=selected.length?'last':'';
  if(selected.length!==1)return 'invalid';
  if(command==='move')return Number.isSafeInteger(value)&&scenes[value]&&value!==indices[0]?'':'invalid';
  if(scenes.length>=30)return 'limit';
  if(command==='split'){
    if(isReuse(s))return 'source';
    return positions(s.text||'').includes(value)?'':'split';
  }
  return ['before','after','copy'].includes(command)?'':'invalid';
}

function duplicate(s){
  const copy=structuredClone(s);
  delete copy.voicePending;delete copy.voiceError;delete copy.id;
  if(s.manuscriptKey)copy.manuscriptKey=crypto.randomUUID();
  return copy;
}
function inserted(draft,s){
  const blank={language:s.language||'zh',text:'',motion:'steady',audio:'',avatar:'',videoSource:'new',
    layout:'host',visual:{kind:'card',title:'',body:'',value:''},broll:''};
  if(s.manuscriptKey)blank.manuscriptKey=crypto.randomUUID();
  if(draft.presentation){
    for(const k of ['layout','pages','evidence','graphic','broll','corner','visual'])if(s[k]!==undefined)blank[k]=structuredClone(s[k]);
  }
  return blank;
}
function splitHalf(s,line,first){
  // Keep previous audio candidates and the old take with the left half, never as
  // live approvals. A cut invalidates all phrase anchors, tempos and cue positions.
  const half=duplicate(s);
  for(const k of ['audioApproval','actionPlan','actionDraft','performancePlan','performanceResult','performanceSummary',
    'captionTrack','voiceSelected','voiceLast','estimate','estimateSeconds'])delete half[k];
  if(!first){delete half.timelineTake;delete half.voiceDrafts;delete half.voiceDraft;}
  else if(s.audio&&!half.voiceDrafts?.some(d=>d.asset===s.audio)){
    const prior=s.audioApproval||voiceContext(s);
    half.voiceDrafts=[...(half.voiceDrafts||[]),{...prior,asset:s.audio,source:'upload'}];
  }
  return {...half,text:line.trim(),audio:'',motion:'steady',avatar:'',videoSource:'new'};
}

// A structural edit preserves object identity for untouched scenes and moves
// their links with them, rather than treating the display index as a job ID.
export function editTimeline(draft,type,indices,command,value,current=indices[0]){
  const problem=issue(draft,type,indices,command,value);
  if(problem)return {problem};
  const scenes=[...draft.scenes],i=indices[0],s=scenes[i];
  let index=current;
  switch(command){
    case 'move':scenes.splice(i,1);scenes.splice(value,0,s);index=value;break;
    case 'delete':{
      for(const pos of [...indices].sort((a,b)=>b-a))scenes.splice(pos,1);
      index=scenes.indexOf(draft.scenes[current]);
      if(index<0)index=Math.min(current-indices.filter(k=>k<current).length,scenes.length-1);
      break;
    }
    case 'copy':case 'before':case 'after':
      index=i+(command==='before'?0:1);scenes.splice(index,0,command==='copy'?duplicate(s):inserted(draft,s));break;
    case 'split':
      scenes.splice(i,1,splitHalf(s,s.text.slice(0,value),true),splitHalf(s,s.text.slice(value),false));index=i+1;break;
    case 'caption':case 'gesture':case 'layout':
      for(const n of indices){
        const old=scenes[n];
        const patch=command==='gesture'?{motion:value,directionMode:'manual'}:command==='caption'?
          {captionTrack:{...old.captionTrack,style:value}}:{layout:value};
        scenes[n]={...old,...patch};
      }
      break;
    default:return {problem:'invalid'};
  }
  return {scenes,index};
}

function node(tag,cls,label){
  const item=document.createElement(tag);item.className=cls;
  if(label!==undefined)item.textContent=label;
  return item;
}
function button(cls,label,action){
  const b=node('button',cls,label);b.type='button';b.onclick=action;return b;
}
function textBox(){return document.querySelector('#scenes textarea[data-key="text"]');}
function splitDialog(scene,index,perform){
  const line=scene.text,available=positions(line);
  const field=textBox(),cursor=field?.value===line?field.selectionStart:0;
  const dialog=node('dialog','timeline-dialog');
  const title=node('h3','',tr('拆分片段 ','Split segment ')+number(index));
  dialog.setAttribute('aria-label',title.textContent);
  const help=node('p','',tr('在文字中点选切分位置，或用方向键微调。两段都会重新确认音轨与表演。原有候选留在前半段。','Click a split point or use the arrow keys. Review audio and performance for both halves. Prior candidates stay with the first half.'));
  const text=node('textarea','');text.readOnly=true;text.value=line;text.rows=4;
  text.setAttribute('aria-label',tr('点击要切分的位置','Choose a split point'));
  const before=node('p','timeline-piece'),after=node('p','timeline-piece');
  const apply=button('primary',tr('确认拆分','Split'),()=>{
    const at=text.selectionStart;
    if(scene.text===line&&available.includes(at))perform(at);
    dialog.close();
  });
  const close=button('secondary',tr('取消','Cancel'),()=>dialog.close());
  function sync(){
    const i=text.selectionStart;
    before.textContent=number(index)+' · '+line.slice(0,i).trim();
    after.textContent=number(index+1)+' · '+line.slice(i).trim();
    apply.disabled=!available.includes(i)||text.selectionEnd!==i;
  }
  const actions=node('div','row');actions.append(close,apply);
  dialog.append(title,help,text,before,after,actions);
  dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
  text.focus();const at=available.includes(cursor)?cursor:available[Math.floor(available.length/2)];
  text.setSelectionRange(at,at);sync();
  for(const event of ['mouseup','keyup','select','selectionchange','touchend'])text.addEventListener(event,sync);
}

export function timelineSummary(item,scene,draft,t){
  const parts=[item.title,...(Array.isArray(item.summary)?item.summary:[item.summary]),item.duration,item.statusLabel];
  if(!scene)return {text:[...new Set(parts.filter(Boolean))].join('\n')};
  const text=String(scene.text||'').trim();
  const relevant=parts.filter(p=>p&&!(typeof p==='string'&&text.startsWith(p.replace(/…$/u,''))));
  if(text)relevant.unshift(text);
  if(!isBoard(draft,scene)){
    let gesture=t('perf.'+(gestures.includes(scene.motion)?scene.motion:'steady'));
    if(isReuse(scene))gesture=tr('复用口播','Reused video');
    else if(draft.motionRef)gesture=tr('动作参考视频','Reference motion');
    else if(scene.directionMode==='manual'&&scene.actionPlan?.cues?.length)
      gesture=tr('手动编排 · ','Manual cues · ')+scene.actionPlan.cues.length;
    else if(scene.performancePlan){
      const cues=Array.isArray(scene.performanceSummary)?scene.performanceSummary.map(v=>v?.label).filter(Boolean):[];
      gesture=cues.length?cues.join(' · '):tr('已编排表演','Planned performance');
    }
    relevant.push(gesture);
  }
  const image=[scene.broll,!isBoard(draft,scene)&&!isReuse(scene)&&draft.anchorApproved&&draft.anchor]
    .find(name=>typeof name==='string'&&/^a-[a-f0-9]{16}\.(?:webp|png|jpg)$/u.test(name));
  return {text:[...new Set(relevant)].join('\n'),image};
}

export function timelineTools({tools,root,t,getCurrent,onSelect,render}){
  const {getDraft,type,locked,commit,onBatch}=tools;
  const bar=node('div','timeline-tools'),batch=node('div','timeline-batch'),status=node('span','timeline-feedback');
  const menu=button('timeline-option','',()=>openMenu(getCurrent())),multi=button('timeline-option','',toggleMode);
  const count=node('span','timeline-count');
  const all=button('timeline-option','',toggleAll);
  const action=node('select','timeline-bulk-action');
  const go=button('timeline-option timeline-bulk-go','',submit);
  bar.append(menu,multi);batch.append(count,all,action,go);status.setAttribute('role','status');
  let mode=false,selection=new Set(),dialog=null,menuScene,menuOwner,focusBase=-1,structure=[],lastOptions='',sending=false;
  function report(code=''){
    status.hidden=!code;
    status.textContent=code?message(code):'';
    status.dataset.code=code;
  }
  function indices(){
    const rows=getDraft().scenes;
    return rows.flatMap((scene,i)=>selection.has(scene)?[i]:[]);
  }
  function toggleMode(){
    mode=!mode;focusBase=-1;selection.clear();report();render();
  }
  function toggleAll(){
    const rows=getDraft().scenes;
    selection=selection.size===rows.length?new Set():new Set(rows);report();render();
  }
  function toggle(index,range=false){
    const rows=getDraft().scenes;
    if(!rows[index]||sending)return;
    if(!mode){mode=true;selection.clear();}
    if(range&&focusBase!==-1){
      for(let k=Math.min(index,focusBase);k<=Math.max(index,focusBase);k++)selection.add(rows[k]);
    }else if(selection.has(rows[index]))selection.delete(rows[index]);
    else selection.add(rows[index]);
    focusBase=index;report();render();
  }
  function update(){
    const draft=getDraft(),rows=draft.scenes,kind=type();
    if(structure.length!==rows.length||structure.some((s,i)=>rows[i]!==s)){
      selection=new Set(rows.filter(s=>selection.has(s)));focusBase=-1;structure=[...rows];
      if(dialog?.open)dialog.close();
    }
    menu.hidden=mode||kind==='explainer';
    menu.textContent=tr('片段操作','Segment actions')+' · '+number(getCurrent());
    multi.textContent=mode?tr('退出多选','Exit selection'):tr('多选','Select');
    multi.setAttribute('aria-pressed',String(mode));multi.disabled=sending;
    batch.hidden=!mode;
    all.disabled=sending;
    if(status.dataset.code)report(status.dataset.code);
    if(!mode)return;
    const n=selection.size;
    count.textContent=tr('已选 '+n+' 段',n+' selected');
    all.textContent=n===rows.length?tr('清空选择','Clear all'):tr('全选','Select all');
    const choices=[];
    if(onBatch){
      const allowed=tools.batch||['voice','video'];
      if(allowed.includes('voice'))choices.push(['voice',tr('批量配音','Generate voices')]);
      if(allowed.includes('video'))choices.push(['video',tr('生成所选片段','Render selected segments')]);
    }
    for(const key of gestures)choices.push(['gesture:'+key,tr('动作 · ','Gesture · ')+t('perf.'+key)]);
    const names={pip:tr('画中画','Picture-in-picture'),host:tr('人物主画面','Presenter'),split:tr('均分屏','Split'),board:tr('纯图解','Graphics only')};
    for(const k of layouts(draft,kind))choices.push(['layout:'+k,tr('版式 · ','Layout · ')+names[k]]);
    for(const [style,zh,en] of [['classic','经典白字','Classic'],['warm','暖黄强调','Warm'],['contrast','粗体高对比','High contrast']])
      choices.push(['caption:'+style,tr('字幕 · '+zh,'Captions · '+en)]);
    if(kind!=='explainer')choices.push(['delete',tr('删除所选片段','Delete selected segments')]);
    const key=JSON.stringify(choices);
    if(key!==lastOptions){
      const value=action.value;lastOptions=key;
      action.replaceChildren(...choices.map(([id,title])=>new Option(title,id)));
      if(choices.some(([id])=>id===value))action.value=value;
    }
    action.setAttribute('aria-label',tr('批量操作','Bulk action'));
    action.disabled=sending;action.onchange=()=>report();
    go.textContent=sending?tr('提交中…','Submitting…'):tr('继续','Continue');
    go.disabled=!n||sending;
  }
  async function submit(){
    const picks=indices(),[command,value]=action.value.split(':'),draft=getDraft();
    const reason=issue(draft,type(),picks,command,value);
    if(reason||locked()||sending)return report(reason||'busy');
    const title=action.selectedOptions[0].textContent;
    const question=tr('确认操作：','Confirm: ')+title+'\n'+tr('片段：','Segments: ')+picks.map(number).join(', ');
    if(!window.confirm(question))return;
    if(command==='voice'||command==='video'){
      sending=true;update();
      try{await onBatch(command,picks);report();}
      catch{report('failed');}
      finally{sending=false;update();}
    }else perform(picks,command,value);
  }

  function perform(picks,command,value){
    if(locked()||sending)return report('busy');
    const draft=getDraft(),result=editTimeline(draft,type(),picks,command,value,getCurrent());
    if(result.problem)return report(result.problem);
    const backup=structuredClone(draft);
    mode=false;selection.clear();focusBase=-1;report();
    draft.scenes=result.scenes;
    commit(backup,result.index);
    return true;
  }
  function command(key,i=getCurrent(),value){
    const draft=getDraft(),target=draft.scenes[i];
    if(locked()||sending)return report('busy');
    const first=key==='split'?positions(target?.text||'')[0]:value;
    const reason=issue(draft,type(),[i],key,first);
    if(reason)return report(reason);
    if(key==='delete'&&!window.confirm(tr('确认删除片段 ','Delete segment ')+number(i)+'?'))return;
    if(key==='split'){
      splitDialog(target,i,at=>{
        if(draft!==getDraft()||draft.scenes[i]!==target)return report('invalid');
        perform([i],key,at);
      });
      return;
    }
    return perform([i],key,value);
  }
  function openMenu(i){
    if(mode||type()==='explainer')return;
    if(locked()||sending)return report('busy');
    const draft=getDraft(),s=draft.scenes[i];
    if(!s)return;
    report();
    const title=tr('片段操作 · ','Segment actions · ')+number(i);
    const box=node('dialog','timeline-dialog timeline-menu');
    dialog=box;menuOwner=draft;menuScene=s;
    box.setAttribute('aria-label',title);
    box.append(node('h3','',title));
    const add=(key,zh,en,value)=>{
      const label=tr(zh,en);
      const b=button('timeline-option',label,()=>{
        box.close();
        if(getDraft()!==menuOwner||getDraft().scenes[i]!==menuScene)return report('invalid');
        command(key,i,value);
      });
      const reason=issue(draft,type(),[i],key,key==='split'?positions(s.text||'')[0]:value);
      if(reason){b.disabled=true;b.title=message(reason);}
      b.dataset.timelineAction=key;
      return b;
    };
    box.append(add('before','在前面插入','Insert before'),add('after','在后面插入','Insert after'),
      add('copy','复制此段','Duplicate'),add('split','按光标拆分…','Split at cursor…'),
      add('move','向前移动','Move earlier',i-1),add('move','向后移动','Move later',i+1));
    const cancel=button('timeline-option',tr('取消','Cancel'),()=>box.close());
    const del=add('delete','删除此段','Delete segment');
    del.classList.add('timeline-danger');box.append(del,cancel);
    if(type()==='presentation')box.append(node('small','',tr('新片段沿用本段幻灯片及版式。','Inserted segments inherit this slide and layout.')));
    box.onclose=()=>{box.remove();if(dialog===box)dialog=null;};
    document.body.append(box);box.showModal();
  }
  function onKey(e){
    if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.isComposing||document.querySelector('dialog[open]'))return;
    if(!root.getClientRects().length||e.target.closest('input,textarea,select,video,audio,iframe,[contenteditable],[role=slider],[role=tablist],[role=textbox]'))return;
    if(e.key==='Escape'&&mode&&!sending){toggleMode();return;}
    if(mode||!['ArrowLeft','ArrowRight'].includes(e.key)||locked()||!window.getSelection().isCollapsed)return;
    const i=getCurrent()+(e.key==='ArrowLeft'?-1:1);
    if(getDraft().scenes[i]){
      e.preventDefault();onSelect(i);
      if(root.contains(e.target)||e.target.matches('.scene-timeline-card'))
        root.querySelector('.scene-timeline-card[aria-current=true]')?.focus({preventScroll:true});
    }
  }
  document.addEventListener('keydown',onKey);
  return {bar,batch,status,update,openMenu,toggle,command,indices,
    isMarked:i=>selection.has(getDraft().scenes[i]),
    get selecting(){return mode;},
    get draggable(){return !mode&&type()!=='explainer'&&!sending;},
    destroy(){document.removeEventListener('keydown',onKey);dialog?.close();}};
}

