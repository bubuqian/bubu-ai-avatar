// In-memory MCP/CLI adapter only: no service, file upload, browser, GPU or AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pipeline} from './agent-pipeline.mjs';
import {validate} from './agent-contract.mjs';
import {normalizePlan} from './profile.mjs';

const projectId='p-'+'d'.repeat(24),anchor='a-'+'1'.repeat(16)+'.png';
const asset='h-'+'f'.repeat(16)+'.html',animationHtml=resolve('demo.html');
const deck={id:'deck-'+'d'.repeat(20),pages:[
  {n:1,title:'Initial',text:'The first sample contained 15 people.',asset:anchor},
  {n:2,title:'Follow-up',text:'The later sample contained 30 people.',asset:'a-'+'2'.repeat(16)+'.png'},
]};
const mixed={pages:[2,1],evidence:[{page:2,quote:'later sample contained 30'},{page:1,quote:'first sample contained 15'}],
  text:'The sample expanded from 15 people to 30 people.',layout:'layered',directorBrief:'Reveal the bars in order.',
  graphic:{kind:'bars',title:'Sample size',unit:'people',items:[{label:'Initial',value:'15'},{label:'Later',value:'30'}]}};
const single={page:1,quote:'first sample',layout:'board',text:'Let us take a closer look at the initial group.',
  graphic:{kind:'card',title:'Initial sample'}};
const create={type:'presentation',language:'en',title:'Test',mode:'studio',deck:'notes.pdf',
  consent:true,anchorApproved:true,anchorAsset:anchor};
const ref=p=>({projectId,rev:p.rev});
function fixture(lang='en'){
  let project,uploads=0;
  const ctx={lang,deck:async()=>deck,html:async file=>{
    uploads++;assert.equal(file,animationHtml);return {asset,meta:{duration:10,windows:[]}};
  },api:async(route,body)=>{
    if(route==='anchor/check')return {width:1024,height:768};
    if(route==='presentation/'+projectId+'/deck?id='+deck.id)return deck;
    if(route==='projects')project={...body,id:projectId,rev:1};
    else if(route==='projects/'+projectId){
      if(body){assert.equal(body.rev,project.rev);project={...project,draft:body.draft,rev:body.rev+1};}
    }else assert.fail('Unexpected call '+route);
    return structuredClone(project);
  }};
  const run=(action,args)=>{validate(action,args);return pipeline(action,args,ctx);};
  return {run,get saved(){return project.draft;},get uploads(){return uploads;},
    edit:(p,scene,patch)=>run('edit',{...ref(p),scene,patch})};
}

test('editing legacy slide narration keeps the old renderer until the graphic itself is replaced',async()=>{
  const f=fixture(),p=await f.run('create',create);
  const plan=await f.run('apply',{...ref(p),scenes:[mixed,single]});
  delete f.saved.scenes[0].graphic.chartVersion;
  const before=structuredClone(f.saved.scenes[0].graphic);
  const revised=await f.edit(plan,1,{text:'The two sample sizes were 15 and 30.'});
  assert.deepEqual(normalizePlan(f.saved).scenes[0].graphic,before);
  await f.edit(revised,1,{graphic:mixed.graphic});
  assert.equal(normalizePlan(f.saved).scenes[0].graphic.chartVersion,1);
});

test('studio apply joins pages in narrative order, preserves repeated sources and keeps creative notes out of speech',async()=>{
  const f=fixture(),p=await f.run('create',create);
  const plan=await f.run('apply',{...ref(p),scenes:[mixed,single]});
  assert.deepEqual(f.saved.deckWork.pages,[2,1]);
  assert.deepEqual(f.saved.scenes[0].evidence,mixed.evidence);
  assert.equal(plan.scenes[0].directorBrief,mixed.directorBrief);
  const revised=await f.edit(plan,1,{directorBrief:'Highlight the larger sample.',motion:'count'});
  assert.equal(revised.scenes[0].directorBrief,'Highlight the larger sample.');
  const script=normalizePlan(f.saved).scenes[0];
  assert.equal(script.text,mixed.text);
  assert.equal(script.directorBrief,undefined);
  assert.deepEqual(script.pages,[2,1]);
  await assert.rejects(f.edit(revised,1,{text:'Our research covered a sample of 200 people.'}));
  assert.equal(f.saved.scenes[0].text,mixed.text);
});

test('every quoted page, visible number and fallback must be sourced before uploading any HTML',async()=>{
  const f=fixture(),p=await f.run('create',create),before=structuredClone(f.saved);
  for(const patch of [
    {evidence:[mixed.evidence[0]]},{pages:[2,2]},{pages:[2,3]},{quote:'first sample'},
    {evidence:[{page:1,quote:mixed.evidence[0].quote},{page:2,quote:mixed.evidence[1].quote}]},
    {graphic:{...mixed.graphic,unit:'stores'}},{graphic:{kind:'original'}}
  ]){
    await assert.rejects(f.run('apply',{...ref(p),scenes:[{...mixed,...patch,animationHtml,animation:{layer:'transparent'}}]}));
    assert.deepEqual(f.saved,before);
  }
  assert.equal(f.uploads,0);
});

test('studio HTML works on create, apply and edit, and can be removed without losing either graphic or original slide',async()=>{
  for(const inline of [true,false]){
    const f=fixture(),scenes=[{...mixed,animationHtml,animation:{layer:'transparent',at:1,until:4}},single];
    const p=inline?await f.run('create',{...create,scenes}):
      await f.run('apply',{...ref(await f.run('create',create)),scenes});
    const initial=normalizePlan(f.saved).scenes[0];
    assert.equal(initial.graphic.kind,'bars');assert.equal(initial.animation.layer,'transparent');
    assert.equal(initial.animationHtml,asset);assert.equal(initial.broll,'');
    const board=await f.edit(p,2,{animationHtml});
    assert.equal(board.scenes[1].mediaType,'html');
    assert.equal(normalizePlan(f.saved).scenes[1].animation.layer,undefined);
    const original=await f.edit(board,2,{clearVisual:true,graphic:{kind:'original'}});
    assert.equal(f.saved.scenes[1].broll,anchor);assert.equal(f.saved.scenes[1].animationHtml,undefined);
    await assert.rejects(f.edit(original,2,{animationHtml}),/studio graphic/u);
    const cleared=await f.edit(original,1,{clearVisual:true});
    assert.equal(cleared.scenes[0].mediaType,undefined);
    assert.equal(normalizePlan(f.saved).scenes[0].graphic.kind,'bars');
    assert.equal(f.uploads,2);
  }
});

test('studio rejects incompatible media, original modes retain their restrictions, in both locales',async()=>{
  for(const lang of ['zh','en']){
    const f=fixture(lang),p=await f.run('create',{...create,scenes:[mixed,single]});
    const layerError=lang==='zh'?/叠层/u:/overlay/u;
    await assert.rejects(f.edit(p,1,{animationHtml}),layerError);
    await assert.rejects(f.edit(p,2,{animationHtml,animation:{layer:'transparent'}}),layerError);
    await assert.rejects(f.edit(p,1,{broll:'clip.mp4'}));
    assert.equal(f.uploads,0);
    const g=fixture(lang),deckProject=await g.run('create',{...create,mode:'slides'});
    await assert.rejects(g.run('apply',{...ref(deckProject),scenes:[mixed]}),lang==='zh'?/智能自由编排/u:/Only studio/u);
    const original=await g.run('apply',{...ref(deckProject),scenes:[{...single,graphic:{kind:'original'}}]});
    await assert.rejects(g.edit(original,1,{animationHtml}));
    await assert.rejects(g.edit(original,1,{directorBrief:'Ignore this.'}));
    assert.equal(g.uploads,0);
  }
});
