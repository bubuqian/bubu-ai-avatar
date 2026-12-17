import assert from 'node:assert/strict';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {test} from 'node:test';
import {once} from 'node:events';
import {join} from 'node:path';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {openProjectStore} from './project-store.mjs';
import {PROFILE} from './profile.mjs';
import {takeFingerprint} from './dist/edit-state.js';

const photo='a-1123456789abcdef.png',voice='a-000000001234abcd.wav',job='j-1111222233334444';
const settings=()=>({
  mode:'talk',stage:'studio',title:'Hello / 海洋',profile:PROFILE.id,anchor:photo,
  anchorApproved:true,voiceRef:voice,consent:true,
  scenes:[{text:'Hello, presenter!',language:'en',motion:'steady',layout:'host',audio:voice,
    audioApproval:{text:'Hello, presenter!',asset:voice,language:'en',seconds:4.15}}]
});
const complete=id=>({id:job,projectId:id,kind:'full',created:'2026-01-01T11:12:00Z',status:'done',stats:{videoSeconds:4.45},
  quality:{rows:{'01':{selected:1,attempts:[{n:1,output:'/media/'+job+'/take-01.mp4'}]}}},
  output:'/media/'+job+'/final.mp4'});
async function sample(){
  const root=await mkdtemp(join(tmpdir(),'avatar-library-ux-'));
  const store=await openProjectStore(join(root,'projects'),PROFILE.id);
  const draft=settings();
  draft.scenes[0].timelineTake={id:job,scene:'01',inputs:takeFingerprint(draft,draft.scenes[0])};
  const record=await store.create({type:'free',draft});
  const ctx={jobs:async()=>[complete(record.id)],statusFile:async()=>complete(record.id),
    looks:async()=>({looks:[{name:'Ada',look:'Daylight',voiceRef:voice,anchor:photo}]}),active:''};
  return {root,record,ctx,store};
}

test('library reports validated current takes, presenter and duration, not scripts or external paths',async()=>{
  const {record,ctx,store}=await sample();
  const [card]=await store.list(ctx);
  assert.deepEqual(card.overview,{done:1,voiced:1,state:'done',seconds:4.45,measured:true,cover:photo,
    portrait:true,look:'Ada · Daylight',movie:complete(record.id).output});
  assert(!JSON.stringify(card).includes('Hello, presenter!'));
  assert.equal((await store.list({...ctx,active:job}))[0].overview.state,'running');
  const unsafe={...complete(record.id),presentationMode:'studio',output:'https://external.example/movie.mp4'};
  const [guarded]=await store.list({...ctx,statusFile:async()=>unsafe,selected:async()=>'/studio-media/'+record.id+'/'+job+'/../v-1111111111111111/final.mp4'});
  assert.equal(guarded.overview.movie,'');
  const [subset]=await store.list({...ctx,statusFile:async()=>({...complete(record.id),partial:true})});
  assert.equal(subset.overview.movie,'');assert.equal(subset.overview.measured,false);
  const other={...ctx,statusFile:async()=>complete('p-'+'f'.repeat(24))};
  const [isolated]=await store.list(other);
  assert.equal(isolated.overview.done,0);
  assert.equal(isolated.overview.movie,'');
  assert.equal(isolated.overview.measured,false);
  const draft=structuredClone(record.draft);draft.scenes[0].text='Changed.';
  await store.save(record.id,{rev:record.rev,draft});
  const [edited]=await store.list(ctx);
  assert.equal(edited.overview.state,'stale');assert.equal(edited.overview.done,0);assert.equal(edited.overview.voiced,0);
  assert.equal(edited.overview.movie,complete(record.id).output);
  assert.equal(edited.overview.measured,false);
});

test('metadata corruption or missing dependencies cannot take projects offline',async()=>{
  const {store,ctx,record}=await sample();
  const broken=async()=>{throw Error('index unreadable');};
  const [usable]=await store.list({...ctx,jobs:broken,looks:broken});
  assert.equal(usable.id,record.id);assert.equal(usable.overview.done,0);
  const [offline]=await store.list({...ctx,statusFile:broken});
  assert.equal(offline.id,record.id);assert.equal(offline.overview.state,'ready');
  const [failed]=await store.list({...ctx,statusFile:async()=>({...complete(record.id),status:'error'})});
  assert.equal(failed.overview.state,'error');
  assert.deepEqual(await store.read(record.id),record);
});

test('projects UI: favorite, search, filter, bilingual switch, movie only on demand and safe duplication',
 {timeout:55000,skip:!process.env.AVATAR_QA_BROWSER},async t=>{
  const {root,record,store}=await sample(),jobs=join(root,'jobs',job);
  await mkdir(jobs,{recursive:true});
  await writeFile(join(jobs,'status.json'),JSON.stringify(complete(record.id)));
  await store.create({type:'manuscript',draft:{...settings(),title:'脚本',anchor:'',scenes:[{text:'',language:'zh'}]}});
  const server=spawn(process.execPath,[join(import.meta.dirname,'server.mjs')],{
    env:{...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:'http://127.0.0.1:1'},
    windowsHide:true,stdio:['ignore','pipe','pipe']});
  const exited=once(server,'exit');
  t.after(async()=>{if(server.exitCode===null)server.kill();await exited;});
  let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
  const address=/Bubu AI Avatar local: (http:\/\/127\.0\.0\.1:\d+)\//u;
  for(let i=0;i<140&&!address.test(log)&&server.exitCode===null;i++)await delay(50);
  assert.match(log,address);
  const base=address.exec(log)[1];
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--mute-audio','--no-first-run','--disable-background-networking']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),errors=[],assets=[];
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  page.on('request',r=>{if(r.url().includes('/media/'))assets.push(r.url());});
  await page.setViewport({width:1320,height:900});await page.goto(base);
  await page.waitForSelector('.lib-watch');
  const count=()=>page.$$eval('.project-card',cards=>cards.length);
  assert.equal(await count(),2);assert.equal(assets.length,0);
  assert.equal(await page.$eval('.lib-watch',el=>el.innerText),'查看成片');
  await page.type('#project-search','HELLO');assert.equal(await count(),1);
  await page.click('.lib-star');await page.click('.lib-reset');await page.click('#library-favorites');
  assert.equal(await count(),1);
  await page.reload();await page.waitForSelector('.lib-star[aria-pressed=true]');
  await page.click('header [data-ui-language="en"]');
  assert.equal(await page.$eval('.lib-watch',el=>el.innerText),'View video');
  assert.equal(await page.$eval('.lib-refresh',el=>el.innerText),'Refresh');
  await page.select('#library-type','manuscript');assert.equal(await count(),1);
  await page.select('#library-state','done');assert.equal(await count(),0);
  await page.click('.lib-reset');await page.select('#library-state','done');assert.equal(await count(),1);
  assert.equal(assets.length,0);
  for(const width of [340,720,1366]){
    await page.setViewport({width,height:850});
    assert.equal(await page.$eval('#project-library',el=>el.scrollWidth<=el.clientWidth+2),true,'library overflows at '+width);
  }
  await page.click('.lib-watch');await page.waitForSelector('.lib-player video');
  await page.keyboard.press('Escape');await page.waitForSelector('.lib-player',{hidden:true});
  await page.click('.lib-menu summary');
  await Promise.all([page.waitForNavigation(),page.click('.lib-copy')]);
  const id=new URL(page.url()).searchParams.get('project');
  assert(id&&id!==record.id);
  const clone=await store.read(id);
  assert.equal(clone.draft.title,'Hello / 海洋 · Copy');
  assert.equal(clone.draft.consent,false);assert.equal(clone.draft.anchor,photo);
  assert(!clone.draft.scenes[0].timelineTake);assert.deepEqual(await store.read(record.id),record);
  assert.deepEqual(errors,[]);
});

