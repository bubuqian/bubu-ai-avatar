import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PROFILE,sha} from './profile.mjs';
import {validate,toolsFor} from './agent-contract.mjs';
import {pipeline} from './agent-pipeline.mjs';

const projectId='p-'+'1'.repeat(24),jobId='j-'+'2'.repeat(16),serverTime=1700000035000;
const task={id:jobId,projectId,kind:'full',status:'running',phase:'generating',stepId:'jobs.comfyRender',
  labelEn:'Generating segment 2',labelZh:'正在生成第 2 段',stepArgs:{scene:'02',script:'PRIVATE'},
  startedAt:serverTime-35000,updatedAt:serverTime,elapsedSeconds:35,etaSeconds:null,reason:'learning',
  completed:1,current:2,total:5,percent:24,sample:{value:1,max:5,node:'3',prompt:'PRIVATE'},stalled:false,samples:0,
  draft:'PRIVATE',output:'PRIVATE',error:'PRIVATE'};
const other={...task,projectId:'p-'+'4'.repeat(24),labelEn:'PRIVATE',labelZh:'PRIVATE'};
const prior={...task,id:'r-'+'5'.repeat(16),status:'done',reason:'done',etaSeconds:0,percent:100};
const snapshot={tasks:[task,other],recent:[prior,other],serverTime};

test('progress is read-only and accepts task ids without weakening inspect',()=>{
  validate('progress',{});
  for(const id of [jobId,prior.id,'v-'+'a'.repeat(16),'q-'+'f'.repeat(24)]){
    validate('progress',{jobId:id});
    if(id!==jobId)assert.throws(()=>validate('inspect',{projectId,jobId:id}));
  }
  for(const bad of [{projectId:''},{jobId:jobId+'&all=true'},{jobId:'*'},{rev:2},{project:projectId}]){
    assert.throws(()=>validate('progress',bad));
  }
  for(const ui of ['zh','en']){
    const tool=toolsFor(ui).find(t=>t.name==='avatar_progress');
    assert.equal(tool.annotations.readOnlyHint,true);
    assert.equal(/\p{Script=Han}/u.test(tool.description),ui==='zh');
  }
});

for(const lang of ['zh','en']){
  test(lang+' scoped sampler progress never reports a stale ETA or an uncommitted 100%',async()=>{
    const current={...task,completed:0,current:1,total:4,percent:12,reason:'',etaSeconds:180};
    const ctx={lang,api:async()=>({serverTime,tasks:[current],recent:[]})};
    const poll=async()=>(await pipeline('progress',{projectId,jobId},ctx)).tasks[0];
    const live=await poll();
    assert.equal(live.percent,12);assert.equal(live.etaSeconds,180);
    assert.equal(live.completed,0);assert.equal(live.sample.value,1);
    current.percent=100;current.updatedAt=serverTime-121000;
    const stale=await poll();
    assert.ok(stale.percent<100);assert.equal(stale.etaSeconds,null);
    assert.equal(stale.reason,'stalled');assert.equal(/\p{Script=Han}/u.test(stale.reasonText),lang==='zh');
    current.updatedAt=serverTime;current.phase='joining';
    assert.equal((await poll()).etaSeconds,null);
  });
  test(lang+' scoped progress and job inspection share one localized view without cross-project data',async()=>{
    const calls=[];
    const job={id:jobId,projectId,status:'running',kind:'full',step:'准备中',stepId:'jobs.prepare',progress:task};
    const ctx={lang,api:async(route,body)=>{
      assert.equal(body,undefined);
      calls.push(route);
      if(route==='projects/'+projectId)return {id:projectId,rev:4,draft:{scenes:[]}};
      if(route==='jobs?project='+projectId+'&offset=0')return {items:[job],total:1};
      return snapshot; // Even if the endpoint ignores both filters.
    }};
    const poll=input=>pipeline('progress',input,ctx);
    const {tasks,recent}=await poll({projectId});
    assert.deepEqual(tasks.map(t=>t.id),[jobId]);assert.deepEqual(recent.map(t=>t.id),[prior.id]);
    assert.equal(recent[0].etaSeconds,0);
    const view=tasks[0];
    assert.equal(view.label,lang==='zh'?task.labelZh:task.labelEn);
    assert.equal(/\p{Script=Han}/u.test(view.reasonText),lang==='zh');
    assert.equal(view.etaSeconds,null);assert.equal(view.percent,24);
    assert.deepEqual(view.sample,{value:1,max:5,node:'3'});
    assert.doesNotMatch(JSON.stringify({tasks,recent}),/PRIVATE/u);
    const one=await poll({projectId,jobId});
    assert.deepEqual(one,{tasks,recent:[],serverTime});
    const empty=await poll({jobId:'j-'+'6'.repeat(16)});
    assert.equal(/\p{Script=Han}/u.test(empty.note),lang==='zh');
    await poll({});
    assert.deepEqual(calls,['progress?projectId='+projectId,'progress?projectId='+projectId+'&jobId='+jobId,
      'progress?jobId=j-'+'6'.repeat(16),'progress']);
    calls.length=0;
    assert.equal((await pipeline('inspect',{projectId},ctx)).progress,undefined);
    const inspect=()=>pipeline('inspect',{projectId,jobId},ctx);
    const result=await inspect();
    assert.deepEqual(calls,['projects/'+projectId,'projects/'+projectId,'jobs?project='+projectId+'&offset=0']);
    assert.deepEqual(result.progress,view);assert.equal(result.step,view.label);
    job.progress=other;
    assert.equal((await inspect()).progress,null);
    delete job.progress; // Older workbench: preserve the existing inspect result.
    const legacy=await inspect();assert.equal(legacy.progress,null);
    assert.equal(legacy.step,lang==='zh'?'准备中':'Preparing');
  });

  test(lang+' an unavailable or malformed progress endpoint is not an empty queue',async()=>{
    const poll=api=>pipeline('progress',{projectId,jobId},{lang,api});
    await assert.rejects(poll(async()=>{throw Object.assign(Error('PRIVATE'),{http:404})}),
      e=>e.http===404&&e.message.includes('inspect')&&!e.message.includes('PRIVATE'));
    await assert.rejects(poll(async()=>null),lang==='zh'?/进度数据/u:/Invalid progress/u);
    await assert.rejects(poll(async()=>{throw Error('PRIVATE')}),lang==='zh'?/不要重复提交/u:/without resubmitting/u);
  });
}

// Exercise the CLI and stdio MCP boundary with a fake local workbench, no
// sockets or external process other than the CLI. The second doctor call
// must stay queued while progress can finish ahead of the first doctor.
function mockWorkbench(identity,data,filter){
  let release,checking=false;
  const ready=new Promise(resolve=>{release=resolve;});
  globalThis.fetch=async(url,options)=>{
    const {pathname,search}=new URL(url);
    if(options.method!=='GET')throw Error('unexpected write');
    if(pathname==='/api/agent/identity')return Response.json(identity);
    if(pathname==='/api/health'){
      if(checking)throw Error('unexpected concurrent doctor');
      checking=true;
      await ready;
      await new Promise(resolve=>setTimeout(resolve,10));
      checking=false;
      return Response.json({online:true,idle:false});
    }
    if(pathname+search==='/api/progress?projectId='+filter){
      release();
      return Response.json(data);
    }
    throw Error('unexpected route');
  };
}
function run(cmd,input,versions={}){
  const dir=fileURLToPath(new URL('.',import.meta.url)),root=import.meta.dirname;
  const identity={protocol:1,instance:sha(dir+'\n'+root),profile:PROFILE.id,...versions};
  const prelude='('+mockWorkbench.toString()+')(...'+JSON.stringify([identity,snapshot,projectId])+');';
  const child=spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(prelude),'agent.mjs',...cmd],{
    cwd:root,encoding:'utf8',input,timeout:5000,windowsHide:true,env:{...process.env,AVATAR_STUDIO_DATA:root,AVATAR_STUDIO_PORT:'1'}
  });
  assert.equal(child.status,0,child.stderr+child.stdout);
  assert.doesNotMatch(child.stdout,/PRIVATE/u);
  return child.stdout.trim().split(/\r?\n/u).map(line=>JSON.parse(line));
}

test('capabilities distinguish local files, a legacy process and the running release',async()=>{
  const {RELEASE_VERSION}=await import('./dist/guide.js');
  assert.match(RELEASE_VERSION,/^\d+\.\d+\.\d+(?:-rc\.\d+)?$/);
  for(const language of ['zh','en']){
    const args=['capabilities','--language',language];
    const [legacy]=run(args,'');
    assert.equal(legacy.clientVersion,RELEASE_VERSION);
    assert.equal(legacy.serverVersion,null);
    assert.equal(legacy.next,'restart');
    assert.equal(legacy.talkFormats,0);
    assert.equal(legacy.portraitDraft,0);
    const [active]=run(args,'',{nativeDirector:1,releaseVersion:RELEASE_VERSION,talkFormats:1,portraitDraft:1});
    assert.equal(active.talkFormats,1);
    assert.equal(active.portraitDraft,1);
    assert.equal(active.serverVersion,RELEASE_VERSION);
    assert.equal(active.ready,true);
  }
});

test('CLI emits a single snapshot and MCP can poll during a blocked call',()=>{
  const input={projectId,ui:'zh'};
  const [cli]=run(['progress','-'],JSON.stringify(input));
  assert.equal(cli.tasks[0].label,task.labelZh);
  const call=(id,name,args={})=>({id,method:'tools/call',params:{name,arguments:args}});
  const requests=[{id:1,method:'initialize'},call(2,'avatar_doctor'),call(3,'avatar_doctor'),call(4,'avatar_progress',input)];
  const replies=run(['mcp'],requests.map(q=>JSON.stringify({jsonrpc:'2.0',...q})).join('\n')+'\n');
  assert.deepEqual(replies.map(r=>r.id),[1,4,2,3]);
  const payloads=replies.slice(1).map(r=>JSON.parse(r.result.content[0].text));
  assert.deepEqual(payloads[0],cli);
  for(const doctor of payloads.slice(1)){
    assert.equal(doctor.next,'wait');
    assert.equal(doctor.progress,undefined);
  }
});
