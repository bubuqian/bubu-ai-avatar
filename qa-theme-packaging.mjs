import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PROFILE,normalizePlan} from './profile.mjs';
import {presenterFingerprint,takeFingerprint} from './dist/edit-state.js';
import {starter} from './dist/first-project.js';
import {VISUAL_TEMPLATES,PRESENTATION_COMPOSITION,PRESENTATION_VERSION} from './dist/presentation-options.js';
import {framedPreview,packagePage,showTheme,themedSplit,themeCaption} from './theme-packaging.mjs';
import {renderScene,probe,ff} from './render.mjs';
import {verticalSlots} from './presentation-layout.mjs';

test('theme scope is a versioned post-only choice, not a new presenter or a change to older recipes',()=>{
  const draft=starter(()=>({profile:PROFILE.id,stage:'studio',scenes:[{}]}),'en');
  const themed={...draft,themeScope:'show'},scene=draft.scenes[1];
  assert.deepEqual(normalizePlan(draft),normalizePlan({...draft,themeScope:'graphics'}));
  assert.equal(normalizePlan(themed).themeVersion,'bubu-theme@1');
  assert.equal(showTheme(draft),undefined);
  assert.equal(showTheme({...themed,graphicStyle:'unknown'}),undefined);
  assert.equal(presenterFingerprint(draft,scene),presenterFingerprint(themed,scene));
  assert.notEqual(takeFingerprint(draft,scene),takeFingerprint(themed,scene));
  for(const style of VISUAL_TEMPLATES){
    assert.equal(showTheme({...themed,graphicStyle:style.id}),style);
    assert.match(themeCaption(style),/1c&H[A-F0-9]{6}&/);
    assert.match(themeCaption(style,true,true),/3c&H[A-F0-9]{6}&/);
    const sample=framedPreview(style.id,'en');
    assert.doesNotMatch(sample,/data:image|https?:|<iframe|fetch\(/);
  }
  assert.equal(framedPreview('../../local-data'),undefined);
  const split=themedSplit(1920,1080,'right');
  assert.equal(split.presenter.x,656);assert.equal(split.slide.x,24);
  assert.equal(split.slide.w,split.presenter.w);
  assert.equal(themedSplit(600,1200,'left').slide.h,450);
  const item={id:'01',layout:'split',pageHeading:'</script><img src=x>',pages:[3]};
  const {html}=packagePage(themed,item,'split',split);
  assert.equal(html.match(/<script>/g).length,1);
  assert.doesNotMatch(html,/<img src/);
  assert.equal(packagePage(draft,item,'split',split),undefined);
});

test('real shot export: slide, speaker, framing and caption band keep exact frame counts in every deck layout',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:105000},async()=>{
  const root=await mkdtemp(join(tmpdir(),'bubu-theme-qa-'));
  await ff(root,['-f','lavfi','-i','color=red:s=1024x768:r=24:d=1','-c:v','libx264','-preset','ultrafast','-threads','1','host.mp4']);
  await ff(root,['-f','lavfi','-i','color=blue:s=640x360','-frames:v','1','deck.png']);
  await ff(root,['-f','lavfi','-i','sine=f=440:d=1:r=48000','audio.wav']);
  const project={mode:'lecture',profile:PROFILE.id,themeScope:'show',graphicStyle:'glass-v1',aiLabel:true,captions:true,
    presentation:{version:PRESENTATION_VERSION,mode:'director'},presentationComposition:PRESENTATION_COMPOSITION};
  const options={
    pip:{x:1104,y:462,d:154,paper:'white',crop:{span:380,x:322,y:82}},
    host:{cam:{width:1024,height:576,x:0,y:80},slot:{x:30,y:62,w:320,h:180}},
    split:{},stack:verticalSlots(640,360),board:{}
  };
  for(const [i,[layout,savedLayout]] of Object.entries(options).entries()){
    const scene={id:'0'+(i+1),text:'原始内容',language:'zh',layout,pages:[1],pageHeading:'季度进展',broll:'deck.png',avatar:'host.mp4'};
    const stack=layout==='stack',plan={...project,outputFormat:stack?'portrait':'landscape',scenes:[scene]};
    const file=await renderScene(root,scene,plan,{frames:24,seconds:1,aligned:'audio.wav'},{savedLayout});
    const {streams}=await probe(root,file,true);
    const video=streams.find(s=>s.codec_type==='video');
    assert.deepEqual([video.width,video.height,video.nb_read_frames],stack?[720,1280,'24']:[1280,720,'24']);
    assert.ok(streams.find(s=>s.codec_type==='audio'));
    if(layout==='split'){
      const rgb=(await ff(root,['-ss','0.90','-i',file,'-vf','crop=2:2:638:108,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      assert.ok(rgb[1]>130,'Mint chrome should still be visible after its entrance');
    }
  }
});
