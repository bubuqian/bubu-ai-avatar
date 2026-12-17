import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {cp,mkdtemp,readdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {serviceControl,installedVersion} from './service-control.mjs';
import {safeReport} from './dist/service-center.js';
import {RELEASE_VERSION} from './dist/guide.js';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {queueIdle} from './comfy.mjs';

test('malformed backend data is never evidence of an empty queue',async t=>{
  let q={queue_pending:{},queue_running:[]};
  t.mock.method(globalThis,'fetch',async()=>Response.json(q));
  await assert.rejects(queueIdle,/Cannot verify/);
  q={queue_pending:[],queue_running:''};
  await assert.rejects(queueIdle,/Cannot verify/);
  q={queue_pending:[],queue_running:[]};
  assert.equal(await queueIdle(),true);
});

test('status report contains only known fields and never probes a browser when viewing status',async()=>{
  assert.equal(await installedVersion(),RELEASE_VERSION);
  const got=safeReport({version:RELEASE_VERSION,disk:RELEASE_VERSION,token:'private-nonce',asset:'secret.jpg',
    root:'C:/Private',error:'private logs',node:process.versions.node,studioMotion:true},'unknown URL');
  assert.deepEqual(Object.keys(got).sort(),['comfy','installed','motion','node','page','product','running','studio']);
  assert.equal(got.motion,'detected');assert.equal(got.comfy,'unknown');
  assert.doesNotMatch(JSON.stringify(got),/private|secret|URL/iu);
});

test('service refuses pending queues, uncertain backends, writes in flight, bare script restart and stale actions',async()=>{
  let queue={items:[]},active=false,probes=0,idle=async()=>true,closed=0;
  const ctl=serviceControl({
    instance:'test-instance',
    operations:{handle:async()=>queue,close:()=>closed++},localBusy:()=>active,
    backendIdle:()=>idle(),motionStatus:()=>({studioMotion:true}),checkMotion:async()=>++probes,
    server:{close:()=>closed++},readBody:async r=>r.input,respond:(_,status,body)=>({status,...body})
  });
  const state=await ctl.route({method:'GET'});
  assert.equal(probes,0);assert.equal(state.managed,false);
  const action=(action='stop',override={})=>ctl.route({method:'POST',headers:{host:'localhost:1234',origin:'http://localhost:1234',
    'x-bubu-instance':state.instance,'x-bubu-service':state.token,'content-type':'application/json',...override},input:{action,confirm:action}});
  assert.equal((await action('stop',{'x-bubu-instance':'not-ours'})).issue,'foreign');
  const streamed=ctl.beginTransfer();
  assert.equal((await action()).issue,'streaming');
  assert.equal((await ctl.route({method:'GET'})).reason,'streaming');
  streamed();
  for(const invalid of [{origin:''},{'x-bubu-service':'old'},{'content-type':'text/plain'}])
    assert.equal((await action('stop',invalid)).status,403);
  assert.equal((await action('restart')).issue,'manual');
  assert.equal((await action('motion')).verified,true);assert.equal(probes,1);
  for(const item of ['running','waiting','dispatch','held','uncertain']){
    queue.items=[{state:item}];assert.equal((await action()).issue,'queued');
  }
  queue={broken:true};assert.equal((await action()).issue,'broken');
  queue={items:[]};active=true;assert.equal((await action()).issue,'busy');active=false;
  const done=ctl.beginWrite();assert.equal((await action()).issue,'busy');done();
  idle=async()=>false;assert.equal((await action()).issue,'comfyBusy');
  idle=async()=>{throw Error('timed out');};assert.equal((await action()).issue,'queueUnknown');
  idle=async()=>{active=true;return true;};assert.equal((await action()).issue,'busy');
  assert.equal(closed,0);
  await ctl.launcherClosed();
  assert.equal(closed,0);
  active=false;await ctl.launcherClosed();assert.equal(closed,2);
});

async function listen(server){
  server.listen(0,'127.0.0.1');await once(server,'listening');return server.address().port;
}
async function fixture(t){
  // Copy program files only; never import workstation settings or user media.
  const root=await mkdtemp(join(tmpdir(),'bubu service 测试-'));
  const files=(await readdir(import.meta.dirname)).filter(f=>f==='dist'||f==='native-model-sources.json'||f==='model-manifest.json'||
    f.endsWith('.mjs')&&!f.startsWith('qa'));
  for(const f of files)await cp(join(import.meta.dirname,f),join(root,f),{recursive:true});
  let backendBusy=false;
  const calls=[];
  const backend=createServer((req,res)=>{
    calls.push(req.method+' '+req.url);
    res.writeHead(200,{'content-type':'application/json'});
    res.end(JSON.stringify(req.url==='/queue'?{queue_pending:[],queue_running:backendBusy?[['mock']]:[]}:{system:{comfyui_version:'QA'}}));
  });
  const mock=await listen(backend);t.after(()=>backend.close());
  const slot=createServer(),port=await listen(slot);slot.close();await once(slot,'close');
  const base='http://127.0.0.1:'+port,path=base+'/api/studio/service';
  const env={...process.env,AVATAR_COMFY_URL:'http://127.0.0.1:'+mock,
    AVATAR_STUDIO_PORT:String(port),AVATAR_STUDIO_DATA:join(root,'qa-data'),LOCALAPPDATA:root};
  const launch=(extra={})=>{
    const child=spawn(process.execPath,['setup-windows.mjs','--launch-no-browser'],{
      cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...env,...extra}});
    let log='';
    child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
    return {child,exit:once(child,'close'),log:()=>log};
  };
  const studio=launch();
  const status=()=>fetch(path,{redirect:'error',signal:AbortSignal.timeout(1500)}).then(r=>r.json());
  async function wait(previous=''){
    for(let count=0;count<120&&studio.child.exitCode===null;count++){
      if(studio.log().includes('Bubu AI Avatar local: '+base+'/')){
        const next=await status().catch(()=>null);
        if(next?.token&&next.token!==previous)return next;
      }
      await delay(80);
    }
    assert.fail(studio.log());
  }
  const call=async(action,token,instance)=>{
    instance??=(await status()).instance;
    const res=await fetch(path,{method:'POST',redirect:'error',headers:{origin:base,'x-bubu-service':token,'x-bubu-instance':instance,'content-type':'application/json'},
      body:JSON.stringify({action,confirm:action}),signal:AbortSignal.timeout(6000)});
    return res.json();
  };
  t.after(async()=>{
    backendBusy=false;
    if(studio.child.exitCode===null&&studio.log().includes('Bubu AI Avatar local: '+base+'/')){
      const info=await status().catch(()=>null);
      if(info?.token)await call('stop',info.token).catch(()=>{});
    }
  });
  return {base,wait,launch,status,call,studio,calls,root,busy:b=>backendBusy=b};
}

test('isolated launcher: duplicate startup, cross-workspace rejection, busy queue lockout, restart and explicit stop',
  {timeout:40000},async t=>{
  const f=await fixture(t);
  const first=await f.wait();
  assert.equal(first.instance,(await (await fetch(f.base+'/api/agent/identity')).json()).instance);
  assert.equal((await f.call('stop',first.token,'wrong')).issue,'foreign');
  // A paused reader keeps the transfer open until all bytes have arrived.
  const name='a-0000000000000000.mp4',size=16*1024*1024;
  await writeFile(join(f.root,'qa-data','assets',name),Buffer.alloc(size));
  const download=await fetch(f.base+'/assets/'+name);
  assert.equal(download.status,200);
  const reader=download.body.getReader();
  try{
    assert.equal((await f.call('restart',first.token)).issue,'streaming');
    assert.equal((await f.call('stop',first.token)).issue,'streaming');
    let received=0;
    for(;;){
      const part=await reader.read();
      if(part.done)break;
      received+=part.value.length;
    }
    assert.equal(received,size);
  }finally{await reader.cancel();}
  assert.equal(first.managed,true);
  assert.equal(first.version,RELEASE_VERSION);
  const duplicates=Array.from({length:3},()=>f.launch());
  for(const duplicate of duplicates)assert.equal((await duplicate.exit)[0],0,duplicate.log());
  assert.equal((await f.status()).token,first.token);
  const foreign=f.launch({AVATAR_STUDIO_DATA:join(f.root,'different')});
  assert.notEqual((await foreign.exit)[0],0,foreign.log());
  assert.equal((await f.status()).token,first.token);
  f.busy(true);
  assert.equal((await f.call('restart',first.token)).issue,'comfyBusy');
  assert.equal((await f.call('stop',first.token)).issue,'comfyBusy');
  f.busy(false);
  const guide=join(f.root,'dist','guide.js');
  const newVersion='9.0.0-test';
  await writeFile(guide,(await readFile(guide,'utf8')).replace(RELEASE_VERSION,newVersion));
  assert.equal((await f.status()).disk,newVersion);
  assert.equal((await f.call('restart',first.token)).accepted,'restart');
  const next=await f.wait(first.token);
  assert.equal(next.version,newVersion);
  assert.equal((await f.call('stop',first.token)).issue,'forbidden');
  const cycle=await f.call('restart',next.token);
  assert.equal(cycle.accepted,'restart');
  const final=await f.wait(next.token);
  assert.equal((await f.call('stop',final.token)).accepted,'stop');
  assert.equal((await f.studio.exit)[0],0);
  assert(f.calls.length>=4&&f.calls.every(v=>v==='GET /queue'));
});

test('service panel: mobile, live languages, offline state, redacted clipboard and restart confirmation',
  {timeout:60000,skip:!process.env.AVATAR_QA_BROWSER},async t=>{
  const f=await fixture(t);
  const initial=await f.wait();
  const driver=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
    join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(driver,{executablePath:process.env.AVATAR_QA_BROWSER,
    args:['--disable-gpu','--mute-audio','--disable-background-networking','--no-first-run']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(9500);
  await page.setViewport({width:380,height:740});
  await page.goto(f.base,{waitUntil:'load'});
  const click=async selector=>{await page.waitForSelector(selector,{visible:true});await page.click(selector);};
  const panelText=()=>page.$eval('#studio-service',n=>n.innerText);
  const fits=()=>page.$eval('#studio-service',n=>n.scrollWidth<=n.clientWidth+1);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async value=>{window.copied=value;}}}));
  await page.waitForSelector('#health[role="button"]');
  await click('header [data-ui-language=zh]');
  await click('#health');
  await page.waitForSelector('#service-copy');
  assert.match(await panelText(),/工作室状态/u);assert(await fits());
  await click('#service-copy');
  await page.waitForFunction(()=>window.copied);
  const text=await page.evaluate(()=>window.copied);
  assert(!text.includes(initial.token)&&!text.includes('127.0.0.1')&&!text.includes('qa-data'));
  assert.equal(JSON.parse(text).running,'v'+RELEASE_VERSION);
  await click('#service-close');
  await click('header [data-ui-language=en]');
  await click('#health');
  await page.waitForFunction(()=>!document.querySelector('#studio-service .service-actions').inert);
  assert.match(await panelText(),/Studio status/);assert.doesNotMatch(await panelText(),/[\p{Script=Han}]/u);
  assert(await fits());
  await page.evaluate(()=>{
    const real=window.fetch;
    window.restore=()=>{window.fetch=real;};
    window.fetch=(url,opts)=>url==='/api/studio/service'&&opts?.method==='GET'?
      Promise.resolve(Response.json({token:'other',instance:'other'})):real(url,opts);
  });
  await click('#service-refresh');
  await page.waitForFunction(()=>document.querySelector('#studio-service').innerText.includes('another workspace'));
  assert(await page.$eval('#service-stop',el=>el.disabled));
  assert(await page.$eval('#service-restart',el=>el.disabled));
  await page.evaluate(()=>window.restore());
  await click('#service-refresh');
  await page.waitForSelector('#service-stop:enabled');
  page.once('dialog',d=>void d.dismiss());
  await click('#service-stop');
  assert.equal((await f.status()).token,initial.token);
  page.once('dialog',d=>void d.accept());
  await click('#service-restart');
  await page.waitForFunction(()=>document.querySelector('#studio-service').innerText.includes('Studio restarted'));
  const current=await f.status();
  assert.notEqual(current.token,initial.token);
  await Promise.all([page.waitForNavigation({waitUntil:'load'}),click('#service-reload')]);
  await click('#health[role="button"]');
  await page.waitForSelector('#service-stop:enabled');
  page.once('dialog',d=>void d.accept());
  await click('#service-stop');
  await page.waitForFunction(()=>document.querySelector('#studio-service').innerText.includes('Stop requested'));
  assert.match(await panelText(),/Unreachable/);
  assert.equal((await f.studio.exit)[0],0);
  assert.deepEqual(errors,[]);
  assert(f.calls.every(v=>v==='GET /queue'||v==='GET /system_stats'));
});
