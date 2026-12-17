import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
// Browser test with intercepted fixtures. No extra server, ComfyUI, model, or project writes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {UI_MESSAGES} from './dist/ui-messages.js';
import {PROFILE,MOTION,STAGE,VIDEO_TAIL} from './profile.mjs';
import {ACTIONS,MOMENTS} from './actions.mjs';
import {PRESENTATION_MODES} from './dist/presentation-options.js';

const files=resolve(process.argv[2]||join(import.meta.dirname,'dist'));
const src=await readFile(join(files,'index.html'),'utf8');
for(const marker of src.matchAll(/<!--i18n:([\w.-]+)-->|data-i18n-[\w-]+="([\w.-]+)"/gu))
  assert(UI_MESSAGES[marker[1]||marker[2]],marker[0]);
const base='http://avatar-studio-fixture.test/';
const project='p-'+ '1'.repeat(24);
const deckProject='p-'+ '3'.repeat(24);
const dialogue='中文台词始终保留。',audio='sample.wav';
const scene={text:dialogue,layout:'host',language:'zh',motion:'steady',audio,videoSource:'new',
  audioApproval:{asset:audio,text:dialogue,language:'zh'},
  voiceDrafts:[{asset:audio,text:dialogue,language:'zh',source:'vox',stats:{load_seconds:2,synth_seconds:3}}]};
const draft={profile:PROFILE.id,title:'项目库',mode:'talk',stage:'studio',anchor:'sample.png',anchorApproved:true,consent:true,scenes:[scene]};
const deckDraft={...draft,mode:'lecture',deckWork:{mode:'side-by-side',runtime:90,language:'zh',audience:'保留中文听众',pages:[],pageNotes:{},preview:null}};
const title=draft.title;
const stamp='2026-12-01T00:00:00.000Z';
const id='j-'+ '2'.repeat(16);
const job={id,kind:'test',status:'running',step:'检查并对齐第 1 段音轨',stepId:'jobs.alignAudio',stepArgs:{scene:1},title,created:stamp,output:'/media/fixture.mp4'};
const settings={profile:PROFILE,motion:MOTION,stage:STAGE,videoTail:VIDEO_TAIL,presentationModes:Object.keys(PRESENTATION_MODES),projectTrash:true,uiLanguageDefault:'en',
  actionPlanner:{version:'fixture',kinds:ACTIONS,moments:MOMENTS,max:3,providers:{codex:'Codex CLI',api:'OpenAI API'},defaultModel:'default'}};
const require=createRequire(import.meta.url);
const pp=require(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
const executablePath=process.env.AVATAR_QA_BROWSER||join(process.env['ProgramFiles(x86)'],'Microsoft','Edge','Application','msedge.exe');
const browser=await launchManaged(pp,{executablePath,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking']});
try{
  const page=await browser.newPage();
  const faults=[],writes=[],previews=[];
  let activeJob=true;
  page.on('pageerror',err=>faults.push(err.message));
  await page.setViewport({width:1240,height:880});
  await page.setRequestInterception(true);
  page.on('request',req=>{void (async()=>{
    const url=new URL(req.url()), path=url.pathname;
    if(url.origin!==new URL(base).origin){await req.abort();return;}
    const json=(body,status=200)=>req.respond({status,contentType:'application/json',body:JSON.stringify(body)});
    if(req.method()==='POST')writes.push({path,body:req.postData()});
    if(path==='/api/config')return json(settings);
    if(path==='/api/projects')return json([{id:project,type:'free',title,scenes:1,updated:stamp,rev:1}]);
    if(path==='/api/projects/'+project)return json({id:project,type:'free',rev:1,draft:structuredClone(draft)});
    if(path==='/api/projects/'+deckProject)return json({id:deckProject,type:'presentation',rev:1,draft:structuredClone(deckDraft)});
    if(path==='/api/health')return json({online:true,version:'fixture',idle:false});
    if(path==='/api/preflight')return json({error:'已有任务正在运行',errorId:'errors.busy'},409);
    if(path==='/api/audio/info')return json({seconds:4,alignedSeconds:4,minSeconds:2,maxSeconds:14.8});
    if(path==='/api/jobs')return req.method()==='POST'?json({id:job.id,status:'running'},202):
      json({items:[job],tracked:[],total:1,active:activeJob?job.id:null});
    if(path==='/api/prompts/preview'){
      previews.push(JSON.parse(req.postData()));
      return json({prompt:'LOCKED H3 PROMPT',promptZh:'原始中文解读',performance:[],editRows:[]});
    }
    if(/^\/(?:assets|media)\//u.test(path))return req.respond({status:404,body:''});
    if(path==='/'||/^\/[\w-]+\.(?:js|css)$/u.test(path)){
      const name=path==='/'?'index.html':path.slice(1);
      return req.respond({status:200,contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8',
        body:await readFile(join(files,name))});
    }
    return json({error:'Unexpected fixture route'},404);
  })().catch(e=>{faults.push(e.message);void req.abort().catch(()=>{});});});

  const en='header [data-ui-language="en"]', zh='header [data-ui-language="zh"]';
  const lang=()=>page.$eval('html',e=>e.lang);
  const text=sel=>page.$eval(sel,e=>e.textContent.trim());
  await page.goto(base);
  await page.waitForSelector('.project-card');
  assert.equal(await lang(),'en-US');
  assert.equal(await text('#project-library-title'),'Projects');
  await page.click(zh);
  assert.equal(await lang(),'zh-CN');
  assert.equal(await text('#project-library-title'),'项目库');
  assert.equal(await text('.brand strong'),'布布 AI 数字人');
  assert.equal(await text('.brand .logo'),'B');
  assert.match(await page.title(),/^布布 AI 数字人 · /u);
  await page.click('#project-new');
  await page.$eval('#project-new-title',e=>{e.value='正在编辑，不改';window.qaField=e;});
  await page.click('.project-type-option input[value=manuscript]');
  await page.click(en);
  assert.equal(await lang(),'en-US');
  assert.equal(await text('.brand strong'),'Bubu AI Avatar');
  assert.match(await page.title(),/^Bubu AI Avatar · /u);
  assert.equal(await text('#project-library-title'),'Projects');
  assert.equal(await text('.project-card h2'),title); // Source text matches UI copy, but is not translated.
  assert.equal(await page.$eval('#project-new-title',e=>e===window.qaField&&e.value==='正在编辑，不改'),true);
  assert.equal(await page.$eval('.project-type-option input[value=manuscript]',e=>e.checked),true);
  assert.equal(writes.length,0);
  await page.reload();
  await page.waitForFunction(()=>document.documentElement.lang==='en-US');
  await page.goto(base+'?project='+project);
  try{await page.waitForFunction(()=>document.querySelector('.final-prompt')?.textContent==='LOCKED H3 PROMPT',{timeout:8000});}
  catch(e){throw Error(e.message+'; page errors: '+faults.join(' | '));}
  await page.waitForSelector('.job video');
  assert.equal(await text('.job p'),'Segment render · Checking and aligning audio for segment 1');
  assert.equal(await text('.final-prompt'),'LOCKED H3 PROMPT');
  const before=previews.at(-1);
  assert(before);
  await page.$eval('.scene textarea[data-key=text]',e=>{window.qaEditor=e;window.qaVideo=document.querySelector('.job video');e.setSelectionRange(1,3);});
  await page.click(zh);
  assert.equal(await text('.job p'),'片段生成 · 检查并对齐第 1 段音轨');
  assert.equal(await text('.final-prompt'),'LOCKED H3 PROMPT');
  assert.equal(await page.$eval('.scene textarea[data-key=text]',e=>e===window.qaEditor&&e.value==='中文台词始终保留。'&&e.selectionStart===1&&e.selectionEnd===3),true);
  assert.equal(await page.$eval('.job video',e=>e===window.qaVideo),true);
  const count=previews.length;
  assert.equal(count,1);
  await page.reload();
  assert.equal(await lang(),'zh-CN');
  await page.waitForFunction(()=>document.querySelector('.final-prompt')?.textContent==='LOCKED H3 PROMPT');
  assert(previews.length>count);
  assert.deepEqual(previews.at(-1),before);
  await page.click(en);
  await page.click('#preflight');
  await page.waitForFunction(()=>document.querySelector('#message')?.textContent.includes('already has a running job'));
  activeJob=false;await page.click('#refresh');
  await page.waitForFunction(()=>!document.getElementById('test').disabled);
  const submissions=()=>writes.filter(x=>x.path==='/api/jobs');
  await page.click('#test');
  await page.waitForFunction(()=>document.getElementById('message').textContent.includes('submitted'));
  await page.waitForFunction(()=>!document.getElementById('test').disabled);
  await page.click(zh);
  await page.click('#test');
  await page.waitForFunction(()=>document.getElementById('message').textContent.includes('已登记'));
  assert.equal(submissions().length,2);
  assert.deepEqual(JSON.parse(submissions()[0].body),JSON.parse(submissions()[1].body));
  await page.click(en);
  await page.goto(base+'?project='+deckProject);
  await page.waitForSelector('#presentation-entry:not([hidden])');
  assert.equal(await text('#presentation-title'),'Create a presentation video');
  assert.equal(await page.$eval('#presentation-modes input[value="side-by-side"]',e=>e.checked),true);
  await page.$eval('#presentation-audience',e=>{window.audienceField=e;e.value='未保存的听众';});
  await page.click(zh);
  assert.equal(await text('#presentation-title'),'制作演示讲解');
  assert.equal(await page.$eval('#presentation-audience',e=>e===window.audienceField&&e.value==='未保存的听众'),true);
  assert.equal(await page.$eval('#presentation-language',e=>e.value),'zh');
  await page.click('#open-settings');
  await page.select('#director-mode','api');
  await page.$eval('#director-key',e=>{window.qaKey=e;e.value='fake-key-for-test';});
  await page.click('#app-settings [data-ui-language="en"]');
  assert.equal(await text('#settings-title'),'Settings');
  assert.equal(await page.$eval('#director-key',e=>e===window.qaKey&&e.value==='fake-key-for-test'),true);
  assert.deepEqual(faults,[]);
  console.log('UI locales: setup default, persisted browser override, project form, job/video node, structured errors, and identical prompt and generation payloads passed.');
}finally{await closeManaged(browser);}
