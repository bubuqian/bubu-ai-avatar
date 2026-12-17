// A planning hint, not a limit. The editor and the planner should agree even
// after changing a line. Only the recording can determine render eligibility.
export function estimateSpeechSeconds(s){
  const han=(s.match(/\p{Script=Han}/gu)||[]).length;
  const other=s.replace(/\p{Script=Han}/gu,' ');
  const words=(other.match(/[\p{L}\p{N}]+(?:[’'.-][\p{L}\p{N}]+)*/gu)||[]).length;
  const pauses=(s.match(/[，。！？；、：,.!?;:]/gu)||[]).length;
  return han*.255+words*.43+pauses*.13;
}

export function voiceContext(scene){
  return {text:String(scene.text??'').trim().replace(/[\u0000-\u001f\u007f]+/gu,' ').replace(/\s+/gu,' '),language:scene.language==='en'?'en':'zh'};
}
export function sameVoiceContext(scene,record){
  const context=voiceContext(scene);
  return Boolean(record&&context.text&&record.text===context.text&&record.language===context.language);
}
export const hasApprovedAudio=scene=>Boolean(scene.audio&&scene.audioApproval?.asset===scene.audio&&
  !scene.audioApproval.needsReview&&sameVoiceContext(scene,scene.audioApproval));
export function replacePresenterClip(scene,asset){
  // First binding is part of the normal audio-first workflow. Changing an
  // existing clip invalidates lip-sync review, not the recording itself.
  if(scene.avatar&&scene.avatar!==asset&&scene.audioApproval)scene.audioApproval={...scene.audioApproval,needsReview:true};
  scene.avatar=asset;
}
const NO_VOICE_CANDIDATES=Object.freeze([]);
export const voiceCandidates=scene=>Array.isArray(scene.voiceDrafts)?scene.voiceDrafts:NO_VOICE_CANDIDATES;
export const selectedVoiceCandidate=scene=>voiceCandidates(scene).find(d=>d.asset===scene.voiceSelected);
export function keepVoiceCandidate(scene,draft){
  if(!draft?.asset||voiceCandidates(scene).some(d=>d.asset===draft.asset))return;
  scene.voiceDrafts=[...voiceCandidates(scene),draft];
}
export function removeVoiceCandidate(scene,asset){
  scene.voiceDrafts=voiceCandidates(scene).filter(d=>d.asset!==asset);
  if(scene.voiceSelected===asset)delete scene.voiceSelected;
}
export function matchingBatchDraft(scene,ref){
  const t=selectedVoiceCandidate(scene);
  if(!scene.audioApproval?.needsReview&&t?.batch===true&&t.ref===ref&&
    Number.isFinite(t.alignedSeconds)&&sameVoiceContext(scene,t))return t;
}
export function receiveBatchDrafts(scenes,batch,job,currentRef){
  if(!batch?.id||job?.id!==batch.id||job.kind!=='voice-batch')return false;
  let dirty=false;
  for(const [id,track] of Object.entries(job.tracks||{})){
    const slot=batch.slots?.[id],scene=slot?.key&&scenes.find(s=>s.manuscriptKey===slot.key);
    if(!scene||!track?.asset||batch.received?.includes(track.asset)||voiceCandidates(scene).some(v=>v.asset===track.asset))continue;
    // A poll replays the whole job, not just its new results. Acknowledgements
    // live on this batch, so removing a candidate survives refresh and restart.
    (batch.received??=[]).push(track.asset);
    keepVoiceCandidate(scene,{...slot,...track,source:'vox',batch:true,created:job.created,voiceSettings:job.voiceSettings,voiceDelivery:job.voiceDelivery});
    const selected=selectedVoiceCandidate(scene);
    const stale=!sameVoiceContext(scene,selected)||(selected.batch&&!Number.isFinite(selected.alignedSeconds));
    if(!hasApprovedAudio(scene)&&stale&&sameVoiceContext(scene,slot)&&slot.ref===currentRef&&
      Number.isFinite(track.alignedSeconds))scene.voiceSelected=track.asset;
    dirty=true;
  }
  return dirty;
}
export function sceneWithoutVoiceReview(scene){
  const {voiceDrafts,voiceDraft,voiceSelected,voicePending,voiceLast,voiceError,voiceOptions,voiceDelivery,timelineTake,animationMeta,...renderScene}=scene;
  return renderScene;
}
export function adoptAudio(scene,draft){
  if(!draft?.asset||!sameVoiceContext(scene,draft))throw Error('这条音轨对应的是旧台词，不能直接采用。');
  return {audio:draft.asset,audioApproval:{asset:draft.asset,...voiceContext(scene),...(Number.isFinite(draft.seconds)&&draft.seconds>0?{seconds:draft.seconds}:{})}};
}
export function restoreAudioApprovals(project){
  for(const scene of project.scenes){
    const unique=new Map();
    for(const d of [...voiceCandidates(scene),scene.voiceDraft])if(typeof d?.asset==='string'&&d.asset&&!unique.has(d.asset))unique.set(d.asset,d);
    scene.voiceDrafts=[...unique.values()];
    delete scene.voiceDraft;
    if(!selectedVoiceCandidate(scene))delete scene.voiceSelected;
    if(project.audioReviewMode!=='per-scene'&&project.voiceApproved&&scene.audio&&!scene.audioApproval&&voiceContext(scene).text){
      scene.audioApproval={asset:scene.audio,...voiceContext(scene)};
    }
  }
  // Older drafts already have some candidates but no receipt ledger.
  if(project.voiceBatch?.id&&!Array.isArray(project.voiceBatch.received)){
    project.voiceBatch.received=project.scenes.flatMap(s=>voiceCandidates(s).filter(d=>d.batch).map(d=>d.asset));
  }
  project.audioReviewMode='per-scene';
  return project;
}
