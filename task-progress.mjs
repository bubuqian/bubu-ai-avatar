// Local, read-only telemetry. No media, scripts, credentials or raw service errors in snapshots.
import {progressLabel,staleProgressSeconds} from './dist/progress-label.js';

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
 ['jobs.joining','joining'],['jobs.saveMedia','saving'],['jobs.prepare','preparing'],
 ['jobs.scenePrepare','preparing'],['animation.preparingScene','animating']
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
// Per second of aligned footage. A presenter may also have an animated overlay:
// its up-front animation pass, H3 inference and final composite are separate work.
const renderKind=u=>u.animation?'animated':u.fresh?'fresh':u.reuse?'reuse':'board';
function measuredRates(units){
  const data={model:[],animation:[],render:[],fresh:[],reuse:[],board:[],animated:[]};
  for(const u of units){
    const prepared=u.animation?u.prepared?.():0;
    if(valid(prepared))data.animation.push(prepared/u.seconds);
    const take=u.done()&&u.measured?.();
    if(!take)continue;
    if(u.fresh)data.model.push(take.model);
    // The server records animation preparation in renderSeconds too.
    const post=take.render-prepared/u.seconds;
    data[renderKind(u)].push(post);
    data.render.push(post);
  }
  const rates=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,median(v)]));
  return {...rates,modelSamples:data.model.filter(valid).length,postSamples:data.render.filter(valid).length};
}

// Persist only aggregate rates on successful runs. Old mixed jobs don't say
// how much footage went through H3, so never divide their model time by *all*
// the footage. The preflight report uses the same history as live progress.
export function videoTiming(j){
  if(!j)return null;
  const s=j.stats,r=j.runClock;
  if(!video(j)||j.status!=='done'||!valid(s?.videoSeconds)||r?.operation||r?.retried)return null;
  let rates=r?.videoRates;
  if(!rates||typeof rates!=='object'||Array.isArray(rates)){
    // An incomplete legacy row cannot prove that all footage was generated.
    const rows=Object.values(j.quality?.rows||{});
    const generated=rows.length&&rows.every(row=>row?.selected!=null&&Array.isArray(row.attempts)&&
      row.attempts.some(a=>a?.n===row.selected&&valid(a.modelSeconds)));
    rates={model:generated&&valid(s.modelSeconds)?s.modelSeconds/s.videoSeconds:null,
      render:valid(s.compositionSeconds)?s.compositionSeconds/s.videoSeconds:null};
  }
  return {...rates,size:s.width+'x'+s.height,seconds:s.videoSeconds,join:s.joinSeconds};
}
export function videoCosts(history,local={},size){
  const forSize=size?history.filter(h=>h.size===size):history;
  const values=(key,source=forSize)=>source.map(h=>h[key]).filter(valid).slice(-6);
  const model=values('model',history),render=values('render');
  const modelRate=local.model||median(model),post=local.render||median(render);
  const animation=local.animation||median(values('animation'));
  const byKind={};
  for(const k of ['fresh','reuse','board','animated'])byKind[k]=local[k]||median(values(k))||post;
  return {model:modelRate,animation,render:u=>byKind[renderKind(u)],join:median(values('join',history)),
    modelSamples:local.modelSamples||model.length,postSamples:local.postSamples||render.length};
}

// Freeze relative weights at layout: learning a new speed can change ETA,
// never rewrite the amount already done. Fallback ratios are only for the
// meter; an unknown rate must never be used to promise a completion time.
function weightedUnit(unit,cost){
  const post=cost.render(unit)||1;
  return {...unit,prior:unit.done(),sampled:0,inferred:false,
    model:unit.fresh?(cost.model||20*post)*unit.seconds:0,
    prep:unit.animation?(cost.animation||2*post)*unit.seconds:0,post:post*unit.seconds};
}
function videoPercent(units){
  let total=0,earned=0;
  for(const u of units){
    total+=u.model+u.prep+u.post;
    if(u.done())earned+=u.model+u.prep+u.post;
    else{
      if(Number.isFinite(u.prepared?.()))earned+=u.prep;
      // Completing the sampler still leaves decode/save, QC and compositing.
      earned+=u.model*(u.inferred?1:.9*u.sampled);
    }
  }
  // Leave room for joining and verification until the durable done record.
  return total>0?Math.max(earned>0?1:0,Math.min(98,Math.floor(98*earned/total))):null;
}
const currentUnit=(slot,r)=>slot.units?.[(r.current||1)-1];

// Keep a bounded cache instead of scanning jobs on every poll.
function observations(j){
  if(j.status!=='done')return [];
  const stats=j.stats||{};
  if(group(j)==='voice'){
    const tracks=j.kind==='voice'?[stats]:Object.values(j.tracks||{}).map(t=>t?.stats);
    return tracks.filter(t=>valid(t?.synth_seconds)).flatMap(t=>[
      ['voice:synth',t.synth_seconds],
      ...(t.model_reused===true?[]:[['voice',(t.load_seconds||0)+t.synth_seconds]])
    ]);
  }
  const elapsed=j.runClock?.workSeconds;
  if(j.kind==='request'&&elapsed<.6)return [];
  return [[group(j),valid(elapsed)?elapsed/(j.runClock.total||1):j.anchorMethod==='cutout'?stats.seconds:stats.modelSeconds]];
}

export function progressTracker({clock=Date.now}={}){
  const live=new Map(),recent=new Map(),history=new Map(),videos=new Map();
  function remember(j){
    if(!j)return;
    if(video(j)){
      const timing=videoTiming(j);
      if(timing){
        videos.delete(j.id);videos.set(j.id,timing);
        if(videos.size>100)videos.delete(videos.keys().next().value);
      }
      return;
    }
    const rows=observations(j).filter(([,v])=>valid(v));
    if(rows.length){
      history.delete(j.id);history.set(j.id,rows.slice(-60));
      if(history.size>100)history.delete(history.keys().next().value);
    }
  }
  function rates(key){
    // Most polls need only the latest batch, not every observation in history.
    const batches=[...history.values()],latest=[];
    for(let i=batches.length-1;i>=0&&latest.length<6;i--){
      const rows=batches[i];
      for(let k=rows.length-1;k>=0&&latest.length<6;k--){
        if(rows[k][0]===key)latest.push(rows[k][1]);
      }
    }
    return latest.reverse();
  }
  function begin(j,{total=null,operation='',completed=0}={}){
    const now=clock();
    recent.delete(j.id);
    j.runClock={startedAt:now,updatedAt:now,phase:'preparing',total,completed,operation,waitingMs:0};
    live.set(j.id,{job:j,base:completed,units:null,sample:null,tick:now});
  }
  function sample(j,value){
    const slot=live.get(j.id);
    if(slot?.job!==j||terminal(j.status)||!['queued','generating'].includes(j.runClock.phase))return;
    if(value&&(!Number.isSafeInteger(value.max)||!Number.isSafeInteger(value.value)||value.max<=0||value.value<0||value.value>value.max))return;
    if(!value&&!slot.sample)return;
    if(value&&slot.sample&&slot.sample.node===String(value.node)&&
      (slot.sample.value>=value.value||slot.sample.max!==value.max))return;
    slot.sample=value?{node:String(value.node),value:value.value,max:value.max}:null;slot.tick=clock();
    if(value){
      slot.sampleComplete=value.max===value.value;
      const u=currentUnit(slot,j.runClock);
      if(u?.fresh&&j.runClock.phase==='generating')u.sampled=Math.max(u.sampled,value.value/value.max);
    }
  }
  function layout(j,units,size){
    const slot=live.get(j.id);
    if(slot?.job!==j)return;
    const cost=videoCosts([...videos.values()],{},size);
    slot.units=units.map(u=>weightedUnit(u,cost));slot.size=size;
    slot.inRun=slot.units.filter(u=>!u.prior);
    slot.unitStart=sec(clock()-j.runClock.waitingMs,j.runClock.startedAt);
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
    const moved=current!==undefined&&r.current!==current;
    if(moved||r.phase!==phase){
      slot.phaseStart=sec(now-r.waitingMs,r.startedAt);
      if(j.kind==='voice-batch'&&phase==='synth')slot.voiceStart=slot.phaseStart;
    }
    r.updatedAt=slot.tick=now;
    r.phase=terminal(j.status)?j.status:phase;
    if(moved||phase!=='generating'||terminal(j.status)){slot.sample=null;slot.sampleComplete=false;}
    if(j.kind==='voice-batch')r.completed=count(j);
    if(completed!==undefined)r.completed=completed;
    if(current!==undefined)r.current=current;
    const u=currentUnit(slot,r);
    // A websocket event may precede the HTTP poll that confirms execution.
    if(phase==='generating'&&u?.fresh&&slot.sample)u.sampled=Math.max(u.sampled,slot.sample.value/slot.sample.max);
    if(phase==='retry'){
      r.retried=true;slot.unitStart=sec(now-r.waitingMs,r.startedAt);
      if(u){u.sampled=0;u.inferred=false;}
    }
    if(u&&['saving','checking','rendering'].includes(phase))u.inferred=true;
    if(!terminal(j.status))return;
    if(j.status==='done'&&r.total)r.completed=r.total;
    if(j.status==='done'&&slot.inRun?.length&&!r.operation&&!r.retried)r.videoRates=measuredRates(slot.inRun);
    r.workSeconds=sec(now-r.waitingMs,r.startedAt);
    if(!slot.pending)publish(j);
  }
  function publish(j){
    const slot=live.get(j.id),r=j.runClock;
    if(slot?.job!==j||!terminal(j.status))return;
    delete slot.pending;
    if(!r.operation&&!r.retried)remember(j);
    recent.set(j.id,describe(j));
    live.delete(j.id);
    if(recent.size>45)recent.delete(recent.keys().next().value);
  }
  function estimate(j,slot,work){
    const r=j.runClock,done=r.completed-slot.base;
    if(r.operation&&r.operation!=='rerun'||['checking','joining'].includes(r.phase)&&j.stepId!=='jobs.sceneQuality')return {};
    if(video(j)){
      if(!slot.units)return {};
      const remaining=slot.units.filter(unit=>!unit.done());
      if(!remaining.length)return {};
      const cost=videoCosts([...videos.values()],measuredRates(slot.inRun),slot.size);
      const current=currentUnit(slot,r),animating=r.phase==='animating';
      let eta=r.operation?0:cost.join||0,needsModel=false;
      for(const u of remaining){
        const model=u.fresh&&!u.inferred,prep=u.animation&&!Number.isFinite(u.prepared?.());
        if(!cost.render(u)||model&&!cost.model||prep&&!cost.animation)return {};
        needsModel||=model;
        const prepare=prep?cost.animation*u.seconds:0;
        const run=(cost.render(u)+(model?cost.model:0))*u.seconds;
        eta+=prepare+run;
        if(u!==current)continue;
        // Animation runs up front, not inside the H3 loop. Once inference
        // has finished, count only the active post pass against its budget.
        const since=animating||u.inferred?slot.phaseStart:slot.unitStart;
        const spent=Math.max(0,work-(since??0));
        if(spent>=(animating?prepare:run))return {eta:0};
        eta-=spent;
      }
      return {eta,samples:needsModel?cost.modelSamples:cost.postSamples};
    }
    const ratesForKind=rates(group(j)),total=r.total??1;
    if(j.kind==='voice-batch'&&total>r.completed){
      // One cold start per worker, including on resume. Older releases paid
      // for a full load on every line: only their synthesis times are reusable.
      const historical=rates('voice:synth');
      const warm=median(slot.voiced||[])||median(historical);
      const cold=!done&&slot.voiceStart==null;
      const first=cold?median(ratesForKind):warm;
      if(first&&warm){
        const spent=work-(slot.voiceStart??slot.lastCompletedWork??0);
        return {eta:spent>=first?0:first-spent+(total-r.completed-1)*warm,
          samples:(slot.voiced?.length||historical.length)};
      }
    }
    const inRun=done>0&&valid(slot.lastCompletedWork)?slot.lastCompletedWork/done:null;
    const perUnit=j.kind==='studio'&&inRun?inRun:median([...ratesForKind,inRun,inRun]);
    if(!perUnit||total<=r.completed||j.kind==='request'&&ratesForKind.length<3)return {};
    return {eta:(total-r.completed)*perUnit-(work-(slot.lastCompletedWork||0)),samples:ratesForKind.length+done};
  }
  function checkpoint(j){
    const slot=live.get(j.id);
    if(!slot)return;
    const r=j.runClock;
    slot.lastCompletedWork=slot.unitStart=sec(clock()-r.waitingMs,r.startedAt);
    if(j.kind==='voice-batch'&&slot.voiceStart!=null){
      (slot.voiced??=[]).push(slot.lastCompletedWork-slot.voiceStart);
      delete slot.voiceStart;
    }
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
    const stalled=!finished&&!waiting(r.phase)&&sec(now,updatedAt)>staleProgressSeconds;
    const reason=finished?status:r.phase==='reconnect'?'reconnect':waiting(r.phase)?'waiting':stalled?'stalled':
      r.phase==='joining'||j.stepId==='jobs.verifyFinal'||r.phase==='checking'&&j.kind==='studio'?'finishing':
      !Number.isFinite(estimateNow.eta)?'learning':estimateNow.eta<=0?'overdue':'';
    const finishing=slot?.sampleComplete&&!slot.sample&&!finished;
    return label({id:j.id,projectId:j.projectId||'',kind:j.kind,status,anchorMethod:j.anchorMethod,
      partial:j.partial===true,postOnly:!!r.postOnly,
      requestType:j.requestType,stepId:finishing?'jobs.afterSampling':j.stepId,stepArgs:safeArgs(j.stepArgs),phase:finished?status:r.phase,
      startedAt:r.startedAt,updatedAt,elapsedSeconds,etaSeconds:!reason?Math.ceil(estimateNow.eta):null,
      reason,stalled,samples:estimateNow.samples||0,current:r.current||null,completed,total,
      percent:status==='done'?100:!finished&&slot?.units?videoPercent(slot.units):
        total&&total>1&&completed<total?Math.floor(100*completed/total):null,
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
