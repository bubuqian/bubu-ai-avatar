// Local, read-only telemetry. No media, scripts, credentials or raw service errors in snapshots.
import {progressLabel} from './dist/progress-label.js';

const sec=(a,b)=>Math.max(0,(a-b)/1000);
const valid=n=>Number.isFinite(n)&&n>0;
const terminal=s=>!['running','queued'].includes(s);
const video=j=>['test','full'].includes(j.kind);
const count=j=>Object.values(j.tracks||{}).filter(t=>t?.asset).length;
const median=values=>{
  const list=values.filter(valid).sort((a,b)=>a-b),i=list.length>>1;
  return list.length%2?list[i]:list.length?(list[i-1]+list[i])/2:null;
};
const runningPhases=new Map([
 ['jobs.queued','queued'],['jobs.reconnect','reconnect'],['jobs.waiting','waiting'],
 ['jobs.comfyRender','generating'],['jobs.videoRender','generating'],['jobs.imageRenderAnchor','generating'],['jobs.imageRenderBg','generating'],
 ['jobs.sceneQuality','checking'],['jobs.sceneHistory','checking'],['jobs.verifyFinal','checking'],
 ['jobs.sceneRender','rendering'],['jobs.autoRetry','retry'],['jobs.sceneRetry','retry'],
 ['jobs.joining','joining'],['jobs.saveMedia','saving'],['jobs.prepare','preparing']
]);
const waiting=phase=>['queued','waiting','reconnect'].includes(phase);
const phaseFor=j=>runningPhases.get(j.stepId)||(!video(j)&&j.phase)||'running';
const label=t=>({...t,labelZh:progressLabel(t,'zh'),labelEn:progressLabel(t,'en')});
const controls=['scene','current','total','labelId','count','previous','slot'];
function safeArgs(obj){
  return Object.fromEntries(controls.filter(k=>Object.hasOwn(obj||{},k)&&
    (typeof obj[k]==='boolean'||Number.isFinite(obj[k])||typeof obj[k]==='string'&&/^[\w.-]{1,60}$/.test(obj[k]))).map(k=>[k,obj[k]]));
}
function group(j){
  return j.kind==='anchor'?'anchor:'+j.anchorMethod:j.kind==='voice-batch'?'voice':
    j.kind==='request'?'request:'+j.requestType:j.kind;
}
// Samples include only successful work. Keep a bounded cache instead of scanning jobs on every poll.
function observations(j){
  if(j.status!=='done')return [];
  const stats=j.stats||{};
  if(video(j)){
    const rows=Object.values(j.quality?.rows||{}),duration=stats.videoSeconds;
    if(!valid(duration))return [];
    const out=[['render:'+stats.width+'x'+stats.height,stats.compositionSeconds/duration],['join',stats.joinSeconds]];
    if(rows.length&&rows.every(r=>r.attempts?.some(a=>a.n===r.selected&&a.modelSeconds>0)))out.push(['model',stats.modelSeconds/duration]);
    return out;
  }
  if(group(j)==='voice'){
    const tracks=j.kind==='voice'?[stats]:Object.values(j.tracks||{}).map(t=>t.stats);
    return tracks.filter(t=>valid(t?.synth_seconds)).map(t=>['voice',(t.load_seconds||0)+t.synth_seconds]);
  }
  const elapsed=j.runClock?.workSeconds;
  if(j.kind==='request'&&elapsed<.6)return [];
  return [[group(j),valid(elapsed)?elapsed/(j.runClock.total||1):j.anchorMethod==='cutout'?stats.seconds:stats.modelSeconds]];
}

export function progressTracker({clock=Date.now}={}){
  const live=new Map(),recent=new Map(),history=new Map();
  function remember(j){
    const rows=observations(j).filter(([,v])=>valid(v));
    if(rows.length){
      history.delete(j.id);history.set(j.id,rows.slice(-40));
      if(history.size>100)history.delete(history.keys().next().value);
    }
  }
  function rates(key){
    return [...history.values()].flat().filter(([k])=>k===key).slice(-6).map(([,v])=>v);
  }
  function begin(j,{total=null,operation='',completed=0}={}){
    const now=clock();
    recent.delete(j.id);
    j.runClock={startedAt:now,updatedAt:now,phase:'preparing',total,completed,operation,waitingMs:0};
    live.set(j.id,{job:j,base:completed,units:null,sample:null,tick:now});
  }
  function sample(j,value){
    const slot=live.get(j.id);
    if(!slot||slot.job!==j)return;
    if(value&&(!Number.isSafeInteger(value.max)||!Number.isSafeInteger(value.value)||value.max<=0||value.value<0||value.value>value.max))return;
    if(value&&slot.sample?.value===value.value&&slot.sample?.node===value.node)return;
    if(value&&slot.sample?.node===value.node&&slot.sample.value>value.value)return;
    slot.sample=value?{node:String(value.node),value:value.value,max:value.max}:null;slot.tick=clock();
    if(value)slot.sampleComplete=value.max===value.value;
  }
  function layout(j,units,size){
    const slot=live.get(j.id);
    if(!slot)return;
    slot.units=units;slot.size=size;
  }
  // Preserve the last public state until status.json has been atomically replaced.
  function hold(j){
    const slot=live.get(j.id);
    if(slot?.job===j)slot.pending??=describe(j);
  }
  function change(j,{phase=phaseFor(j),completed,current}={}){
    const slot=live.get(j.id),r=j.runClock,now=clock();
    if(!slot||slot.job!==j||!r)return;
    if(waiting(r.phase))r.waitingMs+=Math.max(0,now-r.updatedAt);
    r.updatedAt=slot.tick=now;
    r.phase=terminal(j.status)?j.status:phase;
    if(phase!=='generating'||terminal(j.status)){slot.sample=null;slot.sampleComplete=false;}
    if(phase==='retry'){slot.retried=true;slot.unitStart=sec(now-r.waitingMs,r.startedAt);}
    if(j.kind==='voice-batch')r.completed=count(j);
    if(completed!==undefined)r.completed=completed;
    if(current!==undefined)r.current=current;
    if(!terminal(j.status))return;
    if(j.status==='done'&&r.total)r.completed=r.total;
    r.workSeconds=sec(now-r.waitingMs,r.startedAt);
    if(!slot.pending)publish(j);
  }
  function publish(j){
    const slot=live.get(j.id),r=j.runClock;
    if(slot?.job!==j||!terminal(j.status))return;
    delete slot.pending;
    if(!r.operation&&!slot.retried)remember(j);
    recent.set(j.id,describe(j));
    live.delete(j.id);
    if(recent.size>45)recent.delete(recent.keys().next().value);
  }
  function estimate(j,slot,work){
    const r=j.runClock,done=r.completed-slot.base;
    if(r.operation||['checking','joining'].includes(r.phase)&&j.stepId!=='jobs.sceneQuality')return {};
    if(video(j)){
      if(!slot.units)return {};
      const model=rates('model'),render=rates('render:'+slot.size),join=rates('join');
      const remaining=slot.units.filter(unit=>!unit.done());
      const hasNew=remaining.some(u=>u.fresh);
      const observations=slot.units.filter(u=>u.done()).map(u=>u.measured()).filter(Boolean);
      const local=observations.filter(x=>valid(x.model)).map(x=>x.model);
      const localRender=observations.map(x=>x.render).filter(valid);
      const modelRate=median([...model,...local]),postRate=median([...render,...localRender]);
      if(!remaining.length||!postRate||hasNew&&!modelRate)return {};
      const left=remaining.reduce((sum,u)=>sum+(postRate+(u.fresh?modelRate:0))*u.seconds,0);
      return {eta:left+(median(join)||0)-Math.max(0,work-(slot.unitStart??0)),
        samples:hasNew?model.length+local.length:render.length+localRender.length};
    }
    const ratesForKind=rates(group(j)),total=r.total??1;
    const inRun=done>0&&valid(slot.lastCompletedWork)?slot.lastCompletedWork/done:null;
    const perUnit=median([...ratesForKind,inRun,inRun]);
    if(!perUnit||total<=r.completed||j.kind==='request'&&ratesForKind.length<3)return {};
    return {eta:(total-r.completed)*perUnit-(work-(slot.lastCompletedWork||0)),samples:ratesForKind.length+done};
  }
  function checkpoint(j){
    const slot=live.get(j.id);
    if(!slot)return;
    const r=j.runClock;
    slot.lastCompletedWork=slot.unitStart=sec(clock()-r.waitingMs,r.startedAt);
  }
  function describe(j){
    const slot=live.get(j.id),r=j.runClock;
    if(slot?.pending)return slot.pending;
    if(!r)return undefined;
    const status=j.status,finished=terminal(status),now=finished?r.updatedAt:clock();
    const updatedAt=Math.max(r.updatedAt,slot?.tick||0);
    const total=r.total,completed=total?Math.min(r.completed,total):null;
    const elapsedSeconds=Math.floor(sec(now,r.startedAt));
    const work=sec(now-r.waitingMs,r.startedAt);
    const estimateNow=slot&&!finished&&!waiting(r.phase)?estimate(j,slot,work):{};
    const stalled=!finished&&!waiting(r.phase)&&sec(now,updatedAt)>Math.max(120,(estimateNow.eta||0)*1.5);
    const reason=finished?status:r.phase==='reconnect'?'reconnect':waiting(r.phase)?'waiting':stalled?'stalled':
      r.phase==='joining'||j.stepId==='jobs.verifyFinal'||r.phase==='checking'&&j.kind==='studio'?'finishing':
      !Number.isFinite(estimateNow.eta)?'learning':estimateNow.eta<=0?'overdue':'';
    const finishing=slot?.sampleComplete&&!slot.sample&&!finished;
    return label({id:j.id,projectId:j.projectId||'',kind:j.kind,status,anchorMethod:j.anchorMethod,
      partial:j.partial===true,postOnly:!!r.postOnly,
      requestType:j.requestType,stepId:finishing?'jobs.afterSampling':j.stepId,stepArgs:safeArgs(j.stepArgs),phase:finished?status:r.phase,
      startedAt:r.startedAt,updatedAt,elapsedSeconds,etaSeconds:!reason?Math.ceil(estimateNow.eta):null,
      reason,stalled,samples:estimateNow.samples||0,current:r.current||null,completed,total,
      percent:status==='done'?100:total&&total>1&&completed<total?Math.floor(100*completed/total):null,
      sample:finished||waiting(r.phase)?null:slot?.sample||null});
  }
  function request(id,requestType,projectId=''){
    const j={id,kind:'request',requestType,projectId,status:'running'};
    begin(j);change(j);
    return ok=>{
      if(!live.has(id))return;
      j.status=ok?'done':'error';change(j);
    };
  }
  function snapshot({items=[],backend}={},filters={}){
    const now=clock(),matches=t=>(!filters.projectId||filters.projectId===t.projectId)&&(!filters.jobId||filters.jobId===t.id);
    for(const [id,t] of recent)if(now-t.updatedAt>60000)recent.delete(id);
    const tasks=[...live.values()].map(slot=>describe(slot.job)).filter(matches);
    const ended=[...recent.values()].filter(matches);
    for(const q of items){
      if(!matches(q))continue;
      if(!['waiting','held','uncertain','dispatch'].includes(q.state)){
        // A client may keep polling the queue receipt even after dispatch.
        if(filters.jobId!==q.id)continue;
        const alias=live.has(q.job)?describe(live.get(q.job).job):recent.get(q.job);
        if(alias&&alias.projectId===q.projectId){
          (terminal(alias.status)?ended:tasks).push({...alias,id:q.id,linkedJobId:q.job});
          continue;
        }
        const status=['running','done','review','error'].includes(q.state)?q.state:'paused';
        (terminal(status)?ended:tasks).push(label({id:q.id,projectId:q.projectId,kind:'queue',status,
          linkedJobId:q.job,phase:status,queueState:q.state,scheduledAt:q.at,startedAt:q.created,
          updatedAt:q.updated||q.created,elapsedSeconds:null,etaSeconds:null,reason:status==='running'?'waiting':status,
          completed:null,total:null,current:null,percent:status==='done'?100:null,sample:null,samples:0,stalled:false}));
        continue;
      }
      const lost=backend==='offline'&&q.state==='waiting'&&q.at<=now;
      tasks.push(label({id:q.id,projectId:q.projectId,kind:'queue',status:'queued',phase:lost?'reconnect':'waiting',
        queueState:q.state,scheduledAt:q.at,startedAt:q.created,updatedAt:q.created,elapsedSeconds:Math.floor(sec(now,q.created)),
        etaSeconds:null,reason:lost?'reconnect':'waiting',completed:null,current:null,total:null,percent:null,sample:null,samples:0,stalled:false}));
    }
    return {serverTime:now,tasks,recent:ended};
  }
  return {remember,begin,hold,publish,change,layout,sample,checkpoint,describe,request,snapshot,drop:id=>live.delete(id)};
}
