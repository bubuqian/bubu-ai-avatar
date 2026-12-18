import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readdir,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createStudioViews,showStudio} from './studio-view.mjs';
import {toolsFor,validate} from './agent-contract.mjs';
import {VISUAL_TEMPLATES} from './dist/presentation-options.js';
import {PROFILE} from './profile.mjs';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';

const first='p-'+'1'.repeat(24),second='p-'+'2'.repeat(24);
const viewPattern=/^v-[a-f0-9]{32}$/u;
const http=code=>error=>error.http===code;

test('studio: only a real page visit signals connection, polling never launches twice, idle links expire',async()=>{
  let now=0;
  const views=createStudioViews(async()=>{},()=>now);
  const initial=await views.update({ui:'zh',focus:'templates'});
  const {viewId}=initial;
  assert.match(viewId,viewPattern);
  assert.deepEqual([initial.ui,initial.focus,initial.focusRevision,initial.selectionRevision],['zh','templates',1,0]);
  assert.deepEqual([initial.projectId,initial.graphicStyle,initial.launch],[null,null,false]);
  assert.equal(views.visit(viewId).seen,false);
  const attempts=await Promise.all([1,2,3].map(()=>views.update({viewId,open:true})));
  assert.equal(attempts.filter(r=>r.launch).length,1);
  assert(attempts.every(r=>!r.seen&&!r.connected&&r.focusRevision===1));
  assert(views.visit(viewId,true).connected);
  now+=34999;
  assert((await views.update({viewId})).connected);
  now++;
  const stale=await views.update({viewId,open:true});
  assert(stale.seen&&!stale.connected&&!stale.launch);
  assert(views.visit(viewId,true).connected);
  const manual=await views.update({});
  views.visit(manual.viewId,true);
  assert.equal((await views.update({viewId:manual.viewId,open:true})).launch,false);
  now+=8*3600_000;
  assert.throws(()=>views.visit(viewId),http(404));
  assert.throws(()=>views.choose(viewId,{graphicStyle:'lab-v1'}),http(404));
  await assert.rejects(views.update({viewId}),http(404));
});

test('studio: a view binds one checked project and choices stay in their own conversation',async()=>{
  const checked=[];
  const views=createStudioViews(async id=>{
    checked.push(id);
    if(![first,second].includes(id))throw Error('No such project');
  });
  for(const bad of [null,[],false,{open:1},{focus:'publish'},{ui:'de'},{projectId:'p-no'},{projectId:[first]},
    {viewId:'v-1'},{viewId:['v-'+'1'.repeat(32)]}])
    await assert.rejects(views.update(bad),http(400));
  assert.deepEqual(checked,[]);
  const a=await views.update({}),b=await views.update({projectId:second});
  assert.notEqual(a.viewId,b.viewId);
  for(const bad of [null,{}, {graphicStyle:18},{graphicStyle:'18'},{graphicStyle:'unknown'},{graphicStyle:['lab-v1']}])
    assert.throws(()=>views.choose(a.viewId,bad),http(400));
  assert.equal(views.visit(a.viewId).selectionRevision,0);
  views.choose(a.viewId,{graphicStyle:'lab-v1'});
  await assert.rejects(views.update({viewId:a.viewId,projectId:'p-'+'c'.repeat(24)}),/No such project/u);
  assert.equal(views.visit(a.viewId).projectId,null);
  const current=await views.update({viewId:a.viewId,projectId:first,focus:'portrait'});
  assert(checked.includes(first));
  assert.deepEqual([current.graphicStyle,current.selectionRevision,current.projectId],['lab-v1',1,first]);
  await assert.rejects(views.update({viewId:a.viewId,projectId:second,focus:'video'}),http(409));
  const same=await views.update({viewId:a.viewId});
  assert.deepEqual(same,current);
  const next=await views.update({viewId:a.viewId,projectId:first,focus:'voice'});
  assert.equal(next.focusRevision,current.focusRevision+1);
  const other=views.visit(b.viewId);
  assert.deepEqual([other.projectId,other.graphicStyle,other.selectionRevision],[second,null,0]);
  for(const {id} of VISUAL_TEMPLATES)
    assert.equal(views.choose(b.viewId,{graphicStyle:id}).graphicStyle,id);
  assert.equal(views.visit(a.viewId).graphicStyle,'lab-v1');
});

test('studio: active views are not evicted; only an idle one may be reclaimed',async()=>{
  let now=0;
  const views=createStudioViews(async()=>{},()=>now);
  const rows=await Promise.all(Array.from({length:64},()=>views.update({})));
  await assert.rejects(views.update({}),http(429));
  now+=35001;
  for(const {viewId} of rows.slice(1))views.visit(viewId,true);
  const replacement=await views.update({});
  assert.match(replacement.viewId,viewPattern);
  assert.throws(()=>views.visit(rows[0].viewId),http(404));
  assert(views.visit(rows.at(-1).viewId).connected);
});

test('studio: in-app first, system fallback at most once on the same unseen view',async()=>{
  let now=0;
  const views=createStudioViews(async()=>{},()=>now);
  const ctx={base:'http://127.0.0.1:1',studioView:()=>1,api:(_,input)=>views.update(input)};
  const launches=[];
  const show=input=>showStudio(ctx,input,async url=>{launches.push(url);return true;});
  const inApp=await show({open:false,focus:'templates',projectId:first});
  assert(!inApp.launchRequested&&!inApp.seen);
  views.visit(inApp.viewId,true);
  const seen=await show({viewId:inApp.viewId,open:true});
  assert(seen.connected&&seen.seen&&!seen.launchRequested);
  now+=36000;
  const disconnected=await show({viewId:inApp.viewId,open:true});
  assert(!disconnected.connected&&disconnected.seen&&!disconnected.launchRequested);
  assert.deepEqual(launches,[]);

  const fallback=await show({open:false,focus:'voice',projectId:second});
  assert.deepEqual(launches,[]);
  const attempts=await Promise.all([1,2].map(()=>show({viewId:fallback.viewId,open:true})));
  assert.equal(attempts.filter(r=>r.launchRequested).length,1);
  assert(attempts.every(r=>r.url===fallback.url&&r.projectId===second&&r.focus==='voice'&&!r.connected));
  assert.deepEqual(launches,[fallback.url]);
});

test('studio: failed browser launch returns a manual local link, no system browser or implicit retry',async()=>{
  const views=createStudioViews(async()=>{});
  const ctx={base:'http://127.0.0.1:1',studioView:()=>1,api:(route,body)=>{
    assert.equal(route,'agent/views');return views.update(body);
  }};
  const calls=[];
  const launch=async url=>{calls.push(url);throw Error('no browser');};
  const result=await showStudio(ctx,{focus:'templates',open:true},launch);
  const {viewId,url}=result;
  assert.equal(url,ctx.base+'/live#'+viewId);
  assert.equal(result.launchRequested,false);
  assert.equal((await showStudio(ctx,{viewId,open:true},launch)).url,url);
  assert.deepEqual(calls,[url]);
  await assert.rejects(showStudio({...ctx,studioView:()=>0},{open:true},launch),/Restart/u);
  await assert.rejects(showStudio({...ctx,base:'https://example.invalid'},{open:true},launch),http(400));
  await assert.rejects(showStudio({...ctx,api:async()=>({viewId:'other',launch:true})},{open:true},launch),http(400));
  assert.deepEqual(calls,[url]);
  const direct=await showStudio(ctx,{open:true},async link=>{calls.push(link);return true;});
  assert(direct.launchRequested);
  assert.deepEqual(calls,[url,direct.url]);
  for(const ui of ['zh','en']){
    assert(toolsFor(ui).some(t=>t.name==='avatar_studio_view'));
    validate('studio_view',{ui,viewId,focus:'video',open:false,projectId:first});
  }
  for(const bad of [{projectId:'bad'},{viewId:'bad'},{open:'yes'},{focus:'render'},{consent:true},{approve:true}])
    assert.throws(()=>validate('studio_view',bad));
});

// Use a disposable empty workspace and a port assigned by the OS. There is no
// configured model backend, and no request for opening desktop apps or rendering.
async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'avatar-live-'));
  const env={...process.env,AVATAR_STUDIO_DATA:root,AVATAR_STUDIO_PORT:'0',AVATAR_COMFY_URL:'http://127.0.0.1:1'};
  const child=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,windowsHide:true,env,stdio:['ignore','pipe','pipe']});
  const exited=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null)child.kill();await exited;});
  let log='';
  for(const output of [child.stdout,child.stderr])output.on('data',chunk=>log+=chunk);
  for(let i=0;i<150&&child.exitCode===null&&!/http:\/\/127\.0\.0\.1:\d+\//u.test(log);i++)await delay(60);
  const base=log.match(/http:\/\/127\.0\.0\.1:\d+(?=\/)/u)?.[0];
  assert.ok(base,log);
  env.AVATAR_STUDIO_PORT=new URL(base).port;
  const run=(args,input)=>{
    const proc=spawnSync(process.execPath,['agent.mjs',...args],{cwd:import.meta.dirname,windowsHide:true,env,
      input,timeout:12000,encoding:'utf8'});
    assert.equal(proc.status,0,proc.stderr+proc.stdout);
    return proc.stdout.trim().split(/\r?\n/u).map(line=>JSON.parse(line));
  };
  const cli=body=>run(['studio_view','-'],JSON.stringify({...body,open:false}))[0];
  const api=async(path,body,{status=200,headers={}}={})=>{
    const options=body===undefined?{headers}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)};
    const res=await fetch(base+path,options),data=await res.json();
    assert.equal(res.status,status,path+': '+JSON.stringify(data));
    return data;
  };
  const create=title=>api('/api/projects',{type:'free',draft:{profile:PROFILE.id,mode:'talk',title,scenes:[{text:'Test only'}]}},{status:201});
  const clean=async()=>{
    for(const folder of ['jobs','assets'])assert.deepEqual(await readdir(join(root,folder)),[],folder);
  };
  return {base,cli,run,api,create,clean};
}

test('studio HTTP + CLI + MCP: one view, scoped live heartbeat, no project change or approval', {timeout:45000},async t=>{
  const {base,cli,run,api,create,clean}=await fixture(t);
  assert.equal((await api('/api/agent/identity')).studioView,1);
  const row=cli({focus:'templates',ui:'zh'}),{viewId}=row;
  assert.equal(row.url,base+'/live#'+viewId);
  assert(!row.launchRequested&&!row.seen);
  const link=await fetch(row.url);
  assert.equal(link.status,200);
  assert.equal(link.headers.get('referrer-policy'),'no-referrer');
  assert.equal(link.headers.get('cache-control'),'no-store');
  assert(!(await link.text()).includes(viewId));
  const path='/api/agent/views/'+viewId;
  assert.equal((await api(path)).seen,false);
  assert((await api(path,undefined,{headers:{'X-Studio-View':'live'}})).connected);
  const selection={graphicStyle:'lab-v1'};
  await api(path+'/select',selection,{headers:{origin:'https://example.invalid'},status:403});
  await api(path+'/select',selection,{headers:{'Content-Type':'text/plain'},status:415});
  await api(path+'/select',{graphicStyle:'not-a-template'},{status:400});
  await api(path,{focus:'video'},{status:404});
  await api('/api/agent/views/v-'+'a'.repeat(32),undefined,{status:404});
  assert.equal((await api(path)).selectionRevision,0);
  const chosen=await api(path+'/select',selection,{headers:{origin:base}});
  assert.equal(chosen.selectionRevision,1);
  const project=await create('Test A'),unrelated=await create('Test B');
  const bound=cli({projectId:project.id,viewId,focus:'portrait'});
  assert.equal(bound.url,row.url);
  assert.equal(bound.graphicStyle,selection.graphicStyle);
  await api('/api/agent/views',{viewId,projectId:unrelated.id},{status:409});
  const requests=[{id:1,method:'initialize'},{id:2,method:'tools/call',
    params:{name:'avatar_studio_view',arguments:{viewId,open:false,ui:'zh'}}}];
  const replies=run(['mcp'],requests.map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n');
  const poll=JSON.parse(replies.find(r=>r.id===2).result.content[0].text);
  assert.equal(poll.graphicStyle,'lab-v1');
  assert.equal(poll.projectId,project.id);
  assert.equal(poll.focusRevision,bound.focusRevision);
  assert.equal(poll.launchRequested,false);
  assert.deepEqual(await api('/api/projects/'+project.id),project);
  assert.deepEqual(await api('/api/projects/'+unrelated.id),unrelated);
  await clean();
});

test('studio page: bilingual gallery, preference, reload, scoped project tabs and stable player across live polls',
  {timeout:70000,skip:!process.env.AVATAR_QA_BROWSER},async t=>{
  const {base,cli,api,create,clean}=await fixture(t);
  const view=cli({focus:'templates',ui:'zh'}),route='/api/agent/views/'+view.viewId;
  const record=await create('Local test <b>Example</b>'),project=structuredClone(record);
  const pid=project.id;
  // A real view and a real preference write, but synthetic read-only snapshots.
  // Unrelated data deliberately precedes the intended project's content.
  const finished={id:'j-'+'a'.repeat(16),projectId:pid,kind:'full',status:'done'};
  finished.output='/media/'+finished.id+'/final.mp4';
  const other={...finished,projectId:second,id:'j-'+'b'.repeat(16),output:'/media/j-'+'b'.repeat(16)+'/final.mp4'};
  const running={projectId:pid,id:finished.id,status:'running',kind:'full',phase:'generating',percent:37,
    elapsedSeconds:65,etaSeconds:11.2,sample:{value:3,max:8}};
  const jobs={items:[other]},progress={tasks:[{...running,projectId:second,percent:97}],recent:[]};
  const photo='a-'+'c'.repeat(16)+'.webp',wav='a-'+'d'.repeat(16)+'.wav';
  const generated='a-'+'e'.repeat(16)+'.wav',draft='a-'+'f'.repeat(16)+'.wav',ref='a-'+'0'.repeat(16)+'.wav';
  const batch={projectId:pid,id:'j-'+'1'.repeat(16),kind:'voice-batch',status:'running',tracks:{}};
  const video=(hex,props={})=>{
    const id='j-'+hex.repeat(16);
    return {...finished,id,output:'/media/'+id+'/final.mp4',...props};
  };
  const single=video('2',{kind:'test'}),partial=video('3',{partial:true}),prior=video('4');
  prior.studioAdopted='/studio-media/'+pid+'/'+prior.id+'/v-'+'5'.repeat(16)+'/final.mp4';
  const fullPage={items:[finished,prior]};
  // An in-memory 8 kHz mono PCM fixture exercises actual playback across polls.
  const pcm=Buffer.alloc(44+8000*16,128);
  pcm.write('RIFF');pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);
  pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(8000,24);pcm.writeUInt32LE(8000,28);
  pcm.writeUInt16LE(1,32);pcm.writeUInt16LE(8,34);pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40);
  const image=await readFile(join(import.meta.dirname,'dist','backdrops','creator.webp'));
  const driver=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
    join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(driver,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,
    args:['--disable-gpu','--disable-software-rasterizer','--mute-audio','--disable-background-networking','--no-first-run']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),unexpected=[],writes=[],faults=[];
  page.setDefaultTimeout(10000);
  await page.setViewport({width:1320,height:880});
  page.on('pageerror',e=>faults.push(e.message));
  await page.setRequestInterception(true);
  let dropped=false,failFirstChoice=true;
  let visits=0,snapshots=0,fullReads=0,holdVisit,holdJobs,offline=false;
  const intercept=async req=>{
    // Chromium paints its built-in media controls from embedded SVGs.
    if(req.url().startsWith('data:image/svg+xml;'))return req.continue();
    const {origin,pathname,search}=new URL(req.url());
    const reject=()=>{unexpected.push(req.method()+' '+pathname+search);return req.abort();};
    if(origin!==base)return reject();
    if(req.method()!=='GET'){
      if(req.method()!=='POST'||pathname!==route+'/select')return reject();
      if(failFirstChoice){
        failFirstChoice=false;
        return req.respond({status:503,contentType:'application/json',body:'{}'});
      }
      writes.push(JSON.parse(req.postData()));
      return req.continue();
    }
    const json=value=>req.respond({status:200,contentType:'application/json',body:JSON.stringify(value)});
    if(pathname===route){
      if(req.headers()['x-studio-view']!=='live')return reject();
      visits++;
      if(holdVisit)await holdVisit.promise;
      if(offline)return req.respond({status:503,contentType:'application/json',body:'{}'});
      if(dropped)return req.respond({status:404,contentType:'application/json',body:'{}'});
      return req.continue();
    }
    if(pathname==='/api/projects/'+pid){snapshots++;return json(project);}
    if(pathname+search==='/api/jobs?project='+pid){
      if(holdJobs)await holdJobs.promise;
      return json(jobs);
    }
    if(pathname+search==='/api/jobs?project='+pid+'&view=full'){fullReads++;return json(fullPage);}
    if(pathname+search==='/api/progress?projectId='+pid)return json(progress);
    if(pathname==='/assets/'+photo)return req.respond({contentType:'image/webp',body:image});
    if([wav,generated,draft].some(a=>pathname==='/assets/'+a))return req.respond({contentType:'audio/wav',body:pcm});
    // Video resource selection and DOM continuity only; no rendering or production.
    if([finished.output,single.output,partial.output,prior.studioAdopted,'/favicon.ico'].includes(pathname))
      return req.respond({status:204});
    if(pathname.startsWith('/api/')&&pathname!=='/api/templates/lab-v1/preview')return reject();
    if(/^\/(assets|media|studio-media)\//u.test(pathname))return reject();
    return req.continue();
  };
  page.on('request',req=>void intercept(req).catch(e=>faults.push(e.message)));
  const wait=sel=>page.waitForSelector(sel,{visible:true});
  const text=sel=>page.$eval(sel,el=>el.textContent);
  const lab='.lg-card[data-id="lab-v1"]';
  await page.goto(view.url);
  await wait(lab);
  assert.equal(await page.$$eval('.lg-card',nodes=>nodes.length),VISUAL_TEMPLATES.length);
  assert.match(await text('.lg-notice'),/共 \d+ 套/u);
  assert.equal((await api(route)).connected,true);
  assert.equal(await text('.brand strong'),'布布 AI 数字人');
  assert.match(await text('body > footer.studio-footer'),/帮助中心/u);
  await page.click('#open-help');
  await wait('#help-drawer[open]');
  assert.equal(await page.$eval('#help-jump',el=>el.value),'live');
  await page.keyboard.press('Escape');
  await page.click('header [data-ui-language=en]');
  await page.waitForFunction(()=>document.documentElement.lang==='en-US');
  assert.equal(await text('.brand strong'),'Bubu AI Avatar');
  assert.match(await text('.studio-footer'),/Help center/u);
  for(const width of [360,480,1280]){
    await page.setViewport({width,height:800});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'live viewport '+width);
    assert(await page.evaluate(()=>[...document.querySelectorAll('#stages button')].filter(el=>el.offsetWidth&&el.offsetHeight).length===4));
  }
  assert.match(await text('.lg-notice'),/themes/u);
  await page.type('.lg-search','18');
  assert.deepEqual(await page.$$eval('.lg-card:not([hidden])',cards=>cards.map(c=>c.dataset.id)),['lab-v1']);
  await page.click(lab+' .lg-preview');
  await wait('dialog[open] iframe');
  assert.equal(await page.$eval('dialog iframe',el=>el.getAttribute('sandbox')),'allow-scripts');
  assert.equal(await page.$eval('dialog iframe',el=>el.getAttribute('src')),'/api/templates/lab-v1/preview');
  assert.deepEqual(writes,[]);
  await page.click('dialog .lg-choose');
  await page.waitForFunction(()=>document.querySelector('dialog .lg-warning')?.textContent.includes('Retry'));
  assert.equal((await api(route)).selectionRevision,0);
  assert.equal(await page.$('.lg-card[data-selected="true"]'),null);
  await page.click('dialog .lg-choose');
  await wait(lab+'[data-selected="true"]');
  assert.equal(cli({viewId:view.viewId}).graphicStyle,'lab-v1');
  await page.reload();
  await wait(lab+'[data-selected="true"]');
  await page.click('header [data-ui-language=en]');
  await page.waitForFunction(()=>document.documentElement.lang==='en-US');
  assert.deepEqual(writes,[{graphicStyle:'lab-v1'}]);
  assert.equal((await api(route)).selectionRevision,1);
  project.draft.anchor=photo;
  const firstLine={text:'First <b>line</b>',language:'en'},adopted={...firstLine,asset:wav};
  project.draft.voiceRef=ref;
  project.draft.scenes=[{...firstLine,audio:wav,audioApproval:adopted,voiceSelected:wav,manuscriptKey:'first',
    voiceDrafts:[adopted,{...firstLine,asset:draft,ref},{...firstLine,asset:photo,ref},
      {...firstLine,asset:ref,ref:wav},{...firstLine,asset:ref,language:'zh'},{...firstLine,asset:ref,text:'Old copy'},
      {...firstLine,asset:'https://example.invalid/voice.wav'}]},
    {text:'Second line',language:'en',manuscriptKey:'second',timelineTake:{id:single.id}}];
  project.draft.voiceBatch={id:batch.id,slots:{
    '01':{...firstLine,key:'first',ref},'02':{text:'Second line',language:'en',key:'wrong',ref}}};
  jobs.items.push({...batch,status:'done',id:'j-'+'6'.repeat(16),tracks:{'01':{asset:ref},'02':{asset:ref}}});
  jobs.tracked=[batch];
  progress.tasks.push(running);
  await api('/api/agent/views',{viewId:view.viewId,projectId:pid,focus:'portrait'});
  await page.waitForFunction(()=>document.querySelector('#content img')?.naturalWidth>0);
  assert.equal(await text('#project'),record.draft.title);
  assert.equal(await page.$('#project b'),null);
  assert.equal(await page.$eval('#progress',bar=>bar.value),37);
  assert.match(await text('#eta'),/37%.*3\/8.*01:05.*00:12/u);
  assert.equal(await page.$eval('#editor',el=>el.getAttribute('href')),'/?project='+pid);
  assert.equal(await page.$('button[data-tab="video"].ready'),null);
  await page.click('button[data-tab="voice"]');
  await wait('#content audio');
  const sources=()=>page.$$eval('#content audio',nodes=>nodes.map(a=>a.getAttribute('src')));
  assert.deepEqual(await sources(),['/assets/'+wav,'/assets/'+draft]);
  assert.match(await text('#content'),/Adopted audio.*Latest candidate · not adopted/u);
  assert.match(await text('#content'),/First <b>line<\/b>/u);
  const saved=await page.$('#content audio');
  await saved.evaluate(a=>a.play());
  batch.tracks={'01':{asset:generated},'02':{asset:ref}};
  running.percent=68;
  await page.waitForFunction(()=>document.querySelector('#progress').value===68);
  assert.deepEqual(await sources(),['/assets/'+wav,'/assets/'+generated,'/assets/'+draft]);
  assert(await saved.evaluate(a=>a===document.querySelector('#content audio')&&!a.paused&&a.currentTime>0));
  const newest=await page.$('audio[src="/assets/'+generated+'"]');
  await newest.evaluate(a=>a.play());
  assert(await saved.evaluate(a=>a.paused));
  project.draft.scenes[0].voiceDrafts.push({...firstLine,asset:generated,ref,batch:true});
  project.draft.voiceBatch.received=[generated];
  batch.status='done';
  await page.click('header [data-ui-language=zh]');
  await page.waitForFunction(()=>document.documentElement.lang==='zh-CN');
  assert.match(await text('#content'),/已采用的配音.*最新候选 · 未采用/u);
  assert.match(await text('#eta'),/采样.*3\/8/u);
  await page.setViewport({width:360,height:800});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  running.percent=71;
  await page.waitForFunction(()=>document.querySelector('#progress').value===71);
  assert.deepEqual(await sources(),['/assets/'+wav,'/assets/'+generated,'/assets/'+draft]);
  assert(await newest.evaluate(a=>a.isConnected&&!a.paused&&a.currentTime>0));
  jobs.items.push(finished);
  progress.tasks.pop();
  await api('/api/agent/views',{viewId:view.viewId,focus:'video'});
  await wait('#content video');
  assert.equal(await page.$eval('#content video',v=>v.getAttribute('src')),finished.output);
  assert(await page.$eval('#progress',bar=>bar.hidden));
  const player=await page.$('#content video');
  // Simulate enough new jobs for both full videos to leave the first page.
  jobs.items=[other,single,partial,video('7',{output:other.output}),video('8',{output:'https://example.invalid/video.mp4'})];
  jobs.total=11;
  running.percent=81;
  progress.tasks.push(running);
  await page.waitForFunction(()=>document.querySelector('#progress').value===81);
  assert(await player.evaluate(v=>v===document.querySelector('#content video')),'Do not reset a video on progress changes');
  const checkVideo=async src=>{
    assert.equal(await player.evaluate(v=>v.getAttribute('src')),src);
    assert.equal(await page.$eval('.player-tools a',a=>a.getAttribute('href')),src);
    assert.equal(await page.$eval('.video-choices [aria-pressed=true]',b=>b.dataset.src),src);
  };
  await checkVideo(finished.output);
  assert.equal(await page.$$eval('.video-choices button',nodes=>nodes.length),4);
  assert.match(await text('.video-choices'),/第 2 段预览.*选段预览.*最新完整成片.*上一版完整成片/u);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  for(const src of [partial.output,prior.studioAdopted,finished.output,single.output]){
    await page.click('.video-choices [data-src="'+src+'"]');
    await checkVideo(src);
  }
  assert.match(await text('.player-tools'),/非完整成片/u);
  await page.click('header [data-ui-language=en]');
  await page.waitForFunction(()=>document.documentElement.lang==='en-US');
  assert.match(await text('.video-choices'),/Segment 2 preview.*Selected segments preview.*Latest full video.*Previous full video/u);
  assert.match(await text('.player-tools'),/not the full video.*Open original/u);
  running.percent=87;
  await page.waitForFunction(()=>document.querySelector('#progress').value===87);
  await checkVideo(single.output);
  // Real tab visibility, but accelerate just the 15 s heartbeat for this test.
  await page.evaluate(()=>{
    const later=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>later(fn,ms===15000?400:ms,...args);
  });
  const otherTab=await browser.newPage();
  assert(await page.evaluate(()=>document.hidden));
  const before=snapshots;
  const heartbeat=()=>page.waitForRequest(req=>req.url()===base+route);
  await page.waitForResponse(res=>res.url()===base+route);
  holdVisit=Promise.withResolvers();
  await heartbeat();
  assert.equal(snapshots,before,'while hidden only the heartbeat may run');
  running.percent=89;
  await page.bringToFront();
  assert.equal(await page.evaluate(()=>document.hidden),false);
  holdVisit.resolve();holdVisit=null;
  await page.waitForFunction(()=>document.querySelector('#progress').value===89);
  await page.waitForNetworkIdle({idleTime:250});
  assert.equal(snapshots,before+1,'refocus during a heartbeat performs just one snapshot');
  await checkVideo(single.output);
  // The first job page can finish after the tab goes into the background.
  holdJobs=Promise.withResolvers();
  await page.waitForRequest(req=>req.url()===base+'/api/jobs?project='+pid);
  const beforeFull=fullReads;
  await otherTab.bringToFront();
  assert(await page.evaluate(()=>document.hidden));
  holdJobs.resolve();holdJobs=null;
  await heartbeat();
  assert.equal(fullReads,beforeFull,'a hidden tab must not fetch extra job pages');
  offline=true;
  await page.bringToFront();
  await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Reconnecting'));
  await checkVideo(single.output);
  offline=false;running.percent=91;
  await page.waitForFunction(()=>document.querySelector('#progress').value===91&&!document.querySelector('#message').textContent);
  await checkVideo(single.output);
  dropped=true;
  await page.waitForFunction(()=>document.querySelector('#status').classList.contains('warn')&&!document.querySelector('#content video'));
  assert.equal(await text('#project'),'');
  const expired=visits;
  await otherTab.bringToFront();
  await page.bringToFront();
  await page.waitForNetworkIdle({idleTime:250});
  assert.equal(visits,expired,'expired sessions must not poll on refocus');
  await otherTab.close();
  assert.deepEqual(writes,[{graphicStyle:'lab-v1'}]);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(faults,[]);
  assert.deepEqual(await api('/api/projects/'+pid),record);
  await clean();
});
