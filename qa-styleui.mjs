// Standalone, intercepted browser test. No server, project files or model calls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {PROFILE,MOTION,STAGE,VIDEO_TAIL} from './profile.mjs';
import {PRESENTATION_MODES,VISUAL_TEMPLATES} from './dist/presentation-options.js';
import {templatePreview} from './template-library.mjs';
import {framedPreview} from './theme-packaging.mjs';
import {presenterFingerprint,takeFingerprint} from './dist/edit-state.js';
import {starter} from './dist/first-project.js';

const base='http://avatar-studio-fixture.test',id='p-'+'4'.repeat(24);
const settings={profile:PROFILE,motion:MOTION,stage:STAGE,videoTail:VIDEO_TAIL,
  presentationModes:Object.keys(PRESENTATION_MODES),projectTrash:true,visualTemplates:true,themePackaging:true};
const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
const executablePath=process.env.AVATAR_QA_BROWSER||join(process.env['ProgramFiles(x86)'],'Microsoft','Edge','Application','msedge.exe');
const browser=await launchManaged(pp,{executablePath,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking']});
try{
  const page=await browser.newPage(),errors=[],requests=[],writes=[];
  let project;
  page.setDefaultTimeout(6000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.setRequestInterception(true);
  async function route(req){
    const url=new URL(req.url()),path=url.pathname;
    if(url.origin!==base){errors.push('External request: '+url.origin);return req.abort();}
    const json=payload=>req.respond({status:200,contentType:'application/json',body:JSON.stringify(payload)});
    const payload=req.method()==='POST'?JSON.parse(req.postData()):null;
    if(path==='/api/config')return json(settings);
    if(path==='/api/projects'&&!payload)return json([]);
    if(path==='/api/projects'||path==='/api/projects/'+id){
      if(payload){writes.push(payload);project={id,type:payload.type||project.type,rev:(project?.rev||0)+1,draft:payload.draft};}
      return json(project);
    }
    if(path==='/api/jobs')return json({items:[],tracked:[],total:0});
    if(path==='/api/health')return json({online:true,idle:true});
    const preview=/^\/api\/templates\/([a-z0-9-]+)\/(preview|framed)$/u.exec(path);
    if(preview){
      requests.push(preview[1]);
      const body=preview[2]==='framed'?framedPreview(preview[1],url.searchParams.get('ui')):templatePreview(preview[1]);
      return req.respond({status:200,contentType:'text/html; charset=utf-8',body,
        headers:{'Content-Security-Policy':"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'self'"}});
    }
    if(path==='/'||/^\/[\w-]+\.(?:css|js)$/u.test(path)){
      const file=path==='/'?'index.html':path.slice(1);
      return req.respond({status:200,contentType:file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html; charset=utf-8',
        body:await readFile(join(import.meta.dirname,'dist',file)),
        headers:{'Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'"}});
    }
    return json({});
  }
  page.on('request',req=>void route(req).catch(e=>{errors.push(e.message);void req.abort().catch(()=>{});}));
  const picker='#project-graphic-style',sample='#project-graphic-preview iframe';
  const scope='#project-theme-scope',framed='#project-graphic-framed',apply='#project-graphic-apply';
  const click=async sel=>{await page.waitForSelector(sel,{visible:true});await page.click(sel);};
  const choose=value=>click(scope+' input[value="'+value+'"]');
  const selected=()=>page.$eval(scope+' :checked',e=>e.value);
  const visible=sel=>page.$eval(sel,e=>e.getClientRects().length>0);
  const body=sel=>page.$eval(sel,e=>e.textContent);
  const create=()=>Promise.all([page.waitForNavigation(),click('#project-create [type=submit]')]);
  const save=selector=>Promise.all([page.waitForResponse(r=>r.url()===base+'/api/projects/'+id&&r.request().method()==='POST'),click(selector)]);
  const type=value=>click('.project-type-option input[value="'+value+'"]');
  const select=value=>page.select(picker,value);
  const value=()=>page.$eval(picker,e=>e.value);
  const fits=sel=>page.$eval(sel,e=>e.scrollWidth<=e.clientWidth+1);
  const check=async(id,fn,variant='preview')=>{
    await Promise.all([page.waitForResponse(r=>r.url()===base+'/api/templates/'+id+'/'+variant),fn()]);
    assert.equal(await value(),id);
    assert.deepEqual(await page.$$eval(sample,list=>list.map(e=>e.getAttribute('sandbox'))),['allow-scripts']);
    const frame=await (await page.$(sample)).contentFrame();
    await frame.waitForFunction(()=>typeof window.avatarAnimation?.seek==='function');
    if(variant.startsWith('framed')){
      assert.equal(await page.$eval(framed,e=>e.getAttribute('aria-pressed')),'true');
      await frame.waitForFunction(()=>document.querySelector('canvas')?.getContext('2d').getImageData(640,360,1,1).data[3]>0);
    }
  };
  await page.setViewport({width:1320,height:960});
  await page.goto(base);
  await click('#project-new');
  await page.type('#project-new-title','原稿 – sample');
  await type('free');
  assert(!await visible(scope));
  assert.deepEqual(requests,[]);
  await check('folio-v2',()=>type('explainer'));
  assert(await visible(scope));assert(!await visible(framed));assert.equal(await selected(),'show');
  assert.match(await body(scope),/整片主题.*仅图解/su);
  assert.match(await body('#project-graphic-hint'),/自定义动画/u);
  assert.deepEqual(requests,['folio-v2']);
  assert.equal(await page.$eval(picker,e=>e.length),22);
  await check('neon-v1',()=>click('#project-graphic-prev'));
  await check('folio-v2',()=>click('#project-graphic-next'));
  await check('glass-v1',()=>select('glass-v1'));
  await click('header [data-ui-language=en]');
  assert.match(await body(scope),/Whole video.*Graphics only/su);
  assert.equal(await page.$eval('#project-graphic-guide',e=>e.textContent),VISUAL_TEMPLATES.find(t=>t.id==='glass-v1').enGuide);
  assert.equal(await value(),'glass-v1');
  assert.equal(requests.length,4);
  await type('presentation');
  assert.equal(await selected(),'show');assert(await visible(framed));
  assert.match(await body('#project-graphic-hint'),/Original slides/u);
  await check('glass-v1',()=>click(framed),'framed?ui=en');
  await check('glass-v1',()=>click('header [data-ui-language=zh]'),'framed');
  await check('glass-v1',()=>click('header [data-ui-language=en]'),'framed?ui=en');
  await check('ink-v1',()=>select('ink-v1'),'framed?ui=en');
  await check('ink-v1',()=>choose('graphics'));
  assert(!await visible(framed));
  await choose('show');
  await check('glass-v1',()=>select('glass-v1'));
  for(const width of [320,390,740,768,1400]){
    await page.setViewport({width,height:900});
    assert(await fits('#project-create'),'creation overflow at '+width);
    const ratio=await page.$eval(sample,el=>el.clientWidth/el.clientHeight);
    assert(Math.abs(ratio-16/9)<.02,'sample ratio '+ratio+' at '+width);
    if(width===390){
      await page.$eval(sample,el=>el.scrollIntoView({block:'center'}));
      const frame=await (await page.$(sample)).contentFrame();
      await frame.waitForFunction(()=>document.querySelector('canvas')?.getContext('2d').getImageData(640,360,1,1).data[3]>0);
    }
  }
  assert.equal(writes.length,0);
  await create();
  assert.equal(project.type,'presentation');
  assert.equal(project.draft.themeScope,'show');
  assert.equal(project.draft.graphicStyle,'glass-v1');
  assert.equal(project.draft.title,'原稿 – sample');
  await check('glass-v1',()=>click('#project-graphic-edit'));
  assert.equal(await selected(),'show');assert(await page.$eval(apply,e=>e.disabled));
  await check('glass-v1',()=>click(framed),'framed?ui=en');
  await check('glass-v1',()=>click('#project-graphic-sample'));
  await choose('graphics');
  assert(!await page.$eval(apply,e=>e.disabled));
  await check('ink-v1',()=>select('ink-v1'));
  await click('#project-graphic-cancel');
  await page.waitForSelector(sample,{hidden:true});
  assert.equal(project.draft.graphicStyle,'glass-v1');
  assert.equal(project.draft.themeScope,'show');
  assert.equal(writes.length,1);
  await check('glass-v1',()=>click('#project-graphic-edit'));
  assert.equal(await selected(),'show');
  await choose('graphics');await save(apply);
  assert.equal(project.draft.themeScope,'graphics');
  await page.reload();
  await check('glass-v1',()=>click('#project-graphic-edit'));
  assert.equal(await selected(),'graphics');assert(!await visible(framed));
  await click('#project-graphic-cancel');
  const original=starter(()=>project.draft,'zh');
  delete original.graphicStyle;
  delete original.themeScope;
  project={...project,type:'explainer',draft:original};
  await page.reload();
  await click('header [data-ui-language=zh]');
  await page.setViewport({width:350,height:900});
  await check('folio-v2',()=>click('#project-graphic-edit'));
  assert(await fits('#project-graphic-dialog'));
  assert.match(await page.$eval('#project-graphic-current',e=>e.textContent),/旧版排版/u);
  assert.equal(await selected(),'graphics');assert(!await visible(framed));
  await check('editorial-v1',()=>select('editorial-v1'));
  await save('#project-graphic-apply');
  assert.equal(project.draft.graphicStyle,'editorial-v1');
  assert.deepEqual(project.draft.scenes.map(s=>s.text),original.scenes.map(s=>s.text));
  await save('#ux-undo');
  assert.equal(project.draft.graphicStyle,undefined);
  await save('#ux-redo');
  assert.equal(project.draft.graphicStyle,'editorial-v1');
  assert.equal(project.draft.themeScope,undefined);
  const before=structuredClone(project.draft);
  await check('editorial-v1',()=>click('#project-graphic-edit'));
  assert(await page.$eval(apply,e=>e.disabled));
  await choose('show');assert(!await visible(framed));
  await save(apply);
  assert.deepEqual(project.draft,{...before,themeScope:'show'});
  assert.equal(presenterFingerprint(project.draft,project.draft.scenes[0]),presenterFingerprint(before,before.scenes[0]));
  assert.notEqual(takeFingerprint(project.draft,project.draft.scenes[0]),takeFingerprint(before,before.scenes[0]));
  assert.match(await body('#project-graphic-edit'),/整片主题/u);
  await save('#ux-undo');
  assert.deepEqual(project.draft,before);
  await save('#ux-redo');
  assert.equal(project.draft.themeScope,'show');
  await check('editorial-v1',()=>click('#project-graphic-edit'));
  await choose('graphics');await save(apply);
  assert.equal(project.draft.themeScope,'graphics');
  assert.equal(takeFingerprint(project.draft,project.draft.scenes[0]),takeFingerprint(before,before.scenes[0]));
  await page.goto(base);
  await click('#project-new');await type('explainer');
  assert.equal(await selected(),'show');
  await choose('graphics');await create();
  assert.equal(project.draft.themeScope,'graphics');
  await page.goto(base);
  await click('#first-tour');await click('#first-next');await click('#first-next');
  await Promise.all([page.waitForNavigation(),click('#first-create')]);
  assert.equal(project.draft.themeScope,'show');
  delete settings.themePackaging;
  await page.goto(base);
  await click('#project-new');await type('presentation');
  assert(!await visible(scope));assert(!await visible(framed));
  assert.equal(await page.$eval(picker,e=>e.length),22);
  await create();assert.equal(project.draft.themeScope,undefined);
  settings.visualTemplates=false;
  await page.goto(base);
  await click('#project-new');await type('presentation');
  assert.equal(await page.$eval(picker,e=>e.length),2);
  assert.equal(await value(),'folio-v2');
  assert(!await visible(scope));
  assert.equal(await page.$(sample),null);
  assert.deepEqual(errors,[]);
  console.log('Theme picker: bilingual creation, framed and style previews, mobile sizes, scope-only apply, cancel, undo/redo and both older-server fallbacks passed.');
}finally{await closeManaged(browser);}
