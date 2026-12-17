import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PROFILE,normalizePlan} from './profile.mjs';
import {starter} from './dist/first-project.js';
import {presenterFingerprint,takeFingerprint} from './dist/edit-state.js';
import {EDITORIAL_STYLE as graphicStyle,FOLIO_STYLE,usesNativeGraphics} from './dist/presentation-options.js';
import {boardPage} from './editorial-board.mjs';
import {folioBoardPage} from './folio-board.mjs';
import {folioLayerPage} from './folio-layer.mjs';
import {calloutModel,calloutPage} from './editorial-layer.mjs';
import {editorialGraphic,editorialLayer} from './editorial-render.mjs';
import {fitInsideSlot} from './presentation-layout.mjs';
import {graphicTake} from './presentation-render.mjs';
import {probe} from './render.mjs';

const left={safe:true,w:322,h:200,x:30,y:62,side:'left'},right={...left,x:928,side:'right'};
const graphic={kind:'card',title:'剪辑',items:[{label:'剪辑'},{label:'念错一句'},{label:'复用原片'}],animation:'reveal'};
const scene={graphic,captionTrack:{cues:[{text:'念错一句。',start:1360,end:3000},{text:'复用原片',start:5190,end:6800}]}};

test('editorial template follows new bilingual starter but never changes the approved presenter or old snapshots',async()=>{
  assert.equal(FOLIO_STYLE,'folio-v2');
  assert.equal(graphicStyle,'editorial-v1');
  assert.equal(usesNativeGraphics(FOLIO_STYLE),true);
  assert.equal(usesNativeGraphics(graphicStyle),true);
  assert.equal(usesNativeGraphics(undefined),false);
  assert.equal(usesNativeGraphics('unknown'),false);
  const original={mode:'lecture',stage:'studio'},sample={text:'V1',layout:'board'};
  assert.equal(takeFingerprint(original,sample),'b8c7b373');
  assert.equal(takeFingerprint({...original,graphicStyle},sample),'8ff37fb2');
  for(const lang of ['en','zh']){
    const fresh=starter(()=>({profile:PROFILE.id,stage:'studio',scenes:[{}]}),lang);
    const v1={...fresh,graphicStyle};
    const old={...fresh};delete old.graphicStyle;
    const item=fresh.scenes[1];
    assert.equal(normalizePlan(fresh).graphicStyle,FOLIO_STYLE);
    assert.equal(normalizePlan(v1).graphicStyle,graphicStyle);
    assert.equal(normalizePlan(old).graphicStyle,undefined);
    assert.equal(presenterFingerprint(fresh,item),presenterFingerprint(old,item));
    assert.equal(presenterFingerprint(fresh,item),presenterFingerprint(v1,item));
    assert.notEqual(takeFingerprint(fresh,item),takeFingerprint(old,item));
    assert.notEqual(takeFingerprint(fresh,item),takeFingerprint(v1,item));
    assert.equal(await editorialGraphic(normalizePlan(old).scenes[2].graphic,'unused',2),false);
  }
});
test('uses safe space only, skips duplicate heading, follows caption timing and preserves values',()=>{
  const m=calloutModel(scene,{left,right},8);
  assert.equal(m.family,'edit');assert.equal(m.notes.length,3);
  assert.deepEqual(m.notes.map(n=>n.at.toFixed(2)),['0.00','1.22','5.05']);
  assert.equal(calloutModel(scene,{left:{...left,safe:false}},8),null);
  assert.equal(calloutModel(scene,{right},8).slots.length,1);
  const bars={kind:'bars',title:'Results',unit:'%',items:[{label:'X',value:'15'},{label:'Y',value:'30'}]};
  const data=calloutModel({graphic:bars},{left,right},8);
  assert.equal(data.notes[1].ratio,.5);assert.equal(data.notes[1].value,'15%');
  assert.equal(calloutPage(data).height,262);
});
test('labels are serialized as text, never interpolated as executable markup',()=>{
  const g={...graphic,title:'</script><script>alert(1)</script>'};
  const model=calloutModel({graphic:g},{left},6);
  for(const html of [boardPage(g),folioBoardPage(g),calloutPage(model).html,folioLayerPage(model).html]){
    assert.equal(html.match(/<\/script>/gu).length,1);assert.ok(!html.includes(g.title));
  }
});
test('Folio keeps one safe margin usable, preserves data layers, and has no external media dependencies',()=>{
  const m=calloutModel(scene,{right},8),page=folioLayerPage(m);
  assert.equal(page.height,262);
  assert.doesNotMatch(page.html,/https?:|<img\b|<video\b|Math\.random\(/i);
  assert.match(page.html,/念错一句/);
  assert.match(page.html,/复用原片/);
  for(const kind of ['compare','number','bars','diagram','flow']){
    const data={...m,kind};
    assert.deepEqual(folioLayerPage(data),calloutPage(data));
  }
});
test('Folio exports the real transparent track and an opaque bilingual web-text board', {skip:!process.env.AVATAR_QA_BROWSER,timeout:90000},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-folio-'));
  const g={graphicStyle:FOLIO_STYLE,kind:'source',title:'一个问题 / One question',summary:'Write an outline. Explain the idea.',animation:'still'};
  assert.ok(await editorialGraphic(g,join(dir,'page-1.png'),1,true));
  const layer=await editorialLayer(scene,{left,right},.5,FOLIO_STYLE);
  try{
    const a=(await probe(dir,layer.path,true)).streams[0];
    assert.deepEqual([a.width,a.height,a.pix_fmt,a.nb_read_frames],[1280,262,'argb','12']);
  }finally{await layer?.close();}
});
test('a tall inset stays centered inside the measured safe zone without broad mattes',()=>{
  const slot={...left,w:372,h:350},f=fitInsideSlot(slot,9/16);
  assert.equal(f.h,350);assert.equal(f.w,196);
  assert.equal(f.x+f.w/2,slot.x+slot.w/2);assert.equal(f.y,slot.y);
  assert.equal(fitInsideSlot(null,9/16),null);
});
test('offline template engine makes real PNG, H.264 chart and transparent callout frames', {skip:!process.env.AVATAR_QA_BROWSER,timeout:90000},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-editorial-'));
  const g={graphicStyle,kind:'bars',title:'Examples',unit:'%',animation:'reveal',items:[{label:'A',value:'10'},{label:'B',value:'20'}]};
  const poster=join(dir,'page-1.png');
  assert.ok(await editorialGraphic({...g,kind:'source',summary:'Example A. Example B.'},poster,1,true));
  const png=await readFile(poster);assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1280,720]);
  const file=await graphicTake(dir,g,12,'take-01'),v=(await probe(dir,file,true)).streams[0];
  assert.deepEqual([v.codec_name,v.nb_read_frames],['h264','12']);
  const layer=await editorialLayer(scene,{left,right},.5);
  try{
    const a=(await probe(dir,layer.path,true)).streams[0];
    assert.deepEqual([a.pix_fmt,a.nb_read_frames],['argb','12']);
  }finally{await layer?.close();}
});
