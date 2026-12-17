import test from 'node:test';
import assert from 'node:assert/strict';
import {progressTracker} from './task-progress.mjs';

function fixture(kind='full'){
  let now=1_800_000_000_000;
  const p=progressTracker({clock:()=>now});
  const j={id:'j-0000000000000000',projectId:'p-'+'a'.repeat(24),kind,status:'running'};
  return {p,j,advance:s=>now+=s*1000,read:()=>p.describe(j)};
}
const prior={id:'old',status:'done',kind:'test',stats:{videoSeconds:10,modelSeconds:100,
  width:1024,height:768,compositionSeconds:10,joinSeconds:2},
  quality:{rows:{first:{selected:1,attempts:[{n:1,modelSeconds:100}]}}}};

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
  assert.equal(read().completed,0);assert.equal(read().percent,0);
  assert.equal(read().sample.value,2);assert(!JSON.stringify(read()).includes('private'));
  assert.match(read().labelEn,/Segment 01/);
  p.sample(j,{value:8,max:8,node:'125'});p.sample(j,null);
  assert.equal(read().stepId,'jobs.afterSampling');
  assert.equal(read().percent,0);
  done=true;p.change(j,{completed:1,current:2});p.checkpoint(j);
  assert.equal(read().percent,50);assert.equal(read().etaSeconds,6);
  advance(8);assert.equal(read().reason,'overdue');
  advance(150);assert.equal(read().reason,'stalled');
  j.stepId='jobs.joining';p.change(j,{completed:2});assert.equal(read().percent,null);
  j.stepId='jobs.verifyFinal';p.change(j);assert.equal(read().phase,'checking');assert.equal(read().etaSeconds,null);
  j.status='done';p.change(j);assert.equal(read().percent,100);
  const end=read();advance(90);assert.deepEqual(read(),end);assert.equal(p.snapshot().recent.length,0);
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
