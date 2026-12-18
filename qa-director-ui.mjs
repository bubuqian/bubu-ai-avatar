// Drive the real editor and save API in an isolated workspace. Intercept only
// the director requests, so no model, account or personal assets are needed.
import assert from 'node:assert/strict';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {test} from 'node:test';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';
import {confirmDirectorReplacement,keepsStoryboardMedia} from './dist/director-ui.js';
import {selectUiLanguage,uiLanguage} from './dist/ui-language.js';

test('AI reapply checks graphics even without audio and warns only for retained media',t=>{
  const language=uiLanguage(),previous=globalThis.confirm;
  t.after(()=>{
    selectUiLanguage(language,{remember:false});
    if(previous===undefined)delete globalThis.confirm;else globalThis.confirm=previous;
  });
  const line={text:'Choose a route.',language:'en'},graphic={kind:'flow',items:[{label:'A'},{label:'B'}]};
  const scene={...line,explainerKind:'board',graphic},next={...line,kind:'board'};
  const data={explainer:{},scenes:[scene]},messages=[];
  globalThis.confirm=msg=>{messages.push(msg);return false;};
  assert.equal(confirmDirectorReplacement(data,[{...next,graphic:structuredClone(graphic)}]),true);
  assert.equal(messages.length,0);
  for(const lang of ['en','zh']){
    selectUiLanguage(lang,{remember:false});
    assert.equal(confirmDirectorReplacement(data,[next]),false);
    assert.match(messages.at(-1),lang==='en'?/replaced or removed in segments: 1/u:/替换或移除：1/u);
    const attached={...scene,animationHtml:'custom.html'};
    assert.equal(confirmDirectorReplacement({...data,scenes:[attached]},[{...next,graphic:{...graphic,kind:'steps'}}]),false);
    assert.match(messages.at(-1),lang==='en'?/Existing media will still play/u:/仍播放已有素材/u);
    assert.equal(attached.animationHtml,'custom.html');
  }
  const still={...scene,broll:'image.png'};
  assert.equal(keepsStoryboardMedia(still,next),true);
  assert.equal(keepsStoryboardMedia(still,{...next,kind:'overlay'}),false);
  assert.equal(keepsStoryboardMedia({...still,broll:'clip.mp4',animation:{}},{...next,kind:'overlay'}),true);
  assert.equal(keepsStoryboardMedia(still,{...next,text:'Another line.'}),false);
});

test('Director UI: opt-in, bilingual draft, consent, revision guards, rehearsal, edit and undo', {timeout:65000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-creative-editor-'));
  const server=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{
    env:{...process.env,AVATAR_STUDIO_DATA:dir,AVATAR_STUDIO_PORT:'0',AVATAR_COMFY_URL:'http://127.0.0.1:1'},
    stdio:['ignore','pipe','pipe'],windowsHide:true});
  const exited=once(server,'exit');t.after(async()=>{if(server.exitCode===null)server.kill();await exited;});
  let log='';
  server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
  const origin=/Bubu AI Avatar local: (http:\/\/127\.0\.0\.1:\d+)\//u;
  for(let i=0;i<150&&!origin.test(log)&&server.exitCode===null;i++)await delay(40);
  assert.match(log,origin);
  const base=origin.exec(log)[1];
  async function projects(id='',body){
    const response=await fetch(base+'/api/projects'+(id?'/'+id:''),body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});
    const payload=await response.json();assert(response.ok,JSON.stringify(payload));return payload;
  }
  const {id}=await projects('',{type:'explainer',draft:{mode:'lecture',profile:'avatar-production@1.0.0',
    title:'Director Demo',stage:'studio',scenes:[{text:'',language:'zh',layout:'host'}]}});
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const executablePath=process.env.AVATAR_QA_BROWSER||join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
  const browser=await launchManaged(pp,{executablePath,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),errors=[],calls=[],jobs=[];
  page.setDefaultTimeout(9000);
  await page.setViewport({width:375,height:820});
  await page.evaluateOnNewDocument(()=>localStorage.setItem('avatar-studio-director-mode','codex'));
  await page.setRequestInterception(true);
  const scenes=['overlay','board','host'].map((kind,i)=>({kind,text:['Why do train maps look so different?','Compare the two lines.','Try it tomorrow.'][i],language:'en',
    title:'A subway map',body:'Schematic',source:'',directorBrief:'Draw a line',motion:'question',estimateSeconds:3}));
  const latest=new Map(),prompts=[];
  let fail=false,unsafe=false,obstructed=false,reviewed=true,suspect=false,fullConfirmations=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',dialog=>{
    prompts.push(dialog.message());
    if(/^Apply the AI storyboard|^应用 AI 分镜/u.test(dialog.message()))return void dialog.dismiss();
    if(/^New takes:|^本次将新生成人物/u.test(dialog.message())){fullConfirmations++;void dialog.dismiss();}
    else void dialog.accept();
  });
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/jobs'&&r.method()==='POST'){jobs.push(r.url());return void r.abort();}
    if(path.startsWith('/animation-preview/'))return void r.respond({status:204});
    if(!path.startsWith('/api/director/'))return void r.continue();
    const payload=JSON.parse(r.postData()),call=path.split('/').pop();
    const send=(body,status=200)=>r.respond({status,contentType:'application/json',body:JSON.stringify(body)});
    if(call==='status')return void send({phase:'review',round:1});
    calls.push({call,payload});
    if(fail)return void send({error:'Offline test'},422);
    if(call==='plan')return void send({version:EXPLAINER_VERSION,engine:'Demo',concept:'Animated map',scenes});
    if(call==='latest')return void send({candidate:latest.get(payload.scene)??null});
    const asset='h-'+String(calls.length).padStart(16,'0')+'.html';
    const candidate={url:unsafe?'https://example.invalid/demo.mp4':'/animation-preview/preview-'+'f'.repeat(24)+'.mp4',
      engine:'Demo',rounds:1,review:'No overlap',changes:'',vision:payload.vision,reviewed,
      checks:{sampled:12,static:false,blank:false,opaque:false,centerCoverage:obstructed?.3:0,captionCoverage:0,suspect},
      media:{animationHtml:asset,animationMeta:{asset,name:'AI Director · '+payload.scene+'.html',duration:3,windows:[]},animation:{start:0,end:3,fit:'hold',...(payload.scene===1?{layer:'transparent'}:{})}}};
    if(!unsafe)latest.set(payload.scene,candidate);
    void delay(120).then(()=>send(candidate));
  });
  const set=(selector,v)=>page.$eval(selector,(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));},v);
  const click=sel=>page.click(sel);
  const flag=(sel,attr='disabled')=>page.$eval(sel,(e,k)=>e[k],attr);
  const value=sel=>flag(sel,'value');
  const wait=sel=>page.waitForSelector(sel,{visible:true});
  const saved=()=>page.waitForFunction(()=>['已保存','Saved'].some(word=>document.querySelector('#project-save-state').textContent.includes(word)));
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'overflow on mobile');
  const idle=()=>page.waitForFunction(()=>document.querySelector('#director-preflight')?.getAttribute('aria-busy')==='false');
  const go=index=>click('#scene-timeline [data-scene-index="'+index+'"]');
  await page.goto(base+'/?project='+id);
  await wait('#director-creative');
  assert.equal(await flag('#director-quick','ariaPressed'),'true');
  await click('#director-creative');
  await set('#director-topic','地铁图');await set('#director-style','Line art');await set('#director-audience','Commuters');
  await set('#director-seconds','7');
  assert.equal(await flag('#explainer-plan'),true);
  await set('#director-seconds','16');
  await click('header [data-ui-language="en"]');
  await set('#explainer-language','en');
  await fit();assert.equal(await flag('#explainer-plan','textContent'),'Plan with AI');
  assert.equal(calls.length,0);
  await click('#explainer-plan');await wait('#explainer-segment-1-motion');
  assert.deepEqual(calls.map(c=>c.call),['plan']);assert.equal(calls[0].payload.seconds,16);
  assert.equal(calls[0].payload.topic,'地铁图');assert.equal(await value('#explainer-segment-1-motion'),'question');
  await set('#director-seconds','17');assert.equal(await flag('#explainer-apply'),true);
  await set('#director-seconds','16');
  await set('#director-explainer-segment-1-brief','Draw a yellow line');
  await set('#explainer-segment-1-motion','emphasis');
  await click('header [data-ui-language="zh"]');await fit();
  assert.equal(await value('#director-style'),'Line art');
  await click('#explainer-apply');await wait('#project-editor:not([hidden])');await saved();
  const record=await projects(id),{draft}=record;
  assert.equal(draft.explainer.directorConcept,'Animated map');
  assert.equal(draft.scenes[0].directorBrief,'Draw a yellow line');
  assert.equal(draft.scenes[0].motion,'emphasis');
  assert.equal(draft.scenes[1].explainerKind,'board');
  assert(!JSON.stringify(draft).includes('codex'));
  assert.equal(await flag('#director-preview'),true,'no consent or narration');
  draft.consent=true;draft.anchorApproved=true;draft.anchor='a-'+'b'.repeat(16)+'.png';
  for(const s of draft.scenes){
    s.audio='a-'+'c'.repeat(16)+'.wav';
    s.audioApproval={asset:s.audio,text:s.text,language:'en',seconds:3};
  }
  await projects(id,{rev:record.rev,draft});
  await page.reload();await wait('#project-editor:not([hidden])');
  if(!await flag('#director-preflight','open'))await click('#director-preflight summary');
  await wait('#director-preview');await fit();
  assert.equal(await flag('#director-vision','checked'),false);
  fail=true;await click('#director-preview');await wait('#director-preflight .error');
  assert.equal(calls.at(-1).payload.vision,false);assert(!calls.at(-1).payload.previous);
  assert.equal(await flag('#director-preview'),false);
  fail=false;unsafe=true;
  await click('#director-preview');await idle();assert.equal(await flag('#director-adopt','hidden'),true);
  unsafe=false;
  await click('#director-preview');await wait('#director-adopt');
  assert.equal(await flag('#director-preflight video','src').then(src=>new URL(src).origin),base);
  assert.equal((await projects(id)).draft.scenes[0].animationHtml,undefined);
  await page.reload();await wait('#director-recover');await click('#director-recover');await wait('#director-adopt');
  assert.equal(calls.at(-1).call,'latest');
  assert.equal((await projects(id)).draft.scenes[0].animationHtml,undefined,'recovery never applies an asset');
  await set('#director-feedback','Move line down');await click('#director-vision');await set('#director-prior','preview');
  await page.$eval('#director-codex-effort',el=>{el.value='high';el.dispatchEvent(new Event('change'));});
  assert.equal(await value('#director-prior'),'');assert.equal(await flag('#director-vision','checked'),false);
  await click('#director-preview');await idle();
  assert.equal(calls.at(-1).payload.previous,undefined,'feedback by itself does not send code after changing model settings');
  await click('#director-vision');await set('#director-prior','preview');
  await click('#director-preview');await idle();
  assert.equal(calls.at(-1).payload.vision,true);
  assert(calls.at(-1).payload.previous.endsWith('.html'));
  assert.match(prompts.at(-1),/HTML[\s\S]*Codex CLI/u);assert.equal(await value('#director-prior'),'');
  await click('#director-batch');await idle();
  assert.equal(calls.at(-1).payload.scene,2);assert.equal(calls.at(-1).payload.feedback,'');
  await wait('#director-adopt-all');await click('#director-adopt-all');await saved();
  const final=(await projects(id)).draft;
  assert.equal(final.scenes[0].animation.layer,'transparent');assert.equal(final.scenes[1].animation.end,3);
  assert(!final.scenes[2].animation);assert(!JSON.stringify(final).includes('preview-'));
  await go(2);assert.equal(await flag('#director-preview'),true);
  await go(0);
  await click('header [data-ui-language="en"]');await fit();
  assert.equal(await flag('#director-adopt','textContent'),'Animation in use');
  await page.keyboard.down('Control');await page.keyboard.press('z');await page.keyboard.up('Control');await saved();
  assert(!(await projects(id)).draft.scenes[0].animation);
  for(const mode of ['obstructed','unreviewed','suspect','accepted']){
    obstructed=mode==='obstructed';reviewed=mode!=='unreviewed';suspect=mode==='suspect';
    await page.reload();await wait('#project-editor:not([hidden])');
    if(!await flag('#director-preflight','open'))await click('#director-preflight summary');
    await wait('#director-continue');await page.waitForSelector('#director-continue:not([disabled])');
    assert.equal(await flag('#director-continue','checked'),false);
    assert.equal(await flag('#director-vision','checked'),false);
    await click('#director-continue');await click('#director-batch');
    await idle();
    if(mode==='accepted'){
      for(let i=0;i<30&&!fullConfirmations;i++)await delay(60);
      assert.equal(fullConfirmations,1,'the user can still decline the final model generation');
      assert((await projects(id)).draft.scenes[0].animationHtml);
    }else{
      assert((await flag('#director-preflight .error','textContent')).includes('Review segments'));
      await wait('#director-warning');
      assert.equal(fullConfirmations,0);
      assert(!(await projects(id)).draft.scenes[0].animationHtml);
    }
  }
  const adopted=(await projects(id)).draft.scenes;
  await page.reload();await wait('#director-prior');
  assert.equal(await value('#director-prior'),'');
  await set('#director-prior','applied');await click('#director-preview');await idle();
  assert.equal(calls.at(-1).payload.previous,adopted[0].animationHtml);
  await click('#explainer-stage-toggle');await wait('#explainer-segment-1-text');
  await click('#explainer-scenes .chart-open');await wait('.chart-caution');
  assert.match(await flag('.chart-caution','textContent'),/Attached media plays first/u);
  await click('.chart-apply');await click('#explainer-apply');
  await page.waitForSelector('#explainer-apply:not([disabled])');
  assert.match(prompts.at(-1),/Existing media will still play/u);
  assert.deepEqual((await projects(id)).draft.scenes,adopted,'cancel preserves adopted media');
  await set('#explainer-segment-1-text','An edited opening.');
  await set('#explainer-segment-1-kind','board');
  await click('#explainer-apply');await page.waitForSelector('#explainer-apply:not([disabled])');
  assert.match(prompts.at(-1),/Narration[\s\S]*Layout changes: 1[\s\S]*captions/u);
  assert.deepEqual((await projects(id)).draft.scenes,adopted,'cancel preserves the timeline');
  await click('header [data-ui-language="zh"]');await click('#explainer-apply');await page.waitForSelector('#explainer-apply:not([disabled])');
  assert.match(prompts.at(-1),/台词[\s\S]*版式改变：1[\s\S]*字幕/u);
  await saved();
  const updated=await projects(id);
  updated.draft.scenes[0].animationMeta.name='my-private-html.html';
  await projects(id,{rev:updated.rev,draft:updated.draft});
  await page.reload();await wait('#director-preview');
  assert.equal(await flag('#director-prior','offsetWidth'),0);
  await set('#director-feedback','Try a new line');await click('#director-preview');await idle();
  assert.equal(calls.at(-1).payload.previous,undefined,'never attach a manual HTML file');
  assert.deepEqual(jobs,[]);assert.deepEqual(errors,[]);
});
