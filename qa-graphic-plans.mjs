import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
import {bindScenes,editScene,makeDraft} from './agent-scene.mjs';
import {normalizePlan,PROFILE} from './profile.mjs';
import {checkGraphic,validateStudioEvidence} from './presentation-plan.mjs';
import {VISUAL_TEMPLATES} from './dist/presentation-options.js';
import {GRAPHIC_KINDS,normalizeGraphic} from './dist/graphic-options.js';
import {visualReview,visualIntent,creativeGuide} from './native-director.mjs';
import {directorService} from './director.mjs';
import {ff} from './render.mjs';
import {directPlan} from './director-plan.mjs';
import {validate,publicDirectorScene} from './agent-contract.mjs';

const ctx={lang:'zh',graphics:()=>1};
test('explainer direction is advisory: preserve host, overlay and board choices and identify what will actually render',async()=>{
  const scenes=['host','overlay','board','host'].map((kind,i)=>({
    kind,text:['你听到这段停顿了吗？','一条线在最后一个字停下。','看两种不同的节奏。','现在再听一次。'][i],
    title:kind==='host'?'':'节奏',motion:'steady',body:'',source:'',graphic:null,directorBrief:'停顿时留白。'
  }));
  const script=scenes.map(s=>s.text).join('');
  const plan=await directPlan({script,language:'zh'},async(_r,_i,spec)=>{
    assert.ok(spec.instructions.includes(visualIntent('en')));
    return {text:JSON.stringify({concept:'停顿',scenes})};
  });
  assert.equal(plan.scenes.map(s=>s.text).join(''),script);
  const draft={mode:'lecture',stage:'studio',profile:PROFILE.id};
  await bindScenes(ctx,'explainer',draft,{scenes:plan.scenes.map(publicDirectorScene)});
  const before=structuredClone(draft);
  for(const lang of ['zh','en']){
    assert.ok(creativeGuide(lang).planning.some(line=>line.includes(visualIntent(lang))));
    assert.ok(!creativeGuide(lang,'presentation').planning.some(line=>line.includes(visualIntent(lang))));
    const {rows}=visualReview(draft,lang).visualReview;
    assert.deepEqual(rows.map(r=>r.role),scenes.map(s=>s.kind));
    assert.deepEqual(rows.map(r=>r.source),['presenter','text-card','text-card','presenter']);
    assert.equal(/\p{Script=Han}/u.test(rows[0].notice),lang==='zh');
    assert.equal(visualReview(draft,lang,[2]).visualReview.rows.length,1);
    assert.deepEqual(visualReview({mode:'talk',scenes:[{layout:'host'}]},lang),{});
  }
  assert.deepEqual(draft,before);
  assert.deepEqual(normalizePlan(draft).scenes.map(s=>s.explainerKind),scenes.map(s=>s.kind));
});
test('web AI director mixes original motion with typed diagrams without rewriting the script',async()=>{
  const scenes=['伞骨围绕固定铰点转动，滑套一动，撑杆就把伞骨推开。','操作只有三步，松开束带，推起滑套，再检查锁扣。'].map((text,i)=>({
    kind:i?'overlay':'board',title:i?'打开雨伞':'连杆怎样转动',text,body:'',source:'',motion:'steady',
    directorBrief:i?'三个步骤依次出现。':'滑套上移，铰点转动。',graphic:i?{kind:'steps',unit:'',summary:'',animation:'reveal',
      items:['解开束带','推起滑套','检查锁扣'].map(label=>({label,value:''}))}:null}));
  const result=await directPlan({script:scenes.map(s=>s.text).join(''),language:'zh'},async(_r,_i,spec)=>{
    assert.ok(spec.schema.properties.scenes.items.properties.graphic);
    return {text:JSON.stringify({concept:'观察开伞',scenes})};
  });
  assert.equal(result.scenes[0].graphic,undefined);
  assert.equal(result.scenes[1].graphic.title,'打开雨伞');
  assert.equal(result.scenes[1].graphic.items.length,3);
  const editable=result.scenes.map(publicDirectorScene);
  assert.ok(!('chartVersion' in editable[1].graphic));
  validate('create',{scenes:editable,type:'explainer',consent:true,anchorApproved:true,title:'开伞演示'});
});
const graph=(kind='flow')=>({kind,title:'任务流程',summary:'',unit:'',animation:'reveal',
  items:['查询','预订','通知'].slice(0,kind==='number'?1:3).map((label,i)=>({label,value:['20','30','50'][i]}))});
const plan=async (g,style,client=ctx)=>{
  const d={profile:PROFILE.id,mode:'lecture',stage:'studio',graphicStyle:style};
  const input={scenes:[{kind:'board',title:'任务流程',text:'先查一下餐厅有没有空位，预订座位后再通知大家。',body:'先查空位，再预订，最后通知。',
    ...(g?{graphic:g}:{}),directorBrief:'三个步骤用箭头连起来。'}]};
  await bindScenes(client,'explainer',d,input);
  return d;
};
test('every graphic survives agent → explainer → render plan, independent of style',async()=>{
  assert.equal(GRAPHIC_KINDS.length,14);
  for(const {id} of VISUAL_TEMPLATES)for(const kind of GRAPHIC_KINDS){
    const g=graph(kind),draft=await plan(g,id);
    const first=normalizePlan(draft),again=normalizePlan(first);
    assert.deepEqual(first.scenes[0].graphic,{...checkGraphic(g),...(kind==='card'?{explicit:true}:{})});
    assert.deepEqual(again.scenes[0].graphic,first.scenes[0].graphic);
  }
});
test('plain text stays usable, art direction alone is not an animation and custom artwork wins',async()=>{
  const d=await plan();
  const review=()=>visualReview(d,'en').visualReview.rows[0];
  assert.equal(review().source,'text-card');
  assert.ok(review().notice);
  await editScene(ctx,{type:'explainer',draft:d},0,{graphic:graph('steps')});
  assert.deepEqual(review().labels,['查询','预订','通知']);
  assert.equal(normalizePlan(d).scenes[0].graphic.kind,'steps');
  d.scenes[0].animationHtml='h-0123456789abcdef.html';
  assert.equal(review().source,'html');
  assert.equal(d.scenes[0].graphic.kind,'steps');
  await assert.rejects(plan(graph(),undefined,{...ctx,graphics:()=>0}));
  await assert.rejects(makeDraft({...ctx,graphics:()=>0},{type:'explainer',scenes:[{graphic:graph()}]}),/不支持此图解/u);
  await assert.rejects(plan(graph('unknown')));
});
test('typed diagrams and PPT evidence: bad data never quietly becomes a card',()=>{
  assert.throws(()=>normalizeGraphic({...graph('pie'),unit:'%',items:graph().items.slice(0,2)}));
  assert.throws(()=>normalizeGraphic({...graph('line'),items:graph().items.map(x=>({...x,value:'x'}))}));
  assert.throws(()=>normalizeGraphic({...graph('org'),items:Array(5).fill({label:'F'})}));
  assert.throws(()=>normalizeGraphic({...graph('progress'),items:[{label:'F',value:'110'}]}));
  const scene={text:'检查进度。',pages:[1],evidence:[{page:1,quote:'三项进度'}],graphic:{...graph('progress'),unit:'%'}};
  const deck={pages:[{n:1,text:'三项进度：20%、30%、50%。'}]};
  validateStudioEvidence(scene,deck);
  scene.graphic.items[0].value='25';
  assert.throws(()=>validateStudioEvidence(scene,deck));
  assert.throws(()=>validateStudioEvidence(scene,deck,{1:'三项进度：25元、30元、50元。'}));
});

if(process.env.AVATAR_QA_BROWSER&&process.env.AVATAR_QA_PUPPETEER){
  process.env.AVATAR_HYPERFRAMES_BROWSER=process.env.AVATAR_QA_BROWSER;
  process.env.AVATAR_HTML_PUPPETEER=process.env.AVATAR_QA_PUPPETEER;
  test('real built-in graphic rehearsal: approved audio, local MP4 and review sheet, no AI turn',async t=>{
    const root=await mkdtemp(join(tmpdir(),'bubu-test-graphic-'));
    t.after(()=>rm(root,{recursive:true,force:true,maxRetries:3}));
    const out=join(root,'animation-previews');
    await mkdir(out);await mkdir(join(root,'animations'));
    const draft=await plan(graph('org'),VISUAL_TEMPLATES[0].id);
    Object.assign(draft,{consent:true,captions:false,aiLabel:false});
    const s=draft.scenes[0],audio='a-0123456789abcdef.wav',path=join(root,audio);
    await ff(root,['-f','lavfi','-i','sine=frequency=440:duration=3','-ar','48000',audio]);
    Object.assign(s,{audio,language:'zh',audioApproval:{asset:audio,text:s.text,language:'zh'}});
    const p={id:'p-'+'2'.repeat(24),rev:3,type:'explainer',draft};
    const run=directorService({root,projects:{read:async()=>structuredClone(p)},
      requireAsset:async name=>{assert.equal(name,audio);return path;},turn:()=>assert.fail('No model for built-in diagrams')});
    const request={projectId:p.id,rev:3,scene:1,frames:true};
    const result=await run('graphic',request);
    assert.equal(result.kind,'org');assert.equal(result.count,3);
    assert.equal(result.stillPresenter,false);
    for(const file of [result.sheet,basename(result.url)])assert.ok((await stat(join(out,file))).size>500);
    await assert.rejects(run('graphic',{...request,rev:2}));
    s.animationHtml='h-0123456789abcdef.html';
    await assert.rejects(run('graphic',request));
  });
}
