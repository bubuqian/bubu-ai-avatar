import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readdir,readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compute} from './comfy.mjs';
import {workflowProbes,checkWorkflows} from './preflight.mjs';
import {firstWorkingBrowser} from './motion-check.mjs';
import {createJobIndex} from './job-index.mjs';
import {samePresenter,validateReuse} from './reuse.mjs';
import {PROFILE,normalizePlan} from './profile.mjs';

function nodeCatalog(){
  const graph=workflowProbes(),classes={};
  for(const g of Object.values(graph))for(const node of Object.values(g)){
    const required=(classes[node.class_type]??={input:{required:{}}}).input.required;
    for(const [field,value] of Object.entries(node.inputs)){
      const name=field.split('.')[0];required[name]??=[[]];required[name][0].push(value);
    }
  }
  return classes;
}
const videoKeys=['video','tailVideo','motionVideo'];
const stillKeys=['image','sceneAnchor','background'];
function assertScope(checks,expected,requests){
  const keys=[...videoKeys,...stillKeys].filter(key=>Object.hasOwn(checks,key));
  assert.deepEqual(keys,expected);
  const probes=workflowProbes();
  const allowed=new Set(expected.flatMap(k=>Object.values(probes[k]).map(n=>'/object_info/'+n.class_type)));
  assert.deepEqual(new Set(requests),allowed,'only query nodes needed for the requested workflows');
}

test('preflight checks the actual tail, motion inputs and weights separately, without submitting',async t=>{
  const classes=nodeCatalog(),cond=classes.MiniMaxH3AudioConditioningT8.input.required;
  delete cond.last_frame;
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(opts.method,undefined);
    const path=new URL(url).pathname;assert(path.startsWith('/object_info/'));
    calls.push(path);
    const name=path.split('/').at(-1);
    return Response.json({[name]:classes[name]});
  });
  const scoped=await checkWorkflows('video');
  assertScope(scoped,videoKeys,calls);
  calls.length=0;
  const missingTail=await checkWorkflows();
  assert.equal(missingTail.video.status,'api-verified');
  assert.deepEqual(missingTail.tailVideo.invalid,['MiniMaxH3AudioConditioningT8.last_frame']);
  assert.equal(new Set(calls).size,calls.length);
  cond.last_frame=['IMAGE'];delete cond.ref_videos;
  classes.UNETLoader.input.required.unet_name=[[PROFILE.checkpoint]];
  const missingImage=await checkWorkflows();
  assert.equal(missingImage.tailVideo.status,'api-verified');
  assert.equal(missingImage.motionVideo.status,'incomplete');
  assert(missingImage.image.invalid.some(v=>v.includes(PROFILE.imageModel)));
});

test('video-only ComfyUI: opt-in image probes and no job or media transfer on missing weights',{timeout:30000},async t=>{
  const classes=nodeCatalog(),reads=[],writes=[];
  // The node types exist; only the video weights are registered initially.
  classes.UNETLoader.input.required.unet_name=[[PROFILE.checkpoint]];
  classes.CLIPLoader.input.required.clip_name=[[PROFILE.videoEncoder]];
  classes.VAELoader.input.required.vae_name=[[PROFILE.videoVae,PROFILE.audioVae]];
  const backend=createServer((req,res)=>{
    if(req.method!=='GET'){
      writes.push([req.method,req.url]);res.writeHead(405).end();return;
    }
    if(req.url==='/queue')return res.end(JSON.stringify({queue_pending:[],queue_running:[]}));
    reads.push(req.url);
    const name=req.url.split('/').at(-1);
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({[name]:classes[name]}));
  });
  backend.listen(0,'127.0.0.1');
  await once(backend,'listening');
  t.after(()=>backend.close());
  const root=await mkdtemp(join(tmpdir(),'bubu-video-only-'));
  const child=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,AVATAR_STUDIO_DATA:root,AVATAR_STUDIO_PORT:'0',AVATAR_COMFY_URL:'http://127.0.0.1:'+backend.address().port}});
  const exited=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null)child.kill();await exited;});
  const base=await new Promise((resolve,reject)=>{
    let log='';
    child.stdout.on('data',s=>{log+=s;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/u);if(m)resolve(m[0]);});
    child.stderr.on('data',s=>log+=s);
    child.once('error',reject);child.once('exit',()=>reject(Error(log)));
  });
  const check=async(scope,expected)=>{
    reads.length=0;
    const res=await fetch(base+'/api/preflight'+(scope?'?scope='+scope:''));
    assert.equal(res.status,200);
    const checks=await res.json();
    assertScope(checks,expected,reads);
    return checks;
  };
  for(const scope of ['','video']){
    const video=await check(scope,videoKeys);
    for(const key of videoKeys)assert.equal(video[key].status,'api-verified');
    assert.equal(video.imageSetup,undefined);
  }
  const onlyBackground=await check('background',['background']);
  assert.equal(onlyBackground.background.status,'incomplete');
  // Use public plates instead of private files to exercise direct callers
  // that bypass the web editor's compatibility check.
  const post=(route,data)=>fetch(base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const asset=async id=>(await (await post('backdrops',{id})).json()).asset;
  const photo=await asset('study'),background=await asset('news');
  assert.ok(photo&&background);
  const plan={profile:PROFILE.id,mode:'talk',stage:'studio',consent:true,scenes:[{text:'Test.',language:'en'}]};
  for(const input of [{kind:'anchor',anchorMethod:'h3',photo},{kind:'anchor',anchorMethod:'h3',photo,background},
    {kind:'background',backgroundBrief:'An empty office'}]){
    const res=await post('jobs',{...input,plan});
    const reply=await res.json();
    assert.equal(res.status,400,JSON.stringify(reply));
    assert.equal(reply.errorId,'background.h3Missing');
    assert.deepEqual(await readdir(join(root,'jobs')),[]);
    assert.deepEqual(writes,[],'no upload or prompt submission');
  }
  // A user can add just one missing model and check again without a restart.
  classes.UNETLoader.input.required.unet_name[0].push(PROFILE.imageModel);
  const stills=await check('stills',stillKeys);
  for(const key of stillKeys)assert.equal(stills[key].status,'incomplete');
  const manifest=JSON.parse(await readFile(new URL('./model-manifest.json',import.meta.url),'utf8'));
  const images=manifest.artifacts.filter(row=>row.optional==='h3-image');
  assert.equal(images.length,3);
  assert.equal(stills.imageSetup.models.length,images.length);
  for(const {path,bytes} of images){
    const model=stills.imageSetup.models.find(item=>item.path===path);
    assert.equal(model?.bytes,bytes,path);
    assert.equal(model.status,path.endsWith('/'+PROFILE.imageModel)?'listed':'not-listed',path);
  }
  // A loader that doesn't enumerate its files is not proof of missing weights.
  classes.CLIPLoader.input.required.clip_name=['COMBO',{options:[PROFILE.videoEncoder,PROFILE.imageEncoder]}];
  classes.VAELoader.input.required.vae_name=['STRING'];
  const unknown=await check('stills',stillKeys);
  assert.equal(unknown.imageSetup.models.find(m=>m.path.startsWith('vae/')).status,'unknown');
  for(const key of stillKeys)assert.equal(unknown[key].status,'unverified');
  const unavailable=await post('jobs',{kind:'anchor',anchorMethod:'h3',photo,plan});
  assert.equal(unavailable.status,400);
  assert.equal((await unavailable.json()).errorId,'background.h3Unavailable');
  classes.VAELoader.input.required.vae_name=[[PROFILE.videoVae,PROFILE.audioVae,PROFILE.imageVae]];
  const ready=await check('stills',stillKeys);
  assert(ready.imageSetup.models.every(m=>m.status==='listed'));
  for(const key of stillKeys)assert.equal(ready[key].status,'api-verified');
  assert.deepEqual(await readdir(join(root,'jobs')),[],'rechecking never resumes generation');
  assert.deepEqual(writes,[]);
});

test('failed Comfy history can be distinguished from uncertain status without resubmission',async t=>{
  let state='error';
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).pathname,'/history/old');
    return Response.json({old:{status:{status_str:state}}});
  });
  await assert.rejects(compute({},{existing:'old'}),e=>e.failedPrompt==='old');
  state='pending';
  await assert.rejects(compute({},{existing:'old'}),e=>!e.failedPrompt);
});

test('history index re-reads only visible status, tolerates partial writes and follows ownership',async()=>{
  let calls=0,owner,done=false;
  const ids=Array.from({length:125},(_,i)=>String(i));
  const index=createJobIndex(async id=>{
    calls++;
    if(id==='4')throw Error('bad file');
    return {id,created:id.padStart(5,'0'),projectId:owner,status:done?'done':'running'};
  });
  const cards=await index.list(ids);
  assert.equal(cards.length,124);
  calls=0;
  const rows=await index.list(ids);
  assert.equal(calls,1);
  const first=await index.load(rows.slice(0,8),'124');
  assert.equal(calls,9);
  assert.equal(first[0].status,'running');assert.equal(first[1].status,'paused');
  done=true;owner='project';
  index.attach('124',owner);
  const [single]=await index.load(await index.list(['124']),'');
  assert.equal(single.status,'done');assert.equal(single.projectId,owner);
});

test('an installed but unusable browser does not hide the working one',async()=>{
  const used=[];
  const selected=await firstWorkingBrowser(['not-working','ok'],{launch:async({executablePath})=>{
    if(executablePath==='not-working')throw Error('exit code 0');
    return {version:async()=>'',close:async()=>used.push(executablePath)};
  }});
  assert.equal(selected,'ok');assert.deepEqual(used,['ok']);
});

test('recompose compares actual presenter inputs, but not the post-production layout',()=>{
  const source=normalizePlan({profile:PROFILE.id,mode:'talk',stage:'studio',scenes:[{text:'测试一下。',motion:'steady',language:'zh',avatar:'a-aaaaaaaaaaaaaaaa.mp4',videoSource:'reuse'}]});
  const a=source.scenes[0],quality={rows:{'01':{selected:1,attempts:[{n:1,rawAsset:a.avatar}]}}};
  const next=structuredClone(source);next.scenes[0].layout='split';
  assert.deepEqual(validateReuse(source,next,quality),[a.avatar]);
  for(const change of [{stage:'green'},{tailAnchor:false},{anchor:'changed'},{motionRef:'other'}])
    assert(!samePresenter(source,a,{...next,...change},next.scenes[0]));
  for(const change of [{avatar:'a-bbbbbbbbbbbbbbbb.mp4'},{avatar:'',videoSource:'new'},{audio:'other'},{text:'另一句话。'}]){
    const edit={...next,scenes:[{...next.scenes[0],...change}]};
    assert.throws(()=>validateReuse(source,edit,quality),e=>e.uiId==='jobs.reuseMismatch');
  }
});
