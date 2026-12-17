// Pure recipe and compositor checks. No service, model, browser or FFmpeg.
import assert from 'node:assert/strict';
import test from 'node:test';
import {tmpdir} from 'node:os';
import {PROFILE,normalizePlan} from './profile.mjs';
import {PRESENTATION_VERSION} from './dist/presentation-options.js';
import {deckCompositionV2} from './presentation-render.mjs';
import {validateStudioEvidence} from './presentation-plan.mjs';
import {productionReport} from './production-tools.mjs';
import {ass,compositionPlan} from './render.mjs';
import {validateReuse} from './reuse.mjs';

const deck={id:'deck-11223344556677889900',pages:[
  {n:1,text:'Visitors: 20 people',asset:'a-1111111111111111.png'},
  {n:2,text:'Week two: 32 people',asset:'a-2222222222222222.png'}
]};
const presentation={version:PRESENTATION_VERSION,mode:'studio',deckId:deck.id};
const project={mode:'lecture',profile:PROFILE.id,stage:'studio',consent:true,presentation};
const animationHtml='h-1234567890abcdef.html',audio='a-0123456789abcdef.wav';
const graphic={kind:'bars',title:'Visitors',summary:'',unit:'people',animation:'reveal',
  items:[{label:'Fallback',value:'20'},{label:'Next',value:'32'}]};
const base={text:'We grew from 20 to 32 people.',language:'en',motion:'count',audio,graphic,
  layout:'layered',pages:[2,1],evidence:[{page:1,quote:'Visitors: 20'},{page:2,quote:'32 people'}]};
const overlay={...base,animationHtml,animation:{layer:'transparent',at:.5,until:2}};
const board={...base,animationHtml,layout:'board',animation:{start:0,fit:'hold'}};
const plan=(scene,mode='studio')=>normalizePlan({...project,presentation:{...presentation,mode},scenes:[scene]});

test('studio HTML only augments redesigned graphics; original slides and all fixed layouts stay locked',()=>{
  for(const mode of ['director','presenter','side-by-side','vertical','slides'])assert.throws(()=>plan(board,mode));
  for(const change of [{layout:'host'},{layout:'pip'},{layout:'split'},{graphic:{kind:'original'}},
    {graphic:null,broll:deck.pages[0].asset},{animationHtml:'',broll:'a-9000000000000000.mp4'}])
    assert.throws(()=>plan({...board,...change}),{uiId:'animation.studioSource'});
  for(const animation of [null,{}, {layer:'auto'}])
    assert.throws(()=>plan({...overlay,animation}),{uiId:'animation.studioLayerRequired'});
  assert.throws(()=>plan({...board,animation:overlay.animation}),{uiId:'animation.layerInvalid'});
  assert.throws(()=>plan({...board,animation:{at:1}}),{uiId:'animation.windowInvalid'});
  const original={...base,graphic:null,layout:'board',pages:[1],broll:deck.pages[0].asset};
  assert.equal(plan(original).scenes[0].broll,original.broll);
});

test('custom overlay composes a single timed alpha layer, preserving the editable source and captions',()=>{
  const take=plan(overlay),scene=take.scenes[0],builtin=plan(base);
  assert.deepEqual(scene.pages,base.pages);
  assert.deepEqual(scene.evidence,base.evidence);
  assert.deepEqual(scene.graphic,graphic);
  assert.throws(()=>compositionPlan(scene,take),{uiId:'animation.sourceMissing'});
  const prepared={...scene,broll:'animation-01.mov'},layout={cam:{x:0,y:0,width:1024,height:576},
    left:{safe:true,x:16,y:36,w:320,h:260}};
  const route=compositionPlan(prepared,take);
  assert(route.camera&&route.alpha&&route.animationOverlay&&!route.layered);
  const graph=deckCompositionV2(route.compositionLayout,layout,3,{animation:prepared.animation});
  assert.match(graph,/alpha=straight/);
  assert.match(graph,/gte\(n,12\)\*lt\(n,48\)/);
  const subtitles=ass(prepared,take,1280,720,3,layout);
  assert.match(subtitles,/We grew/);
  assert.doesNotMatch(subtitles,/Fallback/);
  assert(compositionPlan(builtin.scenes[0],builtin).layered);
  assert.match(ass(builtin.scenes[0],builtin,1280,720,3,layout),/Fallback/);
  const full=plan(board),art=compositionPlan({...full.scenes[0],broll:'animation-01.mp4'},full);
  assert(!art.camera&&!art.animationOverlay&&!art.layered);
  assert.equal(art.compositionLayout,'board');
});

test('citation checking follows the selected sources, including overrides and units',()=>{
  assert.deepEqual(validateStudioEvidence(board,deck),board.evidence);
  const issue={uiId:'animation.studioEvidence'};
  for(const patch of [{pages:[2,2]},{pages:[2,3]},{evidence:base.evidence.slice(1)},{text:'40 people'},
    {graphic:{...graphic,unit:'kg'}},{evidence:[{page:1,quote:'32 people'},base.evidence[1]]}])
    assert.throws(()=>validateStudioEvidence({...board,...patch},deck),issue);
  assert.throws(()=>validateStudioEvidence(board,deck,{1:'Different content'}),issue);
  const unreadable={...deck,pages:[{n:1,text:''},deck.pages[1]]};
  assert.deepEqual(validateStudioEvidence(board,unreadable,{1:deck.pages[0].text}),board.evidence);
});

test('preflight flags stale source or missing HTML before submitting a presenter job',async()=>{
  const scene={...board,audioApproval:{asset:audio,text:board.text,language:board.language}};
  const run=async pageNotes=>productionReport({plan:{...project,scenes:[scene]},
    owner:{type:'presentation',draft:{deckWork:{deckId:deck.id,pageNotes}}},
    decks:{read:async()=>deck},root:tmpdir(),recent:[],requireAsset:async name=>name,
    probe:async()=>({streams:[{codec_type:'audio',duration:4}]})});
  const missing=await run();
  assert.deepEqual(missing.rows[0].errors,['visual']);
  assert.equal(missing.rows[0].mode,'board');
  assert.deepEqual((await run({2:'Revised'})).rows[0].errors,['slide','visual']);
});

test('an animation-only revision keeps the approved take; changed speech cannot reuse it',()=>{
  const actor='a-ab1234567890abcd.mp4';
  const quality={rows:{'01':{selected:1,attempts:[{n:1,rawAsset:actor}]}}};
  const previous=plan(base);
  assert.deepEqual(validateReuse(previous,plan(overlay),quality),[actor]);
  assert.deepEqual(validateReuse(plan(overlay),previous,quality),[actor]);
  assert.deepEqual(validateReuse(plan(board),plan({...board,animationHtml:'h-1111111111111111.html'}),{}),['']);
  assert.throws(()=>validateReuse(previous,plan({...overlay,text:'Different narration.'}),quality),
    {uiId:'jobs.reuseMismatch'});
});
