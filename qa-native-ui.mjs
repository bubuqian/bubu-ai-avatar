// Run with plain Node. No server, model, media, browser or live project.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeDirectorPreview,rehearsalRole,rehearsalReady,rehearsalStamp,verifyReceipt} from './dist/director-ui.js';
import {attachAnimationUI} from './dist/animation-ui.js';
import {editTimeline} from './dist/timeline-tools.js';
import {selectUiLanguage,t} from './dist/ui-language.js';

const fixture=()=>{
  const line={text:'Walk through the map.',language:'en'};
  const scene={...line,audio:'track.wav',audioApproval:{...line,asset:'track.wav'},layout:'layered',pages:[2],
    evidence:[{page:2,quote:'two routes'}],graphic:{kind:'compare',title:'Map',items:[{label:'A'},{label:'B'}]}};
  return {mode:'lecture',presentation:{mode:'studio',directorStyle:'map'},anchorApproved:true,anchor:'still.png',
    consent:true,scenes:[scene,{...structuredClone(scene),layout:'board'}]};
};
const asset='h-0123456789abcdef.html';
const receipt=()=>({url:'/animation-preview/preview-0123456789abcdef01234567.mp4',rounds:1,engine:'Agent',
  native:true,reviewed:false,media:{animationHtml:asset,animationMeta:{asset,name:'Agent · 1.html',duration:4},
    animation:{start:0,end:null,fit:'hold',layer:'transparent'}}});

test('only sourced studio boards and layers opt in; existing explainer rules and fixed slides stay intact',()=>{
  const d=fixture(),[layer,board]=d.scenes;
  assert.equal(rehearsalRole(d,layer),'overlay');
  assert.equal(rehearsalRole(d,board),'board');
  for(const mode of ['slides','presenter','side-by-side','vertical','director']){
    const fixed={...d,presentation:{mode}};
    assert.equal(rehearsalRole(fixed,layer),'');
    assert.equal(rehearsalRole(fixed,board),'');
  }
  for(const patch of [{pages:[2,3]},{evidence:[]},{broll:'slide.png'},{layout:'split'},{graphic:{kind:'original'}}])
    assert.equal(rehearsalReady(d,{...board,...patch}),false);
  assert.equal(rehearsalReady({...d,anchor:''},board),true);
  assert.equal(rehearsalReady({...d,anchor:''},layer),false);
  assert.equal(rehearsalReady({...d,consent:false},board),false);
  assert.equal(rehearsalReady(d,{...board,text:'New narration.'}),false);
  const x={...d,presentation:undefined,explainer:{}};
  for(const role of ['overlay','board','host'])assert.equal(rehearsalReady(x,{...layer,explainerKind:role}),role!=='host');
});

test('stale visual context, mismatched alpha and non-local preview cannot enter a studio shot',()=>{
  const d=fixture(),key=rehearsalStamp(d,d.scenes[0]);
  for(const mutate of [
    f=>f.scenes[0].graphic.title='Other',f=>f.scenes[0].evidence[0].quote='New fact',f=>f.presentation.directorStyle='new',
    f=>f.scenes.reverse(),f=>f.scenes[0].audio='new.wav',f=>f.deckWork={pageNotes:{2:'CORRECTION'}}
  ]){
    const f=structuredClone(d),layer=f.scenes[0];mutate(f);
    assert.notEqual(rehearsalStamp(f,layer),key);
  }
  assert.doesNotThrow(()=>verifyReceipt(receipt(),'overlay'));
  assert.throws(()=>verifyReceipt(receipt(),'board'));
  assert.throws(()=>verifyReceipt({...receipt(),url:'https://example.invalid/preview.mp4'},'overlay'));
});

test('timeline prevents accidental retargeting and split duplication; new shots retain source references',()=>{
  const d=fixture();Object.assign(d.scenes[0],receipt().media);
  assert.equal(editTimeline(d,'presentation',[0,1],'layout','board').problem,'studioLayout');
  assert.equal(editTimeline(d,'presentation',[0],'split',4).problem,'studioSplit');
  const added=editTimeline(d,'presentation',[0],'after').scenes[1];
  assert.deepEqual(added.evidence,d.scenes[0].evidence);assert.notEqual(added.evidence,d.scenes[0].evidence);
  assert.equal(added.animationHtml,undefined);
  assert.equal(editTimeline(d,'presentation',[1],'layout','host').problem,undefined);
});

// A deliberately small control tree for exercising real event handlers offline.
function harness(context,lang){
  selectUiLanguage(lang,{remember:false});
  const nodes=[],confirmations=[];
  const make=tag=>{
    const el={tag,childNodes:[],dataset:{},style:{},classList:{toggle(){}},value:'',hidden:false,
      append(...items){for(const child of items)this.appendChild(child);},
      appendChild(child){this.childNodes.push(child);child.parentNode=this;return child;},
      after(){},insertBefore(child){this.append(child);},setAttribute(){},removeAttribute(){},checkValidity(){return true;},
      pause(){},load(){},remove(){},replaceChildren(...items){this.childNodes=[];this.append(...items);},
      get options(){return this.childNodes;},get valueAsNumber(){return Number(this.value);},
      get textContent(){return this.childNodes.map(n=>n.data??n.textContent).join('');},
      set textContent(v){this.replaceChildren({nodeType:3,data:v});}};
    nodes.push(el);return el;
  };
  const get=id=>nodes.find(el=>el.id===id);
  const document={createElement:make,getElementById:get,createTextNode:data=>({nodeType:3,data}),
    addEventListener(){},removeEventListener(){}};
  for(const id of ['scene-timeline','manuscript-film'])make('div').id=id;
  const globals={document,Node:{TEXT_NODE:3},Option:function(label,value){return {...make('option'),value,label};},
    confirm:text=>{confirmations.push(text);return true;}};
  for(const [key,value] of Object.entries(globals)){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    context.after(()=>{if(original)Object.defineProperty(globalThis,key,original);else delete globalThis[key];});
  }
  return {nodes,get,make,confirmations};
}

test('web director carries the applied style and checks revision while a storyboard is being rehearsed',async context=>{
  const {get}=harness(context,'en');
  const d=fixture(),calls=[];
  let revision=3,stale=false,index=0;
  const panel=makeDirectorPreview({getData:()=>d,getIndex:()=>index,getProject:()=>({id:'p',rev:revision}),
    active:()=>true,provider:()=>({provider:'codex',revision:2}),locked:()=>false,flush:async()=>{},onDirecting(){},
    request:async (url,body)=>{
      calls.push({url,body});if(stale)revision++;
      const candidate=receipt();
      delete candidate.native;candidate.engine='Director';candidate.reviewed=true;
      candidate.media.animationMeta.name='AI Director · '+body.scene+'.html';
      if(body.scene===2)delete candidate.media.animation.layer;
      return candidate;
    },onMedia(){}});
  panel.restore();panel.sync();assert.equal(calls.length,0);
  const run=get('director-preview');
  assert.equal(run.disabled,false);await run.onclick();
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/api/director/preview');
  assert.equal(calls[0].body.style,'map');assert.equal(calls[0].body.vision,false);
  assert.equal(get('director-adopt').disabled,false);
  index=1;panel.sync();stale=true;await run.onclick();
  assert.equal(get('director-adopt').hidden,true);
  stale=false;await run.onclick();
  assert.equal(calls[2].body.scene,2);
  assert.equal(get('director-adopt').disabled,false);
  assert(d.scenes.every(s=>!s.animationHtml),'previews cannot overwrite timeline graphics');
});

test('studio upload never accepts video and always applies alpha only on presenter layers',async context=>{
  const {nodes,make}=harness(context,'zh');
  const d=fixture();
  for(const s of d.scenes){
    let count=0;
    const ui=attachAnimationUI({root:make('div'),scene:s,studioRole:rehearsalRole(d,s),t,
      request:async url=>{assert.equal(url,'/api/animations/html');count++;return {asset,meta:{duration:3}};},onChange(){}});
    const picker=nodes.findLast(n=>n.type==='file');
    picker.files=[{name:'unsupported.mp4'}];await picker.onchange();
    assert.equal(count,0);assert.equal(s.animation,undefined);
    picker.files=[{name:'art.html',text:async()=>'<div>Art</div>'}];await picker.onchange();
    assert.equal(count,1);assert.equal(s.animationHtml,asset);
    assert.equal(s.animation.layer,s.layout==='layered'?'transparent':undefined);
    assert.equal(s.graphic.title,'Map');
    ui.destroy();
  }
});

for(const lang of ['zh','en'])test('Agent recovery → explicit adoption → trim → restore, no configured model · '+lang,async context=>{
  const {nodes,get,make,confirmations}=harness(context,lang);
  const d=fixture(),[layer]=d.scenes,original=structuredClone(layer),calls=[];
  let index=0,backup,edits=0;
  const panel=makeDirectorPreview({getData:()=>d,getIndex:()=>index,getProject:()=>({id:'p',rev:2}),
    active:()=>true,provider:()=>({provider:'rules',revision:1}),locked:()=>false,flush:async()=>{},onDirecting(){},
    request:async url=>{calls.push(url);return {candidate:receipt()};},onMedia:old=>{backup=old;}});
  panel.restore();panel.sync();
  assert.equal(get('director-preview').disabled,true);
  assert.equal(get('director-recover').disabled,false);
  assert.equal(get('director-continue').parentNode.hidden,true);
  assert.equal(calls.length,0);
  await get('director-recover').onclick();
  assert.deepEqual(calls,['/api/director/latest']);
  assert.equal(get('director-prior').parentNode.hidden,true);
  assert.equal(get('director-adopt').disabled,false);
  assert.equal(layer.animationHtml,undefined);
  index=1;panel.sync();assert.equal(get('director-adopt').hidden,true);
  index=0;panel.sync();get('director-adopt').onclick();
  assert.equal(layer.animationHtml,asset);
  assert.equal(confirmations.length,1);
  assert.match(confirmations[0],lang==='en'?/Manual verification/:/人工复核/u);
  assert.deepEqual(backup.scenes[0],original);
  assert.deepEqual(layer.graphic,original.graphic);
  const ui=attachAnimationUI({root:make('div'),scene:layer,studioRole:'overlay',t,onChange:()=>edits++});
  assert.equal(nodes.find(el=>el.type==='file').accept,'.html,.htm');
  const at=nodes.find(el=>el.dataset.animation==='at');
  at.value='.5';at.onchange();
  assert.equal(layer.animation.layer,'transparent');assert.equal(layer.animation.at,.5);
  const restore=nodes.find(el=>el.tag==='button'&&el.textContent===(lang==='en'?'Restore original graphic':'恢复原图解'));
  restore.onclick();ui.destroy();
  assert.equal(edits,2);assert.equal(confirmations.length,2);
  assert.deepEqual(layer,{...original,broll:''});
  assert.deepEqual(calls,['/api/director/latest']);
});
