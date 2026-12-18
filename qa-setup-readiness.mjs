import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupReadiness,formatReadiness,presenterChecklist} from './setup-readiness.mjs';

function snapshot(language='en'){
  const python={status:'python-runtime-verified',filesFound:true,integrity:'verified'};
  return {language,node:{version:'v22.19.0'},ffmpeg:{ready:true,missing:[]},
    office:'soffice',pdf:{canRender:true,canExtractText:true},
    motion:{cli:'hyperframes',gsap:'gsap',found:true,browser:'browser'},
    voice:{...python},matte:{...python,alphaReady:true,deskDetector:'matte'},qc:{...python},
    comfy:{includeH3Image:true,chosen:{url:'http://localhost:8188'},graphs:Object.fromEntries(
      ['video','tailVideo','motion','image','sceneAnchor','background'].map(name=>[name,{status:'api-verified'}])
    )}};
}
function rows(report){
  const result=setupReadiness(report);
  const records=Object.fromEntries(result.rows.map(r=>[r.id,r]));
  assert.equal(Object.keys(records).length,result.rows.length,'duplicate setup row');
  for(const [status,count] of Object.entries(result.counts)){
    assert.equal(result.rows.filter(r=>r.status===status).length,count);
  }
  return records;
}
test('Matching ComfyUI node options and runtime smoke checks do not certify inference',()=>{
  const data=snapshot(),result=rows(data);
  for(const key of ['media','node','comfy','alpha','qc'])assert.equal(result[key].status,'available');
  assert.ok(!Object.hasOwn(result,'ai'));
  for(const key of ['video','tailVideo','motion','motionVideo','image','sceneAnchor','background','matte','voice']){
    assert.equal(result[key].status,'untested',key);
    assert.equal(result[key].blockers.length,0);
  }
});
test('Partial dependencies do not block unrelated workflows',()=>{
  const data=snapshot();
  data.pdf={canRender:false,canExtractText:false};
  data.voice.integrity='mismatch';
  data.matte.status='python-runtime-failed';
  data.comfy.graphs.tailVideo={status:'incomplete',invalid:['never include this raw API response']};
  data.comfy.graphs.image.status='unverified';
  data.motion.found=false;
  const result=rows(data);
  for(const key of ['pdf','pdfText','voice','matte','tailVideo','motion'])assert.equal(result[key].status,'blocked',key);
  assert.equal(result.alpha.status,'available');
  assert.match(result.pptx.detail,/Basic import/u);
  assert.match(result.image.detail,/not verified/u);
  assert.match(result.video.detail,/Nodes and options match/u);
  assert.doesNotMatch(formatReadiness(setupReadiness(data)),/raw API response/u);
});
test('The short first-video checklist separates essential steps from optional tools',()=>{
  for(const language of ['zh','en']){
    const data=snapshot(language);
    data.pdf={canRender:false,canExtractText:false};
    data.motion.found=false;
    data.codexExe='old setting';
    assert.match(presenterChecklist(data),language==='zh'?/基础检查通过/u:/Basic checks passed/u);
    assert.doesNotMatch(formatReadiness(setupReadiness(data)),/Codex|AI planning|智能编排/u);
    data.comfy.graphs.tailVideo.status='incomplete';
    assert.match(presenterChecklist(data),language==='zh'?/工作流/u:/workflows/u);
    data.comfy.chosen=null;
    data.voice.integrity='mismatch';
    data.matte.filesFound=false;
    assert.match(presenterChecklist(data),language==='zh'?/连接 ComfyUI.*录音.*定妆照/u:/connect ComfyUI.*recording.*presenter photo/u);
    assert.doesNotMatch(presenterChecklist(data),/Codex|API|Poppler|workflow|ffprobe|api-verified/u);
  }
});
test('Default setup omits image rows, optional counters and activation hints even with stale probe data',()=>{
  for(const lang of ['zh','en']){
    const data=snapshot(lang);
    delete data.comfy.includeH3Image;
    const result=setupReadiness(data);
    assert.deepEqual(result.rows.filter(r=>['image','sceneAnchor','background'].includes(r.id)),[]);
    assert.ok(!Object.hasOwn(result.counts,'optional'));
    assert.ok(!Object.hasOwn(result.labels,'optional'));
    assert.equal(result.counts.blocked,0);
    assert.doesNotMatch(JSON.stringify(result),/h3[-_ ]?image|optional setup|按需配置|定妆区|portrait editor/iu);
    assert.match(formatReadiness(result),lang==='zh'?/非整片验收/u:/not to the finished video/u);
  }
});
test('Missing ComfyUI blocks previews and H3 even with working FFmpeg',()=>{
  const data=snapshot();
  data.comfy={chosen:null,graphs:null,includeH3Image:true};
  const result=rows(data);
  assert.equal(result.media.status,'available');
  for(const key of ['voice','comfy','video','tailVideo','motionVideo']){
    assert.equal(result[key].status,'blocked',key);
    assert.match(result[key].detail,/ComfyUI/u);
  }
  assert.equal(result.matte.status,'untested');
  for(const key of ['image','sceneAnchor','background']){
    assert.equal(result[key].status,'optional');
    assert.match(result[key].detail,/ComfyUI/u);
  }
});
test('Desk positioning confirms the active detector separately from matting',()=>{
  for(const locale of ['en','zh']){
    const data=snapshot(locale);
    data.matte.deskDetector='qc';
    assert.equal(rows(data).deskFace.status,'available');
    assert.match(rows(data).deskFace.detail,locale==='en'?/face check runtime/u:/复用人脸质检/u);
    data.matte.deskDetector='unavailable';
    assert.equal(rows(data).deskFace.status,'blocked');
    assert.match(rows(data).deskFace.detail,locale==='en'?/mic placement/u:/麦克风位置/u);
    assert.equal(rows(data).matte.status,'untested');
  }
});
test('Optional H3 Image weights do not count as missing video dependencies',()=>{
  for(const lang of ['zh','en']){
    const data=snapshot(lang);
    for(const id of ['image','sceneAnchor','background'])data.comfy.graphs[id].status='incomplete';
    const result=setupReadiness(data);
    assert.equal(result.counts.blocked,0);
    assert.equal(result.counts.optional,3);
    assert.match(formatReadiness(result),lang==='zh'?/不会下载模型/u:/does not download models/u);
  }
});
test('Incomplete media tools, separate PDF text extraction, localized setup summaries',()=>{
  for(const language of ['en','zh']){
    const data=snapshot(language);
    data.ffmpeg={ready:false,missing:['ffprobe','subtitles']};
    data.pdf.canExtractText=false;
    const result=rows(data);
    assert.equal(result.pdf.status,'available');
    assert.equal(result.pdfText.status,'blocked');
    assert.equal(result.background.status,'untested');
    for(const key of ['image','sceneAnchor'])assert.equal(result[key].status,'optional');
    for(const key of ['media','voice','alpha','video','motion']){
      assert.equal(result[key].status,'blocked',key);
      assert.match(result[key].detail,/ffprobe/u);
    }
    const text=formatReadiness(setupReadiness(data));
    assert.match(text,language==='en'?/No GPU generation was run/u:/未执行 GPU 生成/u);
    assert.match(text,language==='en'?/First\/last frames/iu:/首尾帧/u);
    assert.doesNotMatch(text,/undefined|null|\[object Object\]/u);
  }
});
