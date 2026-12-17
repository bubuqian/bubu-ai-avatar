import {test} from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {editTimeline} from './dist/timeline-tools.js';
import {hasApprovedAudio} from './dist/audio-review.js';

const mkScene=i=>({text:'第一句。第二句。'+i,language:'zh',motion:'steady',layout:'host',manuscriptKey:'key-'+i,
  audio:'audio-'+i,voiceDrafts:[{asset:'take-'+i}],audioApproval:{asset:'audio-'+i,text:'第一句。第二句。'+i,language:'zh'},
  timelineTake:{id:'job-'+i,scene:'01'},visual:{title:'A'}});
const project=()=>({mode:'talk',scenes:[mkScene(0),mkScene(1)]});

test('timeline: retained material follows moves, copies are independent and limits enforced',()=>{
  const draft=project(),before=structuredClone(draft);
  const moved=editTimeline(draft,'manuscript',[0],'move',1);
  assert.equal(moved.scenes[1],draft.scenes[0]);assert.equal(moved.index,1);
  const dupe=editTimeline(draft,'manuscript',[0],'copy').scenes[1];
  assert.notEqual(dupe.manuscriptKey,draft.scenes[0].manuscriptKey);
  assert.deepEqual(dupe.timelineTake,draft.scenes[0].timelineTake);assert.ok(hasApprovedAudio(dupe));
  dupe.voiceDrafts[0].asset='other';dupe.timelineTake.id='test';assert.deepEqual(draft,before);
  assert.equal(editTimeline(draft,'free',[0,1],'delete').problem,'last');
  assert.equal(editTimeline(draft,'free',[0,0],'delete').problem,'invalid');
  assert.equal(editTimeline({...draft,scenes:Array.from({length:30},(_,i)=>mkScene(i))},'free',[1],'after').problem,'limit');
});
test('timeline: a split invalidates narration and choreography, but preserves previous candidates and provenance',()=>{
  const draft=project();Object.assign(draft.scenes[0],{actionPlan:{cues:[{}]},captionTrack:{style:'warm'},estimateSeconds:10});
  const {scenes,index}=editTimeline(draft,'manuscript',[0],'split',4);
  assert.equal(index,1);assert.deepEqual(scenes.map(s=>s.text),['第一句。','第二句。0',draft.scenes[1].text]);
  assert.equal(scenes[2],draft.scenes[1]);assert.equal(scenes[0].voiceDrafts.length,2);
  assert.equal(scenes[0].timelineTake.id,'job-0');assert.equal(scenes[1].timelineTake,undefined);
  for(const scene of scenes.slice(0,2)){
    assert.equal(scene.audio,'');assert.equal(hasApprovedAudio(scene),false);
    assert.ok(!scene.actionPlan&&!scene.captionTrack&&!scene.estimateSeconds);
  }
  draft.scenes[0].text='前🧑‍🚀后';
  assert.equal(editTimeline(draft,'manuscript',[0],'split',2).problem,'split');
  draft.scenes[0].videoSource='reuse';assert.equal(editTimeline(draft,'free',[0],'split',1).problem,'source');
});
test('timeline: structural and batch operations respect mode, page links and custom performances',()=>{
  const draft={...project(),mode:'lecture',presentation:{mode:'vertical'}};
  Object.assign(draft.scenes[0],{layout:'stack',pages:[2],broll:'slide.png'});
  const scene=editTimeline(draft,'presentation',[0],'before').scenes[0];
  assert.equal(scene.text,'');assert.deepEqual(scene.pages,[2]);assert.equal(scene.broll,'slide.png');assert.equal(scene.layout,'stack');
  assert.equal(editTimeline(draft,'presentation',[0],'layout','host').problem,'layout');
  assert.equal(editTimeline(draft,'explainer',[1],'copy').problem,'locked');
  draft.presentation.mode='director';
  assert.equal(editTimeline(draft,'presentation',[0],'layout','pip').scenes[0].layout,'pip');
  draft.scenes[0].actionDraft=[{}];
  assert.equal(editTimeline(draft,'presentation',[0,1],'gesture','emphasis').problem,'gesture');
  assert.deepEqual(editTimeline(draft,'presentation',[1],'gesture','emphasis').scenes.map(s=>s.motion),['steady','emphasis']);
  assert.equal(editTimeline(draft,'free',[1],'caption','warm').problem,'caption');
  const s=draft.scenes[1];s.captionTrack={v:1,portrait:false,text:s.text,language:s.language,audio:s.audio,style:'classic',durationMs:2000,cues:[{start:0,end:1000,text:'First'}]};
  assert.equal(editTimeline(draft,'presentation',[1],'caption','warm').scenes[1].captionTrack.style,'warm');
  assert.equal(s.captionTrack.style,'classic');
});

test('timeline component: paging, keyboard scope, delay, selection, drag and insertion without network or model requests',
 {skip:!process.env.AVATAR_QA_BROWSER,timeout:25000},async()=>{
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--disable-background-networking','--no-first-run']});
  try{
    const page=await browser.newPage(),errors=[];
    page.setDefaultTimeout(4000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:1400,height:850});await page.setRequestInterception(true);
    page.on('request',r=>{void (async()=>{
      const u=new URL(r.url());
      if(u.origin!=='http://127.0.0.1:18157')return r.abort();
      if(u.pathname==='/')return r.respond({status:200,contentType:'text/html;charset=utf-8',body:'<link rel="stylesheet" href="/scene-timeline.css"><div id="main"></div><textarea id="edit"></textarea>'});
      if(!/^\/[\w-]+\.(js|css)$/u.test(u.pathname))return r.abort();
      return r.respond({status:200,contentType:u.pathname.endsWith('.js')?'text/javascript':'text/css',body:await readFile(join(import.meta.dirname,'dist',u.pathname.slice(1)))});
    })().catch(()=>r.abort().catch(()=>{}));});
    await page.goto('http://127.0.0.1:18157/');
    await page.evaluate(async draft=>{
      const {makeSceneTimeline}=await import('/scene-timeline.js'),{t,selectUiLanguage}=await import('/ui-language.js');
      const root=document.getElementById('main');
      let selected=0;
      const timeline=makeSceneTimeline({root,t,onSelect:i=>{selected=i;draw();},tools:{
        getDraft:()=>draft,type:()=>'free',locked:()=>false,commit:(_,i)=>{selected=i;draw();},onBatch:(action,indices)=>{window.lastBatch={action,indices};}}});
      function draw(){timeline.update({selected,items:draft.scenes.map(s=>({title:s.text,duration:'3.5 s',status:'ready'}))});}
      window.confirm=()=>true;window.switchLanguage=()=>{selectUiLanguage('en');draw();};draw();
    },{mode:'talk',scenes:Array.from({length:14},(_,i)=>mkScene(i))});
    const card=i=>'.scene-timeline-card[data-scene-index="'+i+'"]';
    assert.equal(await page.$$eval('.scene-timeline-card',v=>v.length),10);
    await page.hover(card(1));assert.equal(await page.$eval('.scene-timeline-details',e=>e.hidden),true);
    await page.waitForSelector('.scene-timeline-details:not([hidden])');
    await page.click('.scene-timeline-next');assert.equal(await page.$$eval('.scene-timeline-card',v=>v.length),4);
    await page.click('.scene-timeline-previous');
    await page.focus('#edit');await page.keyboard.press('ArrowRight');assert.ok(await page.$(card(0)+'[aria-current=true]'));
    await page.focus(card(0));await page.keyboard.press('ArrowRight');assert.ok(await page.$(card(1)+'[aria-current=true]'));
    await page.evaluate(()=>window.switchLanguage());assert.match(await page.$eval('.timeline-tools',el=>el.textContent),/Segment actions/u);
    await page.click('.timeline-tools button:last-child');await page.click(card(1));await page.click(card(3));
    await page.select('.timeline-bulk-action','voice');await page.click('.timeline-bulk-go');
    assert.deepEqual(await page.evaluate(()=>window.lastBatch),{action:'voice',indices:[1,3]});
    await page.click('.timeline-tools button:last-child');
    await page.evaluate((from,to)=>{
      const dataTransfer=new DataTransfer();
      const fire=(sel,type)=>document.querySelector(sel).dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}));
      fire(from,'dragstart');fire(to,'dragover');fire(to,'drop');fire(from,'dragend');
    },card(0),card(2));
    assert.match(await page.$eval(card(2)+' .scene-timeline-title',e=>e.textContent),/0$/u);
    await page.click('.timeline-tools button:first-child');await page.click('[data-timeline-action=after]');
    assert.equal(await page.$eval(card(3)+' .scene-timeline-title',e=>e.textContent),'');
    assert.deepEqual(errors,[]);
  }finally{await closeManaged(browser);}
});

