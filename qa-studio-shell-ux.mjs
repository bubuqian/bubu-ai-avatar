import {test} from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {strict as assert} from 'node:assert';
import {changeImpact,editHistory,presenterFingerprint,takeFingerprint} from './dist/edit-state.js';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {PROFILE} from './profile.mjs';
const fixture=()=>{
  const scenes=['One','Two','Three'].map((text,i)=>({text,language:'en',motion:'steady',layout:'host',videoSource:'new',
    audio:'audio'+i+'.wav',audioApproval:{text,language:'en',asset:'audio'+i+'.wav',seconds:4}}));
  return {profile:PROFILE.id,title:'Test',mode:'talk',stage:'studio',consent:true,anchor:'photo.png',voiceRef:'sample.wav',anchorApproved:true,scenes};
};
test('undo coalesces typing, tracks a selected scene and never resubmits jobs',()=>{
  let t=0;const history=editHistory({now:()=>++t}),d=fixture(),s=d.scenes[1];
  history.reset(d,1);
  for(const c of 'abcd'){s.text+=c;history.record(d,1,'script');}
  const undo=history.move(false);assert.equal(undo.index,1);assert.equal(undo.draft.scenes[1].text,'Two');
  assert.equal(history.canUndo,false);
  assert.equal(history.move(true).draft.scenes[1].text,'Twoabcd');
  s.timelineTake={id:'render'};history.record(d,1);assert.equal(history.canUndo,false);
});
test('distinguish post-only edits, performance changes, new audio and ongoing jobs',()=>{
  const d=fixture(),s=d.scenes[0],state={job:{status:'done'},row:{rerunnable:true,selected:1,attempts:[{n:1}]}};
  s.timelineTake={picture:presenterFingerprint(d,s),inputs:takeFingerprint(d,s)};
  assert.equal(changeImpact(d,s,state),'variation');
  d.captions=true;state.old=takeFingerprint(d,s)!==s.timelineTake.inputs;
  assert.equal(changeImpact(d,s,state),'post');
  s.motion='count';assert.equal(changeImpact(d,s,state),'perform');
  s.text='Changed';assert.equal(changeImpact(d,s,state),'audio');
  state.job.status='running';assert.equal(changeImpact(d,s,state),'runningOld');
});
test('real editor: navigation, cancel/apply AI, undo, batch routing and language', {skip:!process.env.AVATAR_QA_BROWSER,timeout:65000},async t=>{
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--mute-audio','--disable-background-networking']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[],requests=[],base='http://127.0.0.1:8193',pid='p-aaaaaaaaaaaaaaaaaaaaaaaa';
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>faults.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewport({width:1366,height:940});
  await page.setRequestInterception(true);
  const project={id:pid,type:'free',rev:1,draft:fixture()};
  let tracked=[];
  page.on('request',r=>{void (async()=>{
    const url=new URL(r.url()),p=url.pathname;
    if(url.origin!==base)return r.abort();
    const reply=(v,status=200)=>r.respond({status,contentType:'application/json',body:JSON.stringify(v)});
    if(p==='/'||/^\/[\w-]+\.(css|js)$/u.test(p)){
      const name=p==='/'?'index.html':p.slice(1);
      return r.respond({contentType:p==='/'?'text/html; charset=utf-8':p.endsWith('.css')?'text/css':'text/javascript',body:await readFile(join(import.meta.dirname,'dist',name))});
    }
    const body=r.postData()&&JSON.parse(r.postData());
    if(body)requests.push({p,body});
    if(p==='/api/config')return reply({profile:PROFILE,actionPlanner:{providers:{codex:'Codex CLI',api:'API'},defaultModel:'fixture'}});
    if(p==='/api/health')return reply({online:true,idle:true});
    if(p==='/api/ai/models')return reply({models:[{id:'fixture',efforts:[]}],source:'cli'});
    if(p==='/api/projects/'+pid){
      if(body?.draft){project.draft=body.draft;project.rev++;}
      return reply(project);
    }
    if(p==='/api/jobs')return body?reply({id:'j-aaaaaaaaaaaaaaaa',kind:body.kind,status:'running'},202):reply({items:[],total:0,tracked});
    if(p==='/api/prompts/preview')return reply({prompt:body.scene.performancePlan?'Suggested':'Original',performance:[],editRows:[]});
    if(p==='/api/performance/plan')return reply({engine:'fixture',plan:{version:'fixture',cues:[]},performance:[]});
    if(p==='/api/audio/info')return reply({seconds:4,alignedSeconds:4});
    return reply({},404);
  })().catch(err=>{faults.push(err.message);r.abort().catch(()=>{});});});
  await page.goto(base+'/?project='+pid);
  const click=async selector=>{await page.waitForSelector(selector,{visible:true});await page.click(selector);};
  const tab=name=>click('[data-scene-tab="'+name+'"]');
  await click('[data-workspace=materials]');await page.waitForSelector('#anchor-title',{visible:true});
  await click('[data-workspace=edit]');
  const line='#scenes textarea[data-key=text]';
  await page.type(line,'Test');await click('#ux-undo');
  assert.equal(await page.$eval(line,x=>x.value),'One');
  await click('#ux-redo');assert.match(await page.$eval(line,x=>x.value),/Test/);
  await click('#ux-undo');await tab('performance');
  // Fresh installations keep web AI off until the user explicitly opts in.
  assert.equal(await page.$eval('.optimize-performance',el=>el.disabled),true);
  assert(!requests.some(x=>x.p==='/api/ai/models'));
  await click('#open-settings');
  assert.equal(await page.$eval('#director-mode',el=>el.value),'rules');
  await page.select('#director-mode','codex');
  await page.waitForSelector('#director-codex-model option[value="fixture"]');
  await page.keyboard.press('Escape');
  await page.type('.performance-brief','gentle');
  const optimize='.optimize-performance:not(:disabled)';
  await click(optimize);await page.waitForSelector('.ux-confirm[open]');
  await page.keyboard.press('Escape');await page.waitForSelector('.ux-confirm',{hidden:true});
  assert.equal(requests.find(x=>x.p==='/api/performance/plan').body.preference,'gentle');
  await page.waitForFunction(()=>document.querySelector('.final-prompt').textContent==='Original');
  await click(optimize);await click('.ux-confirm .primary');
  await page.waitForFunction(()=>document.querySelector('.final-prompt').textContent==='Suggested');
  await click('header [data-ui-language=en]');
  await click('.timeline-tools button:last-child');
  await click('.timeline-batch button:first-of-type');
  await page.select('.timeline-bulk-action','video');await click('.timeline-bulk-go');
  await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('submitted'));
  const plan=requests.find(x=>x.p==='/api/jobs').body;
  assert.equal(plan.partial,true);
  assert.deepEqual(plan.plan.scenes.map(s=>s.text),['One','Two','Three']);
  const id='j-aaaaaaaaaaaaaaaa';
  const message=()=>page.$eval('#message',el=>el.textContent);
  // A different job completing must not overwrite the pending receipt.
  tracked=[{id:'j-bbbbbbbbbbbbbbbb',kind:'full',status:'done'}];
  const refresh=async()=>{await Promise.all([
    page.waitForResponse(r=>r.url().includes('/api/jobs?')),click('#refresh')
  ]);};
  await refresh();assert.match(await message(),/submitted/);
  for(const [status,expected] of Object.entries({running:/Running/,paused:/paused/,error:/failed/,review:/needs review/,done:/complete/})){
    tracked=[...tracked.slice(0,1),{id,kind:'full',partial:true,status,step:'Test'}];
    await refresh();
    await page.waitForSelector('#message[data-job-status="'+status+'"]');
    assert.match(await message(),expected);
    assert.equal(await page.$eval('#message',el=>el.classList.contains('error')),status==='error');
  }
  assert.doesNotMatch(await message(),/submitted/);
  await click('header [data-ui-language=zh]');
  assert.match(await message(),/已完成/);
  assert.doesNotMatch(await message(),/已登记/);

  // Reusing presenter footage needs an approved matching track, not a new
  // voice sample or portrait. Both full-film actions must accept the draft.
  const manuscript=async overrides=>{
    // Unload the previous editor before reusing its mock project ID. Its debounced
    // draft save otherwise races with the replacement fixture on slow runs.
    await page.goto('about:blank');
    const d=fixture();
    project.type='manuscript';
    project.draft={...d,anchor:'',anchorApproved:false,voiceRef:'',scenes:[
      {...d.scenes[0],manuscriptKey:'one',videoSource:'reuse',avatar:'presenter.mp4',...overrides}
    ]};
    await page.goto(base+'/?project='+pid);
    await page.waitForSelector('#manuscript-production:not([hidden])');
  };
  await manuscript({});
  for(const control of ['#manuscript-film','#run'])assert.equal(await page.$eval(control,b=>b.disabled),false);
  await manuscript({avatar:''});
  assert.equal(await page.$eval('#manuscript-film',b=>b.disabled),true);
  assert.match(await page.$eval('#manuscript-batch-state',el=>el.textContent),/第 1 段.*视频/);
  await manuscript({audioApproval:null});
  assert.equal(await page.$eval('#manuscript-film',b=>b.disabled),true);
  assert.match(await page.$eval('#manuscript-batch-state',el=>el.textContent),/第 1 段.*音轨/);
  await click('header [data-ui-language=en]');
  assert.match(await page.$eval('#manuscript-batch-state',el=>el.textContent),/audio track.*segment 1/);
  assert.deepEqual(faults,[]);
});
