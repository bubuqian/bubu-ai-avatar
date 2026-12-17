import assert from 'node:assert/strict';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import test from 'node:test';
import {join} from 'node:path';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {previewSources,targetFrame} from './dist/preview-ux.js';

const id='j-0123456789abcdef',frame='a-0123456789abcdef.png',clip='a-0123456789abcde1.mp4';
test('preview resolves only the current segment and respects approval, active take, raw source and dirty state',()=>{
  const scene={layout:'host'},plan={mode:'lecture',anchor:frame,anchorApproved:true};
  const job={id,status:'done',output:'final.mp4'};
  const row={id:'07',attempts:[{n:1,output:'first.mp4'},{n:2,output:'second.mp4'},{n:3,status:'running'}],rerunnable:true};
  const args={job,row,old:true};
  const pending=previewSources(plan,scene,args);
  assert.equal(pending.raw,'/media/'+id+'/scene-07-a02-raw.mp4');
  assert.equal(pending.composite,'second.mp4');
  assert.equal(pending.selected,false);assert.equal(pending.old,true);
  assert.equal(pending.portrait,'/assets/'+frame);assert.equal(pending.approved,true);
  row.selected=1;
  const adopted=previewSources(plan,scene,args);
  assert.equal(adopted.composite,'first.mp4');assert.equal(adopted.selected,true);
  assert.equal(adopted.raw,'/media/'+id+'/scene-07-raw.mp4');
  row.attempts[0].rawAsset=clip;
  assert.equal(previewSources(plan,scene,args).raw,'/assets/'+clip);
  assert.equal(previewSources(plan,{layout:'board'},args).raw,'');
  assert.equal(previewSources(plan,{avatar:clip,videoSource:'new'},{job}).raw,'');
  assert.equal(previewSources(plan,{avatar:clip},{job}).raw,'/assets/'+clip);
  assert.equal(previewSources(plan,scene,{job}).composite,'');
});
test('24fps steps clamp at first/last frame and work at exact boundaries',()=>{
  const frame=(at,dir)=>Math.floor(targetFrame(at,2.5,dir)*24);
  assert.equal(frame(0,-1),0);assert.equal(frame(0,1),1);assert.equal(frame(34/24,-1),33);
  assert.equal(frame(59/24,1),59);assert.equal(frame(2.5,-1),58);
  assert.equal(targetFrame(1,Infinity,1),0);
});

test('browser: one lazy player, local footage, adjacent playlist, speed, stepping, linked A/B, live language, cleanup',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:45000},async t=>{
    const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
    // Tiny, seekable 1-second fixture. No model or workbench process.
    const sample=join(await mkdtemp(join(tmpdir(),'preview-ux-')),'test.mp4');
    await promisify(execFile)(process.env.AVATAR_FFMPEG||'ffmpeg',[
      '-nostdin','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x96:rate=24:duration=1',
      '-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-movflags','+faststart',sample
    ],{windowsHide:true,encoding:'buffer',timeout:5000});
    const movie=await readFile(sample);
    const browser=await launchManaged(pp,{headless:true,executablePath:process.env.AVATAR_QA_BROWSER,
      args:['--disable-gpu','--no-first-run','--disable-background-networking','--mute-audio']});
    t.after(()=>closeManaged(browser));
    const page=await browser.newPage();page.setDefaultTimeout(6000);
    const origin='http://127.0.0.1:65534',movies=[],faults=[];
    await page.setRequestInterception(true);
    page.on('pageerror',e=>faults.push(e.message));
    page.on('request',req=>{void (async()=>{
      const u=new URL(req.url()),path=u.pathname;
      if(u.origin!==origin)return req.abort();
      if(path==='/')return req.respond({status:200,contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/preview-ux.css"><link rel="stylesheet" href="/production-tools.css"><div id="view"></div>'});
      if(/^\/[\w-]+\.(js|css)$/u.test(path))return req.respond({status:200,contentType:path.endsWith('.js')?'text/javascript':'text/css',body:await readFile(join(import.meta.dirname,'dist',path.slice(1)))});
      if(path.endsWith('.mp4')){
        movies.push(path);
        const range=req.headers().range,start=Number(range?.match(/bytes=(\d+)/u)?.[1]||0);
        const headers={'accept-ranges':'bytes','content-length':String(movie.length-start)};
        if(range)headers['content-range']='bytes '+start+'-'+(movie.length-1)+'/'+movie.length;
        return req.respond({status:range?206:200,headers,contentType:'video/mp4',body:movie.subarray(start)});
      }
      return req.respond({status:404,body:''});
    })().catch(error=>{faults.push(error.message);});});
    await page.goto(origin);
    await page.evaluate(async()=>{
      const {mountPreviewUX}=await import('/preview-ux.js');
      const {selectUiLanguage}=await import('/ui-language.js');
      window.lang=selectUiLanguage;window.index=1;
      window.plan={mode:'talk',scenes:[1,2,3].map(n=>({n,layout:'host'}))};
      const takeState=s=>({job:{id:'j-0123456789abcdef'},old:!!s.old,row:{id:'0'+s.n,rerunnable:true,selected:1,
        attempts:[{n:1,output:'/media/take-'+s.n+'.mp4'},{n:2,output:'/media/take-'+s.n+'-b.mp4'}]}});
      window.view=mountPreviewUX({host:document.querySelector('#view'),takeState,getData:()=>plan,getIndex:()=>window.index,onSelect:i=>{window.index=i;view.refresh();}});
      view.refresh();
    });
    const hit=key=>page.click('[data-pv="'+key+'"]');
    const player='.pv-stage video';
    assert.equal(movies.length,0);assert.equal(await page.$(player),null);
    await hit('play');await page.waitForFunction(()=>document.querySelector('.pv-stage video')?.readyState>0);
    await page.$eval(player,node=>{window.first=node;node.pause();node.currentTime=.5;});
    await page.waitForFunction(()=>!first.seeking);
    await hit('frame-next');
    assert.equal(await page.evaluate(()=>Math.floor(first.currentTime*24)),13);
    await page.select('.pv-speed','0.5');await hit('loop');
    await page.evaluate(()=>{window.lang('en');view.refresh();});
    assert.deepEqual(await page.evaluate(()=>[first===document.querySelector('.pv-stage video'),first.loop,first.playbackRate,document.querySelector('.pv-head h2').textContent]),[true,true,.5,'Scene preview']);
    await hit('raw');assert.equal(await page.$(player),null);
    assert.deepEqual(await page.evaluate(()=>[first.isConnected,first.hasAttribute('src'),first.paused]),[false,false,true]);
    await hit('play');await page.waitForFunction(()=>document.querySelector('.pv-stage video')?.readyState>0);
    assert.ok(movies.some(path=>path.endsWith('/scene-02-raw.mp4')));
    await hit('composite');await page.select('.pv-speed','2');
    await hit('nearby');await page.waitForFunction(()=>!document.querySelector('.pv-stage video'));
    assert.equal(await page.evaluate(()=>window.index),1);
    assert.ok(movies.some(path=>path.endsWith('take-1.mp4'))&&movies.some(path=>path.endsWith('take-3.mp4')));
    await page.evaluate(()=>{plan.scenes[1].old=true;view.refresh();});
    assert.equal(await page.$eval('[data-pv="nearby"]',b=>b.disabled),true);
    assert.match(await page.$eval('.pv-status',e=>e.textContent),/earlier/iu);
    await hit('compare');
    assert.match(await page.$eval('#production-title',h=>h.textContent),/02/u);
    await page.waitForFunction(()=>[...document.querySelectorAll('dialog video')].length===2&&[...document.querySelectorAll('dialog video')].every(v=>v.readyState>0));
    const pair=()=>page.$$eval('dialog video',vs=>vs.map(v=>v.muted));
    assert.deepEqual(await pair(),[false,true]);
    await page.click('dialog .row > button:nth-child(3)');
    assert.deepEqual(await pair(),[true,false]);
    await page.click('dialog .row > button:first-child');
    await page.waitForFunction(()=>[...document.querySelectorAll('dialog video')].every(v=>!v.paused));
    await page.$eval('dialog video',v=>{window.clip=v;v.pause();});
    await page.waitForFunction(()=>[...document.querySelectorAll('dialog video')].every(v=>v.paused));
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!clip.isConnected&&!clip.hasAttribute('src'));
    await page.setViewport({width:360,height:650});
    assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
    await hit('next');await page.evaluate(()=>{view.suspend();window.lang('zh');});
    assert.equal(await page.$eval('.pv-card',c=>c.hidden),true);assert.deepEqual(faults,[]);
  });

