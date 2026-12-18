// Real loopback routes, isolated temporary data and synthetic FFmpeg media only.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {workflowProbes} from './preflight.mjs';
import {once} from 'node:events';
import {mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {HORIZONTAL_SPLIT_MODE,PRESENTATION_VERSION} from './dist/presentation-options.js';
import {normalizePlan,PROFILE} from './profile.mjs';
import {ff,normalizeAudio} from './render.mjs';

test('resuming audio repairs incomplete pairs without changing the original or double-padding the tail',async()=>{
  const {alignedForJob}=await import('./render.mjs');
  const root=await mkdtemp(join(tmpdir(),'avatar-resume-audio-'));
  await ff(root,['-f','lavfi','-i','sine=frequency=360:duration=3.51:sample_rate=48000','input.wav']);
  const src=join(root,'input.wav'),input=await readFile(src),meta=join(root,'voice-01.json');
  let used=0;
  const resume=()=>alignedForJob(root,'voice-01',()=>{used++;return src;},{tailAnchor:true});
  const initial=await resume(),wav=join(root,initial.aligned),samples=await readFile(wav);
  assert.ok(initial.tail.applied&&initial.tail.paddingFrames>0);
  assert.deepEqual(await resume(),initial);assert.equal(used,1);
  await writeFile(meta,'{"frames":');
  assert.deepEqual(await resume(),initial);assert.equal(used,2);
  await writeFile(wav,samples.subarray(0,54));
  assert.deepEqual(await resume(),initial);assert.equal(used,3);
  const {rename}=await import('node:fs/promises');
  await rename(wav,wav+'.previous');
  assert.deepEqual(await resume(),initial);assert.equal(used,4);
  assert.deepEqual(await resume(),initial);assert.equal(used,4);
  assert.deepEqual(await readFile(wav),samples);
  assert.deepEqual(await readFile(src),input);
});

async function fixture(t,endpoint='http://127.0.0.1:1'){
  const root=await mkdtemp(join(tmpdir(),'avatar-recompose-import-'));
  const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{
    env:{...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:endpoint},
    windowsHide:true,stdio:['ignore','pipe','pipe']});
  const exited=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null)child.kill();await exited;});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  const address=/Bubu AI Avatar local: (http:\/\/127\.0\.0\.1:\d+)\//u;
  for(let i=0;i<120&&!address.test(log)&&child.exitCode===null;i++)await delay(50);
  assert.match(log,address);
  const base=address.exec(log)[1];
  async function api(path,payload,status=200,headers){
    const response=await fetch(base+path,payload===undefined?{}:{method:'POST',
      headers:headers||{'content-type':'application/json'},body:headers?payload:JSON.stringify(payload)});
    const data=await response.json();
    assert.equal(response.status,status,path+' '+JSON.stringify(data).slice(0,350));
    return data;
  }
  const draft={profile:PROFILE.id,title:'Synthetic slide',mode:'lecture',stage:'studio',
    consent:true,voiceApproved:true,tailAnchor:true,captions:false,aiLabel:false,scenes:[{text:''}]};
  const project=await api('/api/projects',{type:'presentation',draft},201);
  const deck=await api('/api/presentation/'+project.id+'/file',
    '<!doctype html><section><h1>One slide</h1><p>Use a single local slide with a synthetic color chart.</p></section>',
    201,{'x-avatar-deck-ext':'.html','x-avatar-deck-name':'slide.html'});
  assert.equal(deck.pages.length,1);
  const presentation={version:PRESENTATION_VERSION,mode:HORIZONTAL_SPLIT_MODE,deckId:deck.id,presenterSide:'left'};
  const deckWork={...presentation,pages:[1],preview:{...presentation},previewKey:JSON.stringify([deck.id,presentation.mode])};
  const recipe={...draft,presentation,deckWork,scenes:[{layout:'split',pages:[1],broll:deck.pages[0].asset,
    text:'A single slide and a color chart.',language:'en',motion:'steady'}]};
  await api('/api/projects/'+project.id,{rev:project.rev,draft:recipe});
  return {api,root,projectId:project.id,deck,recipe};
}

test('only an explicitly confirmed, terminal backend error can be resubmitted',async t=>{
  const objects={};
  for(const node of Object.values(workflowProbes().tailVideo)){
    const obj=objects[node.class_type]??={input:{required:{}}};
    for(const [k,v] of Object.entries(node.inputs)){
      obj.input.required[k]??=[[]];obj.input.required[k][0].push(v);
    }
  }
  let submitted=0,known=true;
  const mock=createServer(async(req,res)=>{
    for await(const _ of req){/* drain synthetic inputs */}
    const id=req.url.split('/').at(-1);
    res.setHeader('Content-Type','application/json');
    const send=value=>res.end(JSON.stringify(value));
    if(req.url.startsWith('/object_info/'))return send({[id]:objects[id]});
    if(req.url==='/upload/image')return send({name:'test-input'});
    if(req.url==='/queue')return send({queue_running:[],queue_pending:[]});
    if(req.url==='/prompt')return send({prompt_id:'failed-'+(++submitted)});
    if(req.url.startsWith('/history/'))return send(known?{[id]:{status:{status_str:'error',messages:[['execution_error','synthetic']]}}}:{});
    res.statusCode=404;send({});
  });
  mock.listen(0,'127.0.0.1');await once(mock,'listening');
  t.after(()=>{mock.close();mock.closeAllConnections();});
  const {root,api}=await fixture(t,'http://127.0.0.1:'+mock.address().port);
  const folder=join(root,'assets'),anchor='a-abc0000000000000.png',audio='a-abc0000000000001.wav';
  await ff(folder,['-f','lavfi','-i','color=blue:s=1536x1152','-frames:v','1',anchor]);
  await ff(folder,['-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=3',audio]);
  const plan={profile:PROFILE.id,mode:'talk',stage:'studio',anchor,anchorApproved:true,consent:true,voiceApproved:true,
    scenes:[{layout:'host',text:'Hello there.',language:'en',motion:'steady',audio}]};
  const job=await api('/api/jobs',{kind:'test',plan},202);
  const untilFailed=async id=>{
    for(let i=0;i<140;i++){
      const row=(await api('/api/jobs')).find(v=>v.id===job.id);
      if(row.status==='error'){assert.equal(row.failedPrompt?.id,id,row.error);return row;}
      await delay(60);
    }
    assert.fail('No terminal state');
  };
  const url='/api/jobs/'+job.id+'/resume';
  await untilFailed('failed-1');
  await api(url,{},400);await api(url,{retryFailedId:'wrong'},400);
  known=false;await api(url,{retryFailedId:'failed-1'},400);
  assert.equal(submitted,1);
  known=true;await api(url,{retryFailedId:'failed-1'},202);
  const retried=await untilFailed('failed-2');
  assert.equal(retried.failedAttempts[0].id,'failed-1');assert.equal(submitted,2);
});

test('same-machine presentation JSON import rebinds all deck references without changing ownership',async t=>{
  const {api,root,projectId,deck,recipe}=await fixture(t);
  const ownerPath=join(root,'decks',deck.id,'deck.json'),original=await readFile(ownerPath,'utf8');
  const readDeck=(pid,id)=>api('/api/presentation/'+pid+'/deck?id='+id);
  const input={type:'presentation',imported:true,sourceProjectId:projectId,draft:{...recipe,
    voiceBatch:{id:'old'},scenes:[{...recipe.scenes[0],timelineTake:{id:'old'},voicePending:{id:'old'}}]}};
  for(const body of [input,{...input,sourceProjectId:undefined}]){
    const copy=await api('/api/projects',body,201);
    const {presentation,deckWork,scenes,voiceBatch}=copy.draft;
    const newDeck=presentation.deckId;
    assert.notEqual(copy.id,projectId);assert.notEqual(newDeck,deck.id);
    assert.equal(deckWork.deckId,newDeck);assert.equal(deckWork.preview.deckId,newDeck);
    assert.equal(JSON.parse(deckWork.previewKey)[0],newDeck);
    assert.equal(voiceBatch,undefined);assert.equal(scenes[0].timelineTake,undefined);assert.equal(scenes[0].voicePending,undefined);
    const imported=await readDeck(copy.id,newDeck);
    assert.equal(imported.projectId,copy.id);assert.deepEqual(imported.pages,deck.pages);
    assert.equal(scenes[0].broll,imported.pages[0].asset);
    assert.deepEqual(await readDeck(projectId,deck.id),deck);
    assert.equal(await readFile(ownerPath,'utf8'),original);
  }
  const broken={...recipe,presentation:{...recipe.presentation,deckId:'deck-'+'0'.repeat(20)}};
  const failed=await api('/api/projects',{...input,draft:broken},400);
  assert.equal(failed.errorId,'project.missingDeck');
  assert.equal((await api('/api/projects')).length,3);
  assert.equal((await readdir(join(root,'decks'))).length,3);
});

test('presentation post-only rerenders reject stale sources and retain approved footage and aligned audio across two edits',
  {timeout:45000},async t=>{
  const {api,root,projectId,recipe}=await fixture(t);
  const jobs=join(root,'jobs');
  await Promise.all([
    ...['lime','red'].map(color=>ff(root,['-f','lavfi','-i','color='+color+':s=1024x768:r=24','-t','3.5','-c:v','libx264','-threads','2',color+'.mp4'])),
    ff(root,['-f','lavfi','-i','sine=frequency=811:sample_rate=48000','-t','2.5','-c:a','pcm_s16le','voice.wav']),
  ]);
  const [avatar,other,audio]=await Promise.all(['lime.mp4','red.mp4','voice.wav'].map(async name=>
    (await api('/api/assets',await readFile(join(root,name)),201,{'x-avatar-ext':name.slice(-4)})).asset));
  const scene={...recipe.scenes[0],videoSource:'reuse',avatar,audio};
  const plan={...recipe,scenes:[scene]};
  async function wait(id){
    for(let i=0;i<150;i++){
      const state=(await api('/api/jobs?project='+projectId)).items.find(item=>item.id===id);
      if(state&&state.status!=='running'){
        assert.equal(state.status,'done',state.error);
        assert.deepEqual(state.comfy,{});assert.equal(state.stats.modelSeconds,0);
        const row=state.quality.rows['01'];assert.equal(row.attempts.find(a=>a.n===row.selected).rawAsset,avatar);
        return state;
      }
      await delay(100);
    }
    assert.fail('CPU postproduction job did not finish');
  }
  const before=await wait((await api('/api/jobs',{kind:'full',projectId,plan},202)).id);
  const endpoint=id=>'/api/jobs/'+id+'/recompose';
  for(const changes of [{scenes:[{...scene,avatar:other}]},{scenes:[{...scene,videoSource:'new'}]},{stage:'plain'},{tailAnchor:false}]){
    const rejected=await api(endpoint(before.id),{projectId,plan:{...plan,...changes}},400);
    assert.equal(rejected.errorId,'jobs.reuseMismatch');
  }
  assert.deepEqual(await readdir(jobs),[before.id],'a rejected edit must not enqueue a replacement');

  // Stand in for an already approved H3 take by giving a finished test fixture
  // the same metadata, aligned waveform and original inputs as a generated shot.
  const approved='j-0123456789abcdef',folder=join(jobs,approved);
  await mkdir(folder);
  const fresh={...plan,scenes:[{...scene,avatar:'',videoSource:'new'}]};
  const timing=await normalizeAudio(folder,join(root,'assets',audio),'voice-01',{tailAnchor:true});
  assert(timing.tail.applied&&timing.tail.paddingFrames>0);
  await writeFile(join(folder,'voice-01.json'),JSON.stringify(timing));
  await writeFile(join(folder,'project.json'),JSON.stringify({kind:'full',projectId,plan:normalizePlan(fresh)}));
  await writeFile(join(folder,'status.json'),JSON.stringify({...before,id:approved}));
  let previous=approved,aligned,pcm;
  for(const side of ['right','left']){
    const edit={...fresh,presentation:{...fresh.presentation,presenterSide:side}};
    const job=await wait((await api(endpoint(previous),{projectId,plan:edit},202)).id);
    const dir=join(jobs,job.id),snapshot=JSON.parse(await readFile(join(dir,'project.json'),'utf8'));
    const used=snapshot.plan.scenes[0],original=snapshot.reuseRecipe.scenes[0];
    assert.equal(snapshot.plan.presentation.presenterSide,side);
    assert.equal(original.audio,audio);assert.equal(original.avatar,'');
    assert.equal(used.avatar,avatar);assert.notEqual(used.audio,audio);
    aligned??=used.audio;assert.equal(used.audio,aligned);
    assert.equal(job.stats.frames,timing.frames);
    const sound=(await ff(dir,['-i','final.mp4','-map','0:a:0','-vn','-f','s16le','pipe:1'],{encoding:'buffer'})).stdout;
    pcm??=sound;assert.deepEqual(sound,pcm);
    const {stdout}=await ff(dir,['-i','final.mp4','-vf','crop=2:2:'+(side==='right'?960:320)+':360,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert(stdout[1]>190&&stdout[0]<50&&stdout[2]<50,'the green synthetic presenter appears on the requested side');
    previous=job.id;
  }
});
