import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {mkdtemp,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {showSettings,createShowShelf,episodeInput} from './show-shelf.mjs';
import {normalizePlan,PROFILE,videoPrompt} from './profile.mjs';
import {renderedCaptions} from './caption-tools.mjs';
import {settingsFromDraft} from './dist/show-ui.js';
import {PRESENTATION_MODES} from './dist/presentation-options.js';
import {validate,toolsFor} from './agent-contract.mjs';

const seed={name:'栏目 A',type:'explainer',language:'en',style:'mint lab',seconds:40,
  audience:'Curious adults',delivery:'steady',caption:'warm',director:true};
const presenterId='person-'+'a'.repeat(24);
const shot={name:'Look',look:'Desk',id:presenterId,rev:1,position:'center',anchor:'a-1111111111111111.png',
  voiceRef:'a-2222222222222222.wav',motionRef:'a-3333333333333333.mp4',size:'1024×768',stage:'studio'};
const shelfFixture=async()=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-shows-')),items=[];
  const projects={create:async item=>({id:items.push(item)})};
  const state={looks:[shot]},shelf=async b=>b.action==='select'?state.looks[0]:state;
  const call=createShowShelf({root,shelf,projects,profile:PROFILE.id});
  return {root,call,state,items};
};
const rev=({id,rev})=>({id,rev});
test('series: typed defaults, no source/rights carry-over, concurrent updates and removal are isolated',async()=>{
  const {root,call,state,items}=await shelfFixture();
  const record=await call({action:'add',settings:{...seed,presenterId,consent:true,topic:'secret',apiKey:'secret',pages:[1]}});
  assert.doesNotMatch(await readFile(join(root,'shows',record.id+'.json'),'utf8'),/secret|consent|motionRef|anchor|pages|\.png/u);
  const create=()=>call({action:'episode',...rev(record),title:'Episode'});
  assert.deepEqual(await create(),{id:1});
  const {draft}=items[0];
  assert.equal(draft.consent,false);assert.equal(draft.anchor,shot.anchor);assert.equal(draft.voiceRef,shot.voiceRef);
  assert.equal(draft.motionRef,'');assert.equal(draft.scenes[0].text,'');assert.equal(draft.verticalAnchorChecked,undefined);
  assert.equal(draft.explainerDraft.director.topic,'');assert.equal(draft.explainerDraft.director.style,seed.style);
  state.looks=[];
  await assert.rejects(create(),{uiId:'shows.look'});
  assert.equal(items.length,1);
  const update=()=>call({action:'update',...rev(record),settings:{...seed,name:'Edited'}});
  const both=await Promise.allSettled([update(),update()]);
  assert.equal(both[0].status,'fulfilled');assert.equal(both[1].reason.http,409);
  await assert.rejects(create(),{uiId:'shows.changed'});
  const saved=(await call({action:'list'})).shows[0];
  assert.equal(saved.name,'Edited');assert.equal(saved.rev,2);
  await call({action:'remove',...rev(saved)});
  assert.equal((await call({action:'list'})).shows.length,0);
  assert.equal(draft.anchor,shot.anchor);
  assert((await readdir(join(root,'shows'))).some(f=>f.endsWith('.removed')));
  await assert.rejects(call({action:'read',id:'../test',rev:1}));
});
test('series: four project types, all presentation layouts and portrait restrictions',async()=>{
  for(const type of ['free','manuscript']){
    const talk={...seed,type,mode:'talk'};
    assert.equal(showSettings(talk).orientation,'wide');
    assert.equal(showSettings({...talk,id:'legacy'}).orientation,'landscape');
    for(const orientation of ['wide','portrait','landscape']){
      const show=showSettings({...talk,orientation});
      assert.equal(episodeInput(show,{type}).orientation,orientation);
    }
  }
  const {call,items,state}=await shelfFixture();
  const settings=[...Object.keys(PRESENTATION_MODES).map(mode=>({...seed,type:'presentation',mode,presenterSide:'right',editorial:'Evidence first'})),
    {...seed,type:'free',mode:'lecture'},seed,{...seed,type:'manuscript',orientation:'portrait'}];
  for(const cfg of settings){
    const added=await call({action:'add',settings:cfg});
    await call({action:'episode',title:'Trial',...rev(added)});
    const {draft,type}=items.at(-1);
    assert.equal(type,cfg.type);
    const projected=settingsFromDraft(type,draft,[]);
    assert.equal(projected.caption,seed.caption);assert.equal(projected.language,seed.language);
    assert.equal(projected.delivery,seed.delivery);
    if(type==='presentation'){
      assert.equal(draft.deckWork.mode,cfg.mode);assert.equal(draft.deckWork.runtime,seed.seconds);
      assert.deepEqual(draft.deckWork.pages,[]);assert.equal(draft.deckWork.deckId,undefined);
      if(cfg.mode==='side-by-side')assert.equal(draft.deckWork.presenterSide,'right');
      if(cfg.mode==='studio')assert.equal(draft.deckWork.studio.editorial,cfg.editorial);
      assert.equal(draft.deckWork.studio?.style,cfg.mode==='studio'?seed.style:undefined);
    }else if(type==='manuscript')assert.equal(draft.outputFormat,'portrait');
    else if(type==='free')assert.equal(draft.mode,'lecture');
    else assert.equal(draft.explainerDraft.director.enabled,true);
  }
  state.looks=[{...shot,position:'left'}];
  await assert.rejects(call({action:'add',settings:{...seed,presenterId,type:'presentation',mode:'vertical'}}),{uiId:'shows.center'});
  for(const extra of [{type:'bad'},{seconds:181},{delivery:'fast'},{presenterId:'bad'},{name:'   '},{style:'a'.repeat(501)}])
    assert.throws(()=>showSettings({...seed,...extra}));
});
test('series: style affects automatic subtitles only; identical H3 prompts and immutable create contract',()=>{
  const sample={profile:PROFILE.id,stage:'studio',title:'test',mode:'talk',scenes:[{text:'字幕样式测试。',layout:'host'}]};
  const original=normalizePlan(sample).scenes[0];
  assert.equal(renderedCaptions(original,false,3).style,'classic');
  const styled=normalizePlan({...sample,showDefaults:{caption:'warm',delivery:'steady'}}).scenes[0];
  assert.equal(renderedCaptions(styled,false,3).style,'warm');
  assert.equal(videoPrompt(original),videoPrompt(styled));
  const ref={showId:'show-'+'b'.repeat(24),showRev:1};
  assert.throws(()=>validate('shows',{showId:ref.showId}));
  assert.throws(()=>validate('create',{type:'free',title:'Test',consent:true,anchorApproved:true,showRev:1}));
  assert(toolsFor().find(t=>t.name==='avatar_shows').annotations.readOnlyHint);
  assert.throws(()=>episodeInput({...seed,presenterId},{type:'explainer',anchor:'anchor.png'}));
  assert.throws(()=>episodeInput(seed,{type:'presentation'}));
  assert.throws(()=>episodeInput(seed,{type:'explainer',orientation:'portrait'}));
});

async function sandbox(t){
  const dir=await mkdtemp(join(tmpdir(),'avatar-show-e2e-'));
  const env={...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:dir,AVATAR_COMFY_URL:'http://127.0.0.1:1'};
  const child=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,windowsHide:true,env});
  const done=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null&&child.signalCode===null)child.kill();await done;});
  const base=await new Promise((resolve,reject)=>{
    let out='',err='';
    child.once('error',reject);child.once('exit',()=>reject(Error(err)));
    child.stderr.on('data',part=>err+=part);
    child.stdout.on('data',part=>{out+=part;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/u);if(m)resolve(m[0]);});
  });
  env.AVATAR_STUDIO_PORT=new URL(base).port;
  const api=async(path,body,headers={})=>{
    const response=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers,
      body:body===undefined?undefined:Buffer.isBuffer(body)?body:JSON.stringify(body)});
    const value=await response.json();
    assert(response.ok,JSON.stringify(value));return value;
  };
  return {base,dir,api,env};
}

test('series CLI and MCP: read by revision, create episode from approved library look without nested AI or a render',{timeout:40000},async t=>{
  const {api,dir,env}=await sandbox(t);
  const ff=args=>execFileSync('ffmpeg',['-v','error','-nostdin','-n',...args],{cwd:dir,windowsHide:true});
  ff(['-f','lavfi','-i','color=c=gray:s=1024x768','-frames:v','1','anchor.png']);
  ff(['-f','lavfi','-i','sine=f=420:d=5:r=48000','voice.wav']);
  const upload=async(ext,file)=>(await api('assets',await readFile(join(dir,file)),{'x-avatar-ext':ext})).asset;
  const anchor=await upload('.png','anchor.png'),voiceRef=await upload('.wav','voice.wav');
  const look=await api('presenters',{action:'add',name:'Sample',look:'Test',anchor,voiceRef,stage:'studio',position:'center',consent:true,anchorApproved:true});
  const show=await api('shows',{action:'add',settings:{...seed,presenterId:look.id}});
  const cli=(cmd,input,code=0)=>{
    const mcp=cmd==='mcp';
    const result=spawnSync(process.execPath,['agent.mjs',cmd,...(mcp?[]:['-'])],{cwd:import.meta.dirname,env,windowsHide:true,
      encoding:'utf8',input:mcp?input:JSON.stringify(input),timeout:14000});
    assert.equal(result.status,code,result.stdout+result.stderr);
    return mcp?result.stdout.trim().split('\n').map(r=>JSON.parse(r)):JSON.parse(result.stdout);
  };
  const listed=cli('shows',{ui:'en'}).shows;
  assert.deepEqual(listed,[{showId:show.id,showRev:show.rev,name:seed.name,type:'explainer'}]);
  const key={showId:show.id,showRev:show.rev};
  const mcp=cli('mcp',[{id:1,method:'initialize',params:{}},{id:2,method:'tools/call',params:{name:'avatar_shows',arguments:key}}]
    .map(item=>JSON.stringify({jsonrpc:'2.0',...item})).join('\n')+'\n');
  assert.equal(JSON.parse(mcp.at(-1).result.content[0].text).show.style,seed.style);
  const episode={...key,type:'explainer',title:'Test episode',consent:true,anchorApproved:true,scenes:[{text:'Here is a simple idea to consider today.',kind:'host'}]};
  assert(cli('create',{...episode,consent:false},1).error);
  assert(cli('create',{...episode,showRev:2},1).error);
  assert.equal((await api('projects')).length,0);
  const created=cli('create',episode);
  const {draft}=await api('projects/'+created.projectId);
  assert.equal(draft.voiceRef,voiceRef);assert.equal(draft.anchor,anchor);assert.equal(draft.motionRef,'');
  assert.equal(draft.explainer.directorStyle,seed.style);assert.deepEqual(draft.showDefaults,{caption:'warm',delivery:'steady'});
  assert.equal(draft.scenes[0].language,'en');assert.equal(draft.voiceApproved,false);
  assert.deepEqual(await api('jobs'),[]);
});

test('series browser: bilingual create, edit, new episode, save-as, removable; does not auto-generate',{timeout:55000},async t=>{
  const {base,api}=await sandbox(t);
  const driver=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const executablePath=process.env.AVATAR_QA_BROWSER||join(process.env['ProgramFiles(x86)'],'Microsoft','Edge','Application','msedge.exe');
  const browser=await launchManaged(driver,{executablePath,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[];
  page.on('pageerror',e=>faults.push(e.message));page.setDefaultTimeout(9000);
  const wait=s=>page.waitForSelector(s,{visible:true}),click=async s=>{await wait(s);await page.click(s);};
  const val=s=>page.$eval(s,e=>e.value);
  await page.goto(base);
  await click('header [data-ui-language="zh"]');
  assert.equal(await page.$eval('#shows-open',e=>e.textContent),'栏目模板');
  await click('header [data-ui-language="en"]');
  assert.equal(await page.$eval('#shows-open',e=>e.textContent),'Series templates');
  await click('#shows-open');await click('#show-create');await wait('#show-name');
  await page.type('#show-name','Weekly');await page.select('#show-type','explainer');
  await page.select('#show-language','en');await page.select('#show-director','on');
  await page.type('#show-style','Mint lab');await page.select('#show-caption','warm');await page.select('#show-delivery','steady');
  await click('#show-save');await click('[data-show-edit]');await wait('#show-name');
  await page.type('#show-name',' 2');await click('#show-save');
  await click('[data-show-use]');await wait('#show-title');
  await page.type('#show-title','This week');await Promise.all([page.waitForNavigation(),click('#show-start')]);
  await wait('#director-style');
  assert.equal(await val('#director-style'),'Mint lab');assert.equal(await val('#director-topic'),'');
  const id=new URL(page.url()).searchParams.get('project');
  const episode=(await api('projects/'+id)).draft;
  assert.equal(episode.consent,false);assert.equal(episode.anchorApproved,false);
  assert.equal(episode.showDefaults.caption,'warm');
  await click('#shows-from-project');await wait('#show-name');
  assert.equal(await val('#show-style'),'Mint lab');
  await page.type('#show-name','Copy');await click('#show-save');await page.waitForSelector('#shows-dialog',{hidden:true});
  assert.equal((await api('shows')).shows.length,2);
  await page.goto(base);
  await page.setViewport({width:390,height:830});
  await click('#shows-open');await wait('[data-show-remove]');
  assert(await page.$eval('#shows-dialog',e=>e.scrollWidth<=e.clientWidth+2));
  page.once('dialog',dialog=>void dialog.accept());await click('[data-show-remove]');
  await page.waitForFunction(()=>document.querySelectorAll('[data-show-remove]').length===1);
  assert.equal((await api('shows')).shows.length,1);
  assert.equal((await api('projects')).length,1);
  assert.deepEqual(await api('jobs'),[]);assert.deepEqual(faults,[]);
});
