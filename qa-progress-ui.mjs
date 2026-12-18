import {test} from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {requestKind} from './dist/request-kinds.js';
import {progressLabel} from './dist/progress-label.js';
import {taskView,pagePolling,workspacePollDelay} from './dist/task-progress.js';
import {selectUiLanguage} from './dist/ui-language.js';

const now=1700000000000;
function pollingFixture(){
  const page=new EventTarget(),pending=new Map();
  page.hidden=false;
  return {page,timers:{
    setTimeout(fn,ms){const key=Symbol();pending.set(key,{fn,ms});return key;},
    clearTimeout(key){pending.delete(key);}
  },visibility(hidden){page.hidden=hidden;page.dispatchEvent(new Event('visibilitychange'));},
  delays:()=>Array.from(pending.values(),v=>v.ms),
  fire(){
    assert.equal(pending.size,1);
    const [[key,{fn}]]=pending;pending.delete(key);return fn();
  }};
}
test('idle workspace sleeps in background but collects pending candidates and wakes immediately',async()=>{
  const f=pollingFixture(),calls=[];
  let pending=false;
  const schedule=pagePolling({...f,delay:h=>workspacePollDelay(h,pending),run:h=>{calls.push(h);}});
  assert.deepEqual(f.delays(),[5000]);
  f.visibility(true);assert.deepEqual(f.delays(),[]);
  pending=true;schedule();assert.deepEqual(f.delays(),[15000]);
  await f.fire();assert.deepEqual(calls,[true]);
  pending=false;await f.fire();assert.deepEqual(f.delays(),[]);
  pending=true;f.visibility(false);await Promise.resolve();
  assert.deepEqual(calls,[true,true,false]);assert.deepEqual(f.delays(),[1800]);
});

test('one wake during a live heartbeat; expired views stay stopped',async()=>{
  const f=pollingFixture(),calls=[];
  let resolve;
  pagePolling({...f,delay:h=>h?15000:2500,run:h=>{
    calls.push(h);return new Promise(r=>{resolve=r;});
  }});
  f.visibility(true);const first=f.fire();
  f.visibility(false);f.visibility(true);f.visibility(false);
  assert.deepEqual(calls,[true]);assert.deepEqual(f.delays(),[]);
  resolve();await first;assert.deepEqual(f.delays(),[0]);
  const next=f.fire();assert.deepEqual(calls,[true,false]);
  resolve(false);await next;f.visibility(true);f.visibility(false);
  assert.deepEqual(calls,[true,false]);assert.deepEqual(f.delays(),[]);
});
const render={id:'j-1234567890123456',projectId:'p-123456789012345678901234',kind:'full',status:'running',
  phase:'generating',stepId:'jobs.comfyRender',stepArgs:{slot:'scene-02'},startedAt:now-34000,updatedAt:now-4000,
  observedAt:now,elapsedSeconds:34,etaSeconds:60,completed:1,total:5,percent:20,samples:3,sample:{value:2,max:8,node:'42'}};
const queue={id:'q-3',kind:'queue',status:'queued',queueState:'held',startedAt:now-5000,updatedAt:now-5000};
test('shared request routing excludes app polling, editor autosaves, and prompt previews',()=>{
  for(const path of ['jobs?project=abc','health','config','projects','progress','studio-versions/abc']){
    assert.equal(requestKind('/api/'+path,'GET'),'');
  }
  for(const route of ['prompts/preview','projects/abc','operations'])assert.equal(requestKind('/api/'+route,'POST','list'),'');
  for(const [route,type] of Object.entries({'assets':'upload','preflight':'preflight','jobs':'submit',
    'presentation/abc/file':'importDeck','presentation/abc/plan':'presentation','portable/abc/prepare?rev=2':'pack',
    'performance/plan':'performance','studio-versions/p/j/render':'submit','jobs/j/recompose-scene':'submit',
    'captions/align':'align','animations/preview':'preview','ai/test':'testAI'}))assert.equal(requestKind('/api/'+route),type);
});
test('localized labels share server-safe task metadata; nested audio phases and review state stay translated',()=>{
  const batch={stepId:'jobs.audioBatchStep',stepArgs:{current:2,total:5,scene:4,label:'PRIVATE',labelId:'jobs.audioLoad'}};
  assert.equal(progressLabel(batch,'en'),'Audio 2/5 · segment 4 · Loading the VoxCPM2 model');
  assert.match(progressLabel(batch,'zh'),/正在加载 VoxCPM2/u);
  assert.match(progressLabel({...render,phase:'reconnect'},'en'),/Reconnecting/u);
  assert.match(progressLabel({...render,status:'review'},'zh'),/复核/u);
  assert.equal(progressLabel({...render,status:'error'},'en'),'Failed');
  assert.match(progressLabel(queue,'en'),/Operations/u);
  assert.equal(progressLabel({kind:'request',requestType:'upload'},'zh'),'上传素材');
});
test('clocks tick independently; unknown progress never becomes a fake percentage or a failed job',()=>{
  for(const language of ['zh','en']){
    selectUiLanguage(language,{remember:false});
    const view=taskView(render,now+5000);
    assert.match(view.time,/00:39/u);
    assert.match(view.remaining,/00:55/u);
    assert.match(view.sampling,/2\/8/u);assert.equal(view.percent,20);assert.match(view.count,/1\/5/u);
    assert.equal(taskView(render,now+61000).tone,'notice');
    assert.equal(taskView({...render,status:'error'},now+5000).tone,'error');
    const stalled=taskView({...render,stalled:true},now);
    assert.equal(stalled.tone,'notice');assert.doesNotMatch(stalled.remaining,/01:00/u);
    const offline=taskView(render,now,true);
    assert.equal(offline.tone,'notice');assert.match(offline.remaining,/重连|reconnect/u);
    const learning=taskView({...render,etaSeconds:null,percent:null,sample:null},now);
    assert.equal(learning.percent,null);assert.equal(learning.sampling,'');assert.match(learning.remaining,/样本不足|Not enough/u);
    assert.equal(/\p{Script=Han}/u.test(learning.remaining),language==='zh');
    assert.equal(taskView({...render,status:'done'},now+9000).remaining,'');
  }
});

test('weighted video percent, real sampling, and stale or missing ETAs stay distinct in both languages',()=>{
  for(const language of ['zh','en']){
    selectUiLanguage(language,{remember:false});
    const first={...render,completed:0,current:1,percent:12,total:4};
    const view=taskView(first,now);
    assert.match(view.count,/0\/4/);assert.match(view.sampling,/2\/8/);
    assert.equal(view.percent,12);assert.match(view.remaining,/01:00/);
    for(const patch of [{reason:'learning'},{reason:'overdue'},{phase:'reconnect'},{reason:'waiting'},
      {phase:'joining'},{reason:'finishing'},{updatedAt:now-121000},{observedAt:now-20000}]){
      const stale=taskView({...first,...patch,percent:100},now);
      assert.ok(stale.percent<100);
      assert.doesNotMatch(stale.remaining,/\d+:\d+/);
      assert.equal(/\p{Script=Han}/u.test(stale.remaining),language==='zh');
    }
    assert.equal(taskView({...first,status:'done',percent:100},now).percent,100);
  }
});

// Headless browser, intercepted fixtures only. No server, real work, or model access.
test('global progress: refresh, keyboard, locale, multiple tasks, reconnect and short operations',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:40000},async context=>{
  const puppeteer=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
    join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(puppeteer,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,
    args:['--disable-gpu','--no-first-run','--disable-background-networking']});
  context.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>faults.push(e.message));
  const base='http://avatar-progress-fixture.test';
  const markup=`<!doctype html><html><head><meta charset="utf-8">
    <link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/studio-shell.css">
    <link rel="stylesheet" href="/task-progress.css"></head><body>
    <header><button id="first">Bubu AI Avatar</button></header><main><button id="run">Render</button></main>
    <dialog id="app-settings"><button>Close</button></dialog>
    <script type="module">
      import {mountTaskProgress,trackRequest} from './task-progress.js';
      import {selectUiLanguage} from './ui-language.js';
      window.track=trackRequest;window.language=selectUiLanguage;mountTaskProgress();
    </script></body></html>`;
  const completed={...render,status:'done',percent:100,stepId:'jobs.videoReady',sample:null,etaSeconds:0};
  let tasks=[],recent=[completed],unavailable=false,calls=0,serverTime=now,archive;
  const lookups=[];
  await page.setRequestInterception(true);
  page.on('request',r=>{void (async()=>{
    const url=new URL(r.url()),p=url.pathname;
    if(url.origin!==base)return r.abort();
    if(p==='/')return r.respond({contentType:'text/html; charset=utf-8',body:markup});
    if(p==='/api/progress'){
      calls++;
      const jobId=url.searchParams.get('jobId');
      if(jobId)lookups.push(jobId);
      const body=jobId?await archive:{tasks,recent,serverTime};
      return r.respond({status:unavailable?503:200,contentType:'application/json',body:JSON.stringify(body)});
    }
    if(/^\/[\w-]+\.(css|js)$/u.test(p))return r.respond({
      contentType:p.endsWith('.css')?'text/css':'text/javascript',body:await readFile(join(import.meta.dirname,'dist',p.slice(1)))});
    return r.abort();
  })().catch(e=>faults.push(e.message));});
  const panel='#task-progress',toggle='#task-progress-toggle',list='#task-progress-list';
  const text=selector=>page.$eval(selector,e=>e.innerText);
  const wake=()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.goto(base,{waitUntil:'networkidle0'});
  assert(calls>0);assert(await page.$eval(panel,e=>e.hidden));
  await page.evaluate(()=>window.track('/api/assets')());
  assert(await page.$eval(panel,e=>e.hidden));
  tasks=[render,queue];recent=[];
  await wake();await page.waitForSelector(panel,{visible:true});
  assert.match(await text(toggle),/采样 2\/8/u);
  await page.reload();await page.waitForSelector(panel,{visible:true});
  await page.focus(toggle);await page.keyboard.press('Enter');
  await page.waitForSelector(list,{visible:true});
  assert.equal(await page.$$eval('.tp-row',rows=>rows.length),2);
  assert.equal(await page.$eval('.tp-overall',e=>e.value),20);
  assert.equal(await page.$eval('.tp-step',e=>e.max),8);
  await page.evaluate(()=>window.language('en'));
  assert.match(await text(toggle),/Segments done 1\/5/u);
  assert.doesNotMatch(await text(panel),/\p{Script=Han}/u);
  for(const width of [320,375,768,1280,1440]){
    await page.setViewport({width,height:810});
    assert(await page.$eval(toggle,e=>e.scrollWidth<=e.clientWidth+1&&
      e.getBoundingClientRect().bottom<=document.getElementById('run').getBoundingClientRect().top),String(width));
  }
  await page.focus(list);await page.keyboard.press('Escape');
  assert(await page.$eval(list,e=>e.hidden));assert.equal(await page.evaluate(()=>document.activeElement.id),toggle.slice(1));
  unavailable=true;await wake();
  await page.waitForFunction(()=>document.getElementById('task-progress-toggle').innerText.includes('offline'));
  assert.match(await text(toggle),/sampling 2\/8/u);
  unavailable=false;tasks=[];recent=[completed];await wake();
  await page.waitForFunction(()=>document.getElementById('task-progress-toggle').innerText.includes('video joined'));
  assert.doesNotMatch(await text(toggle),/offline/u);
  // A task can finish between a submit and the next poll. Only its receipt
  // may bring a recent result into the view; never replay unrelated history.
  await page.reload({waitUntil:'networkidle0'});
  assert(await page.$eval(panel,e=>e.hidden));
  await page.evaluate(id=>window.track('/api/jobs')(true,id),render.id);
  await page.waitForFunction(()=>document.getElementById('task-progress-toggle').innerText.includes('video joined'));
  await page.reload({waitUntil:'networkidle0'});
  const upload={kind:'request',id:'r-1',requestType:'upload',startedAt:now-1400,updatedAt:now-1400,status:'running'};
  tasks=[upload];
  await page.evaluate(()=>{
    document.getElementById('app-settings').showModal();
    window.done=[window.track('/api/assets'),window.track('/api/assets')];
  });
  await page.waitForSelector('#app-settings #task-progress-toggle',{visible:true});
  await page.click(toggle);
  await page.waitForFunction(()=>document.querySelectorAll('.tp-row').length===2);
  assert.match(await text(toggle),/2 tasks/u);
  tasks=[];recent=[{...upload,status:'done',updatedAt:now}];
  await page.evaluate(()=>{window.done.forEach(f=>f());document.getElementById('app-settings').close();});
  await page.waitForSelector('body>#task-progress:not([hidden])',{visible:true});
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.tp-row')).every(e=>e.innerText.includes('Complete')));
  assert.equal(await page.$$eval('.tp-row',rows=>rows.length),2);
  assert.deepEqual(lookups,[],'ordinary refresh, recent results, short requests and queue changes need no lookup');
  // Returning to a hidden tab after the server evicted the recent result.
  tasks=[render,queue];recent=[];
  await page.reload();await page.waitForSelector(panel,{visible:true});
  const other=await browser.newPage();
  assert(await page.evaluate(()=>document.hidden));
  serverTime+=90000;tasks=[];archive={tasks:[],recent:[completed],serverTime};
  await page.bringToFront();
  await page.waitForFunction(()=>document.getElementById('task-progress-toggle').innerText.includes('video joined'));
  assert.deepEqual(lookups,[render.id]);
  await other.close();
  // A new submission of the same ID invalidates a late archive result.
  tasks=[render];await wake();
  await page.waitForFunction(()=>document.getElementById('task-progress-toggle').innerText.includes('sampling'));
  tasks=[];
  let release;
  archive=new Promise(resolve=>{release=resolve;});
  const request=page.waitForRequest(r=>r.url().endsWith('?jobId='+render.id));
  await wake();await request;
  tasks=[{...render,sample:null,phase:'rendering',stepId:'jobs.sceneRender',stepArgs:{scene:2}}];
  await page.evaluate(id=>{
    const node=document.getElementById('task-progress-toggle');
    window.stale=false;
    new MutationObserver(()=>{if(node.innerText.includes('video joined'))window.stale=true;})
      .observe(node,{childList:true,subtree:true});
    window.track('/api/jobs/'+id+'/resume')(true,id);
  },render.id);
  release({tasks:[],recent:[completed],serverTime});
  await page.waitForFunction(()=>document.getElementById('task-progress-toggle').innerText.includes('compositing'));
  assert.equal(await page.evaluate(()=>window.stale),false);
  // A different job's result is not a confirmation.
  archive={tasks:[],recent:[{...completed,id:'j-0000000000000000'}],serverTime};tasks=[];await wake();
  await page.waitForFunction(()=>document.getElementById('task-progress-toggle').innerText.includes('Result unavailable'));
  assert.deepEqual(lookups,[render.id,render.id,render.id]);
  assert.deepEqual(faults,[]);
});

// Real editor, mocked requests. Hold only the editor's repeating timer so the
// test can step through a 15 s background check without delaying autosave.
test('hidden editor receives batch audio once, saves changes and refreshes on return',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:25000},async t=>{
  const puppeteer=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
    join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(puppeteer,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,
    args:['--disable-gpu','--mute-audio','--disable-background-networking','--no-first-run']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[],base='http://editor-progress.test';
  page.setDefaultTimeout(5500);
  page.on('pageerror',err=>faults.push(err.message));
  await page.evaluateOnNewDocument(()=>{
    const later=window.setTimeout.bind(window),cancel=window.clearTimeout.bind(window);
    const jobs=new Map();let serial=0;
    window.setTimeout=(fn,ms,...args)=>{
      if(fn.name!=='tick'||![1800,5000,15000].includes(ms))return later(fn,ms,...args);
      jobs.set(--serial,{fn,ms});return serial;
    };
    window.clearTimeout=id=>{if(!jobs.delete(id))cancel(id);};
    window.delays=()=>Array.from(jobs.values(),v=>v.ms);
    window.fire=()=>jobs.values().next().value.fn();
  });
  const pid=render.projectId,ref='a-aaaaaaaaaaaaaaaa.wav',asset='a-bbbbbbbbbbbbbbbb.wav';
  const line={text:'Demo',language:'en'},slot={...line,ref,key:'first'};
  const batch={id:render.id,status:'running',kind:'voice-batch',projectId:pid,tracks:{}};
  const project={id:pid,type:'free',rev:1,draft:{title:'Initial',profile:'avatar-production@1.0.0',mode:'talk',
    stage:'studio',voiceRef:ref,voiceBatch:{id:batch.id,slots:{'01':slot}},
    scenes:[{...line,layout:'host',motion:'steady',manuscriptKey:slot.key}]}};
  const api='/api/projects/'+pid;
  let health=0,checks=0,lastJob;
  await page.setRequestInterception(true);
  page.on('request',r=>{void (async()=>{
    const u=new URL(r.url()),p=u.pathname;
    if(u.origin!==base)return r.abort();
    if(p==='/'||/^\/[\w-]+\.(js|css)$/u.test(p))return r.respond({
      contentType:p==='/'?'text/html;charset=utf-8':p.endsWith('.js')?'text/javascript':'text/css',
      body:await readFile(join(import.meta.dirname,'dist',p==='/'?'index.html':p.slice(1)))});
    const reply=(v,status=200)=>r.respond({status,contentType:'application/json',body:JSON.stringify(v)});
    if(p==='/api/config')return reply({profile:{id:project.draft.profile}});
    if(p==='/api/health'){health++;return reply({online:true,idle:true});}
    if(p==='/api/progress')return reply({tasks:[],recent:[],serverTime:Date.now()});
    if(p==='/api/prompts/preview')return reply({prompt:'Fixture',performance:[],editRows:[]});
    if(p==='/api/audio/info')return reply({seconds:5,alignedSeconds:5});
    if(p===api){
      if(r.method()==='POST'){project.draft=JSON.parse(r.postData()).draft;project.rev++;}
      return reply(project);
    }
    if(p==='/api/jobs'){
      checks++;assert.equal(r.method(),'GET');
      if(checks===1)return reply({error:'Temporary outage'},503);
      return reply({items:lastJob?[lastJob]:[],total:lastJob?1:0,tracked:[batch],active:null});
    }
    return reply({},404);
  })().catch(e=>{faults.push(e.message);void r.abort().catch(()=>{});});});
  await page.goto(base+'/?project='+pid);
  await page.waitForFunction(()=>window.delays().length===1);
  const other=await browser.newPage();
  await page.waitForFunction(()=>document.hidden,{polling:50});
  assert.deepEqual(await page.evaluate(()=>window.delays()),[15000]);
  const before=health;
  await page.evaluate(()=>window.fire());
  assert.equal(checks,2);
  assert.deepEqual(await page.evaluate(()=>window.delays()),[15000]);
  batch.status='done';batch.tracks['01']={asset,seconds:5,alignedSeconds:5};
  const saved=page.waitForRequest(r=>new URL(r.url()).pathname===api&&r.method()==='POST'&&
    JSON.parse(r.postData()).draft.voiceBatch.received.includes(asset));
  await page.evaluate(async()=>{
    const title=document.getElementById('title');
    title.value='Updated';title.dispatchEvent(new Event('input'));
    await window.fire();
  });
  const {draft}=JSON.parse((await saved).postData());
  assert.equal(draft.title,'Updated');
  assert.deepEqual(draft.voiceBatch.received,[asset]);
  assert.equal(draft.scenes[0].voiceDrafts.length,1);
  assert.equal(draft.scenes[0].audio,'');
  assert.equal(health,before);
  assert.deepEqual(await page.evaluate(()=>window.delays()),[]);
  const previous=checks;
  lastJob={id:'j-aaaaaaaaaaaaaaaa',kind:'test',title:'Latest',status:'done',step:'Finished'};
  await page.bringToFront();
  await page.waitForSelector('#jobs [data-job-id="'+lastJob.id+'"]',{timeout:3000});
  assert.equal(checks,previous+1);
  assert.deepEqual(await page.evaluate(()=>window.delays()),[5000]);
  // Reopening an already collected batch must not revive the hidden timer
  // or add the same recording twice, even if it remains a tracked job.
  await page.reload();
  await page.waitForFunction(()=>window.delays()[0]===5000);
  assert.equal(await page.$eval('#title',input=>input.value),'Updated');
  assert.equal(project.draft.scenes[0].voiceDrafts.length,1);
  await other.bringToFront();
  await page.waitForFunction(()=>document.hidden,{polling:50});
  assert.deepEqual(await page.evaluate(()=>window.delays()),[]);
  await other.close();
  await page.close();
  assert.deepEqual(faults,[]);
});
