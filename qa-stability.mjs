import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {PROFILE} from './profile.mjs';
import {openProjectStore} from './project-store.mjs';
import {editHistory} from './dist/edit-state.js';
import {manuscriptInput,ruleManuscript,parseManuscript} from './manuscript.mjs';
import {planExplainer} from './explainer.mjs';
import {analyzeSeams} from './seam-tools.mjs';
import {studioVersions} from './studio-versions.mjs';
const draft=()=>({profile:PROFILE.id,mode:'talk',stage:'studio',title:'Test',consent:true,voiceApproved:true,
  scenes:[{text:'This is the first line.',language:'en',layout:'host',audio:'a-1111111111111111.wav',avatar:'a-2222222222222222.mp4',
    videoSource:'reuse',audioApproval:{text:'This is the first line.',language:'en',asset:'a-1111111111111111.wav'}}]});

test('first presentation lock is not undoable; later changes remain undoable',()=>{
  const history=editHistory(),before=draft(),locked={...before,presentation:{mode:'slides',deckId:'one'}};
  history.reset(before,0);
  history.record(locked,0,null,before);
  assert.equal(history.canUndo,false);
  const next={...locked,title:'v2'};
  history.record(next,0,null,locked);
  assert.deepEqual(history.move(false).draft,locked);
  assert.deepEqual(history.move(true).draft,next);
});

test('short endings stay with a real sentence; keep original text and valid beats',()=>{
  const text='今天我们用一个简单的例子，看看一个好问题是怎样帮助团队做出选择的。\n谢谢！',raw={language:'zh',text};
  const input=manuscriptInput(raw);
  const ai=parseManuscript(JSON.stringify({segments:[{through:1,beats:[]},{through:2,beats:[]}]}),input,'fixture');
  for(const {scenes} of [ai,ruleManuscript(input),planExplainer(raw)]){
    assert.equal(scenes.length,1);
    assert.equal(scenes[0].text.replace(/\s+/gu,''),text.replace(/\s+/gu,''));
  }
});

test('same-revision queue results project onto the library without changing saved drafts',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-queue-check-'));
  const projects=await openProjectStore(dir,PROFILE.id);
  const source=draft();source.scenes[0].voiceError='unused audition failed';
  const record=await projects.create({type:'free',draft:source});
  const id='j-1122334455667788';
  const full={kind:'full',id,projectId:record.id,queuedRevision:record.rev,output:'/media/'+id+'/final.mp4'};
  const ctx={jobs:async()=>[full],statusFile:async()=>full};
  for(const [status,expected] of [['done','done'],['review','review'],['error','error'],['running','error']]){
    full.status=status;
    full.quality={rows:{'01':{selected:status==='done'?1:null}}};
    const {overview}=(await projects.list(ctx))[0];
    assert.equal(overview.state,expected);
    assert.equal(overview.done,status==='done'?1:0);
  }
  assert.deepEqual(await projects.read(record.id),record);
  full.status='done';full.quality.rows['01'].selected=1;
  const {createHash}=await import('node:crypto');
  full.queuedDraftHash=createHash('sha256').update(JSON.stringify(record.draft)).digest('hex');
  await projects.archive(record.id,true);await projects.archive(record.id,false);
  assert.equal((await projects.list(ctx))[0].overview.state,'done');
  const restored=await projects.read(record.id);
  await projects.save(record.id,{rev:restored.rev,draft:{...record.draft,scenes:[{...record.draft.scenes[0],text:'Changed'}]}});
  assert.equal((await projects.list(ctx))[0].overview.done,0);
});

test('cut review uses the adopted post-production video and the exact original selections',async()=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-cut-check-'));
  const pid='p-'+'1'.repeat(24),id='j-'+'a'.repeat(16),rev='v-'+'3'.repeat(16);
  const editions=studioVersions({root});
  const base=join(root,'studio-versions',pid,id);
  const output='/studio-media/'+pid+'/'+id+'/'+rev+'/final.mp4',original='/media/'+id+'/final.mp4';
  await mkdir(join(base,rev),{recursive:true});
  await writeFile(join(base,'source.json'),JSON.stringify({final:'final.mp4'}));
  await writeFile(join(base,rev,'revision.json'),JSON.stringify({status:'done',mode:'full',output}));
  await writeFile(join(base,rev,'final.mp4'),'fixture');
  await editions.adopt(pid,id,rev);
  const cut=await editions.activeCut(pid,id);
  assert.deepEqual(cut,{output,sourceOutput:original});
  const job={id,output:'/media/'+id+'/final-r02.mp4',quality:{revisions:[
    {output:original,selections:{'01':1,'02':1}},{output:'/media/'+id+'/final-r02.mp4',selections:{'01':2,'02':2}}]}};
  const played=[],scenes=['01','02'].map(id=>({id,layout:'board'}));
  for(const scene of scenes)await writeFile(join(root,'voice-'+scene.id+'.json'),JSON.stringify({frames:120}));
  const result=await analyzeSeams({dir:root,job,scenes,cut,ff:async(_,args)=>{played.push(args[args.indexOf('-i')+1]);return {stdout:Buffer.alloc(80)};}});
  assert.equal(result.output,output);
  assert.deepEqual(played,['take-01.mp4','take-02.mp4']);
  await editions.adopt(pid,id,'original');
  assert.equal((await editions.activeCut(pid,id)).output,original);
});

test('JSON imports drop consent, stale job submissions conflict before a job is created',async t=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-submit-check-'));
  const child=spawn(process.execPath,[join(import.meta.dirname,'server.mjs')],{windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:'http://127.0.0.1:1'}});
  const exited=once(child,'exit');t.after(async()=>{if(child.exitCode===null)child.kill();await exited;});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  for(let i=0;i<150&&!log.includes('http://');i++)await delay(60);
  const base=log.match(/http:\/\/127\.0\.0\.1:\d+/u)?.[0];assert.ok(base,log);
  const post=async(path,body)=>fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(body)});
  const plan=draft();
  const owner=await (await post('projects',{type:'free',draft:plan})).json();
  assert.equal(owner.draft.consent,true);
  const edited=await post('projects/'+owner.id,{rev:owner.rev,draft:{...plan,consent:false}});
  assert.equal(edited.status,200);
  const stale=await post('jobs',{kind:'full',projectId:owner.id,projectRev:owner.rev,plan});
  assert.equal(stale.status,409);
  assert.equal((await stale.json()).errorId,'project.staleSubmit');
  assert.deepEqual(await readdir(join(root,'jobs')),[]);
  const imported=await (await post('projects',{type:'free',imported:true,draft:plan,sourceProjectId:owner.id})).json();
  assert.equal(imported.draft.consent,false);
});

