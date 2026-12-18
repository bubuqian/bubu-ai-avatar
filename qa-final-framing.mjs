import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {portraitPreview,previewPlan} from './portrait-preview.mjs';
import {normalizeAnchorFraming as framing} from './dist/anchor-options.js';
import {cameraWindow} from './presentation-layout.mjs';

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
