// Real project API, local browser and chart painter. No model or media generation.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';
import {GRAPHIC_KINDS} from './dist/graphic-options.js';
import {updateSceneGraphic} from './dist/graphic-editor.js';
import {UI_MESSAGES} from './dist/ui-messages.js';

test('editing the fallback preserves external media and never overwrites a different plan',()=>{
  const row={text:'One or two?',language:'en',kind:'board',title:'Options'};
  const graphic={kind:'branch',title:'Branches',items:[{label:'A'},{label:'B'}]};
  const scene={...row,visual:{title:row.title},explainerKind:row.kind,animationHtml:'original.html'};
  const data={scenes:[scene],explainerDraft:{storyboard:{scenes:[row]}}};
  updateSceneGraphic(data,0,graphic);
  assert.equal(scene.animationHtml,'original.html');
  assert.equal(row.title,graphic.title);assert.equal(scene.visual.title,row.title);
  assert.notEqual(row.graphic,scene.graphic);
  row.text='Other scene';
  updateSceneGraphic(data,0,null);
  assert.deepEqual(row.graphic,graphic);assert(!('graphic' in scene));
  const slide={text:'Page one',pages:[1],graphic:{kind:'card'},evidence:[{page:1,quote:'Fact'}]};
  const production={...structuredClone(slide),broll:'custom.mp4'};
  const deck={scenes:[production],presentation:{mode:'studio'},deckWork:{preview:{scenes:[slide]}}};
  updateSceneGraphic(deck,0,graphic);
  assert.deepEqual(slide.graphic,graphic);assert.deepEqual(production.graphic,graphic);
  assert.equal(production.broll,'custom.mp4');assert.equal(production.evidence[0].quote,'Fact');
});

test('explainer and studio graphics: edit, verify sources, preview, apply, reload, cancel and revert', {timeout:45000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-chart-qa-'));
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
  const text='可以先走东边，也可以先走西边。',title='从哪里出发？',body='原始说明';
  const storyboard={version:EXPLAINER_VERSION,scenes:[{kind:'board',text,language:'zh',title,body,source:''}]};
  const draft={mode:'lecture',profile:'avatar-production@1.0.0',title:'Charts',stage:'studio',graphicStyle:'folio-v2',
    scenes:[{text:'',language:'zh',layout:'host'}],explainerDraft:{text,language:'zh',resources:'',storyboard}};
  const response=await fetch(base+'/api/projects',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({type:'explainer',draft})});
  const {id}=await response.json();assert(id);
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const executablePath=process.env.AVATAR_QA_BROWSER||join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
  const browser=await launchManaged(pp,{executablePath,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),errors=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',res=>{if(res.status()>=400&&res.url().endsWith('.js'))errors.push(res.url());});
  const kind='[data-graphic=kind]',apply='.chart-apply',open='#scene-editor-visual .chart-open';
  const click=async selector=>{await page.waitForSelector(selector,{visible:true});await page.click(selector);};
  const field=(key,value,index=0)=>page.$$eval('[data-graphic='+key+']',(els,n,v)=>{
    els[n].value=v;els[n].dispatchEvent(new Event('input',{bubbles:true}));
  },index,value);
  const saved=async(project=id)=>{
    await page.waitForFunction(status=>document.querySelector('#project-save-state')?.textContent===status,{},UI_MESSAGES['project.saved'].en);
    return (await (await fetch(base+'/api/projects/'+project)).json()).draft;
  };
  try{
    await page.goto(base+'/?project='+id);
    await click('#explainer-scenes .chart-open');
    assert.equal(await page.$eval(apply,e=>e.textContent),'应用图解');
    assert.deepEqual(await page.$$eval(kind+' option',els=>els.map(e=>e.value)),GRAPHIC_KINDS);
    await page.select(kind,'pie');
    await field('label','东');await field('label','西',1);
    await field('unit','%');await field('value','50');await field('value','30',1);
    assert.equal(await page.$eval(apply,e=>e.disabled),true);
    await field('value','50',1);
    await page.waitForSelector('.chart-dialog canvas:not([hidden])');
    await page.select(kind,'branch');await field('unit','');
    await field('value','先到东边');await field('value','先到西边',1);
    await field('summary','最终都能抵达');
    await click(apply+':enabled');
    await click('#explainer-apply:enabled');
    await click('#scene-editor-visual-tab');
    await click('header [data-ui-language=en]');
    const first=await saved();
    assert.equal(first.scenes[0].graphic.kind,'branch');
    assert.equal(first.scenes[0].graphic.chartVersion,1);
    assert.equal(first.scenes[0].visual.body,body);
    await page.reload();
    await click('#scene-editor-visual-tab');await click(open);
    assert.equal(await page.$eval(apply,e=>e.textContent),'Apply graphic');
    assert.equal(await page.$eval(kind,e=>e.value),'branch');
    await page.setViewport({width:380,height:750});
    assert(await page.$eval('.chart-dialog',el=>el.scrollWidth<=el.clientWidth+1));
    await field('title','cancelled');
    await page.keyboard.press('Escape');await page.waitForSelector('.chart-dialog',{hidden:true});
    await page.setViewport({width:1280,height:860});
    await click(open);
    assert.equal(await page.$eval('[data-graphic=title]',el=>el.value),title);
    await click('.chart-clear');
    const final=await saved();
    assert(!final.scenes[0].graphic);assert(!final.explainerDraft.storyboard.scenes[0].graphic);
    assert.equal(final.scenes[0].visual.body,body);
    // Seed a synthetic imported slide; both the UI and verification endpoint are real.
    const deckId='deck-'+'9'.repeat(20),quote='East or West';
    const slide={text:quote,language:'en',layout:'layered',pages:[1],evidence:[{page:1,quote}],
      graphic:{kind:'compare',title:'Paths',animation:'reveal',items:[{label:'East'},{label:'West'}]}};
    const presentation={mode:'studio',deckId};
    const ppt={mode:'lecture',profile:draft.profile,stage:draft.stage,title:'Deck',graphicStyle:'folio-v2',presentation,
      scenes:[slide],deckWork:{...presentation,language:'en',pages:[1],pageNotes:{},runtime:10,preview:{...presentation,scenes:[slide]}}};
    const created=await fetch(base+'/api/projects',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({type:'presentation',draft:ppt})});
    const {id:projectId}=await created.json();assert(projectId);
    await mkdir(join(dir,'decks',deckId));
    await writeFile(join(dir,'decks',deckId,'deck.json'),JSON.stringify({id:deckId,projectId,pages:[{n:1,text:quote}]}));
    await page.goto(base+'/?project='+projectId);await click('#scene-editor-visual-tab');await click(open);
    assert.equal(await page.$eval('.chart-clear',el=>el.hidden),true);
    assert.equal(await page.$eval('.chart-monitor blockquote',el=>el.textContent),quote);
    await field('title','Not on slide 9999');await click(apply);
    await page.waitForSelector('.chart-dialog .error:not(:empty)');await page.waitForSelector(apply+':enabled');
    assert.equal(await page.$eval('.chart-dialog',el=>el.open),true);
    await field('title','Choose a path');await page.select(kind,'branch');await click(apply);
    await page.waitForSelector('.chart-dialog',{hidden:true});
    const updated=await saved(projectId);
    assert.equal(updated.scenes[0].graphic.kind,'branch');
    assert.deepEqual(updated.scenes[0].graphic,updated.deckWork.preview.scenes[0].graphic);
    assert.deepEqual(errors,[]);
  }catch(err){
    err.message+='; '+JSON.stringify({errors,status:await page.$eval('#explainer-status',el=>el.textContent).catch(()=>null)});
    throw err;
  }
});
