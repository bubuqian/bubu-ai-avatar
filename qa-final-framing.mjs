import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {portraitPreview,previewPlan} from './portrait-preview.mjs';
import {normalizeAnchorFraming as framing} from './dist/anchor-options.js';
import {cameraWindow} from './presentation-layout.mjs';
import {nativePhotoSize,nativeVideoSize,nativeWindow,frameAspect,anchorAspect,projectFrameTarget} from './dist/output-options.js';
import {videoGraph,imageGraph} from './comfy.mjs';
import {normalizePlan,PROFILE} from './profile.mjs';
import {samePresenter} from './reuse.mjs';

test('Camera, model and final visible area agree, old 4:3 snapshots remain unchanged',()=>{
  const scene={layout:'host',motion:'steady',text:'We can test this together.',language:'en'};
  const base={profile:PROFILE.id,mode:'talk',stage:'studio',scenes:[scene]};
  for(const [format,aspect] of [['wide','16:9'],['portrait','9:16'],[undefined,'4:3']]){
    const plan=normalizePlan({...base,outputFormat:format,nativeAspect:aspect});
    const target=projectFrameTarget(plan),details=framing({shot:'half',target,aspect});
    const area=nativeWindow(aspect),video=nativeVideoSize(aspect),photo=nativePhotoSize(aspect);
    assert.equal(anchorAspect(photo.width,photo.height),aspect);
    assert.equal(frameAspect(target),aspect);
    assert.equal(area.width/area.height,photo.width/photo.height);
    assert(Math.abs(video.width*video.height/(1024*768)-1)<.012);
    assert.equal(video.width%32+video.height%32,0);
    const g=videoGraph({scene,image:'same.png',audio:'sample.wav',length:158,prefix:'test',tailAnchor:true,nativeAspect:plan.nativeAspect});
    assert.equal(g[136].inputs.width,video.width);
    assert.equal(g[136].inputs.height,video.height);
    assert.deepEqual(g[136].inputs.first_frame,g[136].inputs.last_frame);
    const still=imageGraph({photo:'p.png',stage:'studio',framing:details,prefix:'check'})[4].inputs;
    assert.equal(still.width,photo.width);assert.equal(still.height,photo.height);
    const display=previewPlan(details);
    assert(!display.blur);
    if(format){
      assert.deepEqual(display.window,{x:0,y:0,...photo});
      assert.equal(samePresenter(plan,scene,normalizePlan(base),scene),false);
      assert.throws(()=>normalizePlan({...base,nativeAspect:aspect}));
    }
  }
  assert.equal(normalizePlan({...base,outputFormat:'wide'}).nativeAspect,undefined);
  assert.throws(()=>framing({target:'wide',aspect:'9:16'}));
  assert.throws(()=>framing({target:'wide',aspect:'16:9',wideCropTop:10}));
});

test('Final framing preserves legacy shots, accepts ratios and rejects unsafe crops',()=>{
  assert.deepEqual(framing(),{shot:'medium',position:'center'});
  const face=[.16,.38,.43];
  assert.deepEqual(previewPlan(framing({target:'16:9'}),face).window,cameraWindow(face));
  assert.equal(framing({target:'stack',position:'left'}).position,'center');
  assert.equal(framing({target:'9:16',position:'left'}).align,'left');
  assert.equal(framing({target:'4:3'}).target,'native');
  for(const bad of [{zoom:116},{zoom:'92'},{target:'bad'},{target:'wide',wideCropTop:193},{target:'portrait',wideCropTop:2}]){
    assert.throws(()=>framing(bad));
  }
});
test('All delivery previews encode at final dimensions without replacing the anchor',async()=>{
  process.env.AVATAR_QC_NATIVE='1';
  const dir=await mkdtemp(join(tmpdir(),'avatar-frame-'));
  process.env.AVATAR_QC_PYTHON=join(dir,'no-face-engine');
  const file=join(import.meta.dirname,'dist','backdrops','study.webp');
  for(const target of ['lecture','pip','wide','native','stack','split','portrait']){
    const r=await portraitPreview(dir,file,framing({shot:'half',target}),{sourceLimited:true});
    const png=Buffer.from(r.image.split(',')[1],'base64');
    const size=target==='stack'||target==='portrait'?[720,1280]:target==='native'?[1024,768]:[1280,720];
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],size,target);
    assert.equal(r.tight,target!=='pip');
    assert.equal(r.approximate,['stack','split','pip','lecture'].includes(target));
  }
});
