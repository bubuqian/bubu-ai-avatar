import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,extname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pipeline} from './agent-pipeline.mjs';
import {normalizePlan,videoPrompt,VIDEO_PROMPT,PROFILE} from './profile.mjs';
import {PRESENTATION_MODES} from './dist/presentation-options.js';
import {validate} from './agent-contract.mjs';
import {productionSummary} from './agent-summary.mjs';
import {openProjectStore} from './project-store.mjs';
import {portraitDraft,intendedPortrait} from './agent-scene.mjs';

test('Native portraits pin the intended delivery before the first media import',async()=>{
  const ctx={lang:'en',portraitFraming:()=>1,nativePortrait:()=>1,asset:async()=>anchor};
  for(const [type,mode,orientation,target,aspect] of [
    ['explainer',undefined,'16:9','lecture','16:9'],['manuscript',undefined,'16:9','wide','16:9'],
    ['manuscript',undefined,'9:16','portrait','9:16'],['free','talk','4:3','native','4:3'],
    ['presentation','vertical','9:16','stack','4:3'],['presentation','slides','16:9','pip','4:3'],
    ['presentation','side-by-side','16:9','split','4:3'],['presentation','studio','16:9','lecture','16:9']
  ]){
    const input={type,mode,orientation,stage:'plain',photo:'photo.png',consent:true};
    const {draft}=await portraitDraft(ctx,input);
    assert.equal(draft.anchorFraming.target,target);
    assert.equal(draft.anchorFraming.aspect,aspect);
  }
  await assert.rejects(portraitDraft(ctx,{type:'explainer',target:'wide',stage:'plain',photo:'p.png',consent:true}),/disagree/u);
  const f=fixture(),original=f.ctx.api;
  f.ctx.api=(r,v)=>r==='anchor/check'?{width:1536,height:864}:original(r,v);
  await assert.rejects(pipeline('create',{...basic,orientation:'9:16'},f.ctx),/Reframe/);
  const plan=await pipeline('create',{...basic,orientation:'16:9'},f.ctx);
  assert.equal(plan.production.output.nativeAspect,'16:9');
  assert.equal(f.p.draft.nativeAspect,'16:9');
});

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

test('Agent portrait receipt can promote only the matching unedited project once',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'agent portrait handoff '));
  const store=await openProjectStore(dir,PROFILE.id);
  let job;
  const statusFile=async id=>{assert.equal(id,jobId);return job;};
  const ctx={lang:'zh',asset:async()=>anchor,portraitDraft:()=>1,backdrops:()=>1,deskRig:()=>1,talkFormats:()=>1,
    api:async(route,body)=>{
      if(route==='projects')return store.create(body);
      if(route==='anchor/check')return {width:1536,height:1152};
      if(route==='backdrops')return {asset:'a-1234567890abcdef.webp'};
      if(route==='jobs')return job={id:jobId,projectId:body.projectId,kind:body.kind,status:'done',extendBody:body.extendBody,
        anchorMethod:body.anchorMethod,anchorStage:body.plan.stage,framing:body.framing,asset:anchor};
      if(route.startsWith('jobs?project='))return {items:[job],total:1};
      if(route.startsWith('projects/')){
        const [,id,op]=route.split('/');
        if(op==='continue-portrait')return store.continuePortrait(id,body,{statusFile,busy:()=>false});
        return body?store.save(id,body):store.read(id);
      }
      throw Error('Unexpected request: '+route);
    }};
  const run=(cmd,input)=>{validate(cmd,input);return pipeline(cmd,input,ctx);};
  const prepare=async()=>{
    const task=await run('portrait',{consent:true,photo:'source.png',backdropId:'creator',shot:'wide'});
    const result=await run('inspect',{projectId:task.projectId,jobId});
    assert.equal(result.production,undefined);
    assert.equal(result.portraitDraft.jobId,task.jobId);
    assert.equal(result.portraitDraft.rev,task.rev);
    return {consent:true,anchorApproved:true,type:'manuscript',title:'New talk',anchorAsset:result.anchorAsset,
      stage:result.stage,portraitDraft:result.portraitDraft,scenes:[{text:zh}]};
  };
  const input=await prepare();
  for(const change of [{anchorAsset:'a-0123456789abcdef.png'},{stage:'plain'},{anchorApproved:false},{consent:false}])
    await assert.rejects(run('create',{...input,...change}));
  const responses=await Promise.allSettled([run('create',input),run('create',input)]);
  assert.equal(responses.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await store.list()).length,1);
  const id=input.portraitDraft.projectId,p=await store.read(id);
  assert.equal(p.type,'manuscript');assert.equal(p.draft.photo,anchor);
  assert.equal(p.draft.anchorApprovedShot,'wide');assert.equal(p.draft.backdropId,'creator');
  assert.equal(p.draft.stillTasks.anchor.status,'done');
  assert.equal(p.draft.agentPortraitDraft,undefined);assert.equal(p.draft.voiceApproved,false);
  assert.equal((await run('inspect',{projectId:id,jobId})).portraitDraft,undefined);
  await assert.rejects(run('create',input));
  const second=await prepare(),current=await store.read(second.portraitDraft.projectId);
  await store.save(current.id,{rev:current.rev,draft:{...current.draft,title:'Newer browser edit'}});
  await assert.rejects(run('create',second));
  assert.equal((await store.read(current.id)).draft.title,'Newer browser edit');
  const saved=await prepare();
  await store.history(saved.portraitDraft.projectId,{action:'save',rev:saved.portraitDraft.rev,label:'Original'});
  await assert.rejects(run('create',saved));
  assert.equal((await store.read(saved.portraitDraft.projectId)).type,'free');
  ctx.portraitFraming=ctx.bodyExtension=()=>1;
  const api=ctx.api;
  ctx.api=async(route,body)=>route==='preflight?scope=sceneAnchor'?
    {sceneAnchor:{status:'api-verified'},imageSetup:{models:[{status:'listed'}]}}:api(route,body);
  const local=await run('extend_portrait',{consent:true,photo:'source.png',backdropId:'creator',
    editor:'unavailable',needsBody:true,redrawApproved:true,target:'lecture'});
  assert.equal(job.extendBody,true);
  assert.equal(job.anchorMethod,'h3');
  assert.equal(job.framing.shot,'half');
  const review=await run('inspect',{projectId:local.projectId,jobId});
  const complete={...input,...review.createDefaults};
  assert.equal(complete.portraitDraft.projectId,local.projectId);
  job.extendBody=false;
  await assert.rejects(run('create',complete));
  job.extendBody=true;
  await run('create',complete);
  assert.equal((await store.read(local.projectId)).draft.anchorApprovedMethod,'h3');
});

test('Body extension is explicit: no media upload on unknown, blocked or incomplete routes',async()=>{
  const {portraitRoute}=await import('./agent-portrait-route.mjs');
  for(const lang of ['zh','en']){
    let calls=0;
    const ctx={lang,bodyExtension:()=>1,api:async()=>{calls++;return null;}};
    const row={ui:lang,needsBody:true,editor:'unavailable',redrawApproved:true,consent:true,photo:'original.png'};
    for(const key of ['needsBody','consent','redrawApproved'])assert.throws(()=>validate('extend_portrait',{...row,[key]:false}));
    assert.throws(()=>validate('portrait',{...row}));
    assert.equal((await portraitRoute({...row,needsBody:false},ctx)).next,'keep-or-reframe');
    for(const [editor,next] of [['unknown','check-editor'],['cloud','ask-before-upload'],['local','ask-before-edit']]){
      assert.equal((await portraitRoute({...row,editor},ctx)).next,next);
      assert.throws(()=>validate('extend_portrait',{...row,editor}));
    }
    assert.equal(calls,0);
    assert.equal((await portraitRoute(row,ctx)).next,'check-connection');
    const report={image:{status:'incomplete'},imageSetup:{models:[{status:'not-listed',path:'x',bytes:10}]}};
    ctx.api=async route=>{assert.equal(route,'preflight?scope=image');return report;};
    const r=await pipeline('extend_portrait',row,ctx);
    assert.equal(r.submitted,false);assert.equal(r.next,'review-local-setup');
    report.imageSetup.models[0].status='unknown';
    assert.equal((await portraitRoute(row,ctx)).next,'check-connection');
    report.imageSetup.models[0].status='listed';
    assert.equal((await portraitRoute(row,ctx)).next,'check-workflow');
  }
});

test('talk formats, timing and review summaries are localised and never convert an estimate into approval',async()=>{
  for(const lang of ['zh','en']){
    const f=fixture(),ctx={...f.ctx,lang,talkFormats:()=>1};
    const line={text:'这是一条超过常规预估时长的口播稿件。'.repeat(5),cues:[{when:'opening',kind:'palm'},{when:'closing',kind:'nod'}]};
    const run=(cmd,input)=>{validate(cmd,input);return pipeline(cmd,input,ctx);};
    const p=await run('create',{...basic,scenes:[line]});
    assert.ok(p.scenes[0].estimate>PROFILE.maxSeconds);
    assert.equal(p.scenes[0].text,line.text);
    assert.equal(p.production.output.aspect,'16:9');
    assert.equal(p.production.portrait.method,'import');
    assert.equal(p.production.scenes[0].audio.approved,false);
    assert.equal(p.production.scenes[0].frames,'pending');
    assert.equal(/\p{Script=Han}/u.test(p.production.timingNote),lang==='zh');
    const v=await run('voices',ref(p));
    const recorded=f.job.tracks['01'];
    f.job.tracks['01']={...recorded,seconds:16,alignedSeconds:null};
    const over=await run('inspect',{projectId:p.projectId,jobId});
    assert.equal(over.next,'review');
    assert.match(over.warning,lang==='zh'?/实测/u:/measured/u);
    f.job.tracks['01']=recorded;
    const a=await run('approve',{...ref(v),jobId,listened:true,tracks:[{scene:1,asset:voice}]});
    const result=await run('report',ref(a));
    assert.equal(result.ready,true);
    assert.equal(result.production.scenes[0].audio.measuredSeconds,5);
    assert.equal(result.production.scenes[0].audio.asset,voice);
    const ctx2={...ctx,api:(route,body)=>route==='production/report'?
      {rows:[{errors:[],seconds:5,fallback:true}],problems:[]}:ctx.api(route,body)};
    assert.equal((await pipeline('report',ref(a),ctx2)).production.scenes[0].frames,'fallback');
    const still=await run('inspect',{projectId:a.projectId});
    assert.deepEqual(still.production.scenes[0].gestures.map(c=>c.when),['opening','closing']);
    for(const type of ['free','manuscript']){
      for(const [orientation,aspect] of [['landscape','4:3'],['wide','16:9'],['portrait','9:16']]){
        const request={...basic,type,orientation,...(orientation==='wide'?{wideCropTop:0}:{})};
        const created=await run('create',request);
        assert.equal(created.production.output.aspect,aspect);
        if(orientation==='wide')assert.equal(normalizePlan(f.p.draft).wideCropTop,0);
      }
    }
    for(const wideCropTop of [1,-2,194])assert.throws(()=>validate('create',{...basic,wideCropTop}));
    await assert.rejects(run('create',{...basic,orientation:'portrait',wideCropTop:0}));
    await assert.rejects(pipeline('create',basic,{...ctx,talkFormats:()=>0,asset:async()=>assert.fail('uploaded before check')}),
      lang==='zh'?/重启/u:/Restart/u);
  }
});

test('studio_view and selected-shot expectations have strict bilingual input contracts',()=>{
  for(const ui of ['zh','en']){
    validate('studio_view',{ui});
    validate('studio_view',{ui,viewId:'v-'+'f'.repeat(32),projectId:pid,focus:'templates',open:true});
    for(const data of [{viewId:'../x'},{projectId:'other'},{focus:'job'},{open:'true'},{consent:true}])
      assert.throws(()=>validate('studio_view',{ui,...data}));
    for(const cmd of ['report','render']){
      const check=expectations=>validate(cmd,{ui,projectId:pid,rev:1,expectations});
      check({targetSeconds:9,toleranceSeconds:0});
      check({visuals:[{scene:1,kind:'html-overlay'}]});
      for(const invalid of [{},{targetSeconds:0},{toleranceSeconds:1},{targetSeconds:9,toleranceSeconds:-1},
        {visuals:[]},{visuals:[{scene:1,kind:'poster'}]},{visuals:[{scene:0,kind:'html'}]}])
        assert.throws(()=>check(invalid));
    }
  }
});

test('expectations recheck adopted timeline duration and promised visual inputs before any submission',async()=>{
  for(const lang of ['zh','en']){
    const f=fixture();
    let duration=5.25;
    const ctx={...f.ctx,lang,api:async(route,body)=>{
      const reply=await f.ctx.api(route,body);
      if(route==='production/report')for(const row of reply.rows)row.seconds=duration;
      return reply;
    }};
    const run=(cmd,args)=>{validate(cmd,args);return pipeline(cmd,args,ctx);};
    const p=await run('create',{...basic,type:'explainer',scenes:[
      {text:'现场讲解一段 HTML 动画。',kind:'host',audio:'1.wav'},
      {text:zh,kind:'overlay',title:'这一段是图文',audio:'2.wav'}]});
    const incomplete=await run('report',{...ref(p),expectations:{targetSeconds:10}});
    assert.equal(incomplete.ready,false);
    assert.equal(incomplete.production.timing.measuredSeconds,null);
    assert.equal(incomplete.production.timing.alignedSeconds,null);
    assert.ok(incomplete.production.timing.estimateSeconds>0);
    assert.equal(incomplete.expectationCheck.issues[0].code,'durationUnknown');
    const a=await run('approve',{...ref(p),listened:true,tracks:p.tracks.map(({scene,asset})=>({scene,asset}))});
    const ask=(expectations,scene)=>({...ref(a),expectations,...(scene?{scene}:{})});
    const expected={targetSeconds:12,visuals:[{scene:1,kind:'overlay'},{scene:2,kind:'html-overlay'}]};
    const report=await run('report',ask(expected));
    assert.deepEqual(report.expectationCheck.issues.map(i=>i.code),['duration','visual','visual']);
    assert.deepEqual(report.production.scenes.map(s=>s.visual.source),['none','text-card']);
    assert.equal(report.production.timing.measuredSeconds,10);
    assert.equal(report.production.timing.alignedSeconds,10.5);
    assert.equal(report.expectationCheck.timing.deltaSeconds,-1.5);
    assert.equal(report.expectationCheck.timing.outsideSeconds,-0.3);
    assert.equal(report.reason,'expectations');
    assert.equal(report.ready,false);
    assert.equal(report.next,'review');
    for(const line of [report.warning,...report.expectationCheck.issues.map(i=>i.message)])
      assert.equal(/\p{Script=Han}/u.test(line),lang==='zh');
    assert.deepEqual(await run('render',ask(expected)),report);
    const subset=await run('report',ask({targetSeconds:5.25,visuals:[{scene:1,kind:'visual'}]},2));
    assert.equal(subset.expectationCheck.issues[0].code,'notSelected');
    assert.equal(subset.production.timing.alignedSeconds,5.25);
    assert.equal((await run('report',ask({visuals:[{scene:2,kind:'overlay'}]},2))).ready,true);
    const revised=ask({targetSeconds:10,toleranceSeconds:0.5,visuals:[{scene:2,kind:'overlay'}]});
    assert.equal((await run('report',revised)).ready,true);
    duration=5.5;
    assert.equal((await run('render',revised)).expectationCheck.timing.outsideSeconds,0.5);
    duration=null;
    assert.equal((await run('render',revised)).expectationCheck.issues[0].code,'durationUnknown');
    assert.equal(f.submitted,0);
    duration=5.25;
    assert.equal((await run('render',revised)).expectationCheck.ok,true);
    assert.equal(f.submitted,1);
    assert.equal(f.snapshot.plan.expectations,undefined);
  }
});

test('expected visual capabilities describe composed inputs, not plans, old charts or draft HTML',()=>{
  const graphic={kind:'flow',animation:'reveal'},animationHtml='h-0123456789abcdef.html';
  const shots=[
    {layout:'layered',graphic,directorBrief:'HTML'},
    {layout:'layered',graphic,animationHtml},
    {layout:'board',graphic,animationHtml},
    {layout:'board',graphic:{...graphic,animation:'still'}},
    {layout:'split',broll:'slide.png'},
    {layout:'host',broll:'slide.png'}
  ];
  const summary=productionSummary({mode:'lecture',presentation:{mode:'studio'},scenes:shots},'en');
  assert.deepEqual(summary.scenes.map(s=>s.visual.kinds),[
    ['visual','overlay','graphic','animation'],['visual','overlay','html','html-overlay','animation'],
    ['visual','board','html','animation'],['visual','board','graphic'],['visual'],['visual','overlay']
  ]);
  const scenes=[{layout:'host',explainerKind:'host',animationHtml},{layout:'layered',explainerKind:'overlay',broll:'input.mp4'}];
  assert.deepEqual(productionSummary({mode:'lecture',explainer:{},scenes},'zh').scenes.map(s=>s.visual.kinds),
    [[],['visual','overlay','animation']]);
  assert.deepEqual(productionSummary({mode:'talk',scenes},'en').scenes.map(s=>s.visual.kinds),[[],[]]);
  const legacyCard={id:'01',layout:'layered',explainerKind:'overlay',graphic:{kind:'card',animation:'reveal'},visual:{title:'Labels'}};
  const legacy=productionSummary({mode:'lecture',explainer:{},scenes:[legacyCard,scenes[1]]},'en',
    {rows:[{errors:[]},{errors:['visual']}]});
  assert.deepEqual(legacy.scenes[0].visual.kinds,['visual','overlay']);
  assert.deepEqual(legacy.scenes[1].visual.kinds,[]);
  assert.equal(legacy.scenes[1].visual.available,false);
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
  Object.assign(look,{position:'left',shot:'wide'});
  await pipeline('create',{...request,orientation:'9:16'},ctx);
  const plan=normalizePlan(f.p.draft);
  assert.equal(plan.portraitAlign,'left');
  assert.equal(plan.portraitFraming,'compact');
});

test('stale voice drafts cannot block a new voice or appear as reviewable tracks',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',basic);
  f.p.draft.scenes[0].voiceDrafts=[{asset:voice,ref:'a-1234567890123456.wav',text:zh,language:'zh'}];
  const state=await run('inspect',{projectId:p.projectId});
  assert.equal(state.next,'voices');
  assert.deepEqual(state.tracks,[]);
  await assert.rejects(run('approve',{...ref(p),listened:true,tracks:[{scene:1,asset:voice}]}),/Stale/u);
  await run('voices',ref(p));
  assert.equal(f.submitted,1);
});
test('voice batches retain a one-line audition and submit only previously uncovered lines',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',{...basic,scenes:[{text:zh},{text:'这是第二段台词。'}]});
  const first=await run('voices',{...ref(p),scene:1});
  assert.deepEqual(f.snapshot.voiceBatchScenes,['01']);
  assert.equal((await run('voices',{...ref(first),scene:1})).reused,true);
  const next=await run('voices',ref(first));
  assert.equal(f.submitted,2);
  assert.deepEqual(f.snapshot.voiceBatchScenes,['02']);
  assert.deepEqual(f.p.draft.scenes[0].voiceDrafts.map(t=>t.asset),[voice]);
  assert.equal(f.p.draft.scenes[0].audioApproval,undefined);
  assert.equal(next.next,'inspect');
  // The first candidate is still reviewable outside the replacement batch.
  const approved=await run('approve',{...ref(next),listened:true,tracks:[{scene:1,asset:voice}]});
  assert.equal(approved.scenes[0].audioApproved,true);
  assert.equal(approved.scenes[1].audioApproved,false);
});
test('project-only inspection restores the latest receipt and earlier auditions without saving or adopting',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',{...basic,scenes:[{text:zh},{text:'这是第二段台词。'}]});
  const first=await run('voices',{...ref(p),scene:1});
  const next=await run('voices',ref(first));
  const other='a-8877665544332211.wav';
  f.job.tracks={'02':{asset:other,seconds:5,alignedSeconds:5}};
  const before=structuredClone(f.p);
  f.job.status='running';
  const waiting=await run('inspect',{projectId:p.projectId});
  assert.equal(waiting.next,'inspect');
  assert.equal(waiting.tracks.length,1);
  f.job.status='done';
  const state=await run('inspect',{projectId:p.projectId});
  assert.deepEqual(state.tracks.map(t=>[t.scene,t.asset,t.approved]),[[1,voice,false],[2,other,false]]);
  assert.equal(state.next,'approve');
  assert.deepEqual(f.p,before);
  assert.equal(f.submitted,2);
  const approved=await run('approve',{...ref(next),listened:true,tracks:[{scene:1,asset:voice},{scene:2,asset:other}]});
  assert.ok(approved.scenes.every(s=>s.audioApproved));
  assert.equal(f.submitted,2);
});
test('restored receipt ignores dropped candidates, changed lines and unrelated audio',async()=>{
  for(const changed of ['line','ref','dismissed']){
    const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
    const p=await run('create',basic),take=await run('voices',ref(p));
    const d=f.p.draft;
    if(changed==='line')d.scenes[0].text='这是完全不同的台词。';
    if(changed==='ref')d.voiceRef='a-8877665544332211.wav';
    if(changed==='dismissed')d.voiceBatch.received=[voice];
    const state=await run('inspect',{projectId:p.projectId});
    assert.deepEqual(state.tracks,[]);
    await assert.rejects(run('approve',{...ref(take),listened:true,tracks:[{scene:1,asset:voice}]}),/Stale/u);
    assert.equal(f.submitted,1);
  }
});
test('voice regeneration keeps the previous audition and does not replace approved audio',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',basic);
  const first=await run('voices',ref(p));
  const next=await run('voices',{...ref(first),regenerate:true});
  assert.deepEqual(f.p.draft.scenes[0].voiceDrafts.map(t=>t.asset),[voice]);
  assert.equal(f.p.draft.scenes[0].audioApproval,undefined);
  const approved=await run('approve',{...ref(next),listened:true,tracks:[{scene:1,asset:voice}]});
  await run('voices',{...ref(approved),regenerate:true});
  assert.equal(f.p.draft.scenes[0].audioApproval.asset,voice);
  assert.deepEqual(f.p.draft.scenes[0].voiceDrafts.map(t=>t.asset),[voice]);
});
test('voice interruption offers recovery instead of spinning or resubmitting half a batch',async()=>{
  for(const lang of ['zh','en'])for(const status of ['error','paused']){
    const f=fixture(),run=(a,v)=>pipeline(a,v,{...f.ctx,lang});
    const p=await run('create',{...basic,scenes:[{text:zh},{text:'这是第二段台词。'}]});
    const first=await run('voices',ref(p));
    f.job.status=status;
    const action=lang==='zh'?/恢复任务/u:/Resume job/u;
    const retry=await run('voices',ref(first));
    assert.equal(retry.jobId,first.jobId);assert.equal(retry.next,'review');
    assert.equal(retry.submitted,false);assert.match(retry.warning,action);
    const inspect=await run('inspect',{projectId:pid,jobId});
    assert.equal(inspect.tracks.length,1);assert.match(inspect.warning,action);
    await assert.rejects(run('approve',{...ref(first),jobId,listened:true,tracks:[{scene:1,asset:voice}]}),action);
    f.job.tracks={};
    assert.equal((await run('voices',ref(first))).submitted,false);
    assert.equal(f.submitted,1);assert.equal(f.p.rev,first.rev);
  }
});
test('voice batches never replay a missing track without confirmation or block a rewritten scene',async()=>{
  const f=fixture(),run=(a,v)=>pipeline(a,v,f.ctx);
  const p=await run('create',basic);
  const first=await run('voices',ref(p));
  f.job.status='running';
  assert.equal((await run('voices',{...ref(first),regenerate:true})).submitted,false);
  f.job.status='done';f.job.tracks={};
  const review=await run('voices',ref(first));
  assert.equal(review.next,'review');assert.equal(review.submitted,false);
  assert.match(review.warning,/regenerate:true/u);
  assert.equal(f.submitted,1);
  f.job.status='error';
  f.p.draft.scenes[0].text='这是修改后的新台词。';
  await run('voices',ref(first));
  assert.equal(f.submitted,2);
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
  const context={...f.ctx,api:async(path,b)=>{
    if(path==='production/report')return {...await f.ctx.api(path,b),estimate:159,postEstimate:7};
    if(path==='jobs/'+jobId+'/recompose'){calls.push(path);return {...f.job,id:'j-'+('1'.repeat(16))};}
    return f.ctx.api(path,b);
  }};
  const estimate=await pipeline('report',ref(q),context);
  assert.equal(estimate.report.estimate,7,'post-only edit must not use the original H3 estimate');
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

test('aspect inputs round-trip through existing recipes, old servers and series without changing stored IDs',async()=>{
  for(const lang of ['zh','en']){
    const f=fixture(),ctx={...f.ctx,lang,talkFormats:()=>1};
    const create=async fields=>{
      const input={...basic,ui:lang,...fields};
      validate('create',input);
      return pipeline('create',input,ctx);
    };
    for(const type of ['free','manuscript']){
      for(const [orientation,format,width,height] of [['4:3',undefined,1024,768],['16:9','wide',1280,720],['9:16','portrait',720,1280]]){
        const p=await create({type,orientation,...(orientation==='16:9'?{wideCropTop:0}:{})});
        assert.equal(f.p.draft.outputFormat,format);
        const output=p.production.output;
        assert.deepEqual([output.aspect,output.width,output.height],[orientation,width,height]);
        assert.equal(/\p{Script=Han}/u.test(output.label),lang==='zh');
        assert.equal((await pipeline('inspect',ref(p),ctx)).production.output.aspect,orientation);
      }
    }
    for(const options of [{type:'explainer'},{type:'free',mode:'lecture'}]){
      for(const orientation of ['16:9','wide','landscape']){
        const p=await create({...options,orientation,scenes:[{text:zh,title:'演示'}]});
        assert.equal(f.p.draft.outputFormat,undefined);
        assert.equal(p.production.output.aspect,'16:9');
      }
      for(const orientation of ['4:3','9:16']){
        const untouched={...ctx,asset:async()=>assert.fail('unexpected media read'),api:async()=>assert.fail('unexpected API call')};
        await assert.rejects(pipeline('create',{...basic,...options,orientation},untouched),lang==='zh'?/16:9 宽屏/u:/16:9 widescreen/u);
      }
    }
    ctx.talkFormats=()=>0;
    await assert.rejects(create({orientation:'16:9'}),lang==='zh'?/重启/u:/Restart/u);
    assert.equal((await create({orientation:'4:3'})).production.output.aspect,'4:3');
    ctx.talkFormats=()=>1;
    const link={showId:'show-'+'a'.repeat(24),showRev:3};
    const show={id:link.showId,rev:3,type:'free',mode:'talk',orientation:'landscape',language:'zh',caption:'classic',delivery:'natural'};
    ctx.api=(route,body)=>route==='shows'?structuredClone(show):f.ctx.api(route,body);
    const episode=await pipeline('shows',link,ctx);
    assert.equal(episode.aspect,'4:3');
    assert.equal((await create({...episode.createDefaults,orientation:'4:3'})).production.output.aspect,'4:3');
    await assert.rejects(create({...episode.createDefaults,orientation:'16:9'}),/4:3/u);
    // A lecture series also uses landscape internally but requires 16:9.
    show.mode='lecture';delete show.orientation;
    const lecture=await pipeline('shows',link,ctx);
    assert.equal(lecture.aspect,'16:9');
    assert.equal((await create({...lecture.createDefaults,orientation:'16:9',scenes:[{text:zh,title:'演示'}]})).production.output.aspect,'16:9');
    await assert.rejects(create({...lecture.createDefaults,orientation:'4:3'}),/16:9/u);
  }
});

test('presentation ratios infer the correct mode and reject contradictory choices before reading the deck',async()=>{
  const f=fixture(),opened=[];
  const ctx={...f.ctx,deck:async(_,path)=>{
    opened.push(path);
    return {id:'deck-'+'1'.repeat(20),pages:[{n:1,text:'welcome to the studio'}]};
  }};
  const {scenes,...input}=basic;
  const create=(orientation,mode,centered=true)=>pipeline('create',{...input,type:'presentation',
    orientation,mode,deck:'slides.pdf',centered},ctx);
  for(const mode of Object.keys(PRESENTATION_MODES)){
    const vertical=mode==='vertical',aspect=vertical?'9:16':'16:9';
    const p=await create(aspect,mode);
    assert.equal(p.production.output.aspect,aspect);
    assert.deepEqual(p.production.scenes,[]);
    assert.equal(f.p.draft.deckWork.mode,mode);
    const count=opened.length;
    for(const bad of ['4:3',vertical?'16:9':'9:16'])await assert.rejects(create(bad,mode),/Orientation/u);
    assert.equal(opened.length,count);
  }
  await assert.rejects(create('9:16',undefined,false),/centered/u);
  await create('9:16');assert.equal(f.p.draft.deckWork.mode,'vertical');
  await create('16:9');assert.equal(f.p.draft.deckWork.mode,'slides');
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
  assert.equal(done.production.scenes[0].frames,'none');
  const capabilities=cli('capabilities',{ui:'zh'});
  assert.equal(capabilities.portraitDraft,1);assert.equal(capabilities.talkFormats,1);
  // Simulate only the GPU portrait result. Assignment, draft save, CLI
  // inspection, handoff and the library use the real isolated HTTP service.
  const handoff=await pipeline('portrait',{consent:true,photo:'anchor.png'},{
    ...ctx,portraitDraft:()=>1,api:async(route,b)=>{
      if(route!=='jobs')return api(route,b);
      const receipt={id:jobId,projectId:b.projectId,kind:'anchor',status:'done',created:new Date().toISOString(),
        anchorMethod:'cutout',anchorStage:b.plan.stage,framing:b.framing,asset:b.photo};
      const jobDir=join(dir,'jobs',jobId);
      await mkdir(jobDir);
      await writeFile(join(jobDir,'status.json'),JSON.stringify(receipt));
      return receipt;
    }
  });
  const reviewed=cli('inspect',{projectId:handoff.projectId,jobId:handoff.jobId});
  assert.equal(reviewed.createDefaults.stage,'plain');
  assert.equal(reviewed.createDefaults.anchorApproved,undefined);
  const continued=cli('create',{...reviewed.createDefaults,type:'manuscript',title:'Presenter',
    consent:true,anchorApproved:true,orientation:'wide',scenes:[{text:en}]});
  assert.equal(continued.projectId,handoff.projectId);
  assert.equal(continued.production.portrait.method,'cutout');
  assert.equal(continued.type,'manuscript');
  assert.equal((await api('projects')).filter(p=>p.title==='Presenter'||p.title==='定妆草稿').length,1);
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
  const preflight=cli('report',ref(adopted));
  assert.equal(preflight.ready,true);
  assert.equal(preflight.production.output.aspect,'16:9');
  assert.equal(preflight.production.scenes[0].frames,'both');
  assert.equal(preflight.production.scenes[0].audio.measuredSeconds,3);
});

test('Standalone portrait respects explicit ratios before a project type is chosen',()=>{
  const ctx={lang:'en'};
  for(const [orientation,target] of [['16:9','wide'],['9:16','portrait'],['4:3','native']]){
    assert.equal(intendedPortrait(ctx,{orientation}),target);
  }
  assert.throws(()=>intendedPortrait(ctx,{orientation:'16:9',target:'9:16'}));
  assert.throws(()=>intendedPortrait(ctx,{mode:'slides'}));
});
