import {uiLanguage,t} from './ui-language.js';
import {progressLabel,progressMetrics,requestName} from './progress-label.js';
import {requestKind} from './request-kinds.js';

// Hidden editors only need to collect voice and image candidates into the draft.
export const workspacePollDelay=(hidden,pending)=>hidden?(pending?15000:null):(pending?1800:5000);

// One timer per view. Returning to the tab during a request queues one fresh
// check, never a second concurrent request. A null delay pauses until visible.
export function pagePolling({run,delay,immediate=false,page=document,timers=globalThis}){
  let timer,active=false,wake=false,ended=false;
  // After any refocus, leave expensive work and rendering to the queued fresh poll.
  const canRender=()=>!page.hidden&&!wake;
  function schedule(){
    timers.clearTimeout(timer);
    if(ended||active)return;
    const ms=delay(page.hidden);
    if(ms!=null)timer=timers.setTimeout(tick,ms);
  }
  async function tick(){
    if(ended||active)return;
    timers.clearTimeout(timer);
    active=true;
    try{
      if(await run(page.hidden,canRender)===false){
        ended=true;
        page.removeEventListener('visibilitychange',changed);
      }
    }finally{
      active=false;
      if(wake&&!page.hidden&&!ended){
        wake=false;
        timer=timers.setTimeout(tick,0);
      }else schedule();
    }
  }
  function changed(){
    wake=active&&!page.hidden;
    if(page.hidden)schedule();
    else if(!active)void tick();
  }
  page.addEventListener('visibilitychange',changed);
  if(immediate)void tick();else schedule();
  return schedule;
}

const copy=(zh,en)=>uiLanguage()==='en'?en:zh;
const finite=Number.isFinite;
const join=(...parts)=>parts.filter(Boolean).join(' · ');
const finished=task=>['done','review','error','paused','unknown'].includes(task.status);
const clock=seconds=>{
  const s=Math.max(0,Math.floor(seconds)),pad=n=>String(n).padStart(2,'0');
  return (s>=3600?Math.floor(s/3600)+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60);
};
const updated=seconds=>{
  const value=seconds<60?seconds+copy(' 秒','s'):seconds<3600?Math.floor(seconds/60)+copy(' 分钟','m'):clock(seconds);
  return seconds<3?copy('刚刚更新','Updated just now'):copy('最近进展：'+value+'前','Last progress '+value+' ago');
};
function name(task){
  if(task.kind==='request')return requestName(task.requestType,uiLanguage());
  if(task.kind==='queue')return copy('制作队列','Production queue');
  if(task.kind==='studio')return copy('后期改版','Post-production edit');
  if(task.kind==='anchor'&&task.anchorMethod==='cutout')return copy('原照合成','Portrait composite');
  if(task.partial)return copy('批量片段','Batch render');
  if(task.postOnly)return t('jobs.postOnly');
  return t(({anchor:'jobs.labelAnchor',background:'jobs.labelBackground',voice:'jobs.labelVoice',
    'voice-batch':'jobs.labelVoiceBatch',test:'jobs.labelTest',full:'jobs.labelFull'})[task.kind],{},copy('制作任务','Production job'));
}
function stage(task){
  if(task.status==='unknown')return copy('暂时无法确认结果，请查看任务记录','Result unavailable. Check job history.');
  if(task.phase==='submitted')return copy('已提交，正在获取进度','Submitted · checking progress');
  if(task.kind==='request'&&!finished(task))return task.requestType==='submit'?t('jobs.checkAndSubmit'):
    copy('正在处理','In progress');
  return progressLabel(task,uiLanguage());
}

// An estimate is not evidence of progress. Only count down a supplied ETA;
// never advance the two independent meters or infer a result from a timeout.
export function taskView(task,now,offline=false){
  const end=finished(task),queue=task.kind==='queue',reason=task.reason;
  const since=Math.max(0,(now-task.observedAt)/1000)||0;
  const elapsed=finite(task.elapsedSeconds)?task.elapsedSeconds+(end?0:since):
    Math.max(0,((end?task.updatedAt:now)-task.startedAt)/1000);
  const age=Math.max(0,Math.floor((now-task.updatedAt)/1000));
  const lost=!end&&(offline||since>15);
  const {waiting,reconnect,stalled,finishing,etaSeconds,percent}=progressMetrics(task,now);
  const eta=finite(etaSeconds)?etaSeconds-since:null;
  const late=!end&&!waiting&&(reason==='overdue'||eta!==null&&eta<=0);
  const held=queue&&['held','uncertain'].includes(task.queueState);
  const tone=task.status==='error'?'error':lost||reconnect||stalled||late||held||
    ['paused','review','unknown'].includes(task.status)?'notice':end?'done':waiting?'waiting':'active';
  let remaining='',hint='';
  if(!end){
    if(lost){
      remaining=copy('进度连接中断 · 正在重连','Progress offline · reconnecting');
      hint=copy('显示上次收到的进度。任务可能仍在运行，请勿重复提交。','Showing the last update. Work may continue. Do not submit again.');
    }else if(reconnect){
      remaining=copy('重连后再估算','ETA after reconnecting');
      hint=t('jobs.reconnecting');
    }else if(held)remaining=copy('等待核实','Needs confirmation');
    else if(waiting)remaining=copy('开始后再估算','ETA after start');
    else if(stalled){
      remaining=copy('较久无新进展','No recent progress');
      hint=copy('任务可能仍在计算。请检查运行状态，避免重复提交。','Processing may continue. Check status before resubmitting.');
    }else if(late)remaining=copy('已超预计时间 · 仍在处理','Taking longer than estimated');
    else if(eta!==null){
      remaining=copy('预计剩余 ','Est. left ')+clock(Math.ceil(eta));
      if(task.samples>0)hint=copy('参考 '+task.samples+' 个耗时样本','Based on '+task.samples+' timing sample'+(task.samples===1?'':'s'));
    }else if(finishing)
      remaining=copy('收尾中 · 暂无预估','Finishing · ETA unavailable');
    else remaining=copy('样本不足 · 暂无预估','Not enough data for ETA');
  }
  const count=finite(task.total)&&task.total>0&&finite(task.completed)?
    (task.kind==='voice-batch'?copy('已完成音轨 ','Audio tracks done '):copy('已完成片段 ','Segments done '))+task.completed+'/'+task.total:'';
  const sample=task.sample;
  const sampling=!end&&!waiting&&!reconnect&&finite(sample?.value)&&finite(sample?.max)&&sample.max>0&&sample.value>=0&&sample.value<=sample.max?
    copy('当前节点采样 ','Node sampling ')+sample.value+'/'+sample.max:'';
  const label=stage(task);
  const position=!end&&task.current>0&&task.total>0&&!['joining','checking'].includes(task.phase)?
    copy('当前第 ','Current ')+task.current+'/'+task.total:'';
  const time=finite(elapsed)?(end?copy('用时 ','Duration '):queue?copy('已等待 ','Queued '):copy('已用 ','Elapsed '))+clock(elapsed):'';
  const schedule=queue&&task.scheduledAt>now?copy('最早开始 ','Earliest start ')+new Date(task.scheduledAt)
    .toLocaleString(uiLanguage()==='en'?'en-US':'zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
  return {name:name(task),label,time,remaining,tone,hint,percent,count,sampling,schedule,
    detail:join(position,finite(age)&&!end?updated(age):''),end};
}

function element(tag,cls,parent){
  const node=document.createElement(tag);
  node.className='tp-'+cls;
  if(parent)parent.append(node);
  return node;
}
function write(node,value){
  if(node.textContent!==value)node.textContent=value;
}
function meter(node,value,max,label){
  node.hidden=!finite(value);
  if(node.hidden)return;
  node.max=max;
  if(!node.hasAttribute('value')||node.value!==value)node.value=value;
  node.setAttribute('aria-label',label);
}
function item(list){
  const row=element('div','row',list),head=element('div','head',row);
  row.setAttribute('role','listitem');
  const title=element('strong','title',head),id=element('span','id',head);
  const stage=element('div','stage',row),segments=element('div','segments',row);
  const overall=element('progress','overall',row),sampling=element('div','sampling',row);
  const step=element('progress','step',row),timing=element('div','time',row);
  const recent=element('div','recent',row),hint=element('div','hint',row);
  return {row,draw(task,v){
    row.dataset.tone=v.tone;
    write(title,v.name);
    const project=task.projectId?(task.projectId===new URLSearchParams(location.search).get('project')?
      copy('当前项目','This project'):copy('项目 ','Project ')+task.projectId.slice(-6)):'';
    write(id,join(project,task.kind==='request'?'':task.id));
    write(stage,v.label);
    const progress=v.percent===null?'':copy('整体进度 ','Overall ')+v.percent+'%';
    write(segments,join(v.count,progress));
    meter(overall,v.percent,100,progress);
    write(sampling,v.sampling);
    meter(step,v.sampling?task.sample.value:null,task.sample?.max,v.sampling);
    write(timing,join(v.time,v.remaining));
    write(recent,join(v.schedule,v.detail));
    write(hint,v.hint);
  }};
}

function panel(repaint){
  const root=element('div','panel'),bar=element('button','toggle',root);
  root.id='task-progress';root.hidden=true;root.setAttribute('role','region');
  const pulse=element('span','pulse',bar),main=element('span','main',bar);
  pulse.setAttribute('aria-hidden','true');
  const title=element('strong','title',main),phase=element('span','stage',main);
  const status=element('span','metrics',bar),timing=element('span','time',bar);
  const time=element('span','elapsed',timing),eta=element('strong','eta',timing);
  const toggle=element('span','details',bar),track=element('span','track',bar);
  track.setAttribute('aria-hidden','true');
  const list=element('div','list',root),live=element('div','live',root);
  list.id='task-progress-list';list.tabIndex=0;list.setAttribute('role','list');
  live.setAttribute('role','status');live.setAttribute('aria-atomic','true');
  bar.id='task-progress-toggle';bar.type='button';bar.setAttribute('aria-controls',list.id);
  const rows=new Map();
  function expand(open){
    bar.setAttribute('aria-expanded',String(open));list.hidden=!open;
    write(toggle,open?copy('收起','Collapse'):copy('详情','Details'));
  }
  expand(false);
  bar.onclick=()=>{expand(list.hidden);repaint();};
  root.onkeydown=e=>{
    if(e.key==='Escape'&&!list.hidden){
      e.preventDefault();e.stopPropagation();expand(false);bar.focus();
    }
  };
  const heading=document.querySelector('body>header');
  heading.after(root);
  // Keep the same element accessible when settings or operations are modal.
  function dock(){
    const dialog=document.querySelector('#app-settings[open],#operations-dialog[open],dialog.production-modal[open]');
    if(dialog&&root.parentElement!==dialog)dialog.prepend(root);
    if(!dialog&&root.parentElement!==document.body)heading.after(root);
  }
  const size=new ResizeObserver(()=>{
    const offset=root.parentElement===document.body?root.offsetHeight:0;
    document.documentElement.style.setProperty('--task-height',offset+'px');
  });
  size.observe(root);
  return function draw(tasks,now,offline){
    if(!tasks.length){
      if(root.hidden)return;
      root.hidden=true;expand(false);list.replaceChildren();rows.clear();write(live,'');
      return;
    }
    dock();
    root.hidden=false;
    root.setAttribute('aria-label',copy('任务进度','Task progress'));
    list.setAttribute('aria-label',copy('全部任务详情','All task details'));
    expand(!list.hidden);
    const v=taskView(tasks[0],now,offline);
    root.dataset.tone=v.tone;
    const count=tasks.length>1?copy(tasks.length+' 项',tasks.length+' tasks'):'';
    write(title,join(count,v.name));write(phase,v.label);
    write(status,join(v.count,v.percent===null?'':v.percent+'%',v.sampling)||v.schedule);
    write(time,v.time);write(eta,v.remaining);
    track.hidden=v.percent===null;
    if(!track.hidden)track.style.width=v.percent+'%';
    // Only announce actual changes in stage, not the ticking clock.
    write(live,join(count,v.name,v.label,['notice','error'].includes(v.tone)?v.remaining:''));
    if(list.hidden)return;
    const seen=new Set();
    tasks.forEach((task,i)=>{
      const key=task.id;
      seen.add(key);
      if(!rows.has(key))rows.set(key,item(list));
      const entry=rows.get(key);
      if(list.children[i]!==entry.row)list.insertBefore(entry.row,list.children[i]||null);
      entry.draw(task,i?taskView(task,now,offline):v);
    });
    for(const [key,entry] of rows)if(!seen.has(key)){
      entry.row.remove();rows.delete(key);
    }
  };
}

let start;
export function trackRequest(path,options={}){
  const type=requestKind(path,options.method,options.action);
  return type&&start?start(type):()=>{};
}

export function mountTaskProgress(){
  if(start)return;
  const draw=panel(paint),local=new Set(),results=new Map(),submitted=new Map();
  let remote=new Map(),offline=false,serial=0,ticker,revision=0;
  const delay=600;
  const eligible=t=>t.kind!=='request'||t.observedAt-t.startedAt>=delay;
  function paint(){
    if(document.hidden)return;
    const now=Date.now();
    for(const [id,task] of results)if(task.expires<=now)results.delete(id);
    // Match one-to-one: simultaneous uploads must not collapse into one.
    const tasks=[...remote.values()].filter(eligible);
    const requests=tasks.filter(t=>t.kind==='request');
    for(const task of submitted.values())if(now-task.startedAt>=delay)tasks.push(task);
    for(const request of local){
      const i=requests.findIndex(t=>t.requestType===request.requestType);
      request.match=i<0?null:requests.splice(i,1)[0];
      if(request.match)request.recovered=true;
      else if(now-request.startedAt>=delay)tasks.push(request);
    }
    tasks.sort((a,b)=>Number(a.kind==='queue')-Number(b.kind==='queue'));
    draw([...tasks,...results.values()],now,offline);
    clearTimeout(ticker);
    if(tasks.length||results.size||submitted.size)ticker=setTimeout(paint,1000);
  }
  function result(task){
    results.set(task.id,{...task,expires:Date.now()+(task.status==='done'?5000:12000)});
  }
  start=requestType=>{
    const now=Date.now(),task={id:'local-'+(++serial),kind:'request',requestType,
      startedAt:now,updatedAt:now,status:'running'};
    local.add(task);
    const show=setTimeout(()=>{paint();wake();},delay);
    return (ok=true,id)=>{
      if(!local.delete(task))return;
      clearTimeout(show);
      const duration=Date.now()-now,submission=requestType==='submit';
      // A retry/resume can reuse the same job ID. Ignore any snapshot
      // (including its archive lookup) taken before this submission.
      if(submission&&ok&&id)revision++;
      if(submission&&ok&&id&&!remote.has(id)){
        results.delete(id);
        submitted.set(id,{...task,id,phase:'submitted'});
      }
      if(duration>=delay&&!task.recovered&&(!submission||!ok))
        result({...task,updatedAt:Date.now(),status:ok?'done':'error'});
      if(duration>=delay||submission||task.match||requestType==='operations'){
        paint();wake();
      }
    };
  };

  // A background tab can outlive the server's short "recent" window.
  // Only look up missing, previously tracked production jobs, once per
  // disappearance. Do not scan history or hold up regular polls indefinitely.
  async function recover({tasks,recent},receipts){
    const known=new Set([...tasks,...recent].map(t=>t.id));
    const missing=[...remote.values(),...receipts].filter(t=>
      /^j-[a-f0-9]{16}$/u.test(t.id)&&!known.has(t.id)&&!t.fromArchive&&
      (t.phase!=='submitted'||Date.now()-t.startedAt>=5000));
    if(!missing.length)return;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),2500);
    try{
      await Promise.allSettled(missing.slice(0,4).map(async old=>{
        const response=await fetch('/api/progress?jobId='+old.id,{cache:'no-store',signal:controller.signal});
        if(!response.ok)return;
        const report=await response.json();
        const match=t=>t.id===old.id&&(!old.projectId||t.projectId===old.projectId);
        const active=report.tasks?.find(t=>match(t)&&t.status==='running');
        const end=report.recent?.find(t=>match(t)&&finished(t));
        if(active)tasks.push({...active,fromArchive:true});
        else if(end)recent.push(end);
      }));
    }finally{clearTimeout(timeout);}
  }
  function accept({tasks,recent,serverTime},receipts){
    const now=Date.now(),shift=now-serverTime;
    // Compare ages on the server's clock; tick between snapshots locally.
    const sync=t=>({...t,startedAt:t.startedAt+shift,updatedAt:t.updatedAt+shift,observedAt:now});
    const next=new Map(tasks.map(t=>[t.id,sync(t)]));
    for(const id of next.keys()){results.delete(id);submitted.delete(id);}
    for(const {id} of receipts){
      if(!submitted.has(id))continue;
      const end=recent.find(t=>t.id===id&&finished(t));
      const task=submitted.get(id);
      if(!end&&now-task.startedAt<5000)continue;
      submitted.delete(id);
      result(end?sync(end):{...task,status:'unknown'});
    }
    // Never announce pre-existing history on load, or assume that a task
    // completed simply because it disappeared (restart, loss of contact).
    for(const [id,old] of remote){
      if(next.has(id)||old.kind==='queue'||!eligible(old))continue;
      const end=recent.find(t=>t.id===id&&finished(t));
      result(end?sync(end):{...old,status:'unknown'});
    }
    remote=next;
  }

  let timer,polling=false,pending=false;
  function schedule(ms){
    clearTimeout(timer);
    if(!document.hidden)timer=setTimeout(poll,ms);
  }
  function wake(){
    if(polling)pending=true;
    else schedule(80);
  }
  async function poll(){
    if(document.hidden||polling)return;
    polling=true;pending=false;
    const receipts=[...submitted.values()],version=revision;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
    try{
      const response=await fetch('/api/progress',{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error();
      const report=await response.json();
      if(version!==revision||document.hidden)return;
      report.recent??=[];
      if(!Array.isArray(report.tasks)||!Array.isArray(report.recent)||!finite(report.serverTime))throw Error();
      await recover(report,receipts);
      if(version!==revision||document.hidden)return;
      accept(report,receipts);
      offline=false;
    }catch{
      // Preserve last known tasks. Losing the progress feed does not fail them.
      if(version===revision)offline=true;
    }finally{
      clearTimeout(timeout);polling=false;
      schedule(pending?80:remote.size||local.size||submitted.size?2000:5000);
      paint();
    }
  }
  document.addEventListener('avatar-ui-language',paint);
  document.addEventListener('close',event=>{if(event.target.matches?.('dialog'))paint();},true);
  document.addEventListener('visibilitychange',()=>{
    revision++;
    clearTimeout(timer);clearTimeout(ticker);
    if(!document.hidden){paint();wake();}
  });
  window.addEventListener('online',wake);
  window.addEventListener('offline',()=>{offline=true;paint();});
  void poll();
}
