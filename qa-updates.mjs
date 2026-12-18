import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,rm,utimes} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {programIndex,upgrade} from './upgrade.mjs';
import {createUpdates,updateRoute} from './updates.mjs';
import {queryRelease,downloadRelease} from './update-feed.mjs';
import {validate} from './agent-contract.mjs';

const name='Bubu-AI-Avatar-Share-Windows-Bilingual.zip',repo='bubuqian/bubu-ai-avatar';
const info=(bytes,tag='v1.0.0')=>({draft:false,prerelease:false,tag_name:tag,published_at:'2026-10-10T12:34:56Z',
  assets:[{name,size:bytes.length,state:'uploaded',digest:'sha256:'+createHash('sha256').update(bytes).digest('hex'),
  browser_download_url:'https://github.com/'+repo+'/releases/download/'+tag+'/'+name}]});
const data=Buffer.from('ZIP');
const request=body=>async()=>Response.json(body);
const rc='1.0.0-rc.22';
test('only stable releases, matching edition, HTTPS public GitHub and an exact digest',async()=>{
  for(const tag of ['v0.10.2','v1.0.0-rc.23','v2.0.0-beta','../bad','test','v1.0.0+test'])
    assert.equal(await queryRelease('Share',rc,request(info(data,tag))),null);
  for(const flag of ['prerelease','draft'])assert.equal(await queryRelease('Share',rc,request({...info(data),[flag]:true})),null);
  assert.equal(await queryRelease('Share','1.0.0',request(info(data))),null);
  assert.equal(await queryRelease('Share',rc,async()=>new Response(null,{status:404})),null);
  await assert.rejects(queryRelease('Clean',rc,request(info(data))));
  for(const patch of [{digest:null},{digest:'sha256:'+'0'.repeat(63)},{browser_download_url:'https://other.invalid/'},{size:1e9},{state:'empty'}]){
    const meta=info(data);Object.assign(meta.assets[0],patch);
    await assert.rejects(queryRelease('Share',rc,request(meta)));
  }
  const release=await queryRelease('Share',rc,request(info(data)));
  for(const response of [new Response('zip'),new Response('TOO LONG'),Response.redirect('https://other.invalid/x'),Response.redirect('http://objects.githubusercontent.com/x')])
    await assert.rejects(downloadRelease(release,async()=>response));
  const received=await downloadRelease(release,async url=>url===release.url?
    Response.redirect('https://release-assets.githubusercontent.com/test'):new Response(data));
  assert.deepEqual(received,data);
});
async function prepare(folder,version){
  const paths=['server.mjs','agent.mjs','upgrade.mjs','dist/guide.js','Start-Bubu-AI-Avatar.bat'];
  await mkdir(join(folder,'dist'),{recursive:true});
  for(const p of paths)await writeFile(join(folder,p),p==='dist/guide.js'?"export const RELEASE_VERSION='"+version+"';\n":'// '+p+' '+version+'\n');
  await writeFile(join(folder,'program-files.json'),JSON.stringify(await programIndex(folder,'Share',version,paths)));
}
async function fixture(t,zip=false){
  const root=await mkdtemp(join(tmpdir(),'Bubu 更新策略 ')),dir=join(root,'installed'),to=join(root,'Bubu-AI-Avatar');
  t.after(()=>rm(root,{recursive:true,force:true,maxRetries:3}));
  await prepare(dir,rc);
  let bytes=data;
  if(zip){
    await prepare(to,'1.0.0');
    execFileSync('tar.exe',['-a','-cf','test.zip','Bubu-AI-Avatar'],{cwd:root,windowsHide:true});
    bytes=await readFile(join(root,'test.zip'));
  }
  const socket=createServer().listen(0,'127.0.0.1');await once(socket,'listening');
  const port=socket.address().port;await new Promise(done=>socket.close(done));
  const f={dir,to,port,meta:info(bytes),time:Date.now(),hits:0,downloads:0};
  f.make=()=>createUpdates({dir,installed:rc,clock:()=>f.time,port,request:async(url,opts)=>{
    if(url==='https://api.github.com/repos/'+repo+'/releases/latest'){
      f.hits++;assert(!opts.headers.Authorization);
      if(f.offline)throw Error('offline');
      return Response.json(f.meta);
    }
    assert.equal(url,f.meta.assets[0].browser_download_url);f.downloads++;
    return new Response(bytes);
  }});
  f.app=f.make();
  return f;
}
test('ask by default; cache shared across launches, defer, recheck when due, opt out, check manually',async t=>{
  const f=await fixture(t),app=f.app;
  const offer=await app.beforeStart();
  assert.equal(offer.status,'available');assert.equal(f.hits,1);assert.equal(f.downloads,0);
  assert.deepEqual(await f.make().beforeStart(),offer);assert.equal(f.hits,1);
  await app.beforeStart({updateChoice:'later',updateId:offer.updateId});
  assert.equal((await f.make().beforeStart()).status,'cached');
  assert.equal((await f.make().status()).status,'deferred');
  await app.configure({mode:'ask',intervalDays:7});
  f.time+=6*86400000;await app.check();assert.equal(f.hits,1);
  f.time+=86400000;await app.check();assert.equal(f.hits,2);
  await app.configure({mode:'off',intervalDays:30});
  f.time+=31*86400000;await app.check();await app.beforeStart();assert.equal(f.hits,2);
  assert.equal((await app.check(true)).status,'available');assert.equal(f.hits,3);
  assert.equal((await app.beforeStart()).status,'off');assert.equal(f.downloads,0);
});

test('an offline monthly launch retries after one hour, never on every launch',async t=>{
  const f=await fixture(t);
  await f.app.configure({mode:'ask',intervalDays:30});
  f.offline=true;
  assert.equal((await f.app.beforeStart()).status,'offline');
  f.time+=3599999;
  assert.equal((await f.app.beforeStart()).status,'cached');
  f.offline=false;f.time+=1;
  assert.equal((await f.app.beforeStart()).status,'available');
  assert.equal(f.hits,2);assert.equal(f.downloads,0);
});
test('do not break a live check or an interruption journal; recover a torn stale check file',async t=>{
  const f=await fixture(t),dir=join(f.dir,'.bubu-updates'),file=join(dir,'checking');
  await mkdir(dir);
  await writeFile(file,JSON.stringify({pid:process.pid,key:'active'}));
  await utimes(file,1,1);
  await assert.rejects(f.app.check(true),/in progress/);
  await writeFile(file,'{');await utimes(file,1,1);
  assert.equal((await f.app.check(true)).status,'available');
  await writeFile(join(f.dir,'.upgrade-lock'),'journal');
  await assert.rejects(f.app.beforeStart(),/unfinished/);
  assert.equal(await readFile(join(f.dir,'.upgrade-lock'),'utf8'),'journal');
  assert.equal(f.hits,1);assert.equal(f.downloads,0);
});
test('offline, missing digest, corrupt ZIP, changed approval never upgrade user files',async t=>{
  const f=await fixture(t);
  const offer=await f.app.beforeStart();
  f.meta=info(data,'v2.0.0');
  const ask=await f.app.beforeStart({updateChoice:'install',updateId:offer.updateId});
  assert.equal(ask.available,'2.0.0');assert.equal(f.downloads,0);
  f.offline=true;
  assert.equal((await f.app.check(true)).status,'offline');
  f.offline=false;f.meta.assets[0].digest=null;
  assert.equal((await f.app.check(true)).status,'unverified');
  await f.app.configure({mode:'auto',intervalDays:1});
  f.meta=info(data);await f.app.check(true);assert.equal(f.downloads,0);
  assert.equal((await f.app.beforeStart()).status,'failed');
  assert.equal(f.downloads,1);
  assert.equal((await f.app.beforeStart()).status,'cached');
  assert.equal(f.downloads,1,'no repeat on failure within the same period');
  assert.equal(JSON.parse(await readFile(join(f.dir,'program-files.json'))).version,rc);
});
test('configuration protects the active instance, origin, stale settings and explicit agent approval',async t=>{
  const f=await fixture(t),instance='demo';
  const handle=updateRoute({instance,updater:f.app,readBody:r=>r.body,respond:(_,code,result)=>({code,result})});
  const headers={origin:'http://localhost',host:'localhost','content-type':'application/json'};
  const read=async()=> (await handle({method:'GET',headers},{})).result;
  const token=(await read()).token;
  const post=(body,h={})=>handle({method:'POST',headers:{...headers,...h},body},{});
  const cmd={action:'configure',mode:'auto',intervalDays:7,token,instance};
  assert.equal((await post({...cmd,instance:'other'})).code,403);
  assert.equal((await post(cmd,{origin:'https://example.invalid'})).code,403);
  assert.equal((await post({...cmd,intervalDays:0})).code,400);
  assert.equal((await post(cmd)).code,200);
  assert.equal((await read()).mode,'auto');
  assert.equal((await post(cmd)).code,403);
  assert.equal(f.hits,0);
  assert.equal((await post({action:'check',instance,token:(await read()).token})).code,200);
  assert.equal(f.hits,1);assert.equal(f.downloads,0);
  assert.throws(()=>validate('updates',{action:'configure',mode:'auto',intervalDays:1}));
  assert.throws(()=>validate('start',{updateChoice:'install'}));
  assert.throws(()=>validate('start',{updateChoice:'install',updateId:'../x'}));
});
for(const mode of ['ask','auto']){
  test('real ZIP, '+mode+' upgrade, keep local data and respect a subsequent manual rollback',{skip:process.platform!=='win32'},async t=>{
    const f=await fixture(t,true);
    await mkdir(join(f.dir,'local-data'));
    const personal=join(f.dir,'local-data','project.json');
    await writeFile(personal,'user project');
    await f.app.configure({mode,intervalDays:1});
    let result=await f.app.beforeStart();
    if(mode==='ask'){
      assert.equal(result.status,'available');
      result=await f.make().beforeStart({updateChoice:'install',updateId:result.updateId});
    }
    assert.equal(result.status,'updated');
    assert.equal(JSON.parse(await readFile(join(f.dir,'program-files.json'))).version,'1.0.0');
    assert.equal(f.downloads,1);assert.equal(await readFile(personal,'utf8'),'user project');
    await upgrade(f.dir,{to:f.to,rollback:true,apply:true,port:f.port});
    assert.equal((await f.make().beforeStart()).status,'available');
    assert.equal(f.downloads,1);
    assert.equal(await readFile(personal,'utf8'),'user project');
  });
}
