import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {join,dirname,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,mkdir,readFile,writeFile,utimes,rm,readdir} from 'node:fs/promises';
import {openOperations} from './operations.mjs';
import {openProjectStore} from './project-store.mjs';
import {PROFILE,normalizePlan} from './profile.mjs';
import {productionReport} from './production-tools.mjs';
import {adoptAudio} from './dist/audio-review.js';

async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'avatar-ops-qa-'));
  t.after(async()=>{
    assert.equal(dirname(root),dirname(join(tmpdir(),'check')));
    assert.ok(/^avatar-ops-qa-[a-z0-9]{6}$/iu.test(basename(root)));
    await rm(root,{recursive:true,force:true,maxRetries:2});
  });
  const projects=await openProjectStore(join(root,'projects'),PROFILE.id);
  const s={text:'测试一段口播。',motion:'steady',language:'zh'};
  Object.assign(s,adoptAudio(s,{...s,asset:'a-1111111111111111.wav'}));
  const draft={profile:PROFILE.id,mode:'talk',stage:'studio',consent:true,anchorApproved:true,
    anchor:'a-aaaaaaaaaaaaaaaa.png',scenes:[s],apiKey:'never-queue-credentials'};
  const create=(title,changes={})=>projects.create({type:'free',draft:{...draft,title,...changes}});
  const a=await create('A'),b=await create('B');
  const batch=(selected=[a],at=null)=>({action:'enqueue',requestId:randomUUID(),batch:selected.map(({id,rev})=>({id,rev})),at});
  const env={now:Date.now(),idle:true,busy:false,calls:[],jobs:new Map()};
  const open=async overrides=>{
    const ops=await openOperations({root,projects,clock:()=>env.now,automatic:false,isBusy:()=>env.busy,
      isBackendIdle:async()=>env.idle,statusFile:async id=>env.jobs.get(id),
      enroll:async(body,args)=>{
        env.calls.push({body,args});
        const result={id:'j-'+String(env.calls.length).padStart(16,'0'),status:'running',projectId:body.projectId};
        env.jobs.set(result.id,result);env.busy=true;
        return result;
      },...overrides});
    t.after(()=>ops.close());
    return ops;
  };
  const ops=await open();
  return {a,b,draft,create,batch,env,root,projects,ops,open};
}

test('operations schedules serially, deduplicates request and project IDs and never stores production input',async t=>{
  const {ops,a,b,batch,root,env}=await fixture(t);
  const input=batch([a,b],env.now+1000);
  const [first,second]=await Promise.all([ops.handle(input),ops.handle(input)]);
  assert.equal(first.items.length,2);assert.deepEqual(second,first);
  assert.equal((await ops.handle(batch())).issue,'duplicate');
  assert.equal((await ops.handle(batch([b],env.now-1000))).issue,'time');
  assert.equal(ops.hasPending(a.id),true);
  const disk=await readFile(join(root,'operations-queue.json'),'utf8');
  assert.doesNotMatch(disk,/never-queue-credentials|测试一段口播|\.wav|\.png/u);
  await ops.tick();assert.equal(env.calls.length,0);
  env.now+=1001;env.idle=false;
  await ops.tick();assert.equal(env.calls.length,0);
  env.idle=true;
  await Promise.all([ops.tick(),ops.tick()]);assert.equal(env.calls.length,1);
  const {body,args}=env.calls[0];
  assert.equal(body.projectId,a.id);assert.equal(body.kind,'full');assert.equal(body.plan.voiceApproved,true);
  assert.equal(args.operationRev,a.rev);assert.equal(ops.hasPending(a.id,args.operationId),false);
  await ops.tick();assert.equal(env.calls.length,1);
  env.busy=false;[...env.jobs.values()][0].status='done';
  await ops.tick();assert.equal(ops.hasPending(a.id),false);
  await ops.tick();assert.equal(env.calls[1].body.projectId,b.id);
});

test('approval and revision checks fail closed, including after queueing',async t=>{
  const {ops,a,b,batch,draft,create,env,projects}=await fixture(t);
  for(const [key,changes] of [['consent',{consent:false}],['anchor',{anchorApproved:false}],
    ['audio',{scenes:[{...draft.scenes[0],text:'台词换了。'}]}]]){
    const bad=await create(key,changes);
    assert.equal((await ops.handle(batch([a,bad]))).issue,key);
    assert.equal(ops.hasPending(a.id),false);
  }
  const added=await ops.handle(batch([a,b]));
  const cancel=await ops.handle({action:'cancel',id:added.items[1].id});
  assert.equal(cancel.items[1].state,'cancelled');
  await projects.save(a.id,{rev:a.rev,draft:{...a.draft,title:'A2'}});
  await ops.tick();assert.equal(env.calls.length,0);
  assert.equal((await ops.handle({action:'list'})).items[0].state,'changed');
});

test('cancelling during a backend probe prevents submission',async t=>{
  const {open,batch,env}=await fixture(t);
  const started=Promise.withResolvers(),finish=Promise.withResolvers();
  const ops=await open({isBackendIdle:async()=>{started.resolve();return finish.promise;}});
  const {items}=await ops.handle(batch());
  const running=ops.tick();await started.promise;
  await ops.handle({action:'cancel',id:items[0].id});finish.resolve(true);await running;
  assert.equal(env.calls.length,0);
});

test('a live project is not enqueued; a failed pre-production check skips without submitting',async t=>{
  const {a,open,batch,env,projects,root}=await fixture(t);
  let busy=true,checks=0;
  const guarded=await open({isProjectBusy:id=>id===a.id&&busy,
    inspect:async({projectId,plan})=>{
      checks++;
      return productionReport({plan,owner:await projects.read(projectId),root,recent:[],
        requireAsset:async()=>{throw Error('missing');}});
    }});
  const saved=await projects.read(a.id);
  assert.equal((await guarded.handle(batch())).issue,'duplicate');
  busy=false;
  await guarded.handle(batch());
  await guarded.tick();
  assert.equal(checks,1);assert.equal(env.calls.length,0);
  assert.equal((await guarded.handle({action:'list'})).items[0].state,'blocked');
  assert.deepEqual(await projects.read(a.id),saved);
});

test('post-only queue preserves the exact recipe, does not touch the model, and keeps the project unchanged',async t=>{
  const {open,batch,env,projects,root,draft,create}=await fixture(t);
  const project=await create('Post only',{anchor:'',anchorApproved:false,scenes:[
    {...draft.scenes[0],avatar:'a-1234567812345678.mp4',videoSource:'reuse'}]});
  let probes=0;
  const safe=await open({isBackendIdle:async()=>{probes++;throw Error('no model access');},
    inspect:async({projectId,plan})=>productionReport({plan,owner:await projects.read(projectId),root,recent:[],
      requireAsset:async name=>name,probe:async(dir,name)=>name.endsWith('.wav')?
        {streams:[{codec_type:'audio',duration:'6'}]}:
        {streams:[{codec_type:'video',width:1024,height:768,avg_frame_rate:'24/1',nb_frames:144}]}})});
  const before=await projects.read(project.id);
  const input=batch([project]);
  assert.deepEqual(await safe.handle({...input,action:'quote'}),{fresh:0,board:0,reused:1});
  assert.equal(safe.hasPending(project.id),false);
  await safe.handle(input);
  await safe.tick();
  assert.equal(probes,0);assert.equal(env.calls.length,1);
  assert.deepEqual(normalizePlan(env.calls[0].body.plan),normalizePlan({...before.draft,voiceApproved:true}));
  assert.equal(normalizePlan(env.calls[0].body.plan).scenes[0].avatar,'a-1234567812345678.mp4');
  assert.deepEqual(await projects.read(project.id),before);
});

test('restart requires confirmation; uncertain submissions never replay or start another project',async t=>{
  const {ops,a,b,batch,open,env}=await fixture(t);
  const {items}=await ops.handle(batch([a,b]));
  ops.close();
  let calls=0;
  const second=await open({enroll:async()=>{calls++;throw Error('write interrupted');}});
  await second.tick();assert.equal(calls,0);
  for(const {id} of items)await second.handle({action:'confirm',id});
  await second.tick();await second.tick();assert.equal(calls,1);
  second.close();
  const restart=await open();
  assert.deepEqual((await restart.handle({action:'list'})).items.map(r=>r.state),['uncertain','held']);
  await restart.handle({action:'confirm',id:items[1].id});
  await restart.tick();assert.equal(env.calls.length,0);
  await restart.handle({action:'checked',id:items[0].id});
  await restart.tick();assert.equal(env.calls.length,1);assert.equal(env.calls[0].body.projectId,b.id);
  restart.close();
  const again=await open();
  assert.ok((await again.handle({action:'list'})).items.some(r=>r.state==='uncertain'&&r.job));
  await again.tick();assert.equal(env.calls.length,1);
});

test('quarantine requires a recent exact preview, leaves source files alone and never overwrites regenerated files',async t=>{
  const {root,env,ops}=await fixture(t);
  const dir=join(root,'animation-previews'),source=join(root,'animations'),name='preview-'+'1'.repeat(24)+'.mp4';
  await mkdir(dir);await mkdir(source);
  const old=join(dir,name),recent=join(dir,name.replaceAll('1','2')),original=join(source,name),misc=join(dir,'different.mp4');
  for(const file of [old,recent,original,misc])await writeFile(file,'media');
  const past=new Date(env.now-2*86400000);
  for(const file of [old,original,misc])await utimes(file,past,past);
  const storage=()=>ops.handle({action:'storage'});
  const view=await storage();assert.deepEqual(view.eligible.names,[name]);
  assert.equal(view.usage['animation-previews'].bytes,15);
  assert.equal((await ops.handle({action:'isolate',ticket:'invalid'})).issue,'stale');
  env.now+=300001;
  assert.equal((await ops.handle({action:'isolate',ticket:view.ticket})).issue,'stale');
  assert.deepEqual(await ops.handle({action:'isolate',ticket:(await storage()).ticket}),{moved:1,skipped:0});
  for(const file of [recent,original,misc])assert.equal(await readFile(file,'utf8'),'media');
  const group=(await storage()).groups[0];
  assert.equal((await ops.handle({action:'restore',id:'../jobs'})).issue,'stale');
  assert.equal((await ops.handle({action:'restore',id:group.id})).moved,1);
  assert.equal(await readFile(old,'utf8'),'media');
  await utimes(old,past,past);
  await ops.handle({action:'isolate',ticket:(await storage()).ticket});
  await writeFile(old,'regenerated');
  const remaining=await storage();
  assert.deepEqual(await ops.handle({action:'restore',id:remaining.groups[0].id}),{moved:0,skipped:1});
  assert.equal(await readFile(old,'utf8'),'regenerated');
});

async function isolated(t){
  const {root,ops,env}=await fixture(t);
  const cache=join(root,'animation-previews'),bin=join(root,'preview-quarantine');
  const names=['1','2'].map(n=>'preview-'+n.repeat(24)+'.mp4');
  const past=new Date(Math.floor(env.now/1000)*1000-172800000);
  for(const area of ['assets','jobs','presenters','animations','animation-previews']){
    await mkdir(join(root,area));
    for(const name of names){
      const file=join(root,area,name);
      await writeFile(file,'media');await utimes(file,past,past);
    }
  }
  const preview=await ops.handle({action:'storage'});
  assert.equal(preview.usage.presenters.bytes,10);
  await ops.handle({action:'isolate',ticket:preview.ticket});
  const {groups}=await ops.handle({action:'storage'});
  assert.equal(groups.length,1);
  const id=groups[0].id,dir=join(bin,id);
  const review=()=>ops.handle({action:'purgePreview',id});
  const purge=(receipt,changes={})=>ops.handle({action:'purgeConfirm',confirmed:true,...receipt,...changes});
  return {root,ops,env,dir,cache,bin,names,id,past,review,purge};
}

test('permanent cache release requires the exact verified batch, quantity and one-use confirmation; no source deletion',async t=>{
  const {root,ops,env,dir,cache,names,id,review,purge}=await isolated(t);
  await writeFile(join(cache,names[0]),'active');
  const expired=await review();
  assert.deepEqual(expired.names,names);
  env.now+=300001;
  assert.equal((await purge(expired)).issue,'stale');
  for(const change of [{id:'../assets'},{ticket:'invalid'},{inventory:'bogus'},{count:1},{bytes:5},{confirmed:false}]){
    const check=await review();
    assert.equal((await purge(check,change)).issue,'stale');
    assert.equal((await readdir(dir)).length,2);
  }
  const twice=await review();
  await purge(twice,{count:3});
  assert.equal((await purge(twice)).issue,'stale');
  const check=await review();
  assert.equal(check.id,id);
  assert.deepEqual(await purge(check),{removed:2,released:10,skipped:0});
  assert.equal((await purge(check)).issue,'stale');
  assert.equal((await ops.handle({action:'storage'})).groups.length,0);
  assert.deepEqual(await readdir(dir),[]);
  assert.equal(await readFile(join(cache,names[0]),'utf8'),'active');
  for(const area of ['assets','jobs','presenters','animations']){
    for(const name of names)assert.equal(await readFile(join(root,area,name),'utf8'),'media');
  }
});

test('purge refuses changed lists, altered same-length media, nested content and groups with no quarantine receipt',async t=>{
  for(const mutation of ['list','content','nested']){
    const {ops,bin,dir,past,names,review,purge}=await isolated(t);
    const check=await review();
    if(mutation==='list')await writeFile(join(dir,'preview-'+'3'.repeat(24)+'.mp4'),'external');
    if(mutation==='nested')await mkdir(join(dir,'folder'));
    if(mutation==='content'){
      await writeFile(join(dir,names[1]),'other');
      await utimes(join(dir,names[1]),past,past);
    }
    assert.equal((await purge(check)).issue,'stale');
    assert.equal((await review()).issue,'stale');
    assert.equal(await readFile(join(dir,names[0]),'utf8'),'media');
    const other='cache-'+'f'.repeat(24);
    await mkdir(join(bin,other));await writeFile(join(bin,other,names[0]),'keep');
    assert.equal((await ops.handle({action:'purgePreview',id:other})).issue,'stale');
  }
});

test('timing separates adopted and unused model times, rendering, joining and voice loads',async t=>{
  const {root,env,ops}=await fixture(t);
  await mkdir(join(root,'jobs'));
  for(const [i,record] of [
    {kind:'full',status:'done',stats:{modelSeconds:12,discardedModelSeconds:3,videoSeconds:4,compositionSeconds:2,joinSeconds:1}},
    {kind:'test',status:'error',stats:{modelSeconds:100}},
    {kind:'voice-batch',status:'done',tracks:{'01':{stats:{load_seconds:3,synth_seconds:2,seconds:8}}}},
    {kind:'invalid'}
  ].entries()){
    const id='j-'+String(i).padStart(16,'0');
    await mkdir(join(root,'jobs',id));env.jobs.set(id,{id,...record});
  }
  const result=await ops.handle({action:'history'});
  assert.equal(result.skipped,1);assert.deepEqual(result.total,{count:3,completed:2,model:12,unused:3,render:2,join:1,duration:12,voice:2,load:3});
});

test('invalid queue is preserved without allowing new operations to overwrite it',async t=>{
  const {root,open,batch}=await fixture(t);
  const path=join(root,'operations-queue.json');await writeFile(path,'broken');
  const ops=await open();
  assert.equal((await ops.handle(batch())).issue,'broken');
  assert.equal(await readFile(path,'utf8'),'broken');
});

// Tiny DOM stand-in: exercise actual form handlers and both UI languages
// without a real browser, production service, database or GPU.
test('operations dialog selects only explicit projects, schedules, cancels and displays both locales',async t=>{
  const {ops,a,env}=await fixture(t);
  const {mountOperations}=await import('./dist/operations.js');
  const {selectUiLanguage}=await import('./dist/ui-language.js');
  class Element {
    constructor(tag){this.tag=tag;this.childNodes=[];this.events={};this.validity={valid:true};}
    append(...items){for(const el of items){
      if(typeof el==='string')this.append(Object.assign(new Element('text'),{nodeType:3,data:el}));
      else{this.childNodes.push(el);el.parentNode=this;}
    }}
    appendChild(child){this.append(child);return child;}
    replaceChildren(...items){this.childNodes=[];this.append(...items);}
    set textContent(text){this.replaceChildren(String(text));}
    get textContent(){return this.data??this.childNodes.map(n=>n.textContent).join('');}
    addEventListener(type,fn){this.events[type]=fn;}
    setAttribute(key,value){this[key]=value;}
    showModal(){this.open=true;}
    close(){this.open=false;this.events.close();}
    all(){return [this,...this.childNodes.flatMap(c=>c.all())];}
  }
  for(const en of [false,true]){
    selectUiLanguage(en?'en':'zh',{remember:false});
    const container=new Element('div'),doc=new Element('document');
    doc.createElement=tag=>new Element(tag);doc.body=new Element('body');
    doc.createTextNode=text=>Object.assign(new Element('text'),{data:text,nodeType:3});
    globalThis.document=doc;globalThis.Node={TEXT_NODE:3};
    const view=mountOperations({container,request:async(path,body)=>{
      assert.equal(path,'/api/operations');return ops.handle(body);
    },flush:async()=>{},current:()=>a.id,refresh:async()=>{}});
    try{
      await view.open();
      const all=()=>doc.body.all(),button=label=>all().find(n=>n.tag==='button'&&n.textContent.startsWith(label));
      const check=all().find(n=>n.type==='checkbox');
      assert.ok(check.parentNode.textContent.includes(en?'current':'当前项目'));
      const add=button(en?'Check selection':'检查排队项目');
      assert.ok(add.disabled);
      check.checked=true;check.parentNode.parentNode.onchange();assert.equal(add.disabled,false);
      await button(en?'Next 23':'下个 23').events.click();
      await add.events.click();
      assert.equal(ops.hasPending(a.id),false);
      assert.ok(doc.body.textContent.includes(en?'1 new avatar takes':'新生成人物 1 段'));
      assert.equal(add,button(en?'Confirm queue':'确认加入整片队列'));
      await add.events.click();
      const waiting=(await ops.handle({action:'list'})).items.filter(r=>r.state==='waiting');
      assert.equal(waiting.length,1);assert.ok(waiting[0].at>env.now);
      await button(en?'Cancel':'取消等待').events.click();
      assert.equal(ops.hasPending(a.id),false);
      await button(en?'Timing':'耗时统计').events.click();
      assert.ok(doc.body.textContent.includes(en?'Completed / Total jobs':'已完成 / 历史任务'));
      await button(en?'Storage':'本地存储').events.click();
      assert.ok(doc.body.textContent.includes(en?'No eligible previews':'没有符合条件的预览'));
    }finally{view.close();delete globalThis.document;delete globalThis.Node;}
  }
  selectUiLanguage('zh',{remember:false});
});
