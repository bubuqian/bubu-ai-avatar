import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,extname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pipeline} from './agent-pipeline.mjs';
import {normalizePlan,videoPrompt,VIDEO_PROMPT} from './profile.mjs';
import {PRESENTATION_MODES} from './dist/presentation-options.js';

const jobId='j-'+('e'.repeat(16)),pid='p-'+('f'.repeat(24)),voice='a-'+('5'.repeat(16))+'.wav';
const anchor='a-'+('b'.repeat(16))+'.png',recording='a-'+('c'.repeat(16))+'.wav';
const zh='今天跟大家分享一个小技巧。',en='Today we will show you how to start your own project.';
const basic={type:'manuscript',title:'Agent demo',anchor:'reference.png',voiceRef:'reference.wav',
  consent:true,anchorApproved:true,language:'zh',scenes:[{text:zh}]};
const ref=p=>({projectId:p.projectId,rev:p.rev});
function fixture(){
  let p,job,snapshot,submitted=0;
  const api=async(route,body)=>{
    if(route==='projects')return structuredClone(p={...body,id:pid,rev:1});
    if(route==='projects/'+pid){
      if(body){assert.equal(body.rev,p.rev);p={...p,rev:p.rev+1,draft:body.draft};}
      return structuredClone(p);
    }
    if(route==='anchor/check')return {width:1024,height:768};
    if(route==='audio/info')return {seconds:5,alignedSeconds:5};
    if(route==='production/report')return {rows:body.plan.scenes.map(s=>({errors:s.audioApproval?[]:['approve']})),problems:[]};
    if(route==='jobs'){
      submitted++;
      assert.equal(body.projectId,p.id);
      assert.equal(body.projectRev,p.rev);
      snapshot={...body,plan:normalizePlan(body.plan)};
      job={id:jobId,projectId:pid,kind:body.kind,status:'done'};
      if(body.kind==='voice-batch')job.tracks={'01':{asset:voice,seconds:5,alignedSeconds:5}};
      else job.output='/media/'+job.id+'/final.mp4';
      return job;
    }
    if(route.startsWith('jobs?project='))return {items:[job],total:1};
    throw Error('Unexpected call '+route);
  };
  return {ctx:{lang:'en',api,asset:async path=>path.endsWith('.png')?anchor:recording,snapshot:async()=>structuredClone(snapshot)},
    get p(){return p;},get job(){return job;},get snapshot(){return snapshot;},get submitted(){return submitted;}};
}

test('no authority, no implicit approval or blind job submission; revision and ownership guarded',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  await assert.rejects(run('create',{...basic,consent:'yes'}),/rights/u);
  await assert.rejects(run('create',{...basic,anchorApproved:false}),/portrait/u);
  assert.equal(f.p,undefined);
  const p=await run('create',basic);
  assert.equal(p.next,'voices');
  const blocked=await run('render',ref(p));
  assert.equal(blocked.ready,false);
  assert.equal(f.submitted,0);
  const vox=await run('voices',ref(p));
  assert.equal(f.snapshot.kind,'voice-batch');
  assert.equal(f.snapshot.plan.voiceApproved,false);
  assert.equal(f.snapshot.plan.voiceRef,recording);
  assert.deepEqual(f.snapshot.voiceBatchScenes,['01']);
  assert.equal((await run('voices',ref(vox))).reused,true);
  assert.equal(f.submitted,1);
  const state=await run('inspect',{projectId:pid,jobId});
  assert.equal(state.tracks[0].asset,voice);
  assert.equal(state.tracks[0].output,'/assets/'+voice);
  const approve={...ref(vox),jobId,tracks:state.tracks,listened:true};
  await assert.rejects(run('approve',{...approve,listened:false}),/Listen first/u);
  await assert.rejects(run('approve',{...approve,rev:1}),/outdated/u);
  await assert.rejects(run('approve',{...approve,tracks:[{scene:1,asset:recording}]}),/unrelated/u);
  f.p.draft.scenes[0].text='new dialogue';
  await assert.rejects(run('approve',approve),/Stale/u);
  f.p.draft.scenes[0].text=zh;
  f.job.projectId='p-'+('a'.repeat(24));
  await assert.rejects(run('approve',approve),/belong/u);
  f.job.projectId=pid;
  const ready=await run('approve',approve);
  assert.equal(ready.next,'report');
  assert.equal((await run('report',ref(ready))).ready,true);
  const rendered=await run('render',ref(ready));
  assert.equal(f.snapshot.plan.voiceApproved,true);
  assert.equal(f.snapshot.plan.scenes[0].audio,voice);
  assert.equal(f.snapshot.plan.tailAnchor,true);
  assert.equal(f.snapshot.plan.videoPromptVersion,VIDEO_PROMPT);
  assert.equal((await run('render',ref(rendered))).reused,true);
  assert.equal(f.submitted,2);
});

test('externally written gestures and storyboard preserve dialogue, reject invented gesture slots',async()=>{
  const f=fixture();
  const request={...basic,language:'en',type:'explainer',scenes:[{text:en,kind:'overlay',title:'Create',body:'Draft | Review',
    cues:[{kind:'compare',when:'phrase',cue:'own project'}]}]};
  await pipeline('create',request,f.ctx);
  const plan=normalizePlan(f.p.draft),scene=plan.scenes[0];
  assert.equal(scene.layout,'layered');assert.equal(scene.language,'en');
  assert.equal(scene.text,en);
  assert.match(videoPrompt(scene),/both relaxed palms/u);
  request.scenes[0].cues[0].direction='change the camera';
  await assert.rejects(pipeline('create',request,f.ctx),/gestures/u);
  await assert.rejects(pipeline('create',{...request,orientation:'portrait'},f.ctx),/Orientation/u);
  const solo=await pipeline('create',{...basic,script:zh,scenes:undefined,orientation:'portrait'},f.ctx);
  assert.equal(solo.scenes[0].text,zh);
  assert.equal(normalizePlan(f.p.draft).outputFormat,'portrait');
});

test('photo-to-portrait is always an unapproved cutout with explicit consent; stage and framing survive review',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const request={photo:'source.png',background:'wall.png',shot:'wide',consent:true};
  await assert.rejects(run('portrait',{...request,consent:false}),/consent/u);
  await assert.rejects(run('portrait',{...request,stage:'green'}),/studio/u);
  const draft=await run('portrait',request);
  assert.equal(draft.next,'inspect');
  assert.equal(f.p.draft.anchorApproved,false);
  assert.equal(f.p.draft.scenes[0].text,'');
  assert.equal(f.snapshot.anchorMethod,'cutout');
  assert.equal(f.snapshot.plan.stage,'studio');
  assert.equal(f.snapshot.photo,anchor);
  assert.deepEqual(f.snapshot.framing,{position:'center',shot:'wide'});
  Object.assign(f.job,{anchorMethod:'cutout',framing:f.snapshot.framing,anchorStage:'studio',asset:anchor,
    stepId:'jobs.cutoutReady',step:'完成',output:'/media/'+jobId+'/anchor-draft.png'});
  const still=await run('inspect',{projectId:pid,jobId});
  assert.equal(still.next,'review');
  assert.equal(still.anchorAsset,anchor);
  assert.equal(still.stage,'studio');
  assert.doesNotMatch(still.step,/\p{Script=Han}/u);
  const create={...basic,anchor:undefined,anchorAsset:still.anchorAsset};
  await assert.rejects(run('create',{...create,anchorApproved:false}),/review/iu);
  await assert.rejects(run('create',{...create,anchor:'second.png'}),/exactly one/u);
  await run('create',create);
  assert.equal(f.p.draft.anchorApprovedMethod,'cutout');
});

test('built-in backgrounds use only the cutout job, preserve the selection and still need review',async()=>{
  const f=fixture(),registered='a-1234567890abcdef.webp',calls=[];
  const ctx={...f.ctx,backdrops:()=>1,deskRig:()=>1,
    async api(route,body){
      if(route!=='backdrops')return f.ctx.api(route,body);
      calls.push(body);return {asset:registered};
    },
    async asset(path){calls.push(path);return f.ctx.asset(path);}};
  const request={photo:'portrait.png',consent:true,backdropId:'desk',position:'left'};
  const act=(extra={},override={})=>pipeline('portrait',{...request,...extra},{...ctx,...override});
  await assert.rejects(act({consent:false}),/consent/u);
  await assert.rejects(act({background:'wall.png'}),/either/u);
  await assert.rejects(act({photo:'speech.wav'}),/stills/u);
  await assert.rejects(act({stage:'plain'}),/studio/u);
  await assert.rejects(act({backdropId:'../desk'}),/backdropId/u);
  await assert.rejects(act({},{backdrops:()=>0}),/No media uploaded/u);
  await assert.rejects(act({},{lang:'zh',backdrops:()=>0}),/尚未上传素材/u);
  for(const backdropId of ['desk','reading','creator']){
    await assert.rejects(act({backdropId},{deskRig:undefined}),/desk layouts.*No media uploaded/u);
    await assert.rejects(act({backdropId},{lang:'zh',deskRig:()=>0}),/新版桌前机位.*尚未上传素材/u);
  }
  await assert.rejects(act({},{api:async()=>({asset:'not-a-scene'})}),/No photo uploaded/u);
  assert.deepEqual(calls,[]);
  assert.equal(f.p,undefined);
  const task=await act();
  assert.deepEqual(calls,[{id:'desk'},request.photo]);
  assert.equal(task.next,'inspect');
  assert.equal(f.snapshot.kind,'anchor');
  assert.equal(f.snapshot.anchorMethod,'cutout');
  assert.equal(f.snapshot.photo,anchor);
  assert.equal(f.snapshot.background,registered);
  assert.equal(f.snapshot.plan.stage,'studio');
  assert.equal(f.snapshot.framing.position,'left');
  assert.equal(f.p.draft.backgroundMode,'library');
  assert.equal(f.p.draft.backdropId,'desk');
  assert.equal(f.p.draft.backgroundUpload,'');
  assert.equal(f.p.draft.anchorApproved,false);
  assert.equal(f.submitted,1);
  for(const backdropId of ['study','news','tech']){
    await act({backdropId},{deskRig:()=>0});
    assert.equal(f.p.draft.backdropId,backdropId);
    assert.equal(f.snapshot.background,registered);
  }
});

test('saved look selection must revalidate the revision and does not inherit authorization',async()=>{
  const f=fixture(),look={name:'Demo',look:'Lecture',id:'person-'+'6'.repeat(24),rev:7,stage:'studio',position:'center',anchor,voiceRef:recording};
  const ctx={...f.ctx,lang:'zh',api:async(route,b)=>{
    if(route!=='presenters')return f.ctx.api(route,b);
    if(!b)return {looks:[look]};
    assert.deepEqual(b,{action:'select',id:look.id,rev:7});
    return look;
  }};
  const request={...basic,anchor:undefined,voiceRef:undefined,presenterId:look.id};
  await assert.rejects(pipeline('create',{...request,consent:false},ctx),/授权/u);
  await pipeline('create',request,ctx);
  assert.equal(f.p.draft.anchor,look.anchor);
  assert.equal(f.p.draft.voiceRef,look.voiceRef);
});

test('adding a missing voice skips an approved upload; existing voice cannot be replaced by voices',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',{...basic,voiceRef:undefined,scenes:[{text:zh,audio:'recorded.wav'},{text:zh}]});
  assert.equal(p.next,'voiceRef');
  const q=await run('approve',{...ref(p),listened:true,tracks:p.tracks});
  const voices=await run('voices',{...ref(q),voiceRef:'new-voice.wav'});
  assert.deepEqual(f.snapshot.voiceBatchScenes,['02']);
  assert.equal(f.p.draft.scenes[0].audioApproval.asset,recording);
  assert.equal(f.p.draft.scenes[1].audioApproval,undefined);
  await assert.rejects(run('voices',{...ref(voices),voiceRef:'replace.wav'}),/cannot replace/u);
});

test('per-scene approval and partial renders never start a new full take implicitly',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',{...basic,type:'free',mode:'talk',scenes:[{text:zh,audio:'1.wav'},{text:'第二段保留备用。',audio:'2.wav'}]});
  const approved=await run('approve',{...ref(p),listened:true,tracks:p.tracks});
  const q=await run('render',{...ref(approved),scene:2});
  assert.equal(f.snapshot.kind,'test');
  assert.equal(f.snapshot.plan.scenes.length,1);
  assert.equal(f.snapshot.plan.scenes[0].text,'第二段保留备用。');
  const preview=await run('report',ref(q));
  assert.equal(preview.ready,false);assert.equal(preview.reason,'mixedTakes');
  assert.match(preview.warning,/after approval/u);
  const blocked=await run('render',ref(q));
  assert.deepEqual(blocked,preview);assert.equal(f.submitted,1);
  const optedIn=await run('report',{...ref(q),regenerate:true});
  assert.equal(optedIn.ready,true);assert.equal(optedIn.postOnly,false);
  assert.equal(f.submitted,1);
  // Asking for an estimate does not leave behind an implicit authorization.
  assert.equal((await run('render',ref(q))).ready,false);
  assert.equal(f.submitted,1);
});

test('a preview that is the entire one-segment movie can be returned without touching the GPU',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',{...basic,scenes:[{text:zh,audio:'final.wav'}]});
  const a=await run('approve',{...ref(p),listened:true,tracks:p.tracks});
  const preview=await run('render',{...ref(a),scene:1});
  const report=await run('report',ref(preview));
  assert.equal(report.ready,true);assert.equal(report.reused,true);
  assert.equal(report.report.estimate,0);assert.equal(report.output,preview.output);
  assert.deepEqual(await run('render',ref(preview)),report);
  assert.equal(f.submitted,1);
});

test('report and render agree on pending jobs, post-only edits and changed presenter inputs',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',{...basic,scenes:[{text:zh,audio:'final.wav'}]});
  const approved=await run('approve',{...ref(p),listened:true,tracks:p.tracks});
  const q=await run('render',ref(approved));
  f.job.status='running';
  const running=await run('report',ref(q));
  assert.equal(running.ready,false);assert.equal(running.next,'inspect');
  assert.deepEqual(await run('render',ref(q)),running);
  f.job.status='done';
  f.job.quality={rows:{'01':{selected:1,attempts:[{n:1,status:'pass'}]}}};
  f.p.draft.captions=false;
  const post=await run('report',ref(q));
  assert.equal(post.postOnly,true);assert.equal(post.ready,true);
  assert.equal(post.report.estimate,null);
  const calls=[];
  const context={...f.ctx,api:(path,b)=>{
    if(path==='jobs/'+jobId+'/recompose'){calls.push(path);return {...f.job,id:'j-'+('1'.repeat(16))};}
    return f.ctx.api(path,b);
  }};
  const result=await pipeline('render',ref(q),context);
  assert.equal(result.postOnly,true);assert.equal(calls.length,1);
  assert.equal(f.submitted,1);
  f.p.draft.scenes[0].timelineTake.id=jobId;
  f.p.draft.scenes[0].motion='question';
  const changed=await run('report',ref(result));
  assert.equal(changed.ready,false);assert.equal(changed.reason,'changedTake');
  assert.deepEqual(await run('render',ref(result)),changed);
  assert.equal(f.submitted,1);
});

test('all six deck modes use the existing evidence and layout validation without AI',async()=>{
  for(const mode of Object.keys(PRESENTATION_MODES)){
    const f=fixture(),scene={page:1,quote:'welcome to the studio',text:en};
    const deck={id:'deck-'+('1'.repeat(20)),pages:[{n:1,title:'Demo',text:'welcome to the studio',asset:anchor}]};
    const ctx={...f.ctx,deck:async()=>deck,api:(r,b)=>r.startsWith('presentation/')?deck:f.ctx.api(r,b)};
    const p=await pipeline('create',{...basic,type:'presentation',language:'en',deck:'slides.pdf',mode,scenes:undefined,centered:true},ctx);
    assert.equal(p.next,'apply');
    const run=scene=>pipeline('apply',{...ref(p),scenes:[scene]},ctx);
    await assert.rejects(run({...scene,quote:'not in source'}));
    if(mode==='studio')scene.graphic={kind:'card',title:'Welcome'};
    const applied=await run(scene);
    const normalized=normalizePlan(f.p.draft);
    assert.equal(normalized.presentation.mode,mode);
    assert.equal(applied.scenes[0].layout,PRESENTATION_MODES[mode].layout||(mode==='studio'?'layered':'pip'));
    assert.equal(applied.next,'voices');
    if(mode==='vertical')assert.equal(f.p.draft.verticalAnchorChecked,anchor);
    const edit=patch=>pipeline('edit',{...ref(applied),scene:1,patch},ctx);
    await assert.rejects(edit({text:'This project guarantees 2300 new users every day.'}));
    await assert.rejects(edit({animationHtml:'custom.html'}));
    if(mode==='studio'){
      await assert.rejects(edit({graphic:{kind:'number',title:'Total',items:[{label:'People',value:'2300'}]}}));
      const changed=await edit({graphic:{kind:'compare',title:'Compare',items:[{label:'First'},{label:'Second'}]}});
      assert.equal(changed.scenes[0].graphic.kind,'compare');
    }else if(mode==='director'){
      assert.equal((await edit({layout:'split'})).scenes[0].layout,'split');
    }else{
      await assert.rejects(edit({layout:'pip'}));
      const changed=await edit({text:'Now it is time to learn about your new project.'});
      assert.equal(changed.scenes[0].layout,applied.scenes[0].layout);
    }
  }
});

// Isolated real editor server, generated neutral fixtures, no GPU request.
test('headless create → uploaded narration review → preflight → real graphic MP4 via isolated API', {timeout:65000}, async t=>{
  const dir=await mkdtemp(join(tmpdir(),'studio agent smoke '));
  const child=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,windowsHide:true,
    env:{...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:dir,AVATAR_COMFY_URL:'http://127.0.0.1:1'}});
  t.after(()=>{if(child.exitCode===null)child.kill();});
  const address=await new Promise((ok,fail)=>{
    let error='';
    child.stderr.on('data',s=>error+=s);
    child.on('error',fail);child.once('exit',()=>fail(Error(error)));
    child.stdout.on('data',s=>{const m=String(s).match(/http:\/\/127\.0\.0\.1:\d+/u);if(m)ok(m[0]);});
  });
  function ff(args){execFileSync('ffmpeg',['-v','error','-nostdin','-n',...args],{cwd:dir,windowsHide:true});}
  ff(['-f','lavfi','-i','color=c=gray:s=1024x768','-frames:v','1','anchor.png']);
  ff(['-f','lavfi','-i','sine=f=420:d=3:r=48000','track.wav']);
  const api=async(route,body,headers={})=>{
    const res=await fetch(address+'/api/'+route,{method:body?'POST':'GET',headers:{connection:'close',...headers},
      body:!body?undefined:Buffer.isBuffer(body)?body:JSON.stringify(body)});
    const result=await res.json();assert.equal(res.ok,true,JSON.stringify(result));return result;
  };
  const ctx={api,lang:'zh',asset:async name=>(await api('assets',await readFile(join(dir,name)),{'x-avatar-ext':extname(name)})).asset,
    snapshot:async id=>(await fetch(address+'/media/'+id+'/project.json')).json(),
    deck:async (id,name)=>api('presentation/'+id+'/file',Buffer.from('<section><h1>Lesson</h1><p>Welcome to the studio</p></section>'),
      {'x-avatar-deck-ext':'.html','x-avatar-deck-name':name})};
  const run=(a,v)=>pipeline(a,v,ctx);
  const sample={...basic,anchor:'anchor.png',voiceRef:undefined,type:'explainer',
    scenes:[{text:zh,title:'测试卡片',body:'无人物演示',kind:'board',audio:'track.wav',
      captionTrack:{style:'warm',cues:[{start:100,end:2700,text:'测试卡片',translation:'A test card'}]}}]};
  const p=await run('create',sample);
  assert.equal(p.next,'approve');
  const approved=await run('approve',{...ref(p),listened:true,tracks:p.tracks});
  const report=await run('report',ref(approved));
  assert.equal(report.ready,true);
  assert.equal(report.report.rows[0].mode,'board');
  const job=await run('render',ref(approved));
  assert.equal(job.progress.id,job.jobId);
  assert.equal(job.progress.projectId,p.projectId);
  const query={projectId:p.projectId,jobId:job.jobId};
  const first=await run('progress',query);
  assert.deepEqual([...first.tasks,...first.recent].map(t=>t.id),[job.jobId]);
  let state;
  for(let i=0;i<150;i++){
    state=await run('inspect',query);
    if(state.status!=='running')break;
    await delay(200);
  }
  assert.equal(state.status,'done',state.error||state.step);
  assert.equal(state.progress.percent,100);
  assert.deepEqual((await run('progress',query)).recent,[state.progress]);
  assert.equal(state.stats.frames,72);assert.equal(state.stats.modelSeconds,0);
  assert.equal((await run('render',ref(state))).reused,true);
  const deck=await run('create',{...sample,type:'presentation',deck:'demo.html',mode:'slides',language:'en',
    scenes:[{page:1,quote:'Welcome',text:en,audio:'track.wav'}]});
  const voiced=await run('approve',{...ref(deck),tracks:deck.tracks,listened:true});
  assert.equal((await run('report',ref(voiced))).ready,true);
  // Exercise the actual JSON command boundary on this same isolated server.
  const cli=(cmd,input)=>JSON.parse(execFileSync(process.execPath,['agent.mjs',cmd,'-'],{
    cwd:import.meta.dirname,env:{...process.env,AVATAR_STUDIO_PORT:new URL(address).port,AVATAR_STUDIO_DATA:dir},
    windowsHide:true,encoding:'utf8',input:JSON.stringify(input),timeout:15000}));
  const done=cli('inspect',{...query,ui:'en'});
  const progress=cli('progress',{...query,ui:'en'});
  assert.deepEqual(progress.tasks,[]);
  assert.deepEqual(progress.recent,[done.progress]);
  assert.doesNotMatch(JSON.stringify(progress),/\p{Script=Han}|\.mp4|\.wav|\.png/u);
  const unrelated=cli('progress',{...query,projectId:deck.projectId});
  assert.deepEqual(unrelated.tasks,[]);assert.deepEqual(unrelated.recent,[]);
  assert.equal(done.status,'done');
  assert.equal(done.file,join(dir,'jobs',job.jobId,'final.mp4'));
  assert.doesNotMatch(done.step,/\p{Script=Han}/u);
  const srt=cli('srt',{...query,ui:'en'});
  assert.equal(await readFile(srt.file,'utf8'),srt.srt);
  assert.match(srt.srt,/00:00:00,100 --> 00:00:02,700\r?\n测试卡片\r?\nA test card/u);
  assert.notEqual(cli('srt',query).file,srt.file);
  const animationHtml=join(dir,'动画 file.html');
  const meta={duration:2,windows:[{title:'Card',start:0,end:1}]};
  await writeFile(animationHtml,'<script type="application/json" id="avatar-animation">'+JSON.stringify(meta)+'</script><div>Demo</div>');
  const updated=cli('edit',{...ref(done),scene:1,patch:{animationHtml,animation:{start:0,end:1,fit:'loop'},body:'新素材'}});
  assert.deepEqual(updated.scenes[0].animationMeta,meta);
  assert.equal(updated.scenes[0].jobId,job.jobId);
  assert.equal(updated.scenes[0].audioApproved,true);
  assert.equal(cli('report',ref(updated)).postOnly,true);
  const aligned=cli('edit',{...ref(updated),scene:1,patch:{clearVisual:true,captionTrack:{align:true}}});
  assert.equal(aligned.scenes[0].mediaType,undefined);
  assert.ok(aligned.scenes[0].captionTrack.cues.length);
  assert.equal(cli('srt',query).srt,srt.srt); // stored job, not the edited draft
  const talk=cli('create',{type:'manuscript',language:'zh',ui:'zh',title:'无浏览器自动化',anchor:join(dir,'anchor.png'),
    anchorApproved:true,consent:true,scenes:[{text:zh,audio:join(dir,'track.wav')}]});
  assert.equal(talk.next,'approve');
  assert.equal(talk.tracks[0].file,join(dir,'assets',talk.tracks[0].asset));
  const adopted=cli('approve',{...ref(talk),tracks:talk.tracks.map(({asset,scene})=>({asset,scene})),listened:true});
  assert.equal(cli('report',ref(adopted)).ready,true);
});
