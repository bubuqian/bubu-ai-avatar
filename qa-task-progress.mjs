import test from 'node:test';
import assert from 'node:assert/strict';
import {progressTracker,videoTiming} from './task-progress.mjs';

function fixture(kind='full'){
  let now=1_800_000_000_000;
  const p=progressTracker({clock:()=>now});
  const j={id:'j-0000000000000000',projectId:'p-'+'a'.repeat(24),kind,status:'running'};
  return {p,j,advance:s=>now+=s*1000,read:()=>p.describe(j)};
}
const prior={id:'old',status:'done',kind:'test',stats:{videoSeconds:10,modelSeconds:100,
  width:1024,height:768,compositionSeconds:10,joinSeconds:2},
  quality:{rows:{first:{selected:1,attempts:[{n:1,modelSeconds:100}]}}}};

test('damaged history cannot break preflight timing or prevent later valid samples',()=>{
  const {j,p,read}=fixture();
  assert.equal(videoTiming(null),null);
  p.remember(null);
  for(const first of [null,{attempts:{}},{selected:1,attempts:[null]},{attempts:[{modelSeconds:5}]}]){
    const damaged={...prior,id:'broken',quality:{rows:{first}}};
    assert.equal(videoTiming(damaged).model,null);
    p.remember(damaged);
  }
  p.begin(j,{total:1});
  p.layout(j,[{fresh:true,seconds:10,done:()=>false}],'1024x768');
  assert.equal(read().etaSeconds,null);
  p.remember({...prior,runClock:{videoRates:'broken'}});
  assert.equal(read().etaSeconds,112);
});

test('voice timing ignores missing tracks and uses the newest six matching observations',()=>{
  const {j,p,read}=fixture('voice');
  p.begin(j);
  const add=(id,seconds)=>p.remember({id,kind:'voice',status:'done',stats:{synth_seconds:seconds}});
  add('first',900);
  const tracks=[2,4,6,8,10,12].map(synth_seconds=>({stats:{synth_seconds}}));
  p.remember({id:'batch',kind:'voice-batch',status:'done',tracks:{...tracks,broken:null,missing:{}}});
  p.remember({id:'other',kind:'background',status:'done',stats:{modelSeconds:999}});
  assert.equal(read().samples,6);
  assert.equal(read().etaSeconds,7);
  add('first',200);
  assert.equal(read().etaSeconds,9);
  add('batch',20);
  assert.equal(read().samples,2);
  assert.equal(read().etaSeconds,110);
});

test('queued time, actual sampler and elapsed time are independent of the completed segment counter',()=>{
  const {j,p,advance,read}=fixture();let done=false;
  p.begin(j,{total:2});
  p.layout(j,[{fresh:true,seconds:10,done:()=>done,measured:()=>({model:12,render:1})},
    {fresh:false,seconds:4,done:()=>false}],'1024x768');
  assert.equal(read().reason,'learning');p.remember(prior);
  assert.equal(read().etaSeconds,116);
  j.stepId='jobs.queued';p.change(j,{current:1});
  advance(250);assert.equal(read().stalled,false);assert.equal(read().etaSeconds,null);
  j.stepId='jobs.videoRender';j.stepArgs={scene:'01',secret:'private'};p.change(j);
  advance(10);p.sample(j,{value:2,max:8,node:'125'});
  assert.equal(read().etaSeconds,106);assert.equal(read().elapsedSeconds,260);
  assert.equal(read().completed,0);
  const early=read().percent;
  assert.ok(early>0&&early<25);
  assert.equal(read().sample.value,2);assert(!JSON.stringify(read()).includes('private'));
  assert.match(read().labelEn,/Segment 01/);
  p.sample(j,{value:8,max:8,node:'125'});p.sample(j,null);
  assert.equal(read().stepId,'jobs.afterSampling');
  assert.ok(read().percent>early&&read().percent<100);
  done=true;p.change(j,{completed:1,current:2});p.checkpoint(j);
  assert.ok(read().percent>75&&read().percent<100);assert.equal(read().etaSeconds,6);
  advance(8);assert.equal(read().reason,'overdue');
  advance(150);assert.equal(read().reason,'stalled');
  j.stepId='jobs.joining';p.change(j,{completed:2});assert.ok(read().percent<100);
  j.stepId='jobs.verifyFinal';p.change(j);assert.equal(read().phase,'checking');assert.equal(read().etaSeconds,null);
  j.status='done';p.change(j);assert.equal(read().percent,100);
  const end=read();advance(90);assert.deepEqual(read(),end);assert.equal(p.snapshot().recent.length,0);
});

test('two long presenters separated by two short animations: steps move the meter, local H3 timing wins over history',()=>{
  const {j,p,advance,read}=fixture();
  for(let i=0;i<6;i++)p.remember({...prior,id:'prior'+i});
  const finished=new Set(),prep=[];
  const units=[7.29,4,4,5.875].map((seconds,i)=>{
    const fresh=i===0||i===3;
    return {seconds,fresh,animation:!fresh,done:()=>finished.has(i),prepared:()=>prep[i],
      measured:()=>fresh?{model:29,render:1}:{model:0,render:2.5}};
  });
  const stage=(step,current)=>{j.stepId=step;j.stepArgs={scene:current};p.change(j,{current,completed:finished.size});};
  const finish=i=>{finished.add(i);p.checkpoint(j);p.change(j,{completed:finished.size});};
  p.begin(j,{total:4});p.layout(j,units,'1024x768');
  stage('animation.preparingScene',2);
  assert.equal(read().etaSeconds,null,'no animation history');
  assert.match(read().labelZh,/动画/);assert.match(read().labelEn,/animation/);
  advance(6);prep[1]=6;stage('animation.preparingScene',3);
  const before=read();
  advance(6);prep[2]=6;p.checkpoint(j);stage('jobs.videoRender',1);
  assert.equal(before.etaSeconds-read().etaSeconds,6,'pre-render charged once');
  let previous=read().percent;
  for(let step=1;step<=8;step++){
    advance(26);
    assert.equal(read().percent,previous,'no clock-driven progress');
    p.sample(j,{node:'125',value:step,max:8});
    const view=read();
    assert.equal(view.completed,0);assert.ok(view.percent>previous&&view.percent<60);
    previous=view.percent;
  }
  assert.equal(read().reason,'overdue');assert.equal(read().etaSeconds,null);
  p.sample(j,null);assert.equal(read().percent,previous);
  stage('jobs.sceneQuality',1);advance(3);stage('jobs.sceneRender',1);advance(8);
  finish(0);stage('jobs.sceneRender',2);
  const first=read();
  assert.equal(first.etaSeconds,187,'two 4s composites + 5.875s at the new H3 rate + 2s join');
  assert.ok(first.percent>previous&&first.percent<65);
  for(const i of [1,2]){advance(4);finish(i);stage(i===1?'jobs.sceneRender':'jobs.videoRender',i+2);}
  assert.equal(read().completed,3);assert.ok(read().percent<65,'not 75% before the second H3 render');
  assert.equal(read().etaSeconds,179);
  p.sample(j,{node:'125',value:4,max:8});
  assert.ok(read().percent>65&&read().percent<95);
  finish(3);stage('jobs.joining',4);
  assert.equal(read().reason,'finishing');assert.equal(read().etaSeconds,null);
  assert.ok(read().percent>=95&&read().percent<100);
  j.status='done';j.stats={...prior.stats,videoSeconds:21.165};p.change(j);
  assert.equal(read().percent,100);
  assert.equal(j.runClock.videoRates.animated,1,'animation prep is not a second composite');
  assert.equal(j.runClock.videoRates.model,29);
  const next=fixture();
  next.p.remember(structuredClone(j));
  next.p.begin(next.j,{total:1});
  next.p.layout(next.j,[{seconds:4,fresh:true,done:()=>false}],'1024x768');
  assert.equal(next.read().etaSeconds,122,'mixed history is usable after restart');
});

test('single-shot rerun keeps real sampler evidence, skips the join and drops stale forecasts',()=>{
  const {j,p,advance,read}=fixture('test');
  p.remember(prior);p.begin(j,{total:1,operation:'rerun'});
  p.layout(j,[{seconds:15,fresh:true,done:()=>false}],'1024x768');
  j.stepId='jobs.videoRender';p.change(j);
  assert.equal(read().etaSeconds,165);
  p.sample(j,{node:'125',value:3,max:8});
  const view=read();assert.ok(view.percent>0&&view.percent<50);
  advance(121);
  p.sample(j,{node:'125',value:2,max:8});
  assert.equal(read().percent,view.percent);assert.equal(read().reason,'stalled');
  assert.equal(read().etaSeconds,null);
  j.stepId='jobs.reconnect';p.change(j);advance(100);
  assert.equal(read().percent,view.percent);assert.equal(read().sample,null);
  j.stepId='jobs.videoRender';p.change(j);assert.equal(read().etaSeconds,44);
  p.sample(j,{node:'125',value:8,max:8});assert.ok(read().percent<100);
  j.stepId='jobs.autoRetry';p.change(j);
  assert.equal(read().sample,null);assert.equal(read().percent,0);
  assert.equal(read().etaSeconds,165);
  j.status='review';p.change(j);assert.notEqual(read().percent,100);
});

test('post-only and resumed parts do not borrow H3 speed or train on previously selected takes',()=>{
  const {j,p,advance,read}=fixture();
  let done=false;
  p.begin(j,{total:3,completed:1});
  p.layout(j,[{fresh:true,seconds:6,done:()=>true,measured:()=>({model:50,render:100})},
    {reuse:true,seconds:3,done:()=>done,measured:()=>({model:100,render:2})},
    {reuse:true,seconds:5,done:()=>false}],'1024x768');
  j.stepId='jobs.sceneRender';p.change(j,{current:2});
  assert.equal(read().etaSeconds,null);
  advance(6);done=true;p.checkpoint(j);p.change(j,{current:3,completed:2});
  assert.equal(read().etaSeconds,10);
  assert.ok(read().percent>80&&read().percent<100);
  advance(11);assert.equal(read().reason,'overdue');assert.equal(read().etaSeconds,null);
});

test('batch counts saved tracks, learns in the first run and resets clocks on resume',()=>{
  const {j,p,advance,read}=fixture('voice-batch');
  p.begin(j,{total:3});p.change(j,{current:1});advance(9);
  j.tracks={a:{asset:'voice.wav'}};p.change(j);p.checkpoint(j);
  assert.equal(read().etaSeconds,18);assert.equal(read().completed,1);
  advance(2);assert.equal(read().etaSeconds,16);
  j.status='error';p.change(j);advance(86400);
  j.status='running';p.begin(j,{total:3,completed:1});
  p.change(j,{current:2});assert.equal(read().elapsedSeconds,0);
  assert.equal(read().completed,1);assert.equal(read().etaSeconds,null);
  assert.equal(p.snapshot().recent.length,0);
});

test('batch voice ETA separates a single cold start, warm lines and resumed work',()=>{
  const {j,p,advance,read}=fixture('voice-batch');
  p.remember({id:'old',status:'done',kind:'voice-batch',tracks:{
    a:{stats:{load_seconds:17,synth_seconds:7}},b:{stats:{load_seconds:17,synth_seconds:7}}
  }});
  p.begin(j,{total:4});p.change(j,{phase:'load',current:1});
  assert.equal(read().etaSeconds,45);
  advance(15);p.change(j,{phase:'synth'});assert.equal(read().etaSeconds,28);
  advance(6);j.tracks={a:{asset:'one.wav'}};p.change(j,{phase:'save'});p.checkpoint(j);
  assert.equal(read().etaSeconds,18);
  p.change(j,{phase:'synth',current:2});advance(2);assert.equal(read().etaSeconds,16);
  j.status='error';p.change(j);advance(200);
  j.status='running';p.begin(j,{total:4,completed:1});p.change(j,{phase:'load',current:2});
  assert.equal(read().etaSeconds,38);
  p.remember({id:'new',status:'done',kind:'voice-batch',tracks:{
    a:{stats:{load_seconds:17,synth_seconds:7,model_reused:false}},
    b:{stats:{load_seconds:0,synth_seconds:7,model_reused:true}},
    c:{stats:{load_seconds:0,synth_seconds:7,model_reused:true}},
    d:{stats:{load_seconds:0,synth_seconds:7,model_reused:true}}
  }});
  const single={kind:'voice',id:'solo',status:'running'};p.begin(single);
  assert.equal(p.describe(single).etaSeconds,24);
});

test('static jobs separate matting and H3, never advance on disconnect and never share assets',()=>{
  const {j,p,advance,read}=fixture('anchor');
  p.remember({id:'cut',kind:'anchor',anchorMethod:'cutout',stats:{seconds:11},status:'done'});
  j.anchorMethod='h3';p.begin(j);assert.equal(read().etaSeconds,null);
  p.remember({id:'ref',kind:'anchor',anchorMethod:'h3',stats:{modelSeconds:31},status:'done'});
  advance(6);assert.equal(read().etaSeconds,25);
  j.stepId='jobs.reconnect';p.change(j);advance(40);
  assert.equal(read().reason,'reconnect');assert.equal(read().etaSeconds,null);
  j.stepId='jobs.imageRenderAnchor';p.change(j);assert.equal(read().etaSeconds,25);
  const finish=p.request('r-123','presentation');
  assert.equal(p.snapshot().tasks.length,2);assert.equal(p.snapshot({}, {projectId:j.projectId}).tasks.length,1);
  finish(true);finish(false);assert.equal(p.snapshot().recent.length,1);
  assert.equal(p.snapshot().recent[0].status,'done');
});
test('post-only timelines reserve the last step for stitching and verification',()=>{
  const {p,j,advance,read}=fixture('studio');
  p.begin(j,{total:2});p.change(j,{phase:'rendering'});advance(12);
  p.change(j,{phase:'rendering',completed:1});p.checkpoint(j);assert.equal(read().etaSeconds,12);
  p.change(j,{phase:'joining',completed:2});assert.equal(read().percent,null);
  p.change(j,{phase:'checking'});assert.equal(read().percent,null);
  j.status='error';p.change(j);assert.notEqual(read().percent,100);
});
test('a failed status write never publishes or learns a false success',()=>{
  const {j,p,advance}=fixture('background');
  p.begin(j);advance(30);p.hold(j);j.status='done';p.change(j);
  assert.equal(p.snapshot().tasks[0].status,'running');
  assert.equal(p.snapshot().recent.length,0);
  p.hold(j);j.status='error';p.change(j);p.publish(j);
  assert.equal(p.snapshot().recent[0].status,'error');
  j.status='running';p.begin(j);assert.equal(p.describe(j).etaSeconds,null);
  advance(22);p.hold(j);j.status='done';p.change(j);p.publish(j);
  assert.equal(p.snapshot().recent[0].percent,100);
});
test('same queue receipt follows dispatch, completion, expiry, cancellation and project isolation',()=>{
  const {j,p,advance}=fixture();
  const q={id:'q-'+'f'.repeat(24),state:'waiting',projectId:j.projectId,created:1800000000000};
  const read=(projectId=j.projectId)=>p.snapshot({items:[q]},{jobId:q.id,projectId});
  assert.equal(read().tasks[0].kind,'queue');
  p.begin(j);q.state='running';q.job=j.id;
  assert.equal(read().tasks[0].linkedJobId,j.id);
  assert.equal(read().tasks[0].id,q.id);
  assert.equal(p.snapshot({items:[q]}).tasks.length,1);
  assert.equal(read('other').tasks.length,0);
  j.status='done';p.change(j);assert.equal(read().recent[0].percent,100);
  advance(61);q.state='done';assert.equal(read().recent[0].status,'done');
  delete q.job;q.state='cancelled';assert.match(read().recent[0].labelEn,/cancelled/);
});
