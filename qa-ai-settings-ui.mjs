// Run with node qa-ai-settings-ui.mjs. All HTTP requests are intercepted; no server or AI credentials.
import {strict as assert} from 'node:assert';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PROFILE,MOTION,STAGE,VIDEO_TAIL} from './profile.mjs';
import {ACTIONS,MOMENTS} from './actions.mjs';
import {PRESENTATION_MODES} from './dist/presentation-options.js';
import {browserCandidates} from './motion-check.mjs';

const puppeteer=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
  join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
const browsers=browserCandidates(process.env);
const executablePath=process.env.AVATAR_QA_BROWSER||browsers.find(p=>p.endsWith('chrome.exe'))||browsers[0];
assert(executablePath,'Set AVATAR_QA_BROWSER to a working Chromium browser');
const origin='http://studio-settings.test',projectId='p-'+'1'.repeat(24);
const token='never-persist-this-fixture',endpoint='https://gateway.example.test/v1';
const project={id:projectId,type:'free',rev:1,draft:{profile:PROFILE.id,title:'Settings fixture',
  mode:'talk',stage:'studio',consent:true,anchorApproved:true,anchor:'photo.png',
  scenes:[{text:'面前有两种选择。',language:'zh',layout:'host',motion:'steady',videoSource:'new'}]}};
const config={profile:PROFILE,motion:MOTION,stage:STAGE,videoTail:VIDEO_TAIL,appUpdates:1,serviceInstance:'test-installation',
  presentationModes:Object.keys(PRESENTATION_MODES),actionPlanner:{version:'fixture',kinds:ACTIONS,
    moments:MOMENTS,max:3,providers:{codex:'Codex CLI',api:'API'},defaultModel:'fixture'}};
const models=[
  {id:'alpha',efforts:['low','high'],defaultEffort:'low',isDefault:true},
  {id:'beta',efforts:['medium','xhigh','max'],defaultEffort:'medium'}
];
const calls=[],faults=[];
let holdListing=null;
const modelRoute='/api/ai/models',testRoute='/api/ai/test',planRoute='/api/performance/plan';
const requests=path=>calls.filter(c=>c.path===path).map(c=>c.body);
const updatesPath='/api/studio/updates',updates={instance:config.serviceInstance,token:'test-update-nonce',supported:true,
  mode:'ask',intervalDays:1,installed:'1.0.0-rc.22',available:null,status:'unknown',checkedAt:null};
let snapshots=0,offline=false,forbidden=false;

async function respond(r){
  const url=new URL(r.url()),path=url.pathname;
  if(url.origin!==origin){faults.push('Unexpected direct network access');return r.abort();}
  if(path==='/'||/^\/[\w-]+\.(css|js)$/u.test(path)){
    const filename=path==='/'?'index.html':path.slice(1);
    const contentType=path==='/'?'text/html; charset=utf-8':path.endsWith('.css')?'text/css':'text/javascript';
    return r.respond({contentType,body:await readFile(join(import.meta.dirname,'dist',filename))});
  }
  const reply=(data,status=200)=>r.respond({status,contentType:'application/json',body:JSON.stringify(data)});
  const body=r.postData()&&JSON.parse(r.postData());
  if(body)calls.push({path,body});
  if(path==='/api/config')return reply(config);
  if(path===updatesPath){
    if(!body){snapshots++;return reply(updates);}
    if(forbidden)return reply({},403);
    assert.equal(body.token,updates.token);assert.equal(body.instance,config.serviceInstance);
    if(body.action==='configure'){
      assert.deepEqual(Object.keys(body).sort(),['action','instance','intervalDays','mode','token']);
      updates.mode=body.mode;updates.intervalDays=body.intervalDays;
    }else{
      assert.deepEqual(body,{action:'check',token:updates.token,instance:config.serviceInstance});
      updates.checkedAt='2026-11-01T01:10:03.000Z';
      updates.status=offline?'offline':'available';updates.available=offline?null:'1.0.0';
    }
    return reply(updates);
  }
  if(path==='/api/health')return reply({online:true,idle:true});
  if(path==='/api/projects/'+projectId){
    if(body?.draft){project.draft=body.draft;project.rev++;}
    return reply(project);
  }
  if(path==='/api/jobs')return reply({items:[],total:0,tracked:[]});
  if(path==='/api/prompts/preview')return reply({prompt:'Original',performance:[],editRows:[]});
  if(path===modelRoute){
    const held=holdListing;
    if(held){
      holdListing=null;
      await held.release.promise;
      return reply({models:[{id:'late-old-list',efforts:['low']}],source:'api'});
    }
    const active=body.key?.startsWith(token+'-')?[{id:'current-list',efforts:['medium']}]:models;
    return reply({models:active,source:body.provider==='api'?'api':'cli'});
  }
  if(path===testRoute)return reply({engine:'fixture',ok:true});
  if(path===planRoute)return reply({engine:'fixture',plan:{version:'fixture',beats:[]},performance:[]});
  return reply({},404);
}

const browser=await launchManaged(puppeteer,{executablePath,headless:true,
  args:['--disable-gpu','--disable-background-networking','--mute-audio','--no-first-run']});
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(7000);
  await page.setViewport({width:1280,height:900});
  page.on('pageerror',e=>faults.push(e.message));
  await page.setRequestInterception(true);
  page.on('request',r=>void respond(r).catch(e=>{faults.push(e.message);void r.abort().catch(()=>{});}));
  const click=async selector=>{await page.waitForSelector(selector,{visible:true});await page.click(selector);};
  const value=selector=>page.$eval(selector,e=>e.value);
  const text=selector=>page.$eval(selector,e=>e.innerText.trim());
  const enter=(selector,v)=>page.$eval(selector,(e,s)=>{
    e.focus();e.value=s;e.dispatchEvent(new Event('input',{bubbles:true}));
    e.dispatchEvent(new Event('change',{bubbles:true}));e.blur();
  },v);
  const choose=async(selector,v)=>{await page.waitForSelector(selector+' option[value="'+v+'"]');await page.select(selector,v);};
  const options=selector=>page.$eval(selector,e=>Array.from(e.options,x=>x.value));
  const expectOptions=async(selector,allowed)=>{
    await page.waitForFunction((s,v)=>Array.from(document.querySelector(s).options,o=>o.value).includes(v),{},selector,allowed.at(-1));
    assert.deepEqual(await options(selector),['default',...allowed]);
  };
  const expectNoLeaks=async()=>{
    const saved=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    assert(!saved.includes(token),'Token in browser storage');
    assert(!saved.includes(updates.token)&&!JSON.stringify(project).includes(updates.token));
    assert(!JSON.stringify(project).includes(token),'Token in project');
    for(const {path,body} of calls){
      if(path!==updatesPath)assert(!JSON.stringify(body).includes(updates.token),'Update token leaked to '+path);
      if(![modelRoute,testRoute,planRoute].includes(path)||body.provider!=='api'){
        assert(!JSON.stringify(body).includes(token),'Token passed to '+path);
      }
    }
    assert.deepEqual(faults,[]);
  };
  const run=async(path,button)=>{
    const count=requests(path).length;
    await Promise.all([page.waitForResponse(r=>r.url()===origin+path),click(button)]);
    assert.equal(requests(path).length,count+1);
    return requests(path).at(-1);
  };
  const optimize=async()=>{
    await click('#app-settings form[method=dialog] button');
    await click('[data-workspace=edit]');
    await click('[data-scene-tab=performance]');
    const body=await run(planRoute,'.optimize-performance:not(:disabled)');
    await page.waitForSelector('.ux-confirm[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ux-confirm',{hidden:true});
    await click('#open-settings');
    return body;
  };
  const cliModel='#director-codex-model',apiModel='#director-api-model';
  const cliEffort='#director-codex-effort',apiEffort='#director-api-effort';
  await page.goto(origin+'/?project='+projectId);
  await page.waitForSelector('.final-prompt');
  assert.equal(snapshots,0);
  await click('#open-settings');
  const mode='#update-mode',interval='#update-interval',check='#update-check';
  const ready=()=>page.waitForSelector(mode+':enabled',{visible:true});
  const change=async(sel,v)=>{await choose(sel,v);await ready();};
  await ready();
  assert.equal(snapshots,1);assert.equal(requests(updatesPath).length,0);
  assert.equal(await value(mode),'ask');assert.equal(await value(interval),'1');
  assert.match(await text('#update-version'),/1\.0\.0-rc\.22/);
  assert.equal(await text('#update-title'),'应用更新');
  page.once('dialog',dialog=>void dialog.dismiss());
  await change(mode,'auto');
  assert.equal(await value(mode),'ask');assert.equal(requests(updatesPath).length,0);
  page.once('dialog',dialog=>void dialog.accept());
  await change(mode,'auto');await change(interval,'7');
  assert.equal(updates.mode,'auto');assert.equal(updates.intervalDays,7);
  await run(updatesPath,check);await ready();
  assert.match(await text('#update-status'),/v1\.0\.0.*自动更新/);
  await change(mode,'off');
  assert(await page.$(interval+':disabled'));
  assert.match(await text('#update-note'),/不会检查更新/);
  offline=true;
  await run(updatesPath,check);await ready();
  assert.match(await text('#update-status'),/连接 GitHub/);
  offline=false;
  assert.equal(await text('#settings-title'),'通用设置');
  assert.equal(await value('#director-mode'),'rules');
  assert.equal(requests(modelRoute).length,0,'opening settings on a new device must not probe a provider');
  await choose('#director-mode','codex');
  await choose(cliModel,'alpha');
  await expectOptions(cliEffort,['low','high']);
  await choose(cliEffort,'high');
  await choose(cliModel,'beta');
  await expectOptions(cliEffort,['medium','xhigh','max']);
  await choose(cliEffort,'xhigh');
  assert.equal(requests(testRoute).length+requests(planRoute).length,0);
  const cli=await run(testRoute,'#director-test:not(:disabled)');
  assert.equal(cli.codexModel,'beta');assert.equal(cli.codexEffort,'xhigh');
  const cliPlan=await optimize();
  assert.equal(cliPlan.codexModel,'beta');assert.equal(cliPlan.codexEffort,'xhigh');

  await choose('#director-mode','api');
  await enter('#director-base-url',endpoint);
  await enter('#director-key',token);
  await choose(apiModel,'alpha');
  await expectOptions(apiEffort,['low','high']);
  await choose(apiEffort,'high');
  assert(requests(modelRoute).some(r=>r.key===token&&r.baseUrl===endpoint),'Missing authenticated model discovery');
  const oldCount=requests(testRoute).length;
  await run(modelRoute,'#director-refresh:not(:disabled)');
  await page.waitForSelector('#director-refresh:not(:disabled)');
  assert.equal(requests(testRoute).length,oldCount,'Listing models must not invoke inference');
  assert.equal(await value(apiModel),'alpha');assert.equal(await value(apiEffort),'high');
  const checkApi=r=>{
    assert.equal(r.provider,'api');assert.equal(r.model,'alpha');
    assert.equal(r.baseUrl,endpoint);assert.equal(r.key,token);assert.equal(r.apiEffort,'high');
    assert(!r.codexEffort&&!r.codexModel);
  };
  checkApi(await run(testRoute,'#director-test:not(:disabled)'));
  await page.waitForSelector('#director-test:not(:disabled)');
  const zhTest=await text('#director-test');
  assert.match(zhTest,/\p{Script=Han}/u);
  await page.setViewport({width:375,height:820});
  await click('#app-settings [data-ui-language=en]');
  assert.equal(await text('#settings-title'),'Settings');
  assert.equal(await text('#update-title'),'App updates');
  assert.doesNotMatch(await text('#update-settings'),/\p{Script=Han}/u);
  await ready();
  assert.equal(await value(mode),'off');
  await run(updatesPath,check);await ready();
  assert.match(await text('#update-status'),/v1\.0\.0.*Ask before updating/);
  await change(mode,'ask');await change(interval,'30');
  assert.equal(updates.intervalDays,30);
  assert.doesNotMatch(await text('#director-test'),/\p{Script=Han}/u);
  assert.equal(await value('#director-key'),token);
  assert.equal(await value(apiEffort),'high');
  assert(await page.$eval('#app-settings',e=>e.scrollWidth<=e.clientWidth+1),'Settings overflow on mobile');
  await page.setViewport({width:1280,height:900});
  checkApi(await optimize());
  await expectNoLeaks();
  // Deliver a previous provider response *after* the current one: neither
  // a change of address nor a token rotation may revive the old catalogue.
  for(const changeHost of [true,false]){
    const held={release:Promise.withResolvers()};
    holdListing=held;
    try{
      await Promise.all([page.waitForRequest(r=>r.url()===origin+modelRoute),click('#director-refresh:not(:disabled)')]);
      if(changeHost){
        await enter('#director-base-url','https://other.example.test/v1');
        assert.equal(await value('#director-key'),'','Changing hosts must drop the previous key');
      }
      await enter('#director-key',token+(changeHost?'-second':'-third'));
      await choose(apiModel,'current-list');
      await expectOptions(apiEffort,['medium']);
      const late=page.waitForResponse(r=>r.url()===origin+modelRoute);
      held.release.resolve();
      await (await late).json();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await value(apiModel),'current-list');
      assert(!(await options(apiModel)).includes('late-old-list'));
      await expectOptions(apiEffort,['medium']);
    }finally{held.release.resolve();}
  }
  await choose('#director-mode','codex');
  await choose(cliEffort,'max');
  await choose('#director-mode','api');
  await page.reload();
  await click('#open-settings');
  assert.equal(await value('#director-key'),'');
  await ready();
  assert.equal(await value(interval),'30');
  await choose('#director-mode','codex');
  await page.waitForSelector(cliModel+' option[value=beta]');
  assert.equal(await value(cliModel),'beta');
  assert.equal(await value(cliEffort),'max');
  await run(modelRoute,'#director-refresh:not(:disabled)');
  await page.waitForSelector('#director-refresh:not(:disabled)');
  assert.equal(await value(cliEffort),'max');
  await choose('#director-mode','rules');
  await page.waitForSelector('#director-test',{hidden:true});
  assert.equal(requests('/api/jobs').length,0);
  assert.equal(requests(testRoute).length,2);assert.equal(requests(planRoute).length,2);
  forbidden=true;
  await run(updatesPath,check);await page.waitForSelector('#update-status.error');
  assert.equal(await text(check),'Reload settings');
  forbidden=false;
  const count=requests(updatesPath).length;
  updates.supported=false;
  await click(check);await page.waitForSelector(check,{hidden:true});
  assert.match(await text('#update-status'),/official Windows package/);
  assert.equal(requests(updatesPath).length,count);
  updates.instance='another-installation';updates.supported=true;
  await click('#app-settings form[method=dialog] button');await click('#open-settings');
  await page.waitForSelector('#update-status.error');
  assert.match(await text('#update-status'),/different installation/);
  assert(await page.$eval(check,b=>b.disabled));
  await expectNoLeaks();
  console.log('Settings passed: CLI/API discovery, planning, model/effort, update modes + consent, manual checks, isolation, reload, languages and mobile.');
}finally{await closeManaged(browser);}
