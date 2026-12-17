import {uiLanguage,uiLocale,setText} from './ui-language.js';

const copy=(zh,en)=>uiLanguage()==='en'?en:zh;
const titles={
  waiting:['等待','Waiting'],held:['重启后待确认','Confirm after restart'],dispatch:['提交中','Submitting'],
  running:['进行中','Running'],uncertain:['提交状态待核实','Unknown submission status'],
  checked:['已人工核实','Manually checked'],cancelled:['已取消','Cancelled'],
  changed:['项目已变更，未提交','Changed · skipped'],done:['完成','Done'],review:['待验收','Needs review'],error:['任务失败','Job failed'],
  blocked:['生成前检查失败，未提交','Pre-production check failed · skipped'],
  full:['整片','Full videos'],test:['单段','Single scenes'],background:['背景','Backgrounds'],anchor:['定妆','Portraits'],
  voice:['试音','Voice samples'],'voice-batch':['批量音轨','Voice batches'],assets:['输入及采用的素材','Registered assets'],
  jobs:['制作任务和输出','Jobs and outputs'],projects:['项目草稿','Project drafts'],presenters:['数字人库配置','Presenter profiles'],decks:['演示源文件','Presentation sources'],
  shows:['栏目模板','Show templates'],'show-exports':['栏目版成片','Series exports'],animations:['HTML 动画源文件','HTML sources'],'studio-versions':['后期版本','Post-production versions'],
  'animation-previews':['动画预览缓存','Animation previews'],'preview-quarantine':['预览隔离区','Quarantined previews']
};
const issues={
  broken:['队列文件异常，自动提交已停止。请从备份恢复。','The queue file is unreadable. Dispatch stopped. Restore a backup.'],
  changed:['项目已更改或不可用，请刷新后重新选择。','A project changed or became unavailable. Refresh and reselect.'],
  audio:['请先试听并采用每段音轨。','Review and approve the audio for every scene first.'],
  anchor:['请验收定妆照；竖屏演示还要确认居中。','Approve the portrait and check centering for vertical presentations.'],
  duplicate:['此项目正在制作或已排队。','This project is already active or queued.'],
  consent:['请先确认肖像、声音及素材授权。','Confirm rights to the portrait, voice and media first.'],
  time:['开始时间须晚于现在。','Choose a future start time.'],
  invalid:['请检查项目的讲稿、版式及素材。','Check the script, layout and assets.'],
  limit:['队列最多同时保留 40 个待处理项目。','The queue holds up to 40 pending projects.'],
  stale:['状态已变更或预览已过期，请刷新后重试。','State changed or preview expired. Refresh before retrying.'],
  busy:['任务运行期间不能移动缓存。','Cannot move previews while a job is running.'],
  io:['本地操作失败，请核实当前状态、目录权限和可用空间。','Operation failed. Check current status, folder permissions and free storage.']
};
const active=new Set(['waiting','held','running','dispatch','uncertain']);
const label=key=>copy(...(titles[key]||[key,key]));
const date=ms=>new Date(ms).toLocaleString(uiLocale(),{dateStyle:'short',timeStyle:'short'});
const node=(tag,value,cls)=>{
  const el=document.createElement(tag);
  if(value!==undefined)el.textContent=value;
  if(cls)el.className=cls;
  return el;
};
const note=value=>node('p',value,'quiet');
const row=(...children)=>{const line=node('div','','row');line.append(...children);return line;};
const button=(value,fn,cls='secondary')=>{
  const el=node('button',value,cls);el.type='button';el.addEventListener('click',fn);return el;
};
const details=value=>{const d=node('details');d.append(node('summary',value));return d;};
const bytes=n=>{
  const i=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1024)));
  return Number((n/1024**i).toFixed(2))+' '+['B','KiB','MiB','GiB','TiB'][i];
};
const duration=n=>{
  if(n<60)return Number(n.toFixed(1))+copy(' 秒','s');
  const secs=Math.round(n);
  return Math.floor(secs/60)+copy(' 分 ','m ')+secs%60+copy(' 秒','s');
};

export function mountOperations({container,request,flush,current,refresh}){
  if(!container)return;
  const entry=button('',open),dialog=node('dialog'),heading=node('h2'),navbar=node('div','','row');
  entry.id='operations-open';entry.setAttribute('aria-haspopup','dialog');
  const name=()=>copy('运行中心','Operations');
  setText(entry,name);setText(heading,name);
  dialog.id='operations-dialog';heading.id='operations-heading';dialog.setAttribute('aria-labelledby',heading.id);
  const closeButton=button('',close,'text-button');setText(closeButton,()=>copy('关闭','Close'));
  const head=node('div','','section-head');head.append(heading,closeButton);
  const status=note(''),panel=node('div'),list=node('div');
  status.setAttribute('role','status');
  dialog.append(head,navbar,status,panel);document.body.append(dialog);container.append(entry);
  let tab='queue',processing=false,polling=false,version=0,lastList='',tick,loading=false,requestedTab=null;
  const post=async(action,params={})=>{
    const result=await request('/api/operations',{action,...params});
    if(result.issue)throw Error((result.title?result.title+' · ':'')+copy(...(issues[result.issue]||issues.io)));
    return result;
  };
  const message=(value,error=false)=>{status.className=error?'message error':'quiet';status.textContent=value;};
  function open(){
    if(!dialog.open)dialog.showModal();
    return load('queue');
  }
  function close(){dialog.close();}
  dialog.addEventListener('close',()=>{clearInterval(tick);version++;if(!dialog.open)requestedTab=null;});
  document.addEventListener('avatar-ui-language',()=>{if(dialog.open)void load(tab);});

  async function action(fn,reading=false){
    if(processing)return;
    processing=true;version++;
    loading=reading;
    panel.inert=true;navbar.inert=!reading;
    message(copy('处理中…','Working…'));
    try{await fn();}
    catch(e){message(e.message,true);}
    finally{
      processing=false;loading=false;panel.inert=false;navbar.inert=false;
      const next=requestedTab;requestedTab=null;
      if(next&&dialog.open)void load(next);
    }
  }
  function load(next){
    // The navigation row is already visible while a read is pending. Preserve
    // the last tab choice; never run concurrent writes or switch mid-confirmation.
    if(processing&&loading){requestedTab=next;return;}
    return action(async()=>{
      tab=next;
      clearInterval(tick);panel.replaceChildren();lastList='';
      const modes=[['queue','批量与定时','Batch & schedule'],['history','耗时统计','Timing'],['storage','本地存储','Storage']];
      navbar.replaceChildren(...modes.map(([key,zh,en])=>{
        const el=button(copy(zh,en),()=>load(key),tab===key?'primary':'secondary');
        el.setAttribute('aria-pressed',String(tab===key));return el;
      }),button(copy('刷新','Refresh'),()=>load(tab),'text-button'));
      if(tab==='queue')await queue();
      else if(tab==='history')showHistory(await post('history'));
      else showStorage(await post('storage'));
      message('');
    },true);
  }
  async function queue(){
    clearInterval(tick);
    // A conflict in an unrelated editor must not prevent cancelling a job.
    let saved=true,quote=null;
    try{await flush();}catch{saved=false;}
    const [{projects},state]=await Promise.all([post('catalog').catch(()=>{saved=false;return {projects:[]};}),post('list')]);
    const group=node('div','','ops-projects'),checks=[];
    const here=current();
    projects.sort((a,b)=>Number(b.id===here)-Number(a.id===here));
    for(const item of projects){
      const input=node('input');input.type='checkbox';
      const title=node('label');
      title.append(input,' ',item.title,' · '+item.scenes+copy(' 段',' scenes'),
        item.id===here?copy('（当前项目）',' (current)'):'');
      checks.push({input,id:item.id,rev:item.rev});group.append(title);
    }
    if(!checks.length)group.append(note(copy('尚无可用项目。','No active projects.')));
    const schedule=node('input');schedule.type='datetime-local';
    const field=node('label',copy('最早开始时间 · 本机时间，留空即排队','Earliest start · local time, blank for next available'));
    field.append(schedule);
    const preview=note('');
    const night=button(copy('下个 23:00','Next 23:00'),()=>{
      const at=new Date();at.setHours(23,0,0,0);
      if(+at<=Date.now())at.setDate(at.getDate()+1);
      schedule.value=new Date(+at-at.getTimezoneOffset()*60000).toISOString().slice(0,16);
      reset();
    });
    const add=button('',()=>action(async()=>{
      const at=schedule.value?Date.parse(schedule.value):null;
      if(!schedule.validity.valid||at!==null&&!(at>Date.now()))throw Error(copy(...issues.time));
      const batch=checks.filter(c=>c.input.checked).map(({id,rev})=>({id,rev}));
      if(!batch.length)return;
      await flush();
      const key=JSON.stringify({batch,at});
      if(quote?.key!==key){
        const {fresh,reused,board}=await post('quote',{batch,at});
        quote={key,requestId:crypto.randomUUID()};
        preview.textContent=copy('将新生成人物 '+fresh+' 段 · 指定复用 '+reused+' 段 · 纯图解 '+board+' 段。未明确选复用的片段会重新计算。',
          fresh+' new avatar takes · '+reused+' explicitly reused · '+board+' graphics only. Non-reused shots are generated again.');
        sync();message('');return;
      }
      const state=await post('enqueue',{requestId:quote.requestId,batch,at});
      for(const c of checks)c.input.checked=false;
      reset();
      renderList(state);
      message(copy('已排队，可关闭浏览器；请保持电脑唤醒和本地服务运行。','Queued. You may close the browser. Keep the computer awake and service running.'));
    }),'primary');
    function sync(){
      const count=checks.filter(c=>c.input.checked).length;
      add.textContent=(quote?copy('确认加入整片队列','Confirm queue'):copy('检查排队项目','Check selection'))+' · '+count;
      add.disabled=!count||!saved;
    }
    function reset(){quote=null;preview.textContent='';sync();}
    group.onchange=reset;schedule.oninput=reset;
    function renderList(state){
      const ids=new Set(state.items.filter(r=>active.has(r.state)).map(r=>r.projectId));
      for(const c of checks){
        c.input.disabled=!saved||state.broken||ids.has(c.id);
        if(c.input.disabled&&c.input.checked){c.input.checked=false;reset();}
      }
      sync();
      draw(state);
    }
    panel.append(node('h3',copy('选择已保存的项目','Select saved projects')),
      note(copy('按已验收的音轨逐个制作整片。项目改动会跳过该项；重启应用后须重新确认。','One full video at a time, using approved audio. Changed projects are skipped. Confirm after restarting the service.')),
      ...(saved?[]:[note(copy('项目未能保存或读取。当前只能管理已排队任务。','Could not save or load projects. You can still manage existing entries.'))]),
      group,field,preview,row(night,button(copy('清空时间','Clear time'),()=>{schedule.value='';reset();},'text-button'),add),
      note(copy('计时不依赖浏览器。请保持服务和电脑运行；新生成人物需要 ComfyUI 空闲。','Scheduling runs on the server. Keep the computer and service on. New avatar shots wait for ComfyUI.')),
      list);
    renderList(state);
    if(!dialog.open)return;
    tick=setInterval(async()=>{
      if(processing||polling||document.hidden||!dialog.open)return;
      const previous=version;
      polling=true;
      try{const state=await post('list');if(previous===version)renderList(state);}
      catch{if(previous===version)message(copy('状态刷新失败，正在重连。','Could not refresh. Reconnecting.'),true);}
      finally{polling=false;}
    },5000);
  }
  function draw(state){
    const serialized=JSON.stringify(state);
    if(lastList===serialized)return;
    lastList=serialized;list.replaceChildren();
    if(state.broken){list.append(note(copy(...issues.broken)));return;}
    const waiting=state.items.filter(r=>active.has(r.state)).sort((a,b)=>a.at-b.at);
    list.append(node('h3',copy('待处理','Pending')+' · '+waiting.length));
    if(waiting.some(r=>r.state==='uncertain'))list.append(note(copy('队列已暂停。先在项目任务中核实状态；确认后只继续后续项目，不重复提交此项。','Queue paused. Inspect this project’s jobs first. Acknowledge to continue later items without resubmitting this one.')));
    else if(state.backend&&waiting.length)list.append(note(state.backend==='busy'?copy('等待共享 ComfyUI 空闲。','Waiting for ComfyUI.'):copy('等待 ComfyUI 上线。','Waiting for ComfyUI to reconnect.')));
    for(const item of waiting)list.append(queueRow(item));
    const recent=state.items.filter(r=>!active.has(r.state)).reverse();
    if(recent.length){
      const previous=details(copy('近期排队记录','Recent queue history')+' · '+recent.length);
      previous.open=recent.slice(0,3).some(r=>['error','changed','blocked'].includes(r.state));
      for(const item of recent)previous.append(queueRow(item));
      list.append(previous);
    }
  }
  function queueRow(item){
    const box=node('article','','job'),line=row(node('strong',item.title),node('span',label(item.state),'chip'));
    const go=(key,text)=>button(text,()=>action(async()=>{
      await post(key,{id:item.id});await queue();
      message('');void Promise.resolve(refresh()).catch(()=>{});
    }));
    if(item.state==='held')line.append(go('confirm',copy('确认继续','Confirm')));
    if(['held','waiting'].includes(item.state))line.append(go('cancel',copy('取消等待','Cancel')));
    if(item.state==='uncertain')line.append(go('checked',copy('已核实，不重提','Checked · no retry')));
    box.append(line,node('small',date(item.at)+(item.job?' · '+item.job:'')));
    if(item.state==='blocked')box.append(note(copy('请在对应项目中检查素材与配方后重新排队。','Check the project’s inputs and recipe before queuing it again.')));
    return box;
  }

  function showHistory({kinds,total,skipped}){
    panel.append(node('h3',copy('已完成 / 历史任务','Completed / Total jobs')+' · '+total.completed+' / '+total.count),
      note(copy('只累加已完成任务中有记录的耗时。单段和整片分别统计，不含排队时间。','Recorded times from completed jobs only. Single scenes and full videos are separate. Waiting is excluded.')));
    for(const [key,d] of Object.entries(kinds)){
      if(!d.count)continue;
      const box=node('article','','job');
      box.append(node('strong',label(key)+' · '+d.completed+' / '+d.count));
      const lines=[];
      if(d.duration)lines.push(copy('产出 ','Output ')+duration(d.duration));
      if(key==='full'||key==='test'){
        lines.push(copy('采用模型耗时 ','Selected model time ')+duration(d.model),copy('未采用 ','Unselected ')+duration(d.unused),
          copy('后期 ','Post ')+duration(d.render),copy('拼接 ','Join ')+duration(d.join));
        if(d.duration&&d.model)lines.push(copy('每秒成片的模型耗时 ','Model time per output second ')+duration(d.model/d.duration));
      }else if(key.startsWith('voice'))lines.push(copy('载入 ','Load ')+duration(d.load),copy('合成 ','Synthesis ')+duration(d.voice));
      else if(d.model)lines.push(copy('模型耗时 ','Model time ')+duration(d.model));
      if(lines.length)box.append(node('p',lines.join(' · ')));
      panel.append(box);
    }
    if(skipped)panel.append(note(copy('跳过无法统计的任务：','Skipped unknown jobs: ')+skipped));
  }
  function showStorage({usage,groups,eligible,ticket}){
    const total=Object.values(usage).reduce((n,r)=>n+r.bytes,0);
    const refreshStorage=async(actionName,args)=>{
      const result=await post(actionName,args);
      showStorage(await post('storage'));
      message(copy('移动 ','Moved ')+result.moved+copy(' · 跳过 ',' · Skipped ')+result.skipped);
    };
    panel.replaceChildren(node('h3',copy('本地数据目录','Local data')+' · '+bytes(total)),
      note(copy('只统计下列目录，不包括模型、外部应用与符号链接。','Only the following folders. Excludes models, external apps and links.')));
    for(const [key,s] of Object.entries(usage)){
      if(!s.files&&!s.skipped)continue;
      panel.append(row(node('strong',label(key)),node('span',bytes(s.bytes)+' · '+s.files+copy(' 个文件',' files')+
        (s.skipped?copy(' · 跳过 ',' · Skipped ')+s.skipped:''))));
    }
    const audit=node('div');
    const inspect=button(copy('只读分析素材与历史版本','Review media & versions · read only'),()=>action(async()=>{
      const {groups,partial,skipped,unhashed}=await post('storageReview');
      audit.replaceChildren(note(copy('仅供核对，不会移动或删除文件。分类可能重叠，不能相加作为可释放空间。草稿、历史版本、回收站、数字人库及任务记录中的引用均予以保留。',
        'Read only. No files moved or deleted. Groups overlap and are not reclaimable space. Draft, version, trash, presenter and job references are preserved.')));
      const descriptions={
        shared:['多项目或素材库共用','Shared across projects or libraries'],
        archived:['仅归档项目引用的素材','Assets referenced only by an archived project'],
        trash:['仅回收站项目引用的素材','Assets referenced only by a trashed project'],
        voices:['备选配音 · 未见采用记录','Voice candidates without a recorded adoption'],
        alternates:['已完成任务中未用于拼接的候选视频','Alternate clips not used in recorded assemblies'],
        duplicates:['内容相同的额外副本 · SHA-256 已核实','Additional identical copies · SHA-256 verified'],
        unmatched:['在已检查的记录中未发现引用（仍受保护）','No reference found in reviewed records (still protected)'],
        checkpoints:['草稿版本 · 压缩后','Draft versions · compressed']
      };
      for(const [key,words] of Object.entries(descriptions)){
        const group=groups[key];
        audit.append(row(node('strong',copy(...words)),node('span',group?
          bytes(group.bytes)+' · '+group.files+copy(' 个文件',' files'):copy('无法确认','Unknown'))));
      }
      if(partial)audit.append(note(copy('记录不完整，已隐藏不确定的分类。跳过项：','Incomplete records. Uncertain groups hidden. Skipped: ')+skipped));
      if(unhashed)audit.append(note(copy('本次内容核对上限 256 MiB，未计算哈希的候选文件：','256 MiB scan limit. Files not hashed: ')+unhashed));
      message('');
    }));
    inspect.id='storage-review';audit.id='storage-review-result';
    panel.append(inspect,audit,note(copy('仅处理超过 24 小时的可再生 HTML 动画预览。移入隔离区可恢复；单独核对并永久删除才会释放空间。','Only regenerable HTML previews older than 24 hours are eligible. Quarantine is reversible; separately review and delete to free space.')));
    if(eligible.count){
      const preview=details(copy('查看可隔离预览','Preview quarantine list')+' · '+eligible.count+' / '+bytes(eligible.bytes));
      for(const file of eligible.names)preview.append(node('p',file));
      preview.append(button(copy('确认移入隔离区','Confirm quarantine'),()=>action(()=>refreshStorage('isolate',{ticket}))));
      panel.append(preview);
    }else panel.append(note(copy('没有符合条件的预览。','No eligible previews.')));
    for(const g of groups){
      const box=node('article','','job'),review=node('div');
      const choices=row(node('strong',date(g.created)+' · '+g.count+' / '+bytes(g.bytes)),
        button(copy('恢复（不覆盖）','Restore without replacing'),()=>action(()=>refreshStorage('restore',{id:g.id}))));
      if(g.hasReceipt)choices.append(button(copy('核对永久删除清单','Review permanent deletion'),()=>action(async()=>{
        review.replaceChildren();
        const {names,...verified}=await post('purgePreview',{id:g.id});
        const count=node('input');count.inputMode='numeric';count.autocomplete='off';
        const field=node('label',copy('输入文件数量 '+verified.count+' 确认','Enter the file count '+verified.count+' to confirm'));
        field.append(count);
        const remove=button(copy('永久删除以上预览','Permanently delete listed previews'),()=>action(async()=>{
          if(count.value!==String(verified.count))return;
          const result=await post('purgeConfirm',{...verified,confirmed:true});
          showStorage(await post('storage'));
          message(copy('已删除 ','Deleted ')+result.removed+' · '+bytes(result.released)+
            copy(' · 跳过 ',' · Skipped ')+result.skipped,result.skipped>0);
        }));
        remove.disabled=true;
        count.oninput=()=>{remove.disabled=count.value!==String(verified.count);};
        review.append(note(copy('仅以下隔离预览，删除后不能撤销，原动画保留。','Only these quarantined previews. Deletion cannot be undone. Animation sources are kept.')),
          node('strong',verified.count+' / '+bytes(verified.bytes)+' · SHA-256 '+verified.inventory.slice(0,12)));
        for(const name of names)review.append(node('p',name));
        review.append(field,row(remove,button(copy('取消','Cancel'),()=>review.replaceChildren(),'text-button')));
        message('');
      })));
      box.append(choices,review);panel.append(box);
    }
  }
  return {open,close};
}
