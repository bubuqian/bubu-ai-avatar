import assert from 'node:assert/strict';
import test from 'node:test';
import {PassThrough} from 'node:stream';
import {adoptAudio,hasApprovedAudio,restoreAudioApprovals,voiceContext,voiceCandidates,keepVoiceCandidate,selectedVoiceCandidate,removeVoiceCandidate,sceneWithoutVoiceReview} from './dist/audio-review.js';
import {matchingBatchDraft,receiveBatchDrafts,replacePresenterClip} from './dist/audio-review.js';
import {watchVoicePhases} from './voice-progress.mjs';
import {VOICE_OPTIONS,VOICE_DELIVERIES,VOICE_DELIVERY_VERSION,parseVoiceDelivery,parseVoiceOptions,resolveVoiceSettings,voiceSettingsLabel} from './dist/voice-options.js';

test('voice drafts never replace an approved audio until explicitly adopted',()=>{
  const scene={text:'这是原来的台词。',language:'zh',audio:'a-existing.wav'};
  scene.audioApproval={asset:scene.audio,...voiceContext(scene)};
  const draft={asset:'a-new.wav',...voiceContext(scene)};
  assert.equal(hasApprovedAudio(scene),true);
  assert.equal(scene.audio,'a-existing.wav');
  const adopted=adoptAudio(scene,draft);
  assert.equal(adopted.audio,draft.asset);
  assert.equal(hasApprovedAudio({...scene,...adopted}),true);
  assert.equal(hasApprovedAudio({...scene,text:'换了词。'}),false);
  assert.throws(()=>adoptAudio({...scene,text:'换了词。'},draft),/旧台词/u);
  assert.throws(()=>adoptAudio({...scene,language:'en'},draft),/旧台词/u);
});

test('legacy reviewed projects migrate once without reapproving changed script',()=>{
  const project=restoreAudioApprovals({voiceApproved:true,scenes:[{text:'旧稿',audio:'a-old.wav'},{text:'还没有音轨'}]});
  assert.equal(hasApprovedAudio(project.scenes[0]),true);
  assert.equal(hasApprovedAudio(project.scenes[1]),false);
  project.scenes[0].text='新稿';
  assert.equal(hasApprovedAudio(restoreAudioApprovals(project).scenes[0]),false);
});

test('old draft and several generated or uploaded voice candidates survive refresh and reselection',()=>{
  const scene={text:'原始台词。',language:'zh',audio:'a-approved.wav'};
  const context=voiceContext(scene);
  scene.audioApproval={asset:scene.audio,...context};
  scene.voiceDraft={asset:'a-first.wav',...context};
  const project=restoreAudioApprovals({audioReviewMode:'per-scene',scenes:[scene]});
  scene.voiceSelected='a-first.wav';
  keepVoiceCandidate(scene,{asset:'a-second.wav',source:'vox',...context});
  keepVoiceCandidate(scene,{asset:'a-third.wav',source:'upload',...context});
  keepVoiceCandidate(scene,{asset:'a-second.wav'});
  assert.equal(selectedVoiceCandidate(scene).asset,'a-first.wav');
  assert.equal(scene.audio,'a-approved.wav');
  assert.equal(voiceCandidates(scene).length,3);
  assert.equal(scene.voiceDraft,undefined);
  const hydrated=restoreAudioApprovals(JSON.parse(JSON.stringify(project))).scenes[0];
  hydrated.voiceSelected='a-second.wav';
  Object.assign(hydrated,adoptAudio(hydrated,selectedVoiceCandidate(hydrated)));
  assert.equal(hydrated.audio,'a-second.wav');
  assert.equal(voiceCandidates(hydrated).length,3);
  hydrated.text='改过的台词。';
  assert.throws(()=>adoptAudio(hydrated,selectedVoiceCandidate(hydrated)),/旧台词/u);
  removeVoiceCandidate(hydrated,'a-second.wav');
  assert.equal(hydrated.audio,'a-second.wav');
  assert.equal(selectedVoiceCandidate(hydrated),undefined);
  assert.equal(voiceCandidates(hydrated).length,2);
  const job=sceneWithoutVoiceReview(hydrated);
  assert.equal(job.voiceDrafts,undefined);
  assert.equal(job.audio,hydrated.audio);
});

const batchScene=()=>({manuscriptKey:'one',text:'第一段',language:'zh'});
function batchResult(scene,id,asset){
  const batch={id,slots:{'01':{key:scene.manuscriptKey,ref:'ref',...voiceContext(scene)}}};
  const job={id,kind:'voice-batch',tracks:{'01':{asset,alignedSeconds:4}}};
  return {batch,job};
}
test('batch confirmation honors the radio choice; no substitution or automatic adoption of uploads',()=>{
  const scene=batchScene();
  const a=batchResult(scene,'first','a.wav'),b=batchResult(scene,'second','b.wav');
  assert(receiveBatchDrafts([scene],a.batch,a.job,'ref'));
  assert(receiveBatchDrafts([scene],b.batch,b.job,'ref'));
  assert.equal(selectedVoiceCandidate(scene).asset,'a.wav');
  assert.equal(matchingBatchDraft(scene,'ref').asset,'a.wav');
  scene.voiceSelected='b.wav';
  assert.equal(matchingBatchDraft(scene,'ref').asset,'b.wav');
  keepVoiceCandidate(scene,{asset:'user.wav',source:'upload',...voiceContext(scene)});
  scene.voiceSelected='user.wav';
  assert.equal(matchingBatchDraft(scene,'ref'),undefined);
  removeVoiceCandidate(scene,'user.wav');
  assert.equal(matchingBatchDraft(scene,'ref'),undefined);
  scene.voiceSelected='a.wav';scene.voiceDrafts[0].alignedSeconds=null;
  assert.equal(matchingBatchDraft(scene,'ref'),undefined);
});

test('removing a batch result survives polling and reopening without suppressing a genuinely new result',()=>{
  const scene=batchScene();
  const a=batchResult(scene,'first','a.wav'),b=batchResult(scene,'second','b.wav');
  receiveBatchDrafts([scene],a.batch,a.job,'ref');
  receiveBatchDrafts([scene],b.batch,b.job,'ref');
  scene.voiceSelected='b.wav';
  removeVoiceCandidate(scene,'b.wav');
  const copy=restoreAudioApprovals(JSON.parse(JSON.stringify({scenes:[scene],voiceBatch:b.batch})));
  const [current]=copy.scenes;
  assert.equal(receiveBatchDrafts(copy.scenes,copy.voiceBatch,b.job,'ref'),false);
  assert.deepEqual(voiceCandidates(current).map(x=>x.asset),['a.wav']);
  assert.equal(selectedVoiceCandidate(current),undefined);
  assert.equal(matchingBatchDraft(current,'ref'),undefined);
  b.job.tracks['01'].asset='retry.wav';
  assert.equal(receiveBatchDrafts(copy.scenes,copy.voiceBatch,b.job,'ref'),true);
  assert.equal(matchingBatchDraft(current,'ref').asset,'retry.wav');
});

test('legacy batch candidates removed before the first poll remain removed',()=>{
  const s=batchScene(),a=batchResult(s,'first','a.wav');
  s.voiceDrafts=[{...a.batch.slots['01'],...a.job.tracks['01'],batch:true}];
  s.voiceSelected='a.wav';
  const copy=restoreAudioApprovals({scenes:[s],voiceBatch:a.batch});
  removeVoiceCandidate(s,'a.wav');
  assert.equal(receiveBatchDrafts(copy.scenes,copy.voiceBatch,a.job,'ref'),false);
  assert.equal(voiceCandidates(s).length,0);
});

test('a new valid batch can replace a disabled selection from an older line',()=>{
  const s=batchScene(),a=batchResult(s,'first','a.wav');
  receiveBatchDrafts([s],a.batch,a.job,'ref');
  s.text='改过的台词';
  const b=batchResult(s,'second','b.wav');
  receiveBatchDrafts([s],b.batch,b.job,'ref');
  assert.equal(selectedVoiceCandidate(s).asset,'b.wav');
  assert.equal(matchingBatchDraft(s,'ref').asset,'b.wav');
});

test('replacing or clearing presenter footage requires explicit audio confirmation without losing the recording',()=>{
  const s=batchScene(),a=batchResult(s,'first','a.wav');
  receiveBatchDrafts([s],a.batch,a.job,'ref');
  const approve=()=>Object.assign(s,adoptAudio(s,selectedVoiceCandidate(s)));
  approve();
  replacePresenterClip(s,'one.mp4');
  replacePresenterClip(s,'one.mp4');
  assert(hasApprovedAudio(s),'first binding and unchanged footage preserve approval');
  replacePresenterClip(s,'two.mp4');
  assert.equal(hasApprovedAudio(s),false);
  assert.equal(s.audio,'a.wav');
  assert.equal(matchingBatchDraft(s,'ref'),undefined);
  approve();
  assert(hasApprovedAudio(s));
  replacePresenterClip(s,'');
  assert.equal(hasApprovedAudio(s),false);
  replacePresenterClip(s,'three.mp4');
  assert.equal(hasApprovedAudio(s),false);
  assert.equal(voiceCandidates(s).length,1);
  approve();
  assert(hasApprovedAudio(s));
});

test('real subprocess stage markers are ordered, survive split output, and ignore other log lines',async()=>{
  const stdout=new PassThrough(), phases=[];
  const flush=watchVoicePhases(stdout,async(stage,label)=>phases.push([stage,label]));
  stdout.write('loading dependencies\nAVATAR_VOICE_P');
  stdout.write('HASE:load\r\nAVATAR_VOICE_PHASE:unknown\n');
  stdout.write('AVATAR_VOICE_PHASE:synth\nAVATAR_VOICE_PHASE:load\nAVATAR_VOICE_PHASE:save\n');
  await flush();
  assert.deepEqual(phases,[['load','正在加载 VoxCPM2 模型'],['synth','正在合成这段台词'],['save','正在整理并保存音轨']]);
});

test('stock voice recipe and auto retry remain compatible, with fixed and random seed policies',()=>{
  const defaults={cfg:2,steps:10,seedMode:'auto',seed:22112657};
  assert.deepEqual(resolveVoiceSettings(),defaults);
  const seeds=[22112657,123,456];
  assert.deepEqual(resolveVoiceSettings({}, {variation:true,previousSeed:123,randomSeed:()=>seeds.shift()}),{...defaults,seed:456});
  const fixed={cfg:2.5,steps:12,seedMode:'fixed',seed:0};
  assert.deepEqual(resolveVoiceSettings(fixed,{variation:true}),fixed);
  assert.equal(resolveVoiceSettings({seedMode:'random'},{randomSeed:()=>999}).seed,999);
  assert.equal(voiceSettingsLabel(fixed),'CFG 2.5 · 12 步 · 种子 0');
  assert.equal(voiceSettingsLabel({}),'');
});

test('voice knobs are validated before generation',()=>{
  assert.throws(()=>parseVoiceOptions(null),/设置无效/u);
  assert.throws(()=>parseVoiceOptions({cfg:'2'}),/引导强度/u);
  assert.throws(()=>parseVoiceOptions({steps:99}),/推理步数/u);
  assert.throws(()=>parseVoiceOptions({seedMode:'custom'}),/种子模式/u);
  for(const seed of [null,-1,1.3,VOICE_OPTIONS.maxSeed+1])assert.throws(()=>parseVoiceOptions({seedMode:'fixed',seed}),/固定种子/u);
  assert.equal(parseVoiceOptions({seedMode:'fixed',seed:VOICE_OPTIONS.maxSeed}).seed,VOICE_OPTIONS.maxSeed);
});

test('voice delivery is opt-in, versioned, and restricted to sourced options',()=>{
  assert.equal(parseVoiceDelivery().id,'natural');
  assert.equal(parseVoiceDelivery().instruction,'');
  for(const [id,row] of Object.entries(VOICE_DELIVERIES)){
    const preset=parseVoiceDelivery(id);
    assert.equal(preset.version,VOICE_DELIVERY_VERSION);
    if(id!=='natural'){
      assert.equal(preset.instruction,row.instruction);
      assert.match(row.source,/^https:\/\//u);
      assert.doesNotMatch(row.instruction,/[()（）\r\n]/u);
    }
  }
  assert.throws(()=>parseVoiceDelivery('constructor'),/说话方式/u);
  assert.throws(()=>parseVoiceDelivery({instruction:'rewrite the line'}),/说话方式/u);
});
