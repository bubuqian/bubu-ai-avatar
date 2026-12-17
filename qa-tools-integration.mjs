import {test} from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {PROFILE} from './profile.mjs';
import {ff} from './render.mjs';

test('editing suite: real project, bilingual tools, two cuts, no model path', {timeout:90000,skip:!process.env.AVATAR_QA_BROWSER},async t=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-integration-'));
  const child=spawn(process.execPath,[join(import.meta.dirname,'server.mjs')],{windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:'http://127.0.0.1:1',AVATAR_STUDIO_PORT:'0'}});
  const exited=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null)child.kill();await exited;});
  let log='';
  child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  for(let i=0;i<140&&!log.includes('http://');i++)await delay(60);
  const base=log.match(/http:\/\/127\.0\.0\.1:\d+/u)?.[0];assert.ok(base,log);
  async function call(path,body,ext,expected){
    const r=await fetch(base+'/api/'+path,body?{method:'POST',body:ext?body:JSON.stringify(body),headers:ext?{'x-avatar-ext':ext}:{'content-type':'application/json'}}:{});
    const reply=await r.json();assert.ok(expected?r.status===expected:r.ok,JSON.stringify(reply).slice(0,270));return reply;
  }
  const upload=async name=>(await call('assets',await readFile(join(root,name)),name.slice(-4))).asset;
  await ff(root,['-f','lavfi','-i','sine=frequency=548:sample_rate=48000','-t','2.4','voice.wav']);
  await ff(root,['-f','lavfi','-i','color=olive:s=1024x768:r=24:d=2.6','-threads','1','-c:v','libx264','actor.mp4']);
  await ff(root,['-i','actor.mp4','-frames:v','1','portrait.png']);
  const audio=await upload('voice.wav'),avatar=await upload('actor.mp4'),anchor=await upload('portrait.png');
  const scenes=['第一段话，先说明重点。','接下来，我们再展开说一说。'].map(text=>({text,language:'zh',motion:'steady',layout:'host',audio,
    audioApproval:{text,language:'zh',asset:audio},videoSource:'reuse',avatar}));
  const draft={profile:PROFILE.id,title:'制作工具测试',mode:'talk',stage:'studio',anchor,consent:true,anchorApproved:true,voiceApproved:true,scenes};
  const project=await call('projects',{type:'free',draft}),projectId=project.id;
  const job=await call('jobs',{kind:'full',projectId,plan:draft});
  const wait=async id=>{
    for(let i=0;i<180;i++){
      const row=(await call('jobs?project='+projectId)).items.find(j=>j.id===id);
      if(row?.status==='done'){assert.equal(row.stats.modelSeconds,0);assert.deepEqual(row.comfy,{});return row;}
      if(row?.status==='error')assert.fail(row.error);await delay(100);
    }assert.fail('CPU fixture timed out');
  };
  const full=await wait(job.id);
  const {cuts}=await call('jobs/'+job.id+'/seams',{});
  assert.equal(cuts.length,1);assert.deepEqual(cuts[0].flags,[]);
  assert.match((await call('jobs/'+job.id+'/srt',{})).srt,/第一段/u);
  // A post-only edit of scene 02 becomes scene 01 of its own test job.
  const post='jobs/'+job.id+'/recompose-scene';
  const single={...draft,captions:false,scenes:[scenes[1]]};
  const changed={...single,scenes:[{...scenes[1],text:'这不是原来的台词。'}]};
  const denied=await call(post,{projectId,scene:'02',plan:changed},null,400);
  assert.equal(denied.errorId,'animation.cannotReuseShot');
  const clip=await wait((await call(post,{projectId,scene:'02',plan:single})).id);
  assert.equal(clip.kind,'test');
  assert.deepEqual(Object.keys(clip.quality.rows),['01']);
  const selected=clip.quality.rows['01'];
  assert.equal(selected.attempts.find(a=>a.n===selected.selected)?.rawAsset,avatar);
  const {plan}=JSON.parse(await readFile(join(root,'jobs',clip.id,'project.json'),'utf8'));
  assert.equal(plan.scenes[0].text,scenes[1].text);
  assert.equal(plan.scenes[0].videoSource,'reuse');
  assert.equal(plan.captions,false);
  // A later subset must not replace the original full movie in the library or review tab.
  const subset=await wait((await call('jobs',{kind:'full',partial:true,projectId,plan:single})).id);
  assert.equal(subset.partial,true);
  assert.equal((await call('projects')).find(p=>p.id===projectId).overview.movie,full.output);
  await call('jobs/'+subset.id+'/recompose',{projectId,plan:single},null,400);
  const ppt=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(ppt,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--mute-audio','--disable-background-networking','--no-first-run']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[];
  await page.setViewport({width:1420,height:910});page.setDefaultTimeout(7000);
  page.on('pageerror',e=>faults.push(e.message));page.on('dialog',d=>void d.accept());
  const show=sel=>page.waitForSelector(sel,{visible:true});
  const click=async sel=>{await show(sel);await page.click(sel);};
  const quit=async()=>{await page.keyboard.press('Escape');await page.waitForSelector('.production-modal',{hidden:true});};
  await page.goto(base);
  await show('#portable-import');
  await click('#operations-open');await show('.ops-projects input');
  await click('.ops-projects input');
  await page.keyboard.press('Escape');
  await page.goto(base+'/?project='+projectId);
  await show('#portable-export');
  await click('[data-workspace="review"]');
  await show('#jobs [data-job-id="'+job.id+'"]');
  // Switching views replaces the list. Read visibility and IDs in a single
  // browser turn, not from handles captured before the latest refresh.
  const visibleJobs=()=>page.evaluate(()=>[...document.querySelectorAll('#jobs .job')]
    .filter(e=>e.getClientRects().length).map(e=>e.dataset.jobId));
  assert.deepEqual(await visibleJobs(),[job.id]);
  await click('[data-workspace="history"]');
  await show('#jobs [data-job-id="'+subset.id+'"]');
  assert.deepEqual((await visibleJobs()).sort(),[job.id,clip.id,subset.id].sort());
  await click('[data-workspace="edit"]');
  await click('#presenters-mount button');
  // The empty shelf opens its form only after loading the saved looks.
  await show('.production-modal:not([data-busy]) details[open] .prod-fields input');
  for(const [index,value] of [[1,'Ada'],[2,'Daylight']]){
    const field='.production-modal .prod-fields label:nth-child('+index+') input';
    await click(field);await page.keyboard.type(value);
    assert.equal(await page.$eval(field,input=>input.value),value);
  }
  await click('.production-modal details .primary');
  await show('.prod-looks img');await quit();
  await click('#report-mount button');
  await show('.production-line');
  assert.equal(await page.$$eval('.production-line',rows=>rows.length),2);await quit();

  await click('header [data-ui-language="en"]');
  assert.equal(await page.$eval('#presenters-mount button',n=>n.innerText),'Presenters');
  await click('[data-scene-tab="captions"]');
  await click('.caption-tools button:first-of-type');await show('.caption-tools select');
  await page.waitForFunction(async base=>(await (await fetch(base)).json()).draft.scenes[0].captionTrack?.cues?.length>0,{},base+'/api/projects/'+projectId);
  const saved=(await call('projects/'+projectId)).draft;
  const rerun=await call('jobs/'+job.id+'/recompose',{projectId,plan:{...saved,voiceApproved:true}});
  await wait(rerun.id);assert.equal((await call('jobs/'+rerun.id+'/seams',{})).cuts.length,1);
  // This job was submitted via API; wait for the browser's busy flag to catch up.
  await click('[data-workspace="review"]');
  await show('#jobs [data-job-id="'+rerun.id+'"].is-full');
  await click('[data-workspace="materials"]');
  await show('#consent');
  await click('#presenters-mount button');await click('.prod-looks button.primary');
  await page.waitForFunction(()=>!document.getElementById('consent').checked);
  assert.deepEqual(faults,[]);
});
