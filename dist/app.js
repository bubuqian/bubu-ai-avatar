import {voiceContext,sameVoiceContext,hasApprovedAudio,adoptAudio,restoreAudioApprovals,voiceCandidates,selectedVoiceCandidate,keepVoiceCandidate,removeVoiceCandidate,sceneWithoutVoiceReview,matchingBatchDraft,receiveBatchDrafts,replacePresenterClip} from './audio-review.js';
import {VOICE_OPTIONS,VOICE_DELIVERIES,DEFAULT_VOICE_DELIVERY,parseVoiceOptions,voiceDeliveryLabel,voiceSettingsLabel} from './voice-options.js';
import {STILL_KINDS,stillTask,trackStillTask,receiveStillTask,backgroundCandidateOf,generatedAnchorCandidate,candidateBackgroundStage} from './still-review.js';
import {ANCHOR_FRAMING,ANCHOR_STYLES,normalizeAnchorFraming,normalizeAnchorStyle} from './anchor-options.js';
import {projectLibrary} from './project-ui.js';
import {makePresentationUI} from './presentation-ui.js';
import {mountAISettings,directorRequest} from './ai-settings.js';
import {makeExplainerUI} from './explainer-ui.js';
import {graphicEditor,updateSceneGraphic} from './graphic-editor.js';
import {confirmDirectorReplacement,makeDirectorPreview} from './director-ui.js';
import {EXPLAINER_LAYOUTS,EXPLAINER_VERSION} from './explainer-options.js';
import {nativePhotoSize,frameAspect,NATIVE_AVATAR,PORTRAIT_ALIGN,PORTRAIT_FRAMING,portraitAlignFor,portraitFramingFor,portraitCrop,talkFormat,validWideTop,WIDE_CROP_HEIGHT,WIDE_MAX_TOP} from './output-options.js';
import {PRESENTATION_LAYOUTS,verticalPresentationSelected,offCenterAnchor,verticalAnchorIssue,studioAnimationRole} from './presentation-options.js';
import {installUiLanguage,useSetupUiLanguage,t,setText,bindAttr,uiCopy,uiOption,jobStep,apiError} from './ui-language.js';
import {makeSceneTimeline} from './scene-timeline.js';
import {mountSceneTabs,previewControl,releasePlayback,sceneNumber,excerpt} from './scene-workspace.js';
import {attachAnimationUI} from './animation-ui.js';
import {mountOperations} from './operations.js';
import {mountPortable} from './portable-project.js';
import {mountCaptionTools,captionDownload} from './caption-tools.js';
import {mountProductionTools,compareTakes,seamReview} from './production-tools.js';
import {directionMode,pictureChoice,estimateFor,presenterFingerprint,takeFingerprint,editHistory,changeImpact,videoFilename,srtFilename} from './edit-state.js';
import {mountStudioShell,previewPerformance,mountTaskProgress,trackRequest} from './studio-shell.js';
import {pagePolling,workspacePollDelay} from './task-progress.js';
import {mountPreviewUX} from './preview-ux.js';
import {mountStudioFrame,mountHelpCenter} from './help-center.js';
import {uiLanguage} from './ui-language.js';
let mountedCaptions=null,shell=null,previewUX=null,historyReady=false;
const changes=editHistory();

const $=id=>document.getElementById(id);
mountStudioFrame();
installUiLanguage();
mountTaskProgress();
for(const [id,item] of Object.entries(PORTRAIT_ALIGN))$('talk-portrait-align').add(uiOption(item.label,id));
for(const [id,item] of Object.entries(PORTRAIT_FRAMING))$('talk-portrait-framing').add(uiOption(item.label,id));
const blank=()=>({text:'',layout:'host',language:'zh',motion:'steady',audio:'',avatar:'',videoSource:'',broll:'',visual:{kind:'card',title:'',body:'',value:''}});
const defaults=()=>({profile:'avatar-production@1.0.0',title:'我的数字人口播',mode:'talk',stage:'studio',anchor:'',voiceRef:'',photo:'',
  anchorTab:'',draftStage:'',anchorCandidate:'',anchorCandidateJob:'',anchorImagePrompt:'',candidateStage:'studio',anchorSize:'',anchorFraming:null,anchorCandidateFraming:null,anchorPhotoStyle:'studio-soft',anchorCandidateStyle:'',backgroundMode:'preset',backgroundUpload:'',generatedBackground:'',backgroundCandidate:null,backgroundBrief:'',backgroundDetails:'',stillTasks:{},
  voiceVideo:'',voiceStart:0,voiceDuration:8,motionVideo:'',motionStart:0,motionDuration:3,motionRef:'',motionRefSeconds:null,
  consent:false,anchorApproved:false,voiceApproved:false,captions:true,aiLabel:true,tailAnchor:true,scenes:[blank()]});
// An Agent portrait may precede the choice of video type. Reflect a known
// talk crop in the controls, but never replace an existing editor choice.
function portraitTalkDefaults(draft){
  if(!draft?.agentPortraitDraft||draft.anchorApproved||draft.mode!=='talk'||draft.outputFormat)return {};
  const {target,wideCropTop}=draft.anchorFraming??{};
  if(target==='portrait')return {outputFormat:'portrait'};
  if(target==='wide')return {outputFormat:'wide',...(validWideTop(wideCropTop)?{wideCropTop}:{})};
  return {};
}
const hydrate=draft=>restoreAudioApprovals({...defaults(),...portraitTalkDefaults(draft),...draft,
  ...(draft?.mode==='lecture'&&!draft.tailAnchorUserChoice?{tailAnchor:true}:{}),
  scenes:(draft?.scenes||[blank()]).map(s=>({...blank(),...s,visual:{...blank().visual,...s.visual}}))});
// New projects can use the scene library. Keep hydrate() and legacy migration
// on their original defaults so a saved solid or green backdrop never changes.
let library=null,deskRigReady=false,talkFormats=false,portraitReady=false,nativeReady=false;
const newDefaults=()=>library?{...defaults(),backgroundMode:'library',backdropId:library.BACKDROPS[0].id}:defaults();
let data=hydrate(),assetOps=0;
let current=0,working=false,lastJobs='',lastRunning=false,directorConfig=null,aiSettings=null,sharedQueue='unknown';
const save=backup=>{
  if(historyReady&&projectsUI.record){
    const focused=document.activeElement;
    changes.record(data,current,focused?.matches('textarea,input[type=text],input:not([type])')?focused:null,backup);
  }
  projectsUI.queue(backup);syncTimeline();
};
const text=(b,c='span')=>setText(document.createElement(c),b);
let receipt=null;
function say(msg,error=false){
  const target=$('message');
  receipt=null;delete target.dataset.jobId;delete target.dataset.jobStatus;
  setText(target,msg);target.className=error?'message error':'message';
}
const jobLabel=j=>j.partial?'ux.batchRendered':({anchor:'jobs.labelAnchor',background:'jobs.labelBackground',voice:'jobs.labelVoice','voice-batch':'jobs.labelVoiceBatch',test:'jobs.labelTest',full:'jobs.labelFull'})[j.kind];
function submitted(job,post=false){
  const id=job.id;
  say(()=>post?t('jobs.recomposeSubmitted',{job:id}):t('jobs.receipt',{p0:id}));
  receipt={id,post,kind:jobLabel(job)};
  $('message').dataset.jobId=id;
  $('message').dataset.jobStatus='submitted';
}
function syncReceipt(visible,tracked){
  if(!receipt)return;
  const {id,post,kind}=receipt;
  const job=visible.find(j=>j.id===id)||tracked?.find(j=>j.id===id);
  if(!job)return;
  const key={running:'jobs.receiptRunning',done:'jobs.receiptDone',review:'jobs.receiptReview',
    error:'jobs.receiptError',paused:'jobs.receiptPaused'}[job.status];
  if(!key)return;
  const target=$('message');
  target.dataset.jobStatus=job.status;
  target.classList.toggle('error',job.status==='error');
  setText(target,()=>t(key,{id,kind:t(post?'jobs.postOnly':jobLabel(job)||kind,{},job.kind),step:jobStep(job)}));
}
async function req(path,payload){
  if(path==='/api/jobs'&&payload!==undefined){
    if(!projectsUI.record)throw Error(t('errors.projectFirst'));
    const {deckWork,explainerDraft,...production}=payload.plan||{};
    payload=structuredClone({...payload,plan:production,projectId:projectsUI.record.id});await projectsUI.flush();
    if(payload.extendBody&&(!extendingBody()||payload.projectId!==projectsUI.record?.id||payload.photo!==data.photo))
      throw apiError({errorId:'background.inputsChanged'});
  }
  const headers={'Content-Type':'application/json'};
  if(payload&&path!=='/api/operations'&&path!=='/api/projects'&&path!=='/api/presenters'){
    const scope=payload.projectId||projectsUI.record?.id;
    if(scope)headers['X-Avatar-Progress-Project']=scope;
  }
  if(payload&&(path==='/api/jobs'||/^\/api\/jobs\/j-[a-f0-9]{16}\/(?:recompose(?:-scene)?|retry-anchor|resume|quality\/(?:rerun|adopt))$/u.test(path))&&projectsUI.record){
    // Only use the revision acknowledged by this tab. Fetching the latest
    // number here would authorize a stale snapshot from a different tab.
    if(path!=='/api/jobs')await projectsUI.flush();
    if(!projectsUI.history||payload.projectId===projectsUI.record.id)headers['X-Avatar-Project-Rev']=String(projectsUI.record.rev);
  }
  const end=trackRequest(path,{method:payload===undefined?'GET':'POST',action:payload?.action});
  let ok=false,jobId;
  try{
    let r;try{r=await fetch(path,payload===undefined?{}:{method:'POST',headers,body:JSON.stringify(payload)});}
    catch(e){throw apiError({errorId:'errors.network',error:e.message});}
    const obj=await r.json();if(!r.ok)throw apiError(obj,r.status);
    ok=!(path==='/api/operations'&&obj?.issue);jobId=obj?.id;return obj;
  }finally{end(ok,jobId);}
}
const projectsUI=projectLibrary({request:req,upload,defaults,newDefaults,hydrate,getDraft:()=>data,
  applyGraphicStyle:(id,scope)=>{
    if(!historyReady||lastRunning||mountedAnimation?.invalidRange)return false;
    data.graphicStyle=id;
    if(scope!==undefined)data.themeScope=scope;
    save();return true;
  },
  canLeave:()=>!sceneEditorLocked()&&!presentationUI.busy&&!explainerUI.busy,onHistoryChange:()=>{if(receipt)say('');jobOffset=0;lastJobs='';projectsUI.showShell();void refresh();},download:exportProject});
const presentationUI=makePresentationUI({request:req,getProject:()=>projectsUI.record,getData:()=>data,save,
  rehearsalBusy:()=>directing,
  provider:aiConfiguration,onBusy:()=>{busy(working);},onModeChange:()=>{if(invalidateMismatchedPortrait())save();showAnchor();},exportDraft:()=>exportProject(JSON.stringify({...data,projectType:'presentation',sourceProjectId:projectsUI.record.id},null,2),'avatar-presentation.json'),
  onSideChange:()=>{showScenes();showAnchorFraming();},onPlanningChange:toggleProjectPlanning,
  onApply:(p,index)=>{
    if(sceneEditorLocked()||lastRunning)throw Error(t('project.busy'));
    const backup=structuredClone(data),stamp=crypto.randomUUID();
    if(data.presentation&&p.mode!==data.presentation.mode)throw apiError({errorId:'deck.modeLocked'});
    data.mode='lecture';data.presentation={version:p.version,mode:p.mode,deckId:p.deckId,...(p.presenterSide?{presenterSide:p.presenterSide}:{}),...(p.design?{design:p.design}:{})};delete data.voiceBatch;
    invalidateMismatchedPortrait();
    if(p.mode==='studio'&&p.directorStyle)data.presentation.directorStyle=p.directorStyle;
    data.scenes=p.scenes.map((s,i)=>({...blank(),...s,...keptNarration(s,backup.scenes[i]),directionMode:'manual',manuscriptKey:stamp+':'+i}));
    resetSceneSelection(index);presentationUI.finishPlanning();projectsUI.setPlanning(false);save(backup);showTop();showScenes();
  }});
const isExplainer=()=>projectsUI.record?.type==='explainer';
const canApplyExplainer=()=>!working&&!lastRunning&&!aiPending()&&!assetOps;
let directing=false;
const onDirecting=flag=>{directing=flag;busy(working);syncAiControls();presentationUI.sync();};
// All authoring modes share one rehearsal player. Eligibility is checked
// against the applied project, never an unapplied plan or a stale preview.
const preflight=makeDirectorPreview({request:req,getData:()=>data,onDirecting,
  active:()=>!$('project-editor').hidden&&(isExplainer()?data.explainer?.version===EXPLAINER_VERSION&&!explainerUI.editing:
    projectsUI.record?.type==='presentation'&&data.presentation?.mode==='studio'),
  provider:aiConfiguration,getProject:()=>projectsUI.record,flush:()=>projectsUI.flush(),getIndex:()=>current,
  locked:()=>sceneEditorLocked()||lastRunning||Boolean(mountedAnimation?.invalidRange),
  onMedia:backup=>{save(backup);showScenes();},
});
const explainerUI=makeExplainerUI({request:req,getData:()=>data,isActive:isExplainer,canApply:canApplyExplainer,save,onStageChange:toggleProjectPlanning,
  provider:aiConfiguration,onDirecting,preflight,
  async onApply(draft,index){
    const owner=data,projectId=projectsUI.record?.id;
    if(!isExplainer()||!canApplyExplainer())throw Error(t('project.busy'));
    const checked=await req('/api/explainer/validate',draft);
    if(owner!==data||projectsUI.record?.id!==projectId||!canApplyExplainer())throw Error(t('project.busy'));
    if(draft.director&&!confirmDirectorReplacement(data,checked.scenes))return false;
    const backup=structuredClone(data),stamp=crypto.randomUUID();
    data.mode='lecture';data.explainer={version:EXPLAINER_VERSION};delete data.presentation;delete data.voiceBatch;
    if(draft.director){
      data.explainer.directorConcept=draft.concept;
      data.explainer.directorStyle=draft.director.style;
    }
    data.scenes=checked.scenes.map(({text,language,kind,title,body,source,estimateSeconds,graphic},i)=>{
      const previous=backup.explainer&&backup.scenes[i];
      const sameLine=previous?.text===text&&previous?.language===language;
      const scene={...blank(),...(sameLine?previous:{}),text,language,layout:EXPLAINER_LAYOUTS[kind],explainerKind:kind,
        explainerSource:source,estimateSeconds,visual:{kind:'card',title,body,value:''},manuscriptKey:sameLine&&previous.manuscriptKey||`${stamp}:${i}`};
      if(graphic&&kind!=='host')scene.graphic=graphic;
      else delete scene.graphic;
      if(draft.director||draft.scenes[i].directorBrief){
        const proposal=draft.scenes[i];
        scene.directorBrief=proposal.directorBrief;
        // A storyboard suggestion must not replace a retained performance or invalidate an approved take.
        if(!sameLine&&['steady','emphasis','question','count'].includes(proposal.motion)){
          scene.motion=proposal.motion;scene.directionMode='manual';
        }
      }
      if(kind==='board'){scene.avatar='';scene.videoSource='new';}
      if(kind==='host'||kind==='overlay'&&!scene.animation&&!scene.animationHtml){scene.broll='';delete scene.animation;delete scene.animationHtml;delete scene.animationMeta;}
      if(kind==='board'&&scene.animation){const {start,end,fit}=scene.animation;scene.animation={start,end,fit};}
      return scene;
    });
    resetSceneSelection(index);save(backup);await projectsUI.flush();
  }});
function toggleProjectPlanning(open){projectsUI.setPlanning(open);showTop();showScenes();}
function keptNarration(next,previous){
  if(!previous||!sameVoiceContext(next,voiceContext(previous)))return {};
  const keep={};
  for(const k of ['audio','audioApproval','voiceDrafts','voiceSelected','voiceOptions','voiceDelivery','captionTrack'])
    if(previous[k]!==undefined)keep[k]=previous[k];
  return keep;
}
function busy(flag){working=flag;for(const k of ['new-anchor','new-background','test','run'])$(k).disabled=flag||lastRunning||(['test','run'].includes(k)&&aiPending());
  for(const button of document.querySelectorAll('.retry-anchor'))button.disabled=flag||lastRunning;
  syncVoiceRows();showStillProgress();syncManuscript();explainerUI.sync();syncTimeline();
}
async function upload(file){
  if(!file)return '';
  assetOps++;
  const end=trackRequest('/api/assets',{file});let ok=false;
  try{
    const ext=file.name.match(/\.[a-z0-9]+$/iu)?.[0]||'';
    const headers={'x-avatar-ext':ext};
    if(projectsUI.record)headers['X-Avatar-Progress-Project']=projectsUI.record.id;
    const r=await fetch('/api/assets',{method:'POST',headers,body:file});
    const out=await r.json();if(!r.ok)throw apiError(out,r.status);ok=true;return out.asset;
  }finally{assetOps--;end(ok);}
}
function setPicture(dest,asset,mime){
  if(dest.dataset.asset===asset)return;
  dest.dataset.asset=asset||'';
  dest.replaceChildren();if(!asset)return;
  const item=document.createElement(mime);item.src='/assets/'+encodeURIComponent(asset);
  if(mime==='video'||mime==='audio'){item.controls=true;item.preload=mime==='video'?'metadata':'none';if(mime==='video')item.playsInline=true;}else bindAttr(item,"alt",()=>(t("asset.preview")));
  dest.append(item);
}
const stageLabels={studio:'实景背景',green:'均匀绿幕',plain:'素色背景'};
const backgroundAsset=()=>data.backgroundMode==='upload'?data.backgroundUpload:data.backgroundMode==='generated'?data.generatedBackground:'';
const activeBackdrop=()=>data.backgroundMode==='library'?library?.backdropById(data.backdropId):null;
const usesDeskRig=()=>makerMethod()==='cutout'&&Boolean(activeBackdrop()?.framing);
const needsDeskRestart=()=>!deskRigReady&&usesDeskRig();
const backgroundNotes=()=>data.backgroundMode==='library'?'backdropDetails':'backgroundDetails';
function showBackdrops(){
  const open=data.backgroundMode==='library';
  $('background-library').hidden=!open;
  if(!open)return;
  const grid=$('backdrop-grid'),chosen=activeBackdrop();
  if(library&&!grid.childElementCount){
    for(const scene of library.BACKDROPS){
      const card=document.createElement('button'),thumb=document.createElement('img');
      card.type='button';card.dataset.backdrop=scene.id;
      thumb.alt='';thumb.loading='lazy';thumb.decoding='async';thumb.src=scene.src;
      card.append(thumb,text(()=>scene[uiLanguage()]));
      if(scene.framing){
        const badge=text(()=>t(scene.mic?'background.micTag':'background.deskTag'));
        badge.className='desk-tag';card.append(badge);
      }
      bindAttr(card,'title',()=>scene[uiLanguage()+'Hint']);
      card.onclick=()=>{
        if(scene.id===data.backdropId)return;
        data.backdropId=scene.id;data.backdropDetails='';delete stillErrors.anchor;
        save();showAnchor();
      };
      grid.append(card);
    }
  }
  for(const card of grid.children)card.setAttribute('aria-pressed',String(card.dataset.backdrop===chosen?.id));
  const link=$('backdrop-original');
  link.hidden=!chosen;
  if(chosen)link.href=chosen.src;else link.removeAttribute('href');
  setText($('backdrop-hint'),()=>{
    if(!chosen)return t(library?'background.libraryMissing':'background.libraryOffline');
    if(needsDeskRestart())return t('background.deskRestart');
    const hint=chosen[uiLanguage()+'Hint'];
    if(!chosen.framing)return hint;
    const cutout=makerMethod()==='cutout';
    return hint+' '+(chosen.mic?t(cutout?'background.micCutout':'background.micRedraw'):
      t(cutout?'background.deskCutout':'background.deskRedraw'));
  });
}
// Never save a request to invent missing body parts in a project, undo entry
// or reusable preset. The active method is an override for this photo only.
let bodyReady=false,bodyChoice=null;
const sameBodySource=()=>bodyChoice?.owner===data&&bodyChoice.photo===data.photo&&
  bodyChoice.project===projectsUI.record?.id&&data.anchorMethod!=='h3'&&data.anchorTab!=='existing';
const extendingBody=()=>bodyReady&&sameBodySource()&&bodyChoice.active;
const makerMethod=()=>extendingBody()||data.anchorMethod==='h3'?'h3':'cutout';
function resetBodyChoice(){
  bodyChoice=null;
  $('body-options').open=false;
  $('body-needed').checked=false;
  $('body-local').hidden=true;
  setText($('body-copy-status'),'');
}
function showBodyChoice(tab){
  const eligible=tab==='make'&&data.photo&&data.anchorMethod!=='h3';
  if(!eligible||bodyChoice&&!sameBodySource())resetBodyChoice();
  const active=extendingBody();
  $('body-options').hidden=!eligible||active;
  $('body-active').hidden=!active;
  $('anchorShot').disabled=active;
  $('body-upgrade').hidden=bodyReady;
  $('body-enable').hidden=!bodyReady;
}
function syncBodyPrompt(){
  const aspect=workingAnchorFraming().aspect??'4:3',size=nativePhotoSize(aspect);
  setText($('body-prompt'),()=>t('body.prompt',{aspect,size:size.width+'×'+size.height}));
}
$('body-copy').onclick=async()=>{
  const prompt=$('body-prompt');
  try{
    await navigator.clipboard.writeText(prompt.value);
    setText($('body-copy-status'),()=>t('body.copied'));
  }catch{
    prompt.focus();prompt.select();
    setText($('body-copy-status'),()=>t('body.manual'));
  }
};
$('body-needed').onchange=()=>{
  const checked=$('body-needed').checked;
  bodyChoice=checked?{owner:data,project:projectsUI.record?.id,photo:data.photo,active:false}:null;
  $('body-local').hidden=!checked;
};
$('body-options').ontoggle=()=>{
  if(!$('body-options').open&&!extendingBody())resetBodyChoice();
};
$('body-enable').onclick=()=>{
  if(!bodyReady||!sameBodySource()||!data.photo||!$('body-options').open||!$('body-needed').checked)return;
  if(sceneEditorLocked()||lastRunning)return say(()=>t('project.busy'));
  bodyChoice.active=true;delete stillErrors.anchor;
  $('body-options').open=false;showAnchor();$('body-cancel').focus();
};
$('body-cancel').onclick=()=>{
  resetBodyChoice();delete stillErrors.anchor;showAnchor();$('body-options').querySelector('summary').focus();
};
function makerPreset(){
  const stage=data.draftStage||data.stage;
  return makerMethod()==='cutout'&&stage==='studio'?'plain':stage;
}
const makerStage=()=>data.backgroundMode==='preset'?makerPreset():'studio';
const assetUrl=asset=>'/assets/'+encodeURIComponent(asset);
const stillSubmit={},stillErrors={},stillPanels={};
let checkingImage='';
let stillStates=new Map(),stillConnectionLost=false;
for(const [id,catalog] of [['anchorShot',ANCHOR_FRAMING.shots],['anchorPosition',ANCHOR_FRAMING.positions]]){
  for(const [value,preset] of Object.entries(catalog))$(id).add(uiOption(preset.label,value));
}
for(const [id,preset] of Object.entries(ANCHOR_STYLES))$('anchorPhotoStyle').add(uiOption(preset.label,id));
function workingPhotoStyle(){
  try{return normalizeAnchorStyle(data.anchorPhotoStyle);}catch{return normalizeAnchorStyle();}
}
function showAnchorStyle(){
  const style=workingPhotoStyle();
  $('anchorPhotoStyle').value=style;
  const cutout=makerMethod()==='cutout';
  $('anchor-style-panel').hidden=cutout&&data.backgroundMode!=='generated';
  setText($('anchor-style-label'),()=>(cutout?t("anchor.styleBackground"):t("anchor.style")));
  setText($('anchor-photo-style-hint'),()=>(cutout?t("anchor.bgOnlyHint"):ANCHOR_STYLES[style].hint+" "+t("anchor.bothStyles")));
}
const wantsCenteredAnchor=()=>projectsUI.record?.type==='presentation'&&verticalPresentationSelected(data);
function workingAnchorFraming(settings){
  let requested;
  try{requested=normalizeAnchorFraming(settings??data.anchorFraming??(portraitReady?{shot:'half'}:undefined));}catch{requested=normalizeAnchorFraming();}
  if(settings===undefined&&extendingBody())requested=normalizeAnchorFraming({...requested,shot:'half',zoom:100});
  const {shot,position,zoom}=requested;
  if(!portraitReady)return {shot:shot==='half'?'medium':shot,position:wantsCenteredAnchor()?'center':position};
  // Only an uncommitted placeholder can preview a future lecture/deck.
  if(data.agentPortraitDraft&&!data.anchorApproved&&data.mode==='talk'&&!data.outputFormat&&
    data.anchorFraming?.target&&requested.target)return requested;
  const presentation=data.presentation??data.deckWork;
  const format=talkFormat(data);
  const target=projectsUI.record?.type==='presentation'?
    ({slides:'pip',vertical:'stack','side-by-side':'split'}[presentation?.mode]||'lecture'):
    isExplainer()||data.mode==='lecture'?'lecture':format==='landscape'?'native':format;
  return normalizeAnchorFraming({shot,position,target,zoom:makerMethod()==='cutout'?zoom:100,
    right:presentation?.presenterSide==='right',align:data.portraitAlign,portraitSize:data.portraitFraming,
    ...(nativeReady?{aspect:frameAspect(target)}:target==='wide'&&validWideTop(data.wideCropTop)?{wideCropTop:data.wideCropTop}:{})});
}
let previewKey='',previewTimer,previewBlob;
function clearDeliveryImage(img){
  img.onload=img.onerror=null;img.hidden=true;img.removeAttribute('src');
  if(previewBlob){URL.revokeObjectURL(previewBlob);previewBlob=null;}
}
function invalidateMismatchedPortrait(){
  if(!data.nativeAspect||data.nativeAspect===frameAspect(workingAnchorFraming().target))return false;
  data.anchorApproved=false;delete data.nativeAspect;delete data.wideCropTop;
  say(()=>t('frame.mismatch'),true);
  return true;
}
function showDeliveryPreview(){
  const asset=data.anchorCandidate;
  const box=$('anchor-delivery'),img=$('anchor-delivery-image'),note=$('anchor-delivery-note');
  box.hidden=!asset||!portraitReady;
  if(box.hidden){clearTimeout(previewTimer);previewKey='';clearDeliveryImage(img);return;}
  // Use the candidate's actual position and size until the user recomposes.
  const framing=workingAnchorFraming(data.anchorCandidateFraming??{shot:'half'});
  const job=stillStates.get(data.anchorCandidateJob);
  const reused=job?.framingPreview&&job.asset===asset&&JSON.stringify(job.framing)===JSON.stringify(framing);
  const legacyCrop=framing.target==='wide'&&validWideTop(data.wideCropTop)?data.wideCropTop:undefined;
  const key=JSON.stringify([asset,framing,reused,legacyCrop]);
  if(previewKey===key)return;
  clearTimeout(previewTimer);previewKey=key;
  setText($('anchor-delivery-title'),()=>t('frame.preview',{target:t('frame.target.'+framing.target)}));
  setText(note,()=>t('frame.loading'));note.classList.remove('warn');
  clearDeliveryImage(img);
  const present=(result,url)=>{
    if(previewKey!==key)return;
    note.classList.toggle('warn',Boolean(!url||result?.tight));
    const photo=job?.asset===asset?job.stats:null;
    const source=result?.sourceFraming??photo?.sourceFraming;
    const prop=result?.propOmitted??photo?.propOmitted;
    setText(note,()=>!url?t('frame.unavailable'):[result.approximate?t('frame.approx'):'',
      t(source==='head'?'frame.head':source==='bust'?'frame.bust':result.tight?'frame.tight':data.anchorCandidateMethod==='cutout'?'frame.adjust':'frame.review'),
      prop==='microphone'?t('frame.noMic'):prop==='desk'?t('frame.noDesk'):''].filter(Boolean).join(' '));
    if(!url){clearDeliveryImage(img);return;}
    // The studio CSP intentionally excludes data: images. Bind only PNG bytes
    // returned by the local preview endpoint and release them on the next edit.
    if(url.startsWith('data:image/png;base64,')){
      const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
      url=previewBlob=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
    }
    img.onerror=()=>present(null,null);
    img.onload=()=>{if(previewKey===key)img.hidden=false;};
    img.src=url;
  };
  if(reused)return present(job.preview,job.framingPreview);
  // Uploaded, historical, or different output crop. Debounce the 16:9 crop slider.
  previewTimer=setTimeout(async()=>{
    try{
      const {preview}=await req('/api/anchor/check',{asset,preview:framing,legacyCrop});
      present(preview,preview?.image);
    }catch{present(null,null);}
  },240);
}
function showAnchorFraming(){
  syncBodyPrompt();
  const {shot,position,target,zoom}=workingAnchorFraming();
  $('anchorShot').value=shot;$('anchorPosition').value=position;
  $('anchorPosition').disabled=wantsCenteredAnchor();
  $('anchor-zoom-control').hidden=!portraitReady||makerMethod()!=='cutout';
  $('anchorZoom').value=zoom??100;
  $('anchor-zoom-value').value=$('anchorZoom').value+'%';
  const note=makerMethod()==='cutout'?'anchor.placementHint':'anchor.h3Placement';
  setText($('anchor-framing-hint'),()=>[target?t('frame.target.'+target):'',usesDeskRig()?t('anchor.deskShot.'+shot):shot==='half'&&makerMethod()==='cutout'?t('frame.autoHalf'):uiCopy(ANCHOR_FRAMING.shots[shot].hint),
    wantsCenteredAnchor()?t('anchor.fixedCenter'):uiCopy(ANCHOR_FRAMING.positions[position].hint),t(note)].join(' '));
  showDeliveryPreview();
}
const selectedCandidateStage=()=>candidateBackgroundStage(data,stillStates.get(data.anchorCandidateJob));
for(const kind of STILL_KINDS){
  const panel=$('still-wait-template').content.firstElementChild.cloneNode(true);
  const setup=button(()=>t('background.setupImage'),()=>imageSetup(stillErrors[kind]?.imageRoute));
  setup.type='button';setup.className='secondary image-setup-action';setup.hidden=true;
  panel.append(setup);
  $(kind+'-wait-slot').append(panel);stillPanels[kind]=panel;
}
function showStillPrompt(details,prompt){
  details.hidden=!prompt;const pre=details.querySelector('pre');if(pre.textContent!==(prompt||''))pre.textContent=prompt||'';
}
function showStillProgress(){
  $('body-cancel').disabled=working;
  $('body-enable').disabled=working||lastRunning;
  for(const kind of STILL_KINDS){
    const task=stillTask(data,kind), job=stillStates.get(task?.id);
    const local=stillSubmit[kind],error=stillErrors[kind]||task?.error||'';
    const pending=Boolean(local||task&&!task.status);
    const effectiveError=local?'':error;
    stillPanels[kind].querySelector('.image-setup-action').hidden=!effectiveError?.imageRoute;
    const panel=stillPanels[kind],elapsed=panel.querySelector('.still-elapsed'),phase=panel.querySelector('.still-phase'),note=panel.querySelector('.still-note');
    const button=$(kind==='anchor'?'new-anchor':'new-background');
    const cutout=kind==='anchor'&&(pending&&job?job.anchorMethod==='cutout':makerMethod()==='cutout');
    setText(button,()=>(pending?(kind==='anchor'?(cutout?t("anchor.compositing"):t("anchor.generating")):t("background.generating")):(kind==='anchor'?(cutout?t("anchor.compose"):t("anchor.generate")):t("background.generate"))));
    button.disabled=pending||working||lastRunning||(kind==='anchor'&&needsDeskRestart());
    panel.hidden=!pending&&!effectiveError;
    if(panel.hidden)continue;
    panel.classList.toggle('error',Boolean(effectiveError));
    setText(phase,()=>checkingImage===kind?t('background.h3Checking'):local?t('jobs.imageSubmitting'):effectiveError?t('jobs.imageIncomplete'):jobStep(job)||t('jobs.imageConnecting'));
    const started=local||Date.parse(job?.created||task?.created||'');
    setText(elapsed,()=>pending&&started?t('jobs.elapsed',{seconds:Math.max(0,Math.floor((Date.now()-started)/1000))}):'');
    panel.querySelector('progress').hidden=!pending;
    setText(note,()=>typeof effectiveError==='function'?effectiveError():effectiveError||t(stillConnectionLost?'jobs.reconnecting':'jobs.imageWait'));
    showStillPrompt(panel.querySelector('.still-prompt'),local?'':job?.imagePrompt);
  }
}
function showAnchor(){
  const current=data.anchor, pending=data.anchorCandidate||(!data.anchorApproved?current:'');
  const tab=['existing','make'].includes(data.anchorTab)?data.anchorTab:(current?'existing':'make');
  showBodyChoice(tab);
  for(const name of ['existing','make']){
    const trigger=$('anchor-tab-'+name),active=tab===name;
    trigger.setAttribute('aria-selected',String(active));trigger.tabIndex=active?0:-1;$('anchor-'+name).hidden=!active;
  }
  if(pending&&!data.anchorCandidate){data.anchorCandidate=pending;data.candidateStage=data.stage;}
  setPicture($('anchor-state'),current,'img');setPicture($('photo-state'),data.photo,'img');
  $('anchor-placeholder').hidden=Boolean(current);
  const presenter=$('anchor-state').querySelector('img');if(presenter)bindAttr(presenter,"alt",()=>(t("anchor.thumb")));
  const methodLabel={cutout:'原照抠图合成',h3:'H3 重绘',import:'上传的成品照片'}[data.anchorApprovedMethod]||'历史来源未记录';
  setText($('anchor-current-status'),()=>current?(data.anchorApproved?t('anchor.approvedStatus',{method:uiCopy(methodLabel),stage:uiCopy(stageLabels[data.stage]),size:data.anchorSize?' · '+data.anchorSize:''}):t('anchor.oldPending')):t('anchor.notApproved'));
  const centered=wantsCenteredAnchor(),centerIssue=centered?verticalAnchorIssue(data):'';
  $('vertical-anchor-note').hidden=!centered;
  setText($('vertical-anchor-status'),()=>centerIssue?uiCopy(centerIssue):t('anchor.centeredDone'));
  $('confirm-vertical-anchor').hidden=!centerIssue||!current||!data.anchorApproved||offCenterAnchor(data.anchorApprovedPosition);
  for(const k of ['anchor-original','anchor-thumb-link']){$(k).hidden=!current;if(current)$(k).href=assetUrl(current);}
  $('anchor-review').hidden=!pending;setPicture($('anchor-candidate-state'),pending,'img');
  const mount=$('anchor-review-'+tab);if($('anchor-review').parentNode!==mount)mount.append($('anchor-review'));
  showStillPrompt($('anchor-prompt'),pending&&data.anchorImagePrompt);
  const candidateJob=stillStates.get(data.anchorCandidateJob),matte=candidateJob?.anchorMethod==='cutout'?candidateJob.stats:null;
  // Wait for the job receipt: the saved candidate alone cannot distinguish
  // an ordinary H3 redraw from a one-time extension.
  $('retry-candidate').hidden=!data.anchorCandidateJob||bodyReady&&!candidateJob||candidateJob?.extendBody===true||
    (data.anchorCandidateMethod||candidateJob?.anchorMethod)==='cutout';
  $('candidate-matte').hidden=!matte;
  setText($('candidate-matte'),()=>matte?t('anchor.compositeStats',{method:t(matte.maskMethod==='source-alpha'?'anchor.useAlpha':'anchor.matteModel'),height:matte.personHeightPct,center:matte.centerXPct,seconds:matte.seconds.toFixed(1)})+
    (!matte.propOmitted&&matte.landmarkMethod&&matte.landmarkMethod!=='face'?' · '+t(matte.desk==='creator'?'anchor.estimateMic':matte.desk?'anchor.estimateDesk':'frame.estimate'):''):'');
  $('candidate-foreground').hidden=!candidateJob?.foreground;
  if(candidateJob?.foreground)$('candidate-foreground').href=candidateJob.foreground;
  if(pending)$('candidate-original').href=assetUrl(pending);
  const generated=generatedAnchorCandidate(data),candidateBg=selectedCandidateStage();
  $('candidate-stage-choice').hidden=generated;$('candidateStage').value=candidateBg;
  $('candidate-stage-fixed').hidden=!generated;
  setText($('candidate-stage-fixed'),()=>generated?t('anchor.inheritedStage',{stage:uiCopy(stageLabels[candidateBg])}):'');
  let requestedFraming=null;
  if(data.anchorCandidateFraming)try{requestedFraming=normalizeAnchorFraming(data.anchorCandidateFraming);}catch{}
  const shotLabel=()=>requestedFraming?t('anchor.framingResult',{shot:matte?.sourceFraming==='head'?t('frame.shotHead'):matte?.sourceFraming==='bust'?t('frame.shotBust'):uiCopy(ANCHOR_FRAMING.shots[requestedFraming.shot].label),position:uiCopy(ANCHOR_FRAMING.positions[requestedFraming.position].label)})+
    (requestedFraming.zoom&&requestedFraming.zoom!==100?' · '+requestedFraming.zoom+'%':''):'';
  const styleLabel=()=>Object.hasOwn(ANCHOR_STYLES,data.anchorCandidateStyle)?t('anchor.styleResult',{style:uiCopy(ANCHOR_STYLES[data.anchorCandidateStyle].label)}):'';
  setText($('candidate-framing'),()=>[shotLabel(),styleLabel()].filter(Boolean).join(' · '));
  $('candidate-framing').hidden=!$('candidate-framing').textContent;
  const sideCandidate=centered&&offCenterAnchor(requestedFraming?.position);
  setText($('use-anchor'),()=>(centered&&!sideCandidate?t("anchor.centerAndAdopt"):t("anchor.approve")));
  setText($('anchor-candidate-status'),()=>(centered?(sideCandidate?t("anchor.badCrop"):t("anchor.checkCenter")):
    data.anchorApproved?t("anchor.reviewNoReplace"):t("anchor.checkBeforeUse")));
  const cutout=makerMethod()==='cutout';
  $('anchorMethod').value=makerMethod();
  setText($('anchor-method-hint'),()=>(cutout?t("anchor.cutoutHint"):t("anchor.h3Hint")));
  $('backgroundMode').value=data.backgroundMode;
  $('draftStage').options[0].hidden=cutout;$('draftStage').options[0].disabled=cutout;$('draftStage').value=makerPreset();
  $('backgroundBrief').value=data.backgroundBrief;$('backgroundDetails').value=data[backgroundNotes()]||'';
  $('background-preset').hidden=data.backgroundMode!=='preset';$('background-upload').hidden=data.backgroundMode!=='upload';$('background-generate').hidden=data.backgroundMode!=='generated';
  $('h3-image-hint').hidden=cutout&&data.backgroundMode!=='generated';
  showBackdrops();
  const bg=backgroundAsset(),candidate=data.backgroundCandidate;
  const preview=data.backgroundMode==='generated'&&candidate?.asset?candidate:null;
  const selected=Boolean(preview&&preview.asset===bg);
  setPicture($('background-state'),selected?'':bg,'img');
  $('background-review').hidden=!preview;setPicture($('background-candidate-state'),preview?.asset||'','img');
  if(preview){
    const img=$('background-candidate-state').querySelector('img');if(img)bindAttr(img,"alt",()=>(t("background.candidate")));
    $('background-original').href=assetUrl(preview.asset);$('use-background').disabled=selected;
    setText($('use-background'),()=>(selected?t("background.applied"):t("background.apply")));
    setText($('background-candidate-info'),()=>([preview.brief?t('background.resultBrief',{brief:preview.brief}):t("background.historical"),Object.hasOwn(ANCHOR_STYLES,preview.photoStyle)?uiCopy(ANCHOR_STYLES[preview.photoStyle].label):'',Number.isFinite(preview.seconds)?t('background.resultTime',{seconds:preview.seconds.toFixed(1)}):'',
      selected?t("background.selected"):bg?t("background.pendingAlternate"):t("background.requireReview")].filter(Boolean).join(' · ')));
  }
  showStillPrompt($('background-prompt'),preview?.prompt);
  $('background-details').hidden=cutout||(!bg&&!activeBackdrop());
  $('background-status').hidden=data.backgroundMode==='preset'||data.backgroundMode==='library';
  setText($('background-status'),()=>(bg?(cutout?t("background.compositeHint"):t("background.referenceHint")):data.backgroundMode==='generated'?t("background.emptyHint"):t("background.uploadHint")));
  showAnchorFraming();showAnchorStyle();showStillProgress();
}
let tailConfig={maxPaddingFrames:16,fps:24};
function syncTailOption(){
  const enabled=!data.motionRef,box=$('tailAnchor');
  box.checked=enabled&&data.tailAnchor!==false;
  box.disabled=!enabled;
  const max=(tailConfig.maxPaddingFrames/tailConfig.fps).toFixed(2).replace(/0+$/u,'');
  setText($('tail-hint'),()=>(data.motionRef?t("jobs.tailMotion"):
    t("jobs.tailExplain",( {p0:max} ))));
}
function showTop(){
  for(const k of ['title','mode'])$(k).value=data[k];
  const type=projectsUI.record?.type;
  $('mode').disabled=['manuscript','presentation','explainer'].includes(type);
  $('project-output-layout').hidden=type!=='free';
  setText($('mode').options[0],()=>(type==='manuscript'?t("output.talkShort"):t("output.talk")));
  setText($('mode').options[1],()=>(data.presentation?.mode==='vertical'?t("output.verticalLecture"):t("output.lecture")));
  projectsUI.syncContext();
  $('manuscript-panel').hidden=type==='presentation'||(type==='explainer'&&!data.explainer);
  setText($('manuscript-section-title'),()=>t(type==='explainer'?'explainer.production':'script.title'));
  setText($('manuscript-batch-title'),()=>t(type==='explainer'?'explainer.batch':'script.batch'));
  syncManuscriptView();
  for(const k of ['consent','captions','aiLabel'])$(k).checked=data[k];
  showAnchor();setPicture($('voiceRef-state'),data.voiceRef,'audio');$('clear-voice-ref').hidden=!data.voiceRef;
  syncVoiceRows();
  for(const k of ['voiceStart','voiceDuration','motionStart','motionDuration'])$(k).value=Number.isFinite(data[k])?data[k]:defaults()[k];
  $('voice-video-editor').hidden=!data.voiceVideo;$('motion-video-editor').hidden=!data.motionVideo;$('reuse-selfie').hidden=!data.voiceVideo;
  setPicture($('voiceVideo-state'),data.voiceVideo,'video');setPicture($('motionVideo-state'),data.motionVideo,'video');
  setPicture($('motionRef-state'),data.motionRef,'video');
  $('clear-motion').hidden=!data.motionRef;
  syncTailOption();
  syncTalkOutput();
  syncManuscript();
  explainerUI.sync();
  setText($('motion-status'),()=>data.motionRef?t('reference.motionOn',{duration:Number.isFinite(data.motionRefSeconds)?
    ' · '+t('common.seconds',{seconds:data.motionRefSeconds.toFixed(2)}):''}):t('reference.motionOff'));
}
function syncTalkOutput(){
  showAnchorFraming();
  const manuscript=projectsUI.record?.type==='manuscript';
  const format=talkFormat(data),portrait=format==='portrait',wide=format==='wide';
  $('talk-output-panel').hidden=data.mode!=='talk'||!manuscript&&projectsUI.record?.type!=='free';
  $('talk-format').querySelector('[value="wide"]').disabled=!talkFormats;
  $('talk-format').querySelector('[value="portrait"]').disabled=!manuscript&&!talkFormats;
  const direct=nativeReady&&(!data.anchorApproved||!data.anchor||Boolean(data.nativeAspect));
  $('talk-portrait-settings').hidden=!portrait||direct;
  $('native-frame-hint').hidden=!direct||(!portrait&&!wide);
  if(direct)setText($('native-frame-hint'),()=>t('frame.direct',{aspect:wide?'16:9':'9:16'}));
  $('talk-format').value=format;
  $('talk-wide-settings').hidden=!wide||direct;
  const align=portraitAlignFor(data),framing=portraitFramingFor(data),img=$('talk-portrait-image'),asset=data.anchorApproved&&data.anchor?data.anchor:'';
  if(wide){
    const crop=validWideTop(data.wideCropTop),front=$('talk-wide-image'),room=$('talk-wide-room');
    $('talk-wide-fit').value=crop?'crop':'contain';
    $('talk-wide-adjust').hidden=!crop;
    $('talk-wide-top').max=WIDE_MAX_TOP;
    $('talk-wide-top').value=crop?data.wideCropTop:0;
    setText($('talk-wide-hint'),()=>t(!talkFormats?'output.needsRestart':crop?'output.wideFillHint':'output.wideSafeHint'));
    front.style.width=crop?'100%':'75%';
    front.style.top=crop?-100*data.wideCropTop/WIDE_CROP_HEIGHT+'%':'0';
    front.hidden=!asset;room.hidden=!asset||crop;$('talk-wide-empty').hidden=Boolean(asset);
    for(const layer of [front,room])if(asset&&layer.dataset.asset!==asset){layer.dataset.asset=asset;layer.src=assetUrl(asset);}
  }
  $('talk-portrait-align').value=align;
  $('talk-portrait-framing').value=framing;
  const crop=portraitCrop(align,framing);
  img.style.width=(100*NATIVE_AVATAR.width/crop.width)+'%';img.style.height=(100*NATIVE_AVATAR.height/crop.height)+'%';
  img.style.left=(-100*crop.left/crop.width)+'%';img.style.top=(-100*crop.top/crop.height)+'%';
  img.hidden=!asset;
  $('talk-portrait-empty').hidden=Boolean(asset);
  if(asset&&img.dataset.asset!==asset){img.dataset.asset=asset;img.src=assetUrl(asset);}
}
$('talk-format').onchange=()=>{
  if(sceneEditorLocked()){syncTalkOutput();return say(()=>t('project.busy'));}
  if(bodyChoice){resetBodyChoice();showAnchor();}
  const choice=$('talk-format').value;
  delete data.agentPortraitDraft;
  if(choice==='landscape')delete data.outputFormat;else data.outputFormat=choice;
  if(invalidateMismatchedPortrait()){
    showAnchor();syncManuscript();
  }
  save();syncTalkOutput();syncTimeline();
};
function updateWide(){
  if(sceneEditorLocked()){syncTalkOutput();return say(()=>t('project.busy'));}
  delete data.agentPortraitDraft;
  if($('talk-wide-fit').value==='crop')data.wideCropTop=Number($('talk-wide-top').value);
  else delete data.wideCropTop;
  save();syncTalkOutput();syncTimeline();
}
$('talk-wide-fit').onchange=updateWide;
$('talk-wide-top').oninput=updateWide;
$('talk-portrait-align').onchange=()=>{data.portraitAlign=$('talk-portrait-align').value;save();syncTalkOutput();};
$('talk-portrait-framing').onchange=()=>{data.portraitFraming=$('talk-portrait-framing').value;save();syncTalkOutput();};
function labeled(name,child){const label=text(()=>uiCopy(name),'label');label.append(child);return label;}
function options(catalog,selected){
  const el=document.createElement('select');
  for(const [key,r] of Object.entries(catalog))el.append(uiOption(r.label||r,key));
  el.value=selected;return el;
}
const promptRefresh=new WeakMap(),aiControls=new WeakMap(),runningPerformance=new Set(),runningTranslations=new Set();
let settingsRevision=0,promptTabsId=0;
const aiPending=()=>Boolean(directing||runningPerformance.size||runningTranslations.size||manuscriptPlanning);
const isBoard=s=>data.mode==='lecture'&&s.layout==='board';

const newTake=s=>!isBoard(s)&&pictureChoice(s)==='new';
const verticalIssueFor=scenes=>data.mode==='lecture'&&data.presentation?.mode==='vertical'&&scenes.some(newTake)?verticalAnchorIssue(data):'';

const anchored=when=>when==='phrase'||when==='after_phrase';
const preview=s=>req('/api/prompts/preview',{mode:data.mode,hasMotionReference:Boolean(data.motionRef),
  scene:{text:s.text,layout:s.layout,avatar:s.avatar,videoSource:pictureChoice(s),language:s.language,motion:s.motion,
    directionMode:directionMode(s),actionPlan:s.actionPlan,performancePlan:s.performancePlan}});
function clearPerformance(s){
  delete s.performancePlan;delete s.performanceResult;delete s.performanceSummary;
}
function aiConfiguration(){
  if(!directorConfig||!aiSettings)return {reason:'AI 配置未就绪，使用本地规则'};
  return {...aiSettings.config(),revision:settingsRevision};
}
function syncAiControls(){for(const row of $('scenes').children)aiControls.get(row)?.();}
function showMotionMode(row,s){
  const available=newTake(s),manual=directionMode(s)==='manual',applied=Boolean(s.actionPlan?.cues?.length);
  row.querySelector('.performance-editor').hidden=!available;
  row.querySelector('.picture-choice').hidden=isBoard(s);
  row.querySelector('.reuse-media').hidden=isBoard(s)||pictureChoice(s)!=='reuse';
  row.querySelector('.mode-ai').setAttribute('aria-pressed',String(!manual));
  row.querySelector('.mode-manual').setAttribute('aria-pressed',String(manual));
  row.querySelector('.automatic-direction').hidden=manual;
  row.querySelector('.manual-direction').hidden=!manual;
  row.querySelector('.quick-motion-field').hidden=applied;
  row.querySelector('.quick-motion-applied').hidden=!applied;
  row.querySelector('.director').hidden=!directorConfig;
  row.querySelector('.reset-actions').hidden=!applied&&!s.actionDraft?.length;
}
const promptLanguageDrafts=new WeakMap();
function attachPromptLanguage(row,s,director,onApply){
  const get=sel=>row.querySelector(sel);
  const tabs={zh:get('.tab-prompt-zh'),en:get('.tab-prompt-en')};
  const panels={zh:get('.panel-prompt-zh'),en:get('.panel-prompt-en')};
  const group=get('.prompt-tabs'),output=get('.prompt-zh'),editor=get('.prompt-zh-rows'),apply=get('.apply-zh-prompt'),lookup=get('.translate-zh-prompt'),status=get('.zh-prompt-status');
  const id='prompt-lang-'+(++promptTabsId);
  const saved=promptLanguageDrafts.get(s)||{tab:'en',key:'',values:[],glossary:new Map()};
  promptLanguageDrafts.set(s,saved);
  for(const lang of ['zh','en']){
    tabs[lang].id=id+'-tab-'+lang;panels[lang].id=id+'-panel-'+lang;
    tabs[lang].setAttribute('aria-controls',panels[lang].id);panels[lang].setAttribute('aria-labelledby',tabs[lang].id);
    tabs[lang].onclick=()=>select(lang);
  }
  function select(lang,focus=false){
    saved.tab=lang;
    for(const l of ['zh','en']){tabs[l].setAttribute('aria-selected',String(l===lang));tabs[l].tabIndex=l===lang?0:-1;panels[l].hidden=l!==lang;}
    if(focus)tabs[lang].focus();
  }
  select(saved.tab);
  group.onkeydown=e=>{const key=e.key;if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;e.preventDefault();
    select(key==='Home'?'zh':key==='End'?'en':panels.en.hidden?'en':'zh',true);
  };
  let prompt=null,fields=[],lastKey='',ready=false;
  const glossary=saved.glossary;
  const rows=()=>prompt?.editRows||[];
  const gloss=c=>c.directionZh||glossary.get(c.direction)||'';
  const missing=()=>rows().map((c,i)=>gloss(c)?-1:i).filter(i=>i>=0);
  const written=()=>fields.map((f,i)=>f.value.trim()===gloss(rows()[i])?-1:i).filter(i=>i>=0);
  const message=(msg='',error=false)=>{setText(status,msg);status.classList.toggle('error',error);};
  function sync(){
    const config=aiConfiguration(),edits=written();
    lookup.hidden=!missing().length;
    lookup.disabled=!ready||aiPending()||Boolean(config.reason);
    apply.disabled=!ready||aiPending()||Boolean(config.reason)||!edits.length||edits.some(i=>!fields[i].value.trim());
    for(const f of fields)f.disabled=!ready||runningTranslations.has(s);
    const hint=()=>config.reason?t('prompt.connectAI'):'';
    bindAttr(apply,'title',hint);bindAttr(lookup,'title',hint);
    if(config.reason&&!status.textContent&&(edits.length||!lookup.hidden))message(hint);
    else if(!config.reason&&status.textContent===t('prompt.connectAI'))message();
  }
  function display(){
    let localized=prompt?.promptZh||'';
    for(const c of rows())if(!c.directionZh&&gloss(c))localized=localized.replace('［自定义动作待翻译］ '+c.direction,gloss(c));
    output.textContent=localized;
  }
  function load(p){
    const key=JSON.stringify([p?.prompt,p?.editRows,p?.promptZh]);
    if(key!==lastKey){
      lastKey=key;prompt=p||null;message();
      fields=rows().map((c,i)=>{
        const f=Object.assign(document.createElement('textarea'),{rows:2,maxLength:240,value:(saved.key===key?saved.values[i]:undefined)??gloss(c)});
        bindAttr(f,'placeholder',()=>t('prompt.stillUntranslated'));
        f.oninput=()=>{saved.key=key;saved.values=fields.map(field=>field.value);message();sync();};return f;
      });
      editor.replaceChildren(...rows().map((c,i)=>labeled(c.label,fields[i])));display();
    }
    ready=Boolean(p?.prompt);sync();
  }
  const stamp=()=>JSON.stringify([lastKey,s.text,s.language,s.motion,s.layout,s.avatar,data.mode,data.motionRef,s.directionMode,s.actionPlan,s.performancePlan,settingsRevision]);
  async function translate(target,config,directions){
    return req('/api/prompts/translate-actions',{...directorRequest(config),target,directions});
  }
  async function work(target){
    const config=aiConfiguration(),indices=target==='zh'?missing():written();
    if(!ready||aiPending()||config.reason||!indices.length)return;
    const key=stamp(),same=()=>row.isConnected&&key===stamp();
    const values=fields.map(f=>f.value.trim()),items=rows();
    runningTranslations.add(s);syncAiControls();busy(working);message(()=>(target==='zh'?t("prompt.translating"):t("prompt.syncing")));
    try{
      const input=indices.map(i=>target==='zh'?items[i].direction:values[i]);
      const {directions}=await translate(target,config,input);
      if(!same())return;
      if(target==='zh'){
        indices.forEach((i,j)=>{glossary.set(items[i].direction,directions[j]);if(!values[i])fields[i].value=directions[j];});
        display();message(()=>(t("prompt.completed")));return;
      }
      const changes=new Map(indices.map((i,j)=>[i,directions[j]]));
      const cues=items.map((c,i)=>({when:c.when,kind:changes.has(i)?'custom':c.kind,cue:c.cue,
        direction:changes.get(i)||c.direction,directionZh:changes.has(i)?values[i]:gloss(c)}));
      const plan=await req('/api/actions/validate',{text:s.text,cues});
      if(!same())return;
      const keepDraft=!!s.actionDraft&&JSON.stringify(s.actionDraft)!==JSON.stringify(s.actionPlan?.cues||[]);
      s.directionMode='manual';s.actionPlan=plan;if(!keepDraft)s.actionDraft=plan.cues;save();director?.reload();showMotionMode(row,s);
      select('en',true);onApply();
    }catch(e){if(same())message(()=>e.message+' · '+t('prompt.unchanged'),true);}
    finally{runningTranslations.delete(s);if(row.isConnected&&!same())message();syncAiControls();busy(working);}
  }
  apply.onclick=()=>work('en');lookup.onclick=()=>work('zh');
  return {load,sync,loading:()=>{ready=false;sync();},openEnglish:()=>select('en')};
}
function showFinalPrompt(row,s,director){
  const status=row.querySelector('.prompt-status'),details=row.querySelector('.prompt-details'),output=row.querySelector('.final-prompt');
  const copy=row.querySelector('.copy-prompt'),optimize=row.querySelector('.optimize-performance'),providerHint=row.querySelector('.ai-provider');
  const beats=row.querySelector('.performance-beats');
  const brief=row.querySelector('.performance-brief');
  brief.value=s.performancePreference||'';
  brief.oninput=()=>{s.performancePreference=brief.value;revision++;save();};
  let serial=0,timer,revision=0,valid=false;
  const translations=attachPromptLanguage(row,s,director,()=>{revision++;refresh(true,true);});
  const notify=(msg,error=false)=>{setText(status,msg);status.classList.toggle('error',error);};
  const sync=()=>{
    const config=aiConfiguration(),running=runningPerformance.has(s);
    optimize.disabled=!valid||Boolean(config.reason)||aiPending();
    setText(optimize,()=>(running?t("perf.optimizing"):s.performancePlan||s.performanceResult?.fallback?t("perf.optimizeAgain"):t("perf.optimize")));
    setText(providerHint,()=>config.reason?uiCopy(config.reason):t('ai.textOnly',{provider:config.label}));
    copy.disabled=!valid;
    translations.sync();
  };
  aiControls.set(row,sync);
  function refresh(open=false,now=false){
    clearTimeout(timer);const stamp=++serial;
    if(open)details.open=true;
    if(newTake(s)&&!s.text.trim()){
      valid=false;details.hidden=true;output.textContent='';beats.hidden=true;translations.load(null);sync();
      notify(()=>(t("prompt.localPreview")));return;
    }
    valid=false;translations.loading();sync();
    const render=async()=>{
      if(!row.isConnected)return;
      try{
        const p=await preview(s);
        if(stamp!==serial||!row.isConnected)return;
        output.textContent=p.prompt||'';details.hidden=!p.prompt;valid=Boolean(p.prompt);translations.load(p);sync();
        beats.replaceChildren(...(p.performance||[]).map(b=>text(b.timing+'「'+b.anchor+'」：'+b.label,'li')));
        beats.hidden=!beats.children.length;
        if(!p.prompt){notify(p.reason);return;}
        if(directionMode(s)==='ai'){
          const result=s.performanceResult;
          if(runningPerformance.has(s)){notify(()=>(t("prompt.waitAI")));return;}
          if(result?.fallback){notify(()=>t('perf.ruleFallback',{detail:result.fallback}));return;}
          if(s.performancePlan){
            notify(()=>t(p.performance.length?'perf.beatsApplied':'perf.reviewed',{source:result?.engine||t('perf.aiPlan'),count:p.performance.length}));return;
          }
          notify(()=>(t("perf.ruleSteady")));return;
        }
        if(s.actionPlan){notify(()=>t('perf.manuallyApplied',{count:s.actionPlan.cues.length}));return;}
        notify(()=>t('perf.localMotion',{motion:t(({steady:'perf.steady',emphasis:'perf.emphasis',question:'perf.question',count:'perf.count'})[s.motion]||'perf.steady')}));
      }catch(e){if(stamp===serial&&row.isConnected){
        output.textContent='';details.hidden=true;beats.hidden=true;valid=false;translations.load(null);sync();notify(e.message,true);
      }}
    };
    if(now)void render();else timer=setTimeout(render,180);
  }
  promptRefresh.set(row,refresh);
  optimize.onclick=async()=>{
    const config=aiConfiguration();
    if(config.reason||!valid||aiPending()||directionMode(s)!=='ai')return;
    const snapshot=()=>JSON.stringify([s.text,s.language,s.layout,s.avatar,data.mode,data.motionRef,directionMode(s),revision,settingsRevision]);
    const before=snapshot();runningPerformance.add(s);syncAiControls();busy(working);details.open=true;
    notify(()=>t('perf.aiWaiting',{provider:config.label}));
    try{
      const p=await req('/api/performance/plan',{...directorRequest(config),
        text:s.text,language:s.language,hasVideo:Boolean(data.motionRef),preference:s.performancePreference||''});
      if(!row.isConnected||snapshot()!==before)return;
      const draft=await preview({...s,performancePlan:p.plan});
      if(!row.isConnected||snapshot()!==before)return;
      const approved=await previewPerformance(p,draft,output.textContent);
      if(!row.isConnected||snapshot()!==before||!approved)return;
      const backup=structuredClone(data);
      s.performancePlan=p.plan;s.performanceResult={engine:p.engine};s.performanceSummary=p.performance;save(backup);
    }catch(e){
      if(!row.isConnected||snapshot()!==before)return;
      say(()=>t('ux.invalidAI')+' '+e.message,true);
    }finally{
      runningPerformance.delete(s);syncAiControls();busy(working);
      if(row.isConnected)refresh(true,true);
    }
  };
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(output.textContent);setText(copy,()=>(t("prompt.copyDone")));setTimeout(()=>setText(copy,()=>(t("prompt.copy"))),1700);}
    catch{details.open=true;translations.openEnglish();output.focus();notify(()=>(t("prompt.copyError")));}
  };
  refresh(false,true);
  return {invalidate:()=>{revision++;}};
}
function showManualDirector(row,s){
  const panel=row.querySelector('.director');
  if(!directorConfig)return;
  const {kinds,moments,max}=directorConfig;
  const summary=panel.querySelector('summary'),status=panel.querySelector('.director-status'),list=panel.querySelector('.action-cues');
  const add=panel.querySelector('.add-action'),apply=panel.querySelector('.apply-actions'),bring=panel.querySelector('.import-performance');
  const copied=cues=>JSON.parse(JSON.stringify(cues));
  let cues=copied(s.actionDraft||s.actionPlan?.cues||[]);
  panel.open=Boolean(s.actionOpen||s.actionPlan?.cues?.length||cues.length);
  panel.ontoggle=()=>{if(row.isConnected){s.actionOpen=panel.open;save();}};
  const dirty=()=>JSON.stringify(s.actionPlan?.cues||[])!==JSON.stringify(cues);
  const sync=(msg='',error=false)=>{
    showMotionMode(row,s);
    const n=s.actionPlan?.cues?.length||0;
    const line=s.text.trim().replace(/\s+/gu,' ');
    const stale=(s.actionPlan?.cues||[]).some(c=>anchored(c.when)&&(!line.includes(c.cue)||line.indexOf(c.cue)!==line.lastIndexOf(c.cue)));
    setText(summary,()=>n?t('perf.usingDraft',{count:n}):t('perf.edit'));
    status.className='director-status quiet'+(error||stale?' error':'');
    setText(status,()=>typeof msg==='function'?msg():msg||(stale?t('perf.draftAnchorInvalid'):dirty()?t('perf.draftPending'):n?t('perf.draftActive'):t('perf.quickHelp')));
    add.disabled=cues.length>=max;apply.disabled=!dirty()||!s.text.trim();
    bring.hidden=!s.performanceSummary?.length||cues.length>0;
  };
  const edited=()=>{s.actionDraft=copied(cues);save();sync();};
  const make=(tag,value,key,limit,rows)=>{
    const field=Object.assign(document.createElement(tag),{value,maxLength:limit});
    field.dataset.cueField=key;if(rows)field.rows=rows;return field;
  };
  function draw(){
    list.replaceChildren();
    cues.forEach((c,n)=>{
      const card=text('','article');card.className='action-cue';
      const heading=text('','div');heading.className='row';heading.append(text(()=>t('perf.cueIndex',{number:n+1}),'h4'));
      const move=button(()=>(t("perf.moveUp")),()=>{[cues[n-1],cues[n]]=[cues[n],cues[n-1]];edited();draw();});move.type='button';move.hidden=n===0;move.className='text-button';
      const remove=button(()=>(t("perf.removeCue")),()=>{cues.splice(n,1);edited();draw();});remove.type='button';remove.className='text-button';heading.append(move,remove);
      const fields=text('','div');fields.className='fields';const when=options(moments,c.when),kind=options(kinds,c.kind);
      fields.append(labeled('动作时机',when),labeled('选择动作',kind));
      const phrase=make('input',c.cue||'','cue',56);bindAttr(phrase,"placeholder",()=>(t("perf.anchorHint")));
      const phraseLabel=labeled('台词锚点',phrase);phraseLabel.className='action-phrase';phraseLabel.hidden=!anchored(c.when);
      const direction=make('textarea',c.direction||'','direction',240,2);bindAttr(direction,"placeholder",()=>(t("perf.cueExample")));
      direction.oninput=()=>{c.direction=direction.value;delete c.directionZh;edited();};phrase.oninput=()=>{c.cue=phrase.value;edited();};
      when.onchange=()=>{c.when=when.value;phraseLabel.hidden=!anchored(c.when);if(!anchored(c.when)){c.cue='';phrase.value='';}edited();};
      kind.onchange=()=>{c.kind=kind.value;c.direction=direction.value=kinds[c.kind].direction;delete c.directionZh;edited();};
      card.append(heading,fields,phraseLabel,labeled('动作提示词（可编辑）',direction));list.append(card);
    });
    sync();
  }
  add.onclick=()=>{if(cues.length>=max)return;cues.push({when:'opening',kind:'custom',cue:'',direction:''});edited();draw();list.querySelector('.action-cue:last-child textarea')?.focus();};
  bring.onclick=()=>{
    if(cues.length||!s.performanceSummary?.length)return;
    cues=s.performanceSummary.map(b=>({when:b.when,kind:'custom',cue:b.anchor,direction:b.direction,...(b.directionZh?{directionZh:b.directionZh}:{})}));
    edited();draw();sync(()=>t('perf.draftImported'));
  };
  apply.onclick=async()=>{
    const signature=()=>JSON.stringify([s.text,cues,directionMode(s),s.layout,s.avatar,data.mode]);
    const before=signature();if(validatingActions.has(s))return;validatingActions.add(s);
    try{
      const plan=await req('/api/actions/validate',{text:s.text,cues});
      if(!row.isConnected||signature()!==before)return;
      delete s.promptSource;
      if(plan.cues.length)s.actionPlan=plan;else delete s.actionPlan;
      s.actionDraft=copied(plan.cues);cues=copied(plan.cues);save();draw();
      sync(()=>t(plan.cues.length?'perf.draftApplied':'perf.draftCleared'));
      promptRefresh.get(row)?.(true,true);
    }catch(e){if(row.isConnected&&signature()===before)sync(e.message,true);}
    finally{validatingActions.delete(s);}
  };
  panel.querySelector('.reset-actions').onclick=()=>{delete s.actionPlan;delete s.promptSource;cues=[];edited();draw();sync(()=>t('perf.quickRestored'));promptRefresh.get(row)?.(true,true);};
  draw();
  return {sync,reload(){cues=copied(s.actionDraft||s.actionPlan?.cues||[]);draw();}};
}
const sceneTabs=new WeakMap(), measuredAudio=new Map(), timelineJobs=new Map(), validatingActions=new Set();
const sceneEditorLocked=()=>working||assetOps>0||aiPending()||validatingActions.size>0;
let viewportReset=true,mountedPreview=null,mountedAnimation=null,submittingSegment=null;
const sceneSelectionKey=()=>projectsUI.record&&`avatar-studio.scene-selection.v1:${projectsUI.record.id}`;
function rememberScene(){try{const key=sceneSelectionKey();if(key)localStorage.setItem(key,String(current));}catch{}}
function resetSceneSelection(index=0){current=Number.isSafeInteger(index)?Math.max(0,Math.min(index,data.scenes.length-1)):0;viewportReset=true;rememberScene();}
function restoreSceneSelection(){try{const key=sceneSelectionKey(),n=key?Number(localStorage.getItem(key)):0;if(Number.isInteger(n)&&n>=0&&n<data.scenes.length)current=n;}catch{}}
const timeline=makeSceneTimeline({root:$('scene-timeline'),t,tools:{
  getDraft:()=>data,type:()=>projectsUI.record?.type,
  locked:()=>sceneEditorLocked()||Boolean(mountedAnimation?.invalidRange),
  commit:(backup,index)=>{resetSceneSelection(index);save(backup);showScenes();syncVoiceRows();},
  onBatch:(action,indices)=>batchSelected(action,indices)
},onSelect:i=>{
  if(i===current||!data.scenes[i])return;
  if(mountedAnimation?.invalidRange)return say(()=>t('animation.rangeUnsaved'),true);
  if(sceneEditorLocked())return say(()=>t('project.busy'));
  changes.select(i);current=i;rememberScene();showScenes();
}});
const presenterInputs=s=>presenterFingerprint(data,s);
const takeInputs=s=>takeFingerprint(data,s);
const takeState=s=>{
  const take=s.timelineTake,job=take&&timelineJobs.get(take.id), row=job?.quality?.rows?.[take.scene];
  return {job,row,old:Boolean(take?.inputs&&take.inputs!==takeInputs(s))};
};
const segmentHasOutput=(s,row=takeState(s).row)=>s.timelineTake?.hadResult===true||
  Boolean(row?.attempts?.some(attempt=>attempt.usable&&attempt.output));
function segmentGenerationLabel(s,index){
  if(!s)return t('jobs.test');
  const {job,row}=takeState(s);
  const generating=s===submittingSegment||job?.status==='running'&&
    (job.kind==='test'&&!row?.selected||row?.attempts?.some(a=>a.status==='running'));
  return t(generating?'jobs.segmentGenerating':segmentHasOutput(s,row)?'jobs.segmentRegenerate':'jobs.segmentGenerate',
    {number:sceneNumber(index)});
}
function timelineState(s){
  const {job,row,old}=takeState(s);
  if(old)return 'stale';
  if(row?.selected)return 'done';
  if(job?.status==='error'||job?.status==='paused'||s.voiceError)return 'error';
  if(job?.status==='review'&&row)return 'review';
  if(job?.status==='running'||s.voicePending||data.voiceBatch&&voiceJobStates.get(data.voiceBatch.id)?.status==='running'&&!hasApprovedAudio(s))return 'running';
  return !voiceContext(s).text?'draft':!hasApprovedAudio(s)?'audio':'ready';
}
function sceneSummary(s,i){
  const script=voiceContext(s).text,layoutKey={host:'scene.layoutHost',split:'scene.layoutSplit',pip:'scene.layoutPip',key:'scene.layoutKey',board:'scene.layoutBoard'};
  const title=excerpt(s.graphic?.title||s.visual?.title||script,90)||t('timeline.emptyTitle');
  const measured=approvedSeconds(s);
  const estimate=estimateFor(s),status=timelineState(s), statusLabel=t('timeline.status.'+status);
  const duration=Number.isFinite(measured)&&measured>0?t('common.seconds',{seconds:measured.toFixed(1)}):Number.isFinite(estimate)?t('timeline.estimated',{seconds:estimate.toFixed(1)}):'–';
  const layout=s.explainerKind?t('explainer.'+s.explainerKind):data.presentation?uiCopy(PRESENTATION_LAYOUTS[s.layout]):
    data.mode==='lecture'?t(layoutKey[s.layout]):t('output.'+talkFormat(data));
  const source=s.pages?.length?t('deck.sourcePage',{number:s.pages.join(', ')}):s.animationMeta?.name||(s.broll||s.avatar||s.animationHtml?t('timeline.assetPresent'):'');
  const range=s.animation?.end!=null?t('animation.summaryRange',{start:s.animation.start,end:s.animation.end}):'';
  return {number:sceneNumber(i),title,duration,status,statusLabel,summary:[title,script!==title?excerpt(script,96):'',layout,source,range,statusLabel].filter(Boolean)};
}
function approvedSeconds(s){const track=voiceCandidates(s).find(v=>v.asset===s.audio);return hasApprovedAudio(s)?
  s.audioApproval.seconds??measuredAudio.get(s.audio)??track?.seconds??track?.stats?.seconds:null;}
function syncTimeline(){
  shell?.sync();
  preflight.sync();
  if(!projectsUI.record||$('project-editor').hidden||manuscriptSourceOpen())return;
  timeline.update({items:data.scenes.map(sceneSummary),selected:current,reset:viewportReset});viewportReset=false;
  setText($('test'),()=>segmentGenerationLabel(data.scenes[current],current));
  mountedPreview?.();mountedAnimation?.refresh();mountedCaptions?.refresh();
}
document.addEventListener('avatar-ui-language',()=>syncTimeline());

function showScenes(){
  mountedCaptions=null;
  const host=$('scenes');mountedAnimation?.destroy();mountedAnimation=null;releasePlayback(host);host.replaceChildren();mountedPreview=null;
  current=Math.min(Math.max(0,current),Math.max(0,data.scenes.length-1));
  if(!projectsUI.record||$('project-editor').hidden||manuscriptSourceOpen()){syncManuscript();shell?.sync();preflight.sync();return;}
  const i=current,s=data.scenes[i];
  if(s){
    const studioRole=studioAnimationRole(data,s);
    const supportsAnimation=Boolean(studioRole)||data.mode==='lecture'&&!data.presentation&&(!isExplainer()||s.explainerKind==='board'||s.explainerKind==='overlay');
    s.directionMode=directionMode(s);
    s.videoSource=pictureChoice(s);
    const row=$('scene-template').content.firstElementChild.cloneNode(true);
    row.dataset.sceneIndex=String(i);
    row.querySelector('h3').append(text(()=>t('scene.editIndex',{p0:sceneNumber(i)})));
    row.classList.add('selected');
    row.querySelector('.visual').hidden=data.mode==='talk';row.querySelector('.layout-field').hidden=data.mode==='talk';
    row.querySelector('.remove').disabled=data.scenes.length===1;
    const refreshSlide=presentationUI.decorate(row,s);
    row.querySelector('.remove').hidden=isExplainer();
    row.querySelector('.remove').onclick=()=>timeline.command('delete',i);
    const count=row.querySelector('.counter');const showCount=()=>{count.textContent=`${s.text.length}/240`;};showCount();
    for(const control of row.querySelectorAll('[data-key]')){
      const k=control.dataset.key;control.value=s[k]||blank()[k];
      control.oninput=()=>{
        if(s[k]===control.value)return;
        if(k==='layout'&&data.presentation?.mode==='studio'&&s.animationHtml){control.value=s.layout;return;}
        s[k]=control.value;if(k==='text'||k==='language')clearPerformance(s);
        finalPrompt.invalidate();save();showCount();showMotionMode(row,s);director?.sync();voiceWidgets.get(row)?.();promptRefresh.get(row)?.(k==='text');syncManuscript();syncTimeline();
        if(k==='layout'&&data.presentation)showScenes();
      };
    }
    for(const control of row.querySelectorAll('[data-visual]')){
      const k=control.dataset.visual;control.value=s.visual[k]||'';
      control.oninput=()=>{s.visual[k]=control.value;save();syncTimeline();};
    }
    if(isExplainer()){
      row.querySelector('.layout-field').hidden=true;
      row.querySelector('.remove').hidden=true;
      row.querySelector('[data-key="text"]').readOnly=true;
      row.querySelector('[data-key="language"]').disabled=true;
      const visual=row.querySelector('.visual');visual.hidden=!isBoard(s);
      visual.querySelector('.fields').hidden=true;
      visual.querySelector(':scope > label').hidden=true;
      row.querySelector('h3').append(text(()=>` · ${t('explainer.'+s.explainerKind)}`));
    }
    let chart,refreshVisual=()=>{};
    for(const control of row.querySelectorAll('[data-media]')){
      const k=control.dataset.media, output=row.querySelector(`[data-show="${k}"]`);
      if(k==='broll'&&supportsAnimation)control.accept='image/png,image/jpeg,image/webp';
      function changeMedia(asset){
        if(k==='avatar'){
          replacePresenterClip(s,asset);
          finalPrompt.invalidate();showMotionMode(row,s);promptRefresh.get(row)?.(false,true);
          voiceWidgets.get(row)?.();
        }else{
          s[k]=asset;
          if(k==='broll'){delete s.animation;delete s.animationHtml;delete s.animationMeta;}
        }
        save();show();chart?.refresh();syncManuscript();
      }
      function show(){releasePlayback(output);output.replaceChildren();if(!s[k])return;
        if(k==='broll'&&supportsAnimation&&s.animation)return;
        const link=text(()=>(t("asset.view")),'a');link.href='/assets/'+encodeURIComponent(s[k]);link.target='_blank';link.rel='noopener';
        const clear=text(()=>(t("asset.clear")),'button');clear.type='button';clear.className='text-button';clear.onclick=()=>changeMedia('');
        if(/\.(mp4|webm|mov)$/iu.test(s[k]))previewControl(output,link.href,'video');
        output.append(link,' ',clear);
      }show();if(k==='broll')refreshVisual=show;
      control.onchange=async()=>{try{say(()=>(t("asset.saving")));const file=control.files[0];if(file){const asset=await upload(file);if(!data.scenes.includes(s))return;
        changeMedia(asset);say(()=>(t("asset.saved")));}}catch(e){say(e.message,true);}finally{control.value='';}};
    }
    const director=showManualDirector(row,s);showMotionMode(row,s);
    host.append(row);
    const finalPrompt=showFinalPrompt(row,s,director);
    let tab,previewPanel,audioMounted=false,animationUI;
    let initialTab=sceneTabs.get(s);
    if(!initialTab)try{initialTab=sessionStorage.getItem(sceneSelectionKey()+':tab:'+i);}catch{}
    const panels=mountSceneTabs(row,initialTab,selected=>{
      if(tab&&tab!==selected){const previous=row.querySelector(`[data-scene-panel="${tab}"]`);for(const player of previous.querySelectorAll('video,audio'))player.pause();}
      tab=selected;sceneTabs.set(s,tab);
      try{sessionStorage.setItem(sceneSelectionKey()+':tab:'+i,tab);}catch{}
      if(tab==='audio'&&!audioMounted){audioMounted=true;showSceneAudio(row,s,i);}
      if(tab==='preview')previewPanel?.();
      if(tab!=='visual')animationUI?.pause();
    });
    const captionHost=document.createElement('div');panels.captions.append(captionHost);
    mountedCaptions=mountCaptionTools(captionHost,{scene:s,project:data,req,save,approved:()=>hasApprovedAudio(s),locked:sceneEditorLocked,
      pending:flag=>{assetOps+=flag?1:-1;syncTimeline();}});
    captionHost.querySelector('details').open=true;
    if(studioRole||isExplainer()&&supportsAnimation){
      const owner=data;
      chart=graphicEditor(panels.visual,{
        studio:Boolean(studioRole),
        read:()=>({scene:s,graphic:s.graphic,title:studioRole?s.graphic?.title:s.visual.title,body:s.visual.body,
          style:data.graphicStyle,overlay:s.layout==='layered',seconds:approvedSeconds(s)||estimateFor(s),
          external:Boolean(s.animationHtml||s.broll),evidence:s.evidence}),
        canSave:()=>owner===data&&data.scenes[i]===s&&current===i&&!sceneEditorLocked()&&!lastRunning,
        validate:studioRole?async graphic=>(await req('/api/presentation/graphic',{
          projectId:projectsUI.record.id,deckId:data.presentation.deckId,pages:s.pages,
          evidence:s.evidence,pageNotes:data.deckWork?.deckId===data.presentation.deckId?data.deckWork.pageNotes:undefined,
          graphic,text:s.text
        })).graphic:undefined,
        onSave:g=>{updateSceneGraphic(data,i,g);save();refreshSlide?.();},
      });
    }
    if(supportsAnimation){
      animationUI=attachAnimationUI({root:panels.visual,scene:s,studioRole,upload,request:req,t,isActive:()=>row.isConnected&&data.scenes.includes(s),
        approvedSeconds:()=>approvedSeconds(s),onChange:()=>{refreshVisual();refreshSlide?.();chart?.refresh();save();},
        onUploadPending:pending=>{assetOps+=pending?1:-1;preflight.sync();}});
      mountedAnimation=animationUI;
    }
    previewPanel=mountSegmentPreview(panels.preview,s,()=>tab==='preview');mountedPreview=previewPanel;previewPanel();
    for(const mode of ['ai','manual'])row.querySelector('.mode-'+mode).onclick=()=>{
      if(s.directionMode===mode)return;
      s.directionMode=mode;finalPrompt.invalidate();save();showMotionMode(row,s);director?.sync();promptRefresh.get(row)?.(true,true);
    };
  }
  syncManuscript();syncTimeline();
}
for(const k of ['title','mode'])$(k).oninput=()=>{
  if(k==='mode'&&sceneEditorLocked()){$(k).value=data[k];return say(()=>t('project.busy'));}
  if(k==='mode'&&bodyChoice){resetBodyChoice();showAnchor();}
  if(k==='mode')delete data.agentPortraitDraft;
  data[k]=$(k).value;
  if(k==='mode'&&invalidateMismatchedPortrait()){
    showAnchor();
  }
  save();if(k==='mode'){syncTalkOutput();showScenes();syncTailOption();}
};
$('tailAnchor').onchange=()=>{data.tailAnchor=$('tailAnchor').checked;data.tailAnchorUserChoice=true;save();syncTailOption();};
for(const k of ['consent','captions','aiLabel'])$(k).onchange=()=>{data[k]=$(k).checked;save();syncVoiceRows();syncManuscript();};
let manuscriptPlanning=false,manuscriptPreview=null,manuscriptMessage='',manuscriptError=false,manuscriptSubmitting=false,manuscriptSelected=0,previousManuscriptPreview=null,manuscriptEditing=false;
const manuscriptTimeline=makeSceneTimeline({root:$('manuscript-timeline'),t,onSelect:i=>{manuscriptSelected=i;drawManuscriptPreview();}});
const manuscriptSourceAllowed=()=>['manuscript','free'].includes(projectsUI.record?.type);
const manuscriptSourceOpen=()=>manuscriptSourceAllowed()&&manuscriptEditing;
function syncManuscriptView(){
  const type=projectsUI.record?.type,editing=manuscriptSourceOpen(),toggle=$('manuscript-draft-toggle');
  toggle.hidden=!manuscriptSourceAllowed();
  toggle.setAttribute('aria-expanded',String(editing));
  setText(toggle,()=>t(editing?'script.closeDraft':'script.openDraft'));
  $('manuscript-script-controls').hidden=!editing;
  $('scene-timeline').hidden=editing;$('scenes').hidden=editing;$('scene-timing-hint').hidden=editing;
  $('add').hidden=editing||['presentation','explainer'].includes(type);
  if(type&&manuscriptSourceAllowed())$('project-generate').hidden=editing;
}
function visitManuscript(open,{focus=false}={}){
  if(!manuscriptSourceAllowed()||sceneEditorLocked())return;
  manuscriptEditing=Boolean(open);
  $('manuscript-panel').open=manuscriptEditing||data.scenes.some(s=>s.manuscriptKey);
  syncManuscriptView();showScenes();
  if(focus&&manuscriptEditing){$('manuscript-panel').scrollIntoView({block:'start'});$('manuscript-text').focus({preventScroll:true});}
}
$('manuscript-draft-toggle').onclick=()=>visitManuscript(!manuscriptEditing);
$('project-manuscript-jump').onclick=()=>visitManuscript(true,{focus:true});
const manuscriptSource=()=>[$('manuscript-text').value,$('manuscript-language').value,data.motionRef||''];
function loadManuscript(){
  $('manuscript-text').value=data.manuscriptText||'';
  $('manuscript-language').value=data.manuscriptLanguage==='en'?'en':'zh';
  manuscriptPreview=null;manuscriptMessage='';manuscriptError=false;drawManuscriptPreview();
}
const requiresClip=s=>!isBoard(s)&&pictureChoice(s)==='reuse';
// A provisional batch track cannot stand in for explicit lip-sync approval
// when the scene is bound to existing presenter footage.
const draftForBatch=scene=>requiresClip(scene)?null:matchingBatchDraft(scene,data.voiceRef);
function invalidFilmInput(scenes){
  for(const s of scenes){
    if(!voiceContext(s).text)return ()=>t('script.missingLine');
    if(!requiresClip(s))continue;
    const n=data.scenes.indexOf(s)+1;
    if(!s.avatar)return ()=>t('script.reuseVideo',{n});
    if(!hasApprovedAudio(s))return ()=>t('script.reuseAudio',{n});
  }
  return null;
}
function missingForBatch(){return data.scenes.filter(s=>!hasApprovedAudio(s)&&!draftForBatch(s));}
function syncManuscript(){
  syncManuscriptView();
  const c=aiConfiguration(),hasText=$('manuscript-text').value.trim().length>0;
  const locked=working||lastRunning||manuscriptSubmitting;
  $('manuscript-ai').disabled=!hasText||!c.provider||aiPending();
  $('manuscript-rules').disabled=!hasText||aiPending();
  $('manuscript-planning').hidden=!manuscriptPlanning;
  setText($('manuscript-provider'),()=>c.provider?t('script.provider',{p0:c.label}):uiCopy(c.reason));
  const hasPreview=Boolean(manuscriptPreview&&manuscriptPreview.owner===data&&manuscriptPreview.input===JSON.stringify(manuscriptSource()));
  $('manuscript-review').hidden=!hasPreview;
  $('manuscript-apply').disabled=!hasPreview||locked||aiPending();
  setText($('manuscript-state'),manuscriptMessage);
  $('manuscript-state').classList.toggle('error',manuscriptError);
  $('manuscript-backup').hidden=!projectsUI.backup;
  const enabled=(data.mode==='talk'||Boolean(data.presentation||data.explainer))&&data.scenes.some(s=>s.manuscriptKey);
  $('manuscript-production').hidden=!enabled||manuscriptSourceOpen();
  const missing=missingForBatch(),batchJob=voiceJobStates.get(data.voiceBatch?.id);
  const centerIssue=verticalIssueFor(data.scenes);
  const invalid=invalidFilmInput(data.scenes);
  const issue=data.scenes.flatMap((s,i)=>missing.includes(s)&&voiceCandidates(s).some(t=>t.batch&&t.ref===data.voiceRef&&t.alignedSeconds===null&&sameVoiceContext(s,t))?[i+1]:[]);
  const batchMessage=()=>manuscriptSubmitting?t('script.batchSubmitting'):batchJob?.status==='running'?jobStep(batchJob):
    ['error','paused'].includes(batchJob?.status)?jobStep(batchJob)+' · '+t('script.resumeHint'):
    !data.consent?t('script.rights'):invalid?invalid():!data.voiceRef&&missing.length?t('script.chooseVoice'):
    [t('script.batchReady',{p0:data.scenes.length-missing.length,p1:data.scenes.length}),
      issue.length?t('script.durationIssues',{segments:issue.join(', ')}):'',
      centerIssue?uiCopy(centerIssue):data.scenes.some(newTake)&&(!data.anchor||!data.anchorApproved)?t('script.needAnchor'):''].filter(Boolean).join(' ');
  setText($('manuscript-batch-state'),batchMessage);
  $('manuscript-voice').disabled=!enabled||locked||aiPending()||!data.consent||!data.voiceRef||Boolean(invalid)||!missing.length||sharedQueue==='busy'||sharedQueue==='offline';
  const needAnchor=data.scenes.some(newTake);
  $('manuscript-film').disabled=!enabled||locked||aiPending()||!data.consent||(needAnchor&&(!data.anchor||!data.anchorApproved))||Boolean(centerIssue||invalid||missing.length);
  setText($('manuscript-film'),()=>(data.scenes.every(hasApprovedAudio)?t("script.renderAll"):t("audio.confirmRender")));
  presentationUI.batch(enabled);
}
function drawManuscriptPreview(){
  const host=$('manuscript-preview');host.replaceChildren();
  const reset=previousManuscriptPreview!==manuscriptPreview;
  if(reset)manuscriptSelected=0;previousManuscriptPreview=manuscriptPreview;
  const scenes=manuscriptPreview?.result.scenes||[];
  manuscriptTimeline.update({items:scenes.map((s,i)=>({title:excerpt(s.text),number:sceneNumber(i),duration:t('timeline.estimated',{seconds:s.estimateSeconds}),summary:excerpt(s.text)})),selected:manuscriptSelected,reset});
  const s=scenes[manuscriptSelected];if(!s)return;
  const item=document.createElement('li');item.value=manuscriptSelected+1;
  item.append(text(()=>t('scene.estimate',{p0:sceneNumber(manuscriptSelected),p1:s.estimateSeconds}),'strong'),text(s.text,'p'));
  item.append(text(()=>(s.performanceSummary.length?s.performanceSummary.map(v=>`「${v.anchor}」${v.label}`).join('；'):t('perf.noExtra')),'small'));
  host.append(item);
}
document.addEventListener('avatar-ui-language',()=>{if(manuscriptPreview)drawManuscriptPreview();});
function changeManuscript(){
  data.manuscriptText=$('manuscript-text').value;data.manuscriptLanguage=$('manuscript-language').value;
  manuscriptPreview=null;manuscriptMessage='';manuscriptError=false;save();drawManuscriptPreview();syncManuscript();
}
$('manuscript-text').oninput=changeManuscript;
$('manuscript-language').onchange=changeManuscript;
async function prepareManuscript(useAi){
  const owner=data,input=JSON.stringify(manuscriptSource()),[script,language,reference]=JSON.parse(input);
  const config=useAi?aiConfiguration():{provider:'rules'};
  if(!config.provider||manuscriptPlanning)return;
  const settings=settingsRevision;
  manuscriptPlanning=true;manuscriptPreview=null;manuscriptError=false;
  manuscriptMessage=()=>t(useAi?'script.aiWorking':'script.rulesWorking');busy(working);
  try{
    const result=await req('/api/manuscript/plan',{...directorRequest(config),text:script,language,hasVideo:Boolean(reference)});
    if(owner!==data||input!==JSON.stringify(manuscriptSource())||(useAi&&settings!==settingsRevision)){
      if(owner===data)manuscriptMessage=()=>t('script.stale');return;
    }
    manuscriptPreview={owner,input,result};
    manuscriptMessage=()=>[t('script.planResult',{count:result.scenes.length,engine:result.engine}),
      result.fallback||t('script.coverage'),result.dropped?t('script.dropped',{count:result.dropped}):''].filter(Boolean).join(' ');
    drawManuscriptPreview();
  }catch(e){if(owner===data&&input===JSON.stringify(manuscriptSource())){
    manuscriptError=true;manuscriptMessage=()=>e.message+' · '+t('script.rulesAlternative');
  }}finally{manuscriptPlanning=false;busy(working);}
}
$('manuscript-ai').onclick=()=>prepareManuscript(true);
$('manuscript-rules').onclick=()=>prepareManuscript(false);
$('manuscript-apply').onclick=()=>{
  if(sceneEditorLocked())return say(()=>t('project.busy'));
  const pending=manuscriptPreview;
  if(!pending||pending.owner!==data||pending.input!==JSON.stringify(manuscriptSource())||$('manuscript-apply').disabled)return;
  const stamp=crypto.randomUUID();
  const next={...data,mode:'talk',voiceBatch:null,scenes:pending.result.scenes.map((scene,i)=>({...blank(),...scene,...keptNarration(scene,data.scenes[i]),manuscriptKey:`${stamp}:${i}`}))};
  const backup=data;data=next;delete data.agentPortraitDraft;invalidateMismatchedPortrait();resetSceneSelection(manuscriptSelected);manuscriptEditing=false;save(backup);manuscriptPreview=null;drawManuscriptPreview();
  const applied=data.scenes.length;manuscriptMessage=()=>t('script.applied',{p0:applied});
  showTop();showScenes();
};
function exportProject(raw,name){
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),500);
}
$('manuscript-backup').onclick=()=>{const raw=projectsUI.backup;if(raw)exportProject(JSON.stringify({...raw,projectType:projectsUI.record?.type},null,2),'avatar-before-manuscript.json');};
$('manuscript-voice').onclick=async()=>{
  if($('manuscript-voice').disabled)return;
  const owner=data,slots={},ref=data.voiceRef,missing=missingForBatch();
  for(const [i,s] of data.scenes.entries()){
    if(!missing.includes(s))continue;
    s.manuscriptKey||=crypto.randomUUID();
    slots[String(i+1).padStart(2,'0')]={...voiceContext(s),key:s.manuscriptKey,ref};
  }
  manuscriptSubmitting=true;manuscriptMessage='';manuscriptError=false;busy(true);
  try{
    const j=await req('/api/jobs',{kind:'voice-batch',plan:{...data,scenes:data.scenes.map(sceneWithoutVoiceReview)},voiceBatchScenes:Object.keys(slots)});
    if(owner===data){data.voiceBatch={id:j.id,slots};save();}
    await refresh();
  }catch(e){if(owner===data){manuscriptError=true;manuscriptMessage=e.message;}}
  finally{manuscriptSubmitting=false;busy(false);scheduleRefresh();}
};
$('manuscript-film').onclick=async()=>{
  syncManuscript();
  if($('manuscript-film').disabled||sceneEditorLocked())return;
  if(mountedAnimation?.invalidRange)return say(()=>t('animation.rangeUnsaved'),true);
  const adopt=data.scenes.map(s=>hasApprovedAudio(s)?null:draftForBatch(s));
  if(data.scenes.some((s,i)=>!hasApprovedAudio(s)&&!adopt[i])||!confirmFilm())return;
  data.scenes.forEach((s,i)=>{if(adopt[i]){Object.assign(s,adoptAudio(s,adopt[i]));s.voiceSelected=adopt[i].asset;}});
  save();syncVoiceRows();syncManuscript();await start('full',{confirmed:true});
};
function stageCandidate(asset,stage,job='',prompt='',framing=null,photoStyle='',method=''){data.anchorCandidate=asset;data.anchorCandidateJob=job;data.anchorImagePrompt=prompt;data.anchorCandidateFraming=framing;data.anchorCandidateStyle=photoStyle;data.anchorCandidateMethod=method;data.candidateStage=stageLabels[stage]?stage:'studio';save();showAnchor();$('anchor-review').scrollIntoView({block:'nearest'});}
const audioDetailsCache=new Map(),voiceWidgets=new WeakMap(),voiceClocks=new WeakMap();
let voiceJobStates=new Map(),voiceStatusCount=0;
function audioDetails(asset){
  if(!audioDetailsCache.has(asset))audioDetailsCache.set(asset,req('/api/audio/info',{asset}).catch(e=>{audioDetailsCache.delete(asset);throw e;}));
  return audioDetailsCache.get(asset);
}
const eligibleDuration=p=>Number.isFinite(p?.alignedSeconds);
function syncVoiceRows(){for(const row of $('scenes').children)voiceWidgets.get(row)?.();}
function receiveVoiceDrafts(items){
  const jobs=new Map(items.map(j=>[j.id,j]));let dirty=false;
  voiceJobStates=jobs;
  for(const s of data.scenes){
    const pending=s.voicePending, job=jobs.get(pending?.id);if(!job)continue;
    if(job.status==='done'&&job.asset){
      keepVoiceCandidate(s,{...pending,asset:job.asset,source:'vox',stats:job.stats,voiceSettings:job.voiceSettings,voiceDelivery:job.voiceDelivery});
      delete s.voicePending;delete s.voiceError;dirty=true;
    }else if(['error','paused'].includes(job.status)){
      s.voiceError=job.error||'上次任务未完成，可以重新生成。';delete s.voicePending;dirty=true;
    }
  }
  const batch=data.voiceBatch;
  if(receiveBatchDrafts(data.scenes,batch,jobs.get(batch?.id),data.voiceRef))dirty=true;
  if(dirty)save();
}
function showSceneAudio(row,s,index){
  const get=sel=>row.querySelector(sel), generate=get('.generate-voice'),status=get('.voice-status');
  const wait=get('.voice-wait'),phaseLabel=get('.voice-phase'),elapsedLabel=get('.voice-elapsed');
  status.id='voice-status-'+(++voiceStatusCount);generate.setAttribute('aria-describedby',status.id);
  const adopt=get('.adopt-track'),choiceStatus=get('.voice-choice-status'),confirm=get('.review-existing-track');
  const compare=get('.voice-compare'),candidateList=get('.voice-candidate-list'),countBadge=get('.voice-candidate-count');
  const uploadTrack=get('[data-audio-upload]'),uploadPane=get('.upload-track');
  const tuning=get('.voice-tuning'),tuningFields=get('.voice-fields'),cfg=get('.voice-cfg'),steps=get('.voice-steps');
  const seedMode=get('.voice-seed-mode'),seed=get('.voice-seed'),seedField=get('.voice-seed-field');
  const deliveryBox=get('.voice-delivery'),delivery=get('.voice-delivery-select'),deliverySource=get('.voice-delivery-source');
  const active={box:get('.active-track'),player:get('.active-track-player'),badge:get('.active-track .audio-duration')};
  const panels=new Map();
  let previousCandidates=null;
  let lastPicture=pictureChoice(s),submittingAt=0;
  for(const [id,preset] of Object.entries(VOICE_DELIVERIES))delivery.add(uiOption(preset.label,id));
  delivery.value=Object.hasOwn(VOICE_DELIVERIES,s.voiceDelivery)?s.voiceDelivery:
    data.showDefaults?.delivery==='steady'?'steady':DEFAULT_VOICE_DELIVERY;
  function showDelivery(){
    const preset=VOICE_DELIVERIES[delivery.value];
    setText(get('.voice-delivery-hint'),()=>uiCopy(preset.hint));
    deliverySource.hidden=!preset.source;
    get('.voice-delivery-instruction').textContent=preset.instruction;
    if(preset.source){
      const link=deliverySource.querySelector('a');link.href=preset.source;setText(link,()=>preset.sourceLabel?uiCopy(preset.sourceLabel):t('audio.official'));
    }
  }
  delivery.onchange=()=>{s.voiceDelivery=delivery.value;save();showDelivery();};
  showDelivery();
  const d=VOICE_OPTIONS.defaults;
  const fillOptions=(select,values,defaultValue,fmt)=>select.replaceChildren(...values.map(v=>setText(new Option('',v),()=>fmt(v)+(v===defaultValue?t('audio.default'):''))));
  fillOptions(cfg,VOICE_OPTIONS.cfg,d.cfg,v=>v.toFixed(1));
  fillOptions(steps,VOICE_OPTIONS.steps,d.steps,v=>t('audio.stepCount',{number:v}));
  seed.max=VOICE_OPTIONS.maxSeed;
  const getOptions=()=>parseVoiceOptions({cfg:Number(cfg.value),steps:Number(steps.value),seedMode:seedMode.value,seed:seed.valueAsNumber});
  function writeOptions(value){
    cfg.value=value.cfg;steps.value=value.steps;seedMode.value=value.seedMode;seed.value=value.seed;
    seedField.hidden=seedMode.value!=='fixed';
  }
  try{writeOptions(parseVoiceOptions(s.voiceOptions));}catch{writeOptions(d);}
  const persistOptions=()=>{
    seedField.hidden=seedMode.value!=='fixed';
    try{s.voiceOptions=getOptions();save();}catch{/* A partially entered seed is validated at submission. */}
  };
  cfg.onchange=steps.onchange=seedMode.onchange=seed.oninput=persistOptions;
  get('.reset-voice-tuning').onclick=()=>{writeOptions(d);delete s.voiceOptions;save();};
  if(lastPicture==='reuse'&&!s.audio)uploadPane.open=true;
  function track(panel,asset){
    panel.box.hidden=!asset;
    if(panel.asset===asset)return;
    panel.asset=asset;panel.info=null;panel.badge.classList.remove('error');panel.badge.title='';
    releasePlayback(panel.player);panel.player.replaceChildren();
    if(asset)previewControl(panel.player,'/assets/'+encodeURIComponent(asset),'audio');
    setText(panel.badge,()=>(asset?t("audio.readDuration"):''));
    if(!asset)return;
    audioDetails(asset).then(p=>{
      if(panel.asset!==asset||!panel.box.isConnected)return;
      panel.info=p;const seconds=p.seconds.toFixed(2),aligned=p.alignedSeconds;
      if(Number.isFinite(p.seconds)&&p.seconds>0){measuredAudio.set(asset,p.seconds);if(s.audio===asset&&hasApprovedAudio(s)&&!Number.isFinite(s.audioApproval.seconds)){s.audioApproval.seconds=p.seconds;save();}}
      setText(panel.badge,()=>aligned===null?t('audio.durationOut',{seconds,min:p.minSeconds,max:p.maxSeconds}):
        t('audio.timingDetails',{seconds,clip:aligned.toFixed(2)===seconds?'':t('audio.alignedDetails',{seconds:aligned.toFixed(2)})}));
      panel.badge.classList.toggle('error',aligned===null);render();syncTimeline();
    }).catch(e=>{
      if(panel.asset!==asset||!panel.box.isConnected)return;
      panel.info={error:e.message};setText(panel.badge,()=>(t("audio.readFailed")));panel.badge.title=e.message;panel.badge.classList.add('error');render();
    });
  }
  function drawCandidates(records){
    if(records===previousCandidates)return;
    previousCandidates=records;
    const live=new Set(records.map(r=>r.asset));
    for(const [asset,panel] of panels)if(!live.has(asset)){panel.box.remove();panels.delete(asset);}
    records.forEach((record,i)=>{
      const style=voiceDeliveryLabel(record.voiceDelivery)||(record.source==='upload'?'手动上传':record.source==='adopted'?'此前采用':'本地生成');
      const caption=()=>t('audio.candidateIndex',{p0:i+1,p1:uiCopy(style)});
      const existing=panels.get(record.asset);
      if(existing){setText(existing.name,caption);bindAttr(existing.radio,'aria-label',()=>t('audio.actionSelect',{candidate:caption()}));return;}
      const box=text('','article');box.className='track-card voice-candidate';
      const head=text('','div');head.className='row';
      const radio=document.createElement('input');radio.type='radio';radio.name=status.id+'-choices';
      const label=text('','label');label.className='voice-candidate-label';
      const name=text(caption);label.append(radio,name);bindAttr(radio,'aria-label',()=>t('audio.actionSelect',{candidate:caption()}));
      radio.onchange=()=>{s.voiceSelected=record.asset;save();render();syncManuscript();};
      const badge=text('');badge.className='audio-duration';const state=text('');state.className='voice-candidate-state';
      const remove=text(()=>(t("audio.removeCandidate")),'button');remove.type='button';remove.className='text-button';
      remove.onclick=()=>{removeVoiceCandidate(s,record.asset);save();render();syncManuscript();};
      head.append(label,badge,state,remove);
      const player=text('');player.className='asset-state voice-candidate-player';
      box.append(head,player);
      const stats=record.stats,used=voiceSettingsLabel(record.voiceSettings);
      const timed=Number.isFinite(stats?.synth_seconds)&&Number.isFinite(stats.load_seconds);
      if(record.voiceDelivery?.instruction||used||timed){
        const details=text('','details');details.className='voice-take-details';
        const meta=()=>[record.voiceDelivery?.instruction,
          used?t('audio.settingsSummary',{cfg:record.voiceSettings.cfg,steps:record.voiceSettings.steps,seed:record.voiceSettings.seed}):'',
          timed?t('audio.timings',{p0:stats.load_seconds.toFixed(1),p1:stats.synth_seconds.toFixed(1)}):''].filter(Boolean).join(' · ');
        details.append(text(()=>t('audio.params'),'summary'),text(meta,'p'));box.append(details);
      }
      const panel={box,player,badge,radio,state,remove,name};panels.set(record.asset,panel);
      candidateList.append(box);track(panel,record.asset);
    });
  }
  candidateList.addEventListener('play',event=>{
    for(const player of row.querySelectorAll('.voice-candidate-player audio,.active-track-player audio'))if(player!==event.target)player.pause();
  },true);
  active.box.addEventListener('play',()=>{for(const audio of candidateList.querySelectorAll('audio'))audio.pause();},true);
  function drawClock(){
    if(wait.hidden)return;
    const pending=s.voicePending;
    const job=voiceJobStates.get(pending?.id);
    const start=Date.parse(job?.created||pending?.created||'')||submittingAt;
    setText(elapsedLabel,()=>start?t('jobs.elapsed',{seconds:Math.max(0,Math.floor((Date.now()-start)/1000))}):'');
  }
  voiceClocks.set(row,drawClock);
  const prerequisite=()=>!voiceContext(s).text?'text':!data.voiceRef?'reference':!data.consent?'rights':'';
  const busyReason=()=>lastRunning?'已有本地任务在运行，结束后可生成。':aiPending()?'AI 文字处理完成后可生成。':
    working?'请求处理中，请稍候。':sharedQueue==='busy'?'共享 ComfyUI 正在生成，空闲后可提交音轨。':
      sharedQueue==='offline'?'共享 ComfyUI 未连接，启动后再试。':'';
  function render(){
    const pending=Boolean(submittingAt||s.voicePending), reuse=pictureChoice(s)==='reuse'&&!isBoard(s);
    if(lastPicture!==pictureChoice(s)){if(reuse&&!s.audio)uploadPane.open=true;lastPicture=pictureChoice(s);}
    const generating=Boolean(s.voiceLast&&sameVoiceContext(s,s.voiceLast)&&s.voiceLast.ref===data.voiceRef);
    const need=prerequisite(), blocked=busyReason();
    generate.hidden=reuse;
    deliveryBox.hidden=reuse;delivery.disabled=pending;
    tuning.hidden=reuse;tuningFields.disabled=pending;
    generate.disabled=pending||(!need&&Boolean(blocked));
    const setup={text:'audio.needDialogue',reference:'audio.needVoice',rights:'audio.needRights'};
    setText(generate,()=>t(pending?'audio.generating':setup[need]||(generating?'audio.regenerate':'audio.generate')));
    uploadTrack.disabled=pending;status.classList.toggle('error',Boolean(s.voiceError)&&!pending&&!need);
    setText(status,()=>!pending&&!reuse&&!need&&!s.voiceError&&blocked?uiCopy(blocked):
      t(pending?'audio.keepEditing':reuse?'audio.uploadForReuse':need==='text'?'audio.readyHint':need==='reference'?'audio.refMissing':
        need==='rights'?'audio.rightsMissing':s.voiceError?'audio.statusError':voiceCandidates(s).length?'audio.generatesCandidate':
        s.audio?'audio.canRegenerate':'audio.modelIsolation',{detail:s.voiceError}));
    wait.hidden=!pending;
    if(pending){
      setText(phaseLabel,()=>s.voicePending?(jobStep(voiceJobStates.get(s.voicePending.id))||t('audio.jobConnecting')):t('audio.submitting'));
      drawClock();
    }
    track(active,s.audio||'');
    const records=voiceCandidates(s);compare.hidden=!records.length;
    setText(countBadge,()=>(t("audio.candidateCount",( {p0:records.length} ))));drawCandidates(records);
    const approved=hasApprovedAudio(s), chosen=selectedVoiceCandidate(s), chosenPanel=panels.get(chosen?.asset);
    for(const record of records){
      const panel=panels.get(record.asset);const isChosen=chosen===record, matching=sameVoiceContext(s,record);
      const used=s.audio===record.asset&&approved;
      panel.radio.checked=isChosen;panel.radio.disabled=!matching;
      panel.box.classList.toggle('voice-candidate-selected',isChosen&&matching);
      setText(panel.state,()=>(used?t("audio.adopting"):matching?'':t("audio.oldDialogue")));
      panel.remove.hidden=used;
    }
    setText(get('.active-track-label'),()=>(approved?t("audio.active"):t("audio.reviewCurrent")));
    const checkClip=reuse&&s.audioApproval?.needsReview;
    setText(confirm,()=>t(checkClip&&s.avatar?'audio.confirmClip':'audio.confirmMatch'));
    confirm.hidden=!s.audio||approved;confirm.disabled=Boolean(checkClip&&!s.avatar)||!voiceContext(s).text||!eligibleDuration(active.info);
    const currentChoice=approved&&chosen?.asset===s.audio;
    adopt.disabled=Boolean(checkClip&&!s.avatar)||!chosen||!sameVoiceContext(s,chosen)||!eligibleDuration(chosenPanel?.info)||currentChoice;
    setText(choiceStatus,()=>t(!chosen?'audio.needCandidate':!sameVoiceContext(s,chosen)?'audio.wrongDialogue':
      currentChoice?'audio.alreadyActive':chosenPanel?.info?.error?'audio.badRead':
        eligibleDuration(chosenPanel?.info)?'audio.listenFirst':chosenPanel?.info?'audio.lengthLimit':'audio.checkSelection'));
  }
  voiceWidgets.set(row,render);
  generate.onclick=async()=>{
    if(generate.disabled)return;
    const need=prerequisite();
    if(need){
      if(need==='text')row.querySelector('[data-scene-tab="dialogue"]')?.click();
      else shell?.show('materials',false);
      const target=need==='text'?row.querySelector('[data-key=text]'):$(need==='reference'?'voiceRef':'consent');
      (need==='reference'?$('voice-reference'):target).scrollIntoView({block:'center',behavior:'smooth'});target.focus({preventScroll:true});return;
    }
    let voiceOptions;try{voiceOptions=getOptions();}catch(e){tuning.open=true;seed.focus();seed.reportValidity();return;}
    const voiceDelivery=delivery.value;
    const ctx=voiceContext(s),ref=data.voiceRef,prev=s.voiceLast,variation=sameVoiceContext(s,prev)&&prev.ref===ref&&
      (prev.delivery??DEFAULT_VOICE_DELIVERY)===voiceDelivery&&
      (prev.cfg??d.cfg)===voiceOptions.cfg&&(prev.steps??d.steps)===voiceOptions.steps;
    delete s.voiceError;submittingAt=Date.now();busy(true);
    try{
      const plan={...data,mode:'talk',title:`${data.title} / 片段 ${index+1} 音轨`,scenes:[{...blank(),...ctx}]};
      const j=await req('/api/jobs',{kind:'voice',plan,voiceOptions,voiceDelivery,voiceVariation:variation,previousVoiceSeed:prev?.seed});
      if(data.scenes.includes(s)){
        s.voicePending={id:j.id,created:j.created,...ctx,ref};s.voiceLast={...ctx,ref,delivery:voiceDelivery,cfg:voiceOptions.cfg,steps:voiceOptions.steps,seed:j.voiceSeed};save();
      }
      await refresh();
    }catch(e){if(data.scenes.includes(s)){s.voiceError=e.message;save();}}finally{submittingAt=0;busy(false);scheduleRefresh();}
  };
  adopt.onclick=()=>{
    if(adopt.disabled)return;
    if(hasApprovedAudio(s))keepVoiceCandidate(s,{...s.audioApproval,source:'adopted'});
    const chosen=selectedVoiceCandidate(s);
    Object.assign(s,adoptAudio(s,{...chosen,seconds:panels.get(chosen.asset)?.info?.seconds??chosen.seconds}));delete s.voiceError;save();render();syncManuscript();
  };
  confirm.onclick=()=>{if(!confirm.disabled){Object.assign(s,adoptAudio(s,{asset:s.audio,seconds:active.info?.seconds,...voiceContext(s)}));save();render();syncManuscript();}};
  uploadTrack.onchange=async()=>{
    const file=uploadTrack.files[0];if(!file)return;
    const ctx=voiceContext(s);if(!ctx.text){uploadTrack.value='';say(()=>(t("audio.beforeUpload")),true);return;}
    try{const asset=await upload(file);if(data.scenes.includes(s)){keepVoiceCandidate(s,{asset,...ctx,source:'upload',created:new Date().toISOString()});delete s.voiceError;save();render();}}
    catch(e){if(data.scenes.includes(s)){s.voiceError=e.message;save();render();}}finally{uploadTrack.value='';}
  };
  render();
}
for(const k of ['photo','anchor','voiceRef','backgroundUpload'])$(k).onchange=async()=>{
  try{say(()=>(t("asset.saving")));const file=$(k).files[0];if(file){
    if(k==='photo'){resetBodyChoice();showAnchor();}
    const asset=await upload(file);
    if(k==='anchor'){stageCandidate(asset,'studio');say(()=>(t("anchor.pendingAdded")));}
    else{data[k]=asset;save();showTop();say(()=>(t("asset.saved")));}
  }}
  catch(e){say(e.message,true);}finally{$(k).value='';}
};
$('clear-voice-ref').onclick=()=>{data.voiceRef='';save();showTop();say(()=>(t("reference.voiceRemoved")));};
function selectAnchorTab(tab,focus=false){data.anchorTab=tab;save();showAnchor();if(focus)$('anchor-tab-'+tab).focus();}
for(const tab of ['existing','make']){
  $('anchor-tab-'+tab).onclick=()=>selectAnchorTab(tab);
  $('anchor-tab-'+tab).onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
    selectAnchorTab(e.key==='Home'?'existing':e.key==='End'?'make':tab==='existing'?'make':'existing',true);
  };
}
for(const k of ['anchorMethod','backgroundMode','draftStage'])$(k).onchange=()=>{
  if(k!=='draftStage')resetBodyChoice();
  data[k]=$(k).value;
  if(k==='backgroundMode'&&data[k]==='library'&&library&&!data.backdropId)data.backdropId=library.BACKDROPS[0].id;
  delete stillErrors.anchor;
  save();showAnchor();
};
$('candidateStage').onchange=()=>{if(!generatedAnchorCandidate(data)){data.candidateStage=$('candidateStage').value;save();showAnchor();}};
$('anchorPhotoStyle').onchange=()=>{data.anchorPhotoStyle=normalizeAnchorStyle($('anchorPhotoStyle').value);save();showAnchorStyle();};
$('anchorZoom').oninput=()=>{$('anchor-zoom-value').value=$('anchorZoom').value+'%';};
for(const id of ['anchorShot','anchorPosition','anchorZoom'])$(id).onchange=()=>{
  data.anchorFraming=normalizeAnchorFraming({...workingAnchorFraming(),shot:$('anchorShot').value,
    ...(portraitReady?{zoom:Number($('anchorZoom').value)}:{}),
    ...(extendingBody()?{shot:data.anchorFraming?.shot??'half',zoom:data.anchorFraming?.zoom??100}:{}),
    position:wantsCenteredAnchor()?data.anchorFraming?.position:$('anchorPosition').value});
  save();showAnchorFraming();
};
$('backgroundBrief').oninput=()=>{data.backgroundBrief=$('backgroundBrief').value;save();};
$('backgroundDetails').oninput=()=>{data[backgroundNotes()]=$('backgroundDetails').value;save();};
$('use-background').onclick=()=>{
  const preview=data.backgroundCandidate;if(!preview?.asset)return;
  if(data.generatedBackground!==preview.asset)data.backgroundDetails='';
  data.generatedBackground=preview.asset;save();showAnchor();
};
$('use-anchor').onclick=async()=>{
  const candidate=data.anchorCandidate,stage=selectedCandidateStage(),button=$('use-anchor'),centered=wantsCenteredAnchor();if(!candidate)return;
  if(centered&&offCenterAnchor(data.anchorCandidateFraming?.position))return say(()=>(t("anchor.regenerateCentered")),true);
  button.disabled=true;
  try{
    const shape=await req('/api/anchor/check',{asset:candidate});
    if(data.anchorCandidate!==candidate||selectedCandidateStage()!==stage||wantsCenteredAnchor()!==centered)return;
    resetBodyChoice();
    const expected=workingAnchorFraming();
    if(shape.nativeAspect&&shape.nativeAspect!==frameAspect(expected.target)||
      data.anchorCandidateFraming?.aspect&&data.anchorCandidateFraming.target!==expected.target)return say(()=>t('frame.mismatch'),true);
    if(shape.nativeAspect){data.nativeAspect=shape.nativeAspect;delete data.wideCropTop;}
    else delete data.nativeAspect;
    // A standalone Agent lecture draft becomes a regular talk if the
    // editor adopts it here instead of continuing through the Agent.
    if(data.agentPortraitDraft&&data.mode==='talk'&&!data.outputFormat&&shape.nativeAspect==='16:9')
      data.outputFormat='wide';
    data.anchor=candidate;data.anchorSize=`${shape.width}×${shape.height}`;data.anchorApproved=true;
    delete data.agentPortraitDraft;
    data.anchorApprovedMethod=data.anchorCandidateMethod||stillStates.get(data.anchorCandidateJob)?.anchorMethod||(data.anchorCandidateJob?'h3':'import');
    data.anchorApprovedPosition=data.anchorCandidateFraming?.position||'center';
    data.anchorApprovedShot=data.anchorCandidateFraming?.shot||'medium';
    if(centered)data.verticalAnchorChecked=candidate;else if(data.verticalAnchorChecked!==candidate)delete data.verticalAnchorChecked;
    if(!data.draftStage)data.draftStage=data.stage;
    data.stage=stage;data.anchorCandidate='';data.anchorCandidateJob='';data.anchorImagePrompt='';data.anchorCandidateFraming=null;data.anchorCandidateStyle='';data.anchorCandidateMethod='';save();showAnchor();syncTalkOutput();presentationUI.refreshPreview();syncManuscript();say(()=>(t("anchor.approvedDone")));
  }catch(e){say(e.message,true);}finally{button.disabled=false;}
};
$('confirm-vertical-anchor').onclick=()=>{
  if(!wantsCenteredAnchor()||!data.anchor||!data.anchorApproved||offCenterAnchor(data.anchorApprovedPosition))return;
  data.verticalAnchorChecked=data.anchor;save();showAnchor();syncManuscript();say(()=>(t("anchor.centerConfirmed")));
};
for(const [k,start,length] of [['voiceVideo','voiceStart','voiceDuration'],['motionVideo','motionStart','motionDuration']])$(k).onchange=async()=>{
  try{
    const file=$(k).files[0];if(!file)return;
    say(()=>(t("reference.savingVideo")));data[k]=await upload(file);data[start]=0;data[length]=defaults()[length];
    save();showTop();say(()=>(t("reference.videoReady")));
    if(k==='voiceVideo')$('voice-video-editor').scrollIntoView({block:'nearest'});
  }catch(e){say(e.message,true);}finally{$(k).value='';}
};
for(const k of ['voiceStart','voiceDuration','motionStart','motionDuration'])$(k).onchange=()=>{
  if(Number.isFinite($(k).valueAsNumber)){data[k]=$(k).valueAsNumber;save();}
};
function playbackTime(key,fallback){const v=$(`${key}-state`).querySelector('video');return v?.readyState>=1?Math.round(v.currentTime*1000)/1000:fallback;}
for(const [id,key,start] of [['voice-current','voiceVideo','voiceStart'],['motion-current','motionVideo','motionStart']])$(id).onclick=()=>{
  const at=playbackTime(key,NaN);if(!Number.isFinite(at))return say(()=>(t("reference.noPreview")),true);
  data[start]=at;$(start).value=at;save();
};
$('reuse-selfie').onclick=()=>{data.motionVideo=data.voiceVideo;data.motionStart=0;data.motionDuration=3;save();showTop();say(()=>(t("reference.sameVideo")));};
function changeMotionRef(asset,seconds){
  if(data.motionRef!==asset){for(const s of data.scenes)clearPerformance(s);data.motionRef=asset;data.motionRefSeconds=seconds;showScenes();}
}
$('clear-motion').onclick=()=>{changeMotionRef('',null);save();showTop();say(()=>(t("reference.motionDisabled")));};
async function prepareReference(mode,b,key,start,length){
  const source=data[key];
  const at=mode==='photo'?playbackTime(key,$(start).valueAsNumber):$(start).valueAsNumber;
  const sec=length?$(length).valueAsNumber:undefined;
  if(!source||!Number.isFinite(at)||(length&&!Number.isFinite(sec)))return say(()=>(t("reference.needTrim")),true);
  b.disabled=true;assetOps++;say(()=>(t("reference.localWorking")));
  try{
    const result=await req('/api/video-reference',{mode,source,start:at,duration:sec});
    if(source!==data[key])return say(()=>(t("reference.sourceChanged")));
    if(mode==='voice'){data.voiceRef=result.asset;say(()=>(t("reference.extracted",( {p0:result.seconds.toFixed(2)} ))));}
    if(mode==='photo'){
      const size={width:result.width,height:result.height};
      if(Math.min(result.width,result.height)<600)return say(()=>t('reference.frameTooSmall',size),true);
      resetBodyChoice();data.photo=result.asset;data.anchorTab='make';say(()=>t('reference.frameUsed',size));
    }
    if(mode==='motion'){changeMotionRef(result.asset,result.seconds);say(()=>(t("reference.motionEnabled")));}
    save();showTop();
  }catch(e){say(e.message,true);}finally{b.disabled=false;assetOps--;}
}
$('extract-voice').onclick=e=>prepareReference('voice',e.currentTarget,'voiceVideo','voiceStart','voiceDuration');
$('take-photo').onclick=e=>prepareReference('photo',e.currentTarget,'voiceVideo','voiceStart');
$('prepare-motion').onclick=e=>prepareReference('motion',e.currentTarget,'motionVideo','motionStart','motionDuration');
$('add').onclick=()=>timeline.command('after',current);
$('export').onclick=()=>exportProject(JSON.stringify({...data,projectType:projectsUI.record?.type,sourceProjectId:projectsUI.record?.id},null,2),'avatar-project.json');
$('import').onchange=async()=>{try{
  await projectsUI.importProject($('import').files[0]);
}catch(e){say(e.message,true);}finally{$('import').value='';}};
function confirmFilm(){
  const board=data.scenes.filter(isBoard).length;
  const reuse=data.scenes.filter(s=>!isBoard(s)&&pictureChoice(s)==='reuse').length;
  return window.confirm(t('ux.fullConfirm',{new:data.scenes.length-board-reuse,reuse,board}));
}
async function batchSelected(action,indices){
  if(sceneEditorLocked()||lastRunning||mountedAnimation?.invalidRange)throw Error(t('project.busy'));
  const owner=data,scenes=indices.map(i=>data.scenes[i]);
  if(!scenes.length||scenes.some(s=>!s))throw Error(t('project.busy'));
  if(action==='video')return start('full',{selection:scenes});
  if(action!=='voice')return;
  if(!data.voiceRef||!data.consent||scenes.some(s=>!voiceContext(s).text||pictureChoice(s)==='reuse')){
    say(()=>t('ux.batchMissing'),true);throw Error(t('ux.batchMissing'));
  }
  const slots={};
  for(const [i,s] of scenes.entries()){
    s.manuscriptKey||=crypto.randomUUID();
    slots[sceneNumber(i)]={...voiceContext(s),key:s.manuscriptKey,ref:data.voiceRef};
  }
  busy(true);
  try{
    save();
    const j=await req('/api/jobs',{kind:'voice-batch',plan:{...data,scenes:scenes.map(sceneWithoutVoiceReview)},voiceBatchScenes:Object.keys(slots)});
    if(owner===data){data.voiceBatch={id:j.id,slots};save();}
    submitted(j);await refresh();
  }catch(e){say(e.message,true);throw e;}
  finally{busy(false);scheduleRefresh();}
}
const graphReady=check=>check?.status==='api-verified'&&!check.invalid?.length&&!check.missing?.length;
function useCutout(){
  if(working||lastRunning)return;
  resetBodyChoice();
  data.anchorMethod='cutout';
  if(data.backgroundMode==='generated'&&!data.generatedBackground){
    data.backgroundMode=library?'library':'upload';
    if(library&&!activeBackdrop())data.backdropId=library.BACKDROPS[0].id;
  }
  delete stillErrors.anchor;delete stillErrors.background;
  save();showAnchor();
}
async function imageSetup(route){
  const owner=data;
  try{
    const {openImageSetup}=await import('./image-setup.js');
    if(owner!==data)return;
    openImageSetup({request:req,route,
      alternative:route&&!working&&!lastRunning?()=>{if(owner===data)useCutout();}:null,
      onVerified:()=>{
        if(owner!==data||!route)return;
        const key=route==='background'?'background':'anchor';
        if(stillErrors[key]?.imageRoute===route)delete stillErrors[key];
        showStillProgress();
      }});
  }catch{alert(t('background.setupUpgrade'));}
}
$('h3-setup').onclick=()=>imageSetup(data.backgroundMode==='generated'?'background':activeBackdrop()||backgroundAsset()?'sceneAnchor':'image');
// Require only the requested image path, never a local cutout. Missing image
// weights must not block a user who only needs video or a built-in scene.
async function checkImageGraph(kind,graph){
  checkingImage=kind;showStillProgress();
  try{
    const checks=await req('/api/preflight?scope='+graph).catch(()=>null),check=checks?.[graph];
    if(!check||check.status==='unverified')throw apiError({errorId:'background.h3Unavailable'});
    if(!graphReady(check)){
      const issues=[...check.missing||[],...check.invalid||[]].join(', ').slice(0,280);
      throw apiError({errorId:'background.h3Missing',errorArgs:{detail:issues?' '+issues:''}});
    }
  }catch(e){
    if(e.uiText)e.uiText.imageRoute=graph;
    throw e;
  }finally{checkingImage='';showStillProgress();}
}
function stillSettings(kind){
  if(kind==='background')return {brief:data.backgroundBrief,style:workingPhotoStyle(),mode:data.backgroundMode};
  return {photo:data.photo,method:makerMethod(),extendBody:extendingBody(),framing:workingAnchorFraming(),style:workingPhotoStyle(),
    source:data.backgroundMode,stage:makerStage(),scene:activeBackdrop()?.id,background:backgroundAsset(),
    details:data[backgroundNotes()],consent:data.consent};
}
async function prepareStill(kind){
  const owner=data,settings=stillSettings(kind);
  const unchanged=()=>{
    if(owner!==data||JSON.stringify(settings)!==JSON.stringify(stillSettings(kind)))throw apiError({errorId:'background.inputsChanged'});
  };
  if(kind==='background'){
    if(!settings.brief.trim())throw apiError({errorId:'errors.backgroundBrief'});
    await checkImageGraph(kind,'background');unchanged();return;
  }
  if(!settings.photo)throw apiError({errorId:'errors.noPhoto'});
  if(!settings.consent)throw apiError({errorId:'errors.consent'});
  if(settings.source==='library'&&!settings.scene)throw apiError({errorId:library?'background.libraryMissing':'background.libraryOffline'});
  if(needsDeskRestart())throw apiError({errorId:'background.deskRestart'});
  if(settings.source!=='preset'&&!settings.scene&&!settings.background)throw apiError({errorId:'errors.noBackground'});
  if(settings.method==='h3'){
    await checkImageGraph(kind,settings.scene||settings.background?'sceneAnchor':'image');
    unchanged();
  }
  if(!settings.scene)return settings.background;
  // Import the full-size WebP only now, not when a thumbnail is browsed.
  const {asset}=await req('/api/backdrops',{id:settings.scene});
  unchanged();
  if(!asset)throw apiError({errorId:'background.libraryMissing'});
  return asset;
}
async function start(kind,{selection=null,confirmed=false}={}){
  const still=STILL_KINDS.includes(kind),owner=data;
  if(sceneEditorLocked())return say(()=>t('project.busy'));
  if(!still&&($('project-editor').hidden||manuscriptSourceOpen()))return;
  if(!still&&!talkFormats&&data.mode==='talk'&&data.outputFormat==='wide')return say(()=>t('output.needsRestart'),true);
  if(!still&&mountedAnimation?.invalidRange)return say(()=>t('animation.rangeUnsaved'),true);
  if(kind==='test')submittingSegment=data.scenes[current];
  if(still){delete stillErrors[kind];stillSubmit[kind]=Date.now();}
  else say(()=>(t("jobs.checkAndSubmit")));
  busy(true);
  try{
    const background=still?await prepareStill(kind):undefined;
    const scenes=kind==='full'?selection||[...data.scenes]:[data.scenes[current]||blank()];
    if(!still){
      const invalid=invalidFilmInput(scenes);
      if(invalid){
        if(selection)throw Error(invalid());
        return say(invalid,true);
      }
      const issue=verticalIssueFor(scenes);if(issue)throw Error(issue);
    }
    if(!still){const missing=scenes.find(s=>!hasApprovedAudio(s));if(missing)throw apiError({errorId:'jobs.agreeAudio',errorArgs:{p0:data.scenes.indexOf(missing)+1}});}
    if(kind==='full'&&!confirmed&&!selection&&!confirmFilm()){say('');return;}
    const plan=still?{...data,mode:'talk',stage:kind==='anchor'?makerStage():'studio',scenes:[{...blank(),text:'定妆素材准备。'}]}:{...data,scenes:scenes.map(sceneWithoutVoiceReview),voiceApproved:true};
    if(still)delete plan.nativeAspect;
    const inputs=still?[]:scenes.map(s=>({inputs:takeInputs(s),picture:presenterInputs(s),hadResult:segmentHasOutput(s)}));
    const extendBody=kind==='anchor'&&extendingBody();
    if(extendBody)Object.assign(plan,{anchorMethod:'h3',anchorFraming:workingAnchorFraming()});
    const j=await req('/api/jobs',{kind,plan,...(extendBody?{extendBody:true}:{}),...(selection?{partial:true}:{}),photo:kind==='anchor'?data.photo:undefined,background:kind==='anchor'?background:undefined,
      anchorMethod:kind==='anchor'?makerMethod():undefined,
      backgroundDetails:kind==='anchor'&&background&&makerMethod()==='h3'?data[backgroundNotes()]:undefined,
      framing:kind==='anchor'?workingAnchorFraming():undefined,
      photoStyle:still?workingPhotoStyle():undefined,
      backgroundBrief:kind==='background'?data.backgroundBrief:undefined,
      backgroundAspect:kind==='background'?workingAnchorFraming().aspect:undefined,
      backgroundVariation:kind==='background'&&Boolean(data.backgroundCandidate||data.generatedBackground)});
    if(extendBody&&owner===data){resetBodyChoice();showAnchor();}
    if(still&&owner===data){trackStillTask(data,j);save();stillStates.set(j.id,j);delete stillSubmit[kind];showStillProgress();scheduleRefresh();}
    if(!still){
      if(owner===data){timelineJobs.set(j.id,j);for(const [index,s] of scenes.entries())if(data.scenes.includes(s))s.timelineTake={id:j.id,scene:sceneNumber(index),...inputs[index]};save();}
      submitted(j);
    }
    await refresh();
  }catch(e){if(still)stillErrors[kind]=e.uiText||e.message;else say(e.message,true);if(selection)throw e;}
  finally{if(still)delete stillSubmit[kind];if(kind==='test')submittingSegment=null;busy(false);}
}
$('new-anchor').onclick=()=>start('anchor');$('new-background').onclick=()=>start('background');$('test').onclick=()=>start('test');$('run').onclick=()=>start('full');
function button(label,handler){const b=text(label,'button');b.onclick=handler;return b;}
async function retryAnchor(id,original=stillStates.get(id)){
  if(!id||lastRunning||working||original?.extendBody===true)return;
  resetBodyChoice();
  const owner=data;delete stillErrors.anchor;stillSubmit.anchor=Date.now();selectAnchorTab('make');busy(true);
  try{
    await checkImageGraph('anchor',original?.imagePrompt?.includes('<Picture 2>')?'sceneAnchor':'image');
    if(owner!==data)return;
    const j=await req(`/api/jobs/${id}/retry-anchor`,{projectId:projectsUI.record?.id});
    if(owner===data){trackStillTask(data,j);save();stillStates.set(j.id,j);delete stillSubmit.anchor;showStillProgress();scheduleRefresh();}
    await refresh();
  }catch(e){stillErrors.anchor=e.uiText||e.message;}finally{delete stillSubmit.anchor;busy(false);}
}
$('retry-candidate').onclick=()=>retryAnchor(data.anchorCandidateJob);
let healthFlight=null,nextHealthCheck=0,refreshFlight=null;
function refreshHealth(){
  if(healthFlight||Date.now()<nextHealthCheck)return;
  healthFlight=(async()=>{
    try{
      const health=await req('/api/health');const stat=$('health');
      const legacy=!serviceVersion&&['127.0.0.1','localhost'].includes(location.hostname);
      setText(stat,()=>legacy?(uiLanguage()==='en'?'Check Studio version':'请检查工作室版本'):
        (health.online?`ComfyUI ${health.version} · ${health.idle?t("jobs.ready"):t("jobs.running")}`:t("jobs.offline")));
      stat.className='chip'+(!health.online?' off':health.idle?'':' busy');sharedQueue=!health.online?'offline':health.idle?'idle':'busy';
    }catch{setText($('health'),()=>uiLanguage()==='en'?'Studio unreachable':'工作室未连接');$('health').className='chip off';sharedQueue='offline';}
    finally{nextHealthCheck=Date.now()+4000;healthFlight=null;syncVoiceRows();syncManuscript();}
  })();
}
function refresh(){
  refreshHealth();
  return refreshJobs();
}
function refreshJobs(){
  if(!refreshFlight)refreshFlight=refreshJobList().finally(()=>{refreshFlight=null;});
  return refreshFlight;
}
const qualityOpen=new Set();
let jobOffset=0;
const reviewingFull=()=>document.body.dataset.studio==='review';
function refreshWorkspace(reset){
  if(reset){jobOffset=0;lastJobs='';}
  if(projectsUI.history)projectsUI.setHistory(false);else void refresh();
}
const JOBS_PAGE=8;
const qualityLabels={pass:'自动通过',fail:'未通过',review:'待人工复核',skipped:'复用 / 图解',running:'生成或验证中'};
async function qualityAction(job,action,body={}){
  if(working||lastRunning)return;
  busy(true);
  try{
    await req(`/api/jobs/${job.id}/quality/${action}`,body);
    qualityOpen.add(job.id);await refresh();scheduleRefresh();
  }catch(e){say(e.message,true);}
  finally{busy(false);}
}
function qualityControls(job,onlyScene){
  const q=job.quality,wrap=document.createElement('details');
  wrap.className='job-quality';wrap.open=qualityOpen.has(job.id)||job.status==='review';
  wrap.ontoggle=()=>{if(wrap.open)qualityOpen.add(job.id);else qualityOpen.delete(job.id);};
  const rows=Object.values(q.rows||{}).filter(r=>!onlyScene||r.id===onlyScene),pending=rows.filter(r=>!r.selected&&r.attempts.some(a=>a.status!=='running')).length;
  const chosen=rows.filter(r=>r.selected).length,auto=rows.flatMap(r=>r.attempts).filter(a=>a.auto).length;
  wrap.append(text(()=>[t('jobs.qcSummary',{selected:chosen,total:onlyScene?rows.length:job.total||rows.length}),
    pending?t('jobs.qcPendingCount',{count:pending}):'',auto?t('jobs.qcAuto',{count:auto}):''].filter(Boolean).join(' · '),'summary'));
  wrap.append(text(()=>(t("jobs.qcExplain")),'p'));
  if(job.status==='review'&&job.output)wrap.append(text(()=>(t("jobs.qcPendingOld")),'p'));
  const permitted=['done','review'].includes(job.status),disabled=!permitted||working||lastRunning;
  for(const row of rows){
    const card=document.createElement('div');card.className='shot-quality';
    const title=text(()=>[onlyScene?'':t('scene.index',{p0:row.id}),t(row.selected?'jobs.sceneSelected':'jobs.sceneUnselected',{count:row.selected})].filter(Boolean).join(' · '),'strong');card.append(title);
    for(const take of row.attempts){
      const entry=document.createElement('div');entry.className='shot-attempt';
      const wrapMark=text(()=>[t('audio.candidateIndex',{p0:take.n,p1:uiCopy(qualityLabels[take.status]||take.status)}),
        take.auto?t('jobs.automaticRetry'):'',take.humanConfirmed?t('jobs.reviewedManually'):''].filter(Boolean).join(' · '),'small');
      if(['fail','review'].includes(take.status))wrapMark.className='error';
      entry.append(wrapMark);
      for(const issue of take.reasons||[])entry.append(text(issue,'small'));
      if(take.tail){
        const tail=take.tail;
        entry.append(text(()=>t(tail.applied?(tail.paddingFrames?'jobs.tailExtra':'jobs.tailNoPad'):
          (tail.reason==='duration-limit'?'jobs.tailCap':'jobs.tailBudget'),
        {frames:tail.applied?tail.paddingFrames:tail.requiredFrames,seconds:(tail.paddingFrames/24).toFixed(2)}),'small'));
      }
      if(take.metrics)entry.append(text(()=>t('jobs.faceRatio',{ratio:take.metrics.scale,frames:take.samples}),'small'));
      if(take.renderLayout?.policy==='reserved-margin')entry.append(text(()=>t('jobs.pipSidebar'),'small'));
      if(take.renderLayout?.policy==='corner-least-cover')entry.append(text(()=>t('jobs.pipSmaller'),'small'));
      const actions=document.createElement('div');actions.className='row';
      if(take.output){
        const sample=text(()=>(t("jobs.previewCandidate")),'a');sample.href=take.output;sample.target='_blank';sample.rel='noopener';actions.append(sample);
      }
      if(row.selected!==take.n&&take.usable&&['pass','review','fail'].includes(take.status)){
        const normal=take.status==='pass';
        const adopt=button(()=>(normal?t("jobs.adoptCandidate"):t("jobs.manuallyAdopt")),()=>{
          if(!normal&&!window.confirm(t("jobs.qcConfirm")))return;
          void qualityAction(job,'adopt',{scene:row.id,attempt:take.n,confirmReview:!normal});
        });
        adopt.disabled=disabled;actions.append(adopt);
      }
      entry.append(actions);card.append(entry);
    }
    if(row.attempts.filter(a=>a.output).length>=2)card.append(compareTakes(row));
    if(row.rerunnable){
      const tryAgain=button(()=>(t("jobs.retryScene")),()=>qualityAction(job,'rerun',{scene:row.id}));
      tryAgain.className='secondary';tryAgain.disabled=disabled;card.append(tryAgain);
    }
    wrap.append(card);
  }
  if(!onlyScene&&job.studioAdopted)wrap.append(text(()=>t('jobs.pinnedVersion'),'small'));
  if(!onlyScene&&q.revisions?.length>1){
    const older=document.createElement('details');older.append(text(()=>(t("jobs.versions")),'summary'));
    q.revisions.forEach((r,i)=>{const link=text(()=>t('jobs.versionIndex',{number:i+1})+(r.output===(job.studioAdopted||job.output)?' · '+t('jobs.versionCurrent'):''),'a');link.href=r.output;link.target='_blank';link.rel='noopener';older.append(text(' ','span'),link);});
    wrap.append(older);
  }
  return wrap;
}
function mountSegmentPreview(panel,s,visible){
  const toolbar=document.createElement('div');toolbar.className='row scene-preview-toolbar';
  const test=button(()=>segmentGenerationLabel(s,data.scenes.indexOf(s)),()=>{$('test').click();});
  test.type='button';test.className='secondary';test.dataset.segmentGenerate='';toolbar.append(test);
  const onlyPost=button(()=>t('animation.recompose'),()=>void recomposeSelectedAnimation(s));onlyPost.type='button';onlyPost.className='secondary';toolbar.append(onlyPost);
  const card=document.createElement('div');panel.append(toolbar,card);
  let last;
  return ()=>{
    if(!visible())return;
    setText(test,()=>segmentGenerationLabel(s,data.scenes.indexOf(s)));
    test.disabled=$('test').disabled;
    onlyPost.hidden=!animationBasisFor(s);onlyPost.disabled=test.disabled;
    const {job,row,old}=takeState(s);
    const chosen=row?.attempts?.find(attempt=>attempt.n===row.selected);
    const candidate=chosen?.output?chosen:row?.attempts?.findLast(attempt=>attempt.usable&&attempt.output);
    const fingerprint=JSON.stringify([job?.id,job?.status,candidate?.output?null:job?.step,job?.error,row,old,working,lastRunning]);
    if(fingerprint===last)return;last=fingerprint;
    releasePlayback(card);card.replaceChildren();
    if(!job){card.append(text(()=>t('timeline.previewEmpty'),'p'));return;}
    if(old)card.append(text(()=>t('timeline.previousTake'),'p'));
    if(row?.rerunnable&&candidate?.output&&!old)card.append(text(()=>t('jobs.seedNote'),'small'));
    if(!candidate?.output)card.append(text(()=>jobStep(job),'p'));
    if(job.error)card.append(text(()=>t(job.errorId,{},job.error),'small'));
    if(candidate?.output)previewControl(card,candidate.output,'video');
    if(row)card.append(qualityControls(job,row.id));
  };
}
function animationBasisFor(s,all=false){
  const take=s.timelineTake;
  if(!take||take.picture!==presenterInputs(s)||isBoard(s)||!hasApprovedAudio(s))return null;
  if(!all&&(data.mode!=='lecture'||data.presentation&&!studioAnimationRole(data,s)||(!s.animation&&!s.animationHtml)))return null;
  const row=timelineJobs.get(take.id)?.quality?.rows?.[take.scene];
  return row?.attempts?.some(a=>a.n===row.selected&&(all||a.rawAsset))?{id:take.id,scene:take.scene}:null;
}
async function recomposeSelectedAnimation(s,all=false){
  const basis=animationBasisFor(s,all);
  if(!basis)return say(()=>t('ux.noBasis'),true);
  if(sceneEditorLocked()||lastRunning)return;
  if(mountedAnimation?.invalidRange)return say(()=>t('animation.rangeUnsaved'),true);
  const owner=data,inputs=takeInputs(s),picture=presenterInputs(s),hadResult=segmentHasOutput(s);
  busy(true);
  try{
    await projectsUI.flush();
    const {deckWork,explainerDraft,...project}=data;
    const job=await req('/api/jobs/'+basis.id+'/recompose-scene',{projectId:projectsUI.record.id,scene:basis.scene,
      plan:{...project,voiceApproved:true,scenes:[sceneWithoutVoiceReview(s)]}});
    if(owner===data&&data.scenes.includes(s)){s.timelineTake={id:job.id,scene:'01',inputs,picture,basis,hadResult};timelineJobs.set(job.id,job);save();}
    submitted(job,true);await refresh();scheduleRefresh();
  }catch(e){say(e.message,true);}
  finally{busy(false);}
}
async function refreshJobList(){
  const project=projectsUI.record?.id,history=projectsUI.history,scope=history||!project?'unassigned':project,offset=jobOffset,review=reviewingFull();
  if(!project&&!history)return;
  // refresh() coalesces in-flight requests. A view change during a failed
  // request needs the same immediate follow-up as a stale success.
  const stale=()=>project!==projectsUI.record?.id||history!==projectsUI.history||offset!==jobOffset||review!==reviewingFull();
  const owned=scope!=='unassigned';
  setText($('project-jobs-title'),()=>(owned?t("jobs.project"):t("jobs.unfiled")));
  setText($('project-job-toggle'),()=>(owned?t("jobs.unfiled"):project?t("jobs.returnProject"):t("project.closeHistory")));
  setText($('project-job-hint'),()=>(owned?t("jobs.projectOnly"):
    project?t("jobs.unfiledCanAttach"):t("jobs.unfiledOpenFirst")));
  try{
    const result=await req(`/api/jobs?project=${scope}&offset=${offset}${review?'&view=full':''}`);
    if(stale()){setTimeout(refresh,0);return;}
    if(offset&&offset>=result.total){jobOffset=Math.max(0,Math.ceil(result.total/JOBS_PAGE)*JOBS_PAGE-JOBS_PAGE);setTimeout(refresh,0);return;}
    const {items,total,active}=result;stillConnectionLost=false;lastRunning=Boolean(active);
    if(owned)syncReceipt(items,result.tracked);
    if(owned){
    const tracking=[...items,...result.tracked];
    const trackedTakes=new Set(data.scenes.flatMap(s=>[s.timelineTake?.id,s.timelineTake?.basis?.id]).filter(Boolean));
    for(const key of timelineJobs.keys())if(!trackedTakes.has(key))timelineJobs.delete(key);
    for(const j of tracking)if((j.kind==='full'||j.kind==='test')&&trackedTakes.has(j.id))timelineJobs.set(j.id,j);
    receiveVoiceDrafts(tracking);
    const knownCandidate=stillStates.has(data.anchorCandidateJob);
    stillStates=new Map(tracking.map(j=>[j.id,j]));
    let changed=false;
    for(const kind of STILL_KINDS){const job=stillStates.get(stillTask(data,kind)?.id);if(job&&receiveStillTask(data,job))changed=true;}
    if(changed)save();
    if(changed||!knownCandidate&&stillStates.has(data.anchorCandidateJob))showAnchor();
    }
    busy(working);
    $('project-jobs-pages').hidden=total<=JOBS_PAGE;
    setText($('project-jobs-page'),()=>(t("jobs.pagination",( {p0:Math.floor(offset/JOBS_PAGE)+1,p1:Math.max(1,Math.ceil(total/JOBS_PAGE))} ))));
    $('project-jobs-prev').disabled=offset===0;$('project-jobs-next').disabled=offset+JOBS_PAGE>=total;
    // Clock ticks are drawn independently; do not recreate media players on every elapsed second.
    const canonical=JSON.stringify([scope,offset,review,active,items],(key,value)=>key==='progress'?undefined:value);if(lastJobs===canonical)return;lastJobs=canonical;
    const panel=$('jobs');panel.replaceChildren();if(!items.length){shell?.jobs([],active);panel.append(text(()=>(owned?t("jobs.noProject"):t("jobs.noUnfiled"))));return;}
    for(const j of items){
      const item=document.createElement('article');item.className='job';item.dataset.jobId=j.id;
      const label=jobLabel(j);
      const step=text(()=>t(label,{},j.kind)+' · '+jobStep(j),'p');
      if(j.step)step.title=j.step;
      item.append(text(j.title,'strong'),step);
      if(j.error){if(j.errorId)item.append(text(()=>t(j.errorId,{},j.error),'p'));const raw=text(j.error,'small'),note=text('','details');note.className='error';
        note.append(text(()=>t('errors.originalDiagnostic'),'summary'),raw);item.append(note);}
      if(j.output){
        if(taggedImage(j)){const original=text(()=>(t("common.original")),'a');original.href=j.output;original.target='_blank';original.rel='noopener';item.append(original);}
        else{const media=document.createElement(j.kind==='voice'?'audio':'video');media.src=j.studioAdopted||j.output;media.controls=true;media.preload='none';item.append(media);}
        if(j.kind==='anchor'){
          if(j.reviewRejected)item.append(text(()=>(t("jobs.anchorRejected")),'small'));
          else if(owned) item.append(button(()=>(t("jobs.reviewAnchor")),()=>{shell?.show('materials',false);selectAnchorTab('make');stageCandidate(j.asset,j.anchorStage||data.stage,j.id,j.imagePrompt,j.framing,j.photoStyle,j.anchorMethod||'h3');}));
        }
        else if(j.kind==='background'){
          if(j.reviewRejected)item.append(text(()=>(t("jobs.backgroundRejected")),'small'));
          else if(owned) item.append(button(()=>(t("jobs.reviewBackground")),()=>{
            shell?.show('materials',false);data.backgroundCandidate=backgroundCandidateOf(j);data.backgroundMode='generated';selectAnchorTab('make');$('background-review').scrollIntoView({block:'nearest'});
          }));
        }
        else if(j.kind==='voice'){const a=text(()=>(t("jobs.audioDownload")),'a');a.href=j.output;a.download='avatar-voice.wav';item.append(a);
          const style=voiceDeliveryLabel(j.voiceDelivery);if(style)item.append(text(()=>t('voice.selectedDelivery',{style:uiCopy(style)}),'small'));
          const label=voiceSettingsLabel(j.voiceSettings);
          if(label){const details=text('','details');details.className='voice-take-details';details.append(text(()=>(t("audio.params")),'summary'),text(label,'small'));item.append(details);}}
        else{const a=text(()=>(j.studioAdopted?t("jobs.selectedDownload"):t("jobs.videoDownload")),'a');a.href=j.studioAdopted||j.output;bindAttr(a,'download',()=>videoFilename(j,owned?data.title:''));item.append(a);}
      }
      if(Number.isFinite(j.stats?.videoSeconds)){const s=j.stats;const size=s.width&&s.height?` · ${s.width} × ${s.height}`:'';item.append(text(()=>t('jobs.timings',{video:s.videoSeconds.toFixed(2),size,generation:s.modelSeconds?.toFixed(1)??'—',composition:s.compositionSeconds?.toFixed(1)??'—',join:s.joinSeconds?.toFixed(2)??'—'}),'small'));}
      else if(taggedImage(j)&&Number.isFinite(j.stats?.modelSeconds))item.append(text(()=>t('jobs.imageTiming',{seconds:j.stats.modelSeconds.toFixed(1)}),'small'));
      else if(j.anchorMethod==='cutout'&&Number.isFinite(j.stats?.seconds))item.append(text(()=>t('jobs.compositeTiming',{seconds:j.stats.seconds.toFixed(1)}),'small'));
      if(j.output&&['full','test'].includes(j.kind)&&['done','review'].includes(j.status)){
        item.append(captionDownload(j,{req,say,filename:()=>srtFilename(j,owned?data.title:'')}));
        if(owned&&j.kind==='full'&&!j.partial&&j.status==='done'){
          const edition=button(()=>t('shows.export'),async()=>{
            try{
              const {openShowExport}=await import('./show-ui.js');
              if(!stale())openShowExport({request:req,job:j,projectId:project});
            }catch{say(()=>t('shows.unavailable'),true);}
          });
          edition.className='secondary';edition.dataset.seriesExport=j.id;item.append(edition);
        }
        if(j.stats&&Object.keys(j.quality?.rows||{}).length>1)item.append(seamReview(j,req));
      }
      if(j.quality){
        item.append(qualityControls(j));
        if(j.stats?.discardedModelSeconds>0)item.append(text(()=>t('jobs.discardedTiming',{seconds:j.stats.discardedModelSeconds.toFixed(1)}),'small'));
      }else if(['test','full'].includes(j.kind)&&j.status==='done'&&j.output){
        const inspect=button(()=>(t("jobs.inspect")),()=>qualityAction(j,'inspect'));
        inspect.className='secondary';inspect.disabled=lastRunning||working;item.append(inspect);
      }
      if(owned&&!j.partial&&j.kind==='full'&&j.status==='done'&&j.quality&&(!j.presentationMode||data.presentation)){
        const editOnly=button(()=>(t("jobs.recompose")),async()=>{
          if(mountedAnimation?.invalidRange)return say(()=>t('animation.rangeUnsaved'),true);
          if(sceneEditorLocked()||lastRunning||!data.scenes.every(hasApprovedAudio))return say(()=>(t("jobs.recomposeWait")),true);
          const {deckWork,explainerDraft,...plan}=data,owner=data;
          const scenes=[...data.scenes],inputs=scenes.map(s=>({inputs:takeInputs(s),picture:presenterInputs(s),hadResult:segmentHasOutput(s),
            ...(s.timelineTake?{basis:s.timelineTake.basis||{id:s.timelineTake.id,scene:s.timelineTake.scene}}:{})}));
          const recipe=structuredClone({...plan,voiceApproved:true,scenes:scenes.map(sceneWithoutVoiceReview)});
          busy(true);
          try{
            await projectsUI.flush();
            const result=await req('/api/jobs/'+j.id+'/recompose',{projectId:projectsUI.record.id,
              plan:recipe});
            if(owner===data){
              timelineJobs.set(result.id,result);
              for(const [i,s] of scenes.entries())if(data.scenes.includes(s))s.timelineTake={id:result.id,scene:sceneNumber(i),...inputs[i]};
              save();
            }
            submitted(result,true);await refresh();
          }catch(e){say(e.message,true);}
          finally{busy(false);}
        });editOnly.className='secondary';editOnly.disabled=lastRunning||working;item.append(editOnly);
      }
      if(owned&&j.kind==='anchor'&&j.anchorMethod!=='cutout'&&!j.extendBody&&j.status!=='running'){
        const retry=button(()=>(t("common.retake")),()=>retryAnchor(j.id,j));retry.classList.add('secondary','retry-anchor');retry.disabled=lastRunning||working;item.append(retry);
      }
      if(['paused','error'].includes(j.status)&&['full','test','voice-batch'].includes(j.kind)){
        const retryId=j.failedPrompt?.id;
        const resume=button(()=>t(retryId?'jobs.retryFailed':'jobs.resume'),async()=>{
          resume.disabled=true;
          try{await req('/api/jobs/'+j.id+'/resume',retryId?{retryFailedId:retryId}:{});await refresh();}
          catch(e){say(e.message,true);}finally{resume.disabled=false;}
        });
        resume.disabled=Boolean(active);item.append(resume);
      }
      if(!owned&&project&&j.id!==active){
        const attach=button(()=>(t("jobs.attach")),async()=>{
          attach.disabled=true;
          try{await req(`/api/projects/${project}/attach`,{job:j.id});await refresh();}
          catch(e){$('project-job-hint').textContent=e.message;attach.disabled=false;}
        });attach.className='text-button';item.append(attach);
      }
      panel.append(item);
    }
    shell?.jobs(items,active);
  }catch(e){
    if(stale()){setTimeout(refresh,0);return;}
    stillConnectionLost=true;showStillProgress();setText($('project-job-hint'),()=>t('jobs.unreadable',{detail:e.message}));
  }
}
function taggedImage(j){return ['anchor','background'].includes(j.kind);}
$('preflight').onclick=async()=>{
  const button=$('preflight');button.disabled=true;say(()=>t("jobs.preflightWorking"));
  try{
    const owner=data,open=projectsUI.record;
    const checks=await req('/api/preflight?scope=video');
    if(open){
      const {assessGraphs,graphNeeds}=await import('./work-check.js');
      if(owner!==data||open.id!==projectsUI.record?.id)return;
      const status=assessGraphs(checks,graphNeeds(owner));
      const names=keys=>keys.map(k=>t('jobs.probe.'+k)).join(' · ');
      say(()=>{
        const en=document.documentElement.lang.startsWith('en');
        const lines=[en?'Current video plan (API checks only)':'当前视频配方（仅检查接口）'];
        if(!status.required.length)lines.push(en?'No H3 inference required':'本次无需 H3 推理');
        else if(status.compatible)lines.push((en?'Matched: ':'已匹配：')+names(status.required));
        for(const k of [...status.unmet,...status.unknown]){
          const c=checks[k];
          lines.push(t('jobs.probe.'+k)+': '+[...c?.invalid||[],...c?.missing||[]].join(', ').slice(0,250));
        }
        if(status.optional.length)lines.push((en?'Other missing or unverified features (not required): ':'其他缺失或未验证的可选项（本次不需要）：')+names(status.optional));
        return lines.join(' · ');
      },!status.compatible);
      return;
    }
    const failures=['video','tailVideo','motionVideo'].flatMap(key=>{
      const check=checks[key];
      if(!check)return [()=>t('jobs.probe.'+key)+': '+t('jobs.notChecked')];
      const issues=[...check.missing||[],...check.invalid||[]];
      return graphReady(check)?[]:[()=>t('jobs.probe.'+key)+': '+(issues.join(', ')||t('jobs.notChecked'))];
    });
    say(()=>failures.length?t('jobs.preflightIncompatible',{p0:failures.map(f=>f()).join(' · ')}):
      t('jobs.preflightVideoReady'),Boolean(failures.length));
  }catch(e){say(e.message,true);}finally{button.disabled=false;}
};
$('refresh').onclick=refresh;
$('project-jobs-prev').onclick=()=>{jobOffset=Math.max(0,jobOffset-JOBS_PAGE);void refresh();};
$('project-jobs-next').onclick=()=>{jobOffset+=JOBS_PAGE;void refresh();};
function providerSettings(){
  settingsRevision++;syncAiControls();syncManuscript();presentationUI.sync();
  if(isExplainer())explainerUI.sync();
  preflight.sync();
}
aiSettings=mountAISettings({request:req,changed:providerSettings,defaultModel:()=>directorConfig?.defaultModel||''});
let serviceVersion,serviceInstance;
try{const settings=await req('/api/config');useSetupUiLanguage(settings.uiLanguageDefault);$('version').textContent=settings.profile.id;directorConfig=settings.actionPlanner;presentationUI.setSupportedModes(settings.presentationModes);projectsUI.setTrashSupport(settings.projectTrash);
  projectsUI.setTemplateSupport(settings.visualTemplates===true,settings.themePackaging===true);
  serviceVersion=settings.serviceVersion;
  serviceInstance=settings.serviceInstance;
  // Keep settings usable when the running service predates the updates module.
  if(settings.appUpdates===1&&serviceInstance&&$('update-settings'))void import('./update-settings.js').then(({mountUpdateSettings})=>
    mountUpdateSettings(serviceInstance)).catch(()=>{ $('update-settings').hidden=true; });
  deskRigReady=settings.deskRig===1;
  portraitReady=settings.portraitFraming===1;
  nativeReady=settings.nativePortrait===1;
  bodyReady=portraitReady&&settings.bodyExtension===1;
  $('anchorShot').querySelector('[value="half"]').disabled=!portraitReady;
  talkFormats=settings.talkFormats===1;projectsUI.setTalkFormats(talkFormats);
  if(settings.backdrops===true)library=await import('./backdrops.js').catch(()=>null);
  await presentationUI.setupStudio(settings);
  if(settings.videoTail)tailConfig={...settings.videoTail,fps:settings.profile.fps};
}catch(e){say(e.message,true);}
providerSettings();
let scheduleRefresh=()=>{};
const openedProject=await projectsUI.load();
mountOperations({container:$('operations-mount'),request:req,flush:()=>projectsUI.flush(),current:()=>projectsUI.record?.id,refresh:()=>refresh()});
if(openedProject.draft){data=hydrate(openedProject.draft);restoreSceneSelection();}
projectsUI.showShell(openedProject.error);
mountPortable({projectsUI,getDraft:()=>data,locked:()=>sceneEditorLocked()||lastRunning,onApply:backup=>{save(backup);showTop();showScenes();}});
mountProductionTools({req,projectsUI,getData:()=>data,canPost:scene=>Boolean(animationBasisFor(scene,true)),locked:()=>sceneEditorLocked()||lastRunning,apply:backup=>{save(backup);showTop();showScenes();},
  jump:index=>{resetSceneSelection(index);showScenes();$('scene-timeline').scrollIntoView({block:'center'});}});
await presentationUI.load();
explainerUI.restore();preflight.restore();
loadManuscript();if(projectsUI.record?.type==='manuscript'||data.scenes.some(s=>s.manuscriptKey))$('manuscript-panel').open=true;
manuscriptEditing=projectsUI.record?.type==='manuscript'&&!data.scenes.some(s=>s.text?.trim());
function goScene(i){
  if(sceneEditorLocked()||mountedAnimation?.invalidRange||!data.scenes[i])return;
  changes.select(i);resetSceneSelection(i);shell?.show('edit',false);showScenes();
}
function travel(redo){
  if(!historyReady||sceneEditorLocked()||mountedAnimation?.invalidRange)return;
  const snapshot=changes.move(redo);if(!snapshot)return;
  historyReady=false;
  try{
    data=hydrate(snapshot.draft);resetSceneSelection(snapshot.index);
    projectsUI.setPlanning(false);explainerUI.restore();preflight.restore();presentationUI.sync();loadManuscript();
    showTop();showScenes();projectsUI.queue();
  }finally{historyReady=true;shell.sync();}
}
if(projectsUI.record){
  previewUX=mountPreviewUX({host:$('preview-ux'),getData:()=>data,getIndex:()=>current,takeState,onSelect:goScene,
    locked:sceneEditorLocked,active:()=>Boolean(shell?.editing())});
  shell=mountStudioShell({project:()=>projectsUI.record,getData:()=>data,index:()=>current,state:takeState,
    locked:()=>sceneEditorLocked()||Boolean(mountedAnimation?.invalidRange),history:changes,travel,goScene,
    ready:()=>historyReady,inDraft:manuscriptSourceOpen,preview:()=>previewUX.refresh(),stopPreview:()=>previewUX.suspend(),
    refresh:refreshWorkspace,post:()=>recomposeSelectedAnimation(data.scenes[current],true),
    variation:()=>{const {job,row,old}=takeState(data.scenes[current]);if(!old&&row?.rerunnable&&job)void qualityAction(job,'rerun',{scene:row.id});}});
}else{
  document.body.dataset.phase='home';
  // Older local servers may still be running while the files are being upgraded.
  try{(await import('./first-project.js')).mountStarter({defaults:newDefaults,request:req,themePackaging:projectsUI.themePackaging});}catch{ /* local tour is optional */ }
  $('project-library').before($('message'));
}
showTop();showScenes();changes.reset(data,current);historyReady=true;shell?.sync();
if(projectsUI.record)void import('./project-history.js').then(({mountProjectHistory})=>mountProjectHistory({
  projectsUI,req,locked:()=>sceneEditorLocked()||lastRunning||presentationUI.busy||explainerUI.busy||mountedAnimation?.invalidRange
})).catch(()=>{/* The previous service version may not serve checkpoints until restart. */});
mountHelpCenter({projectsUI,getData:()=>data,request:req,
  state:()=>({working,lastRunning,ai:aiPending(),provider:aiConfiguration().provider,sharedQueue})});
// Pre-upgrade services may be serving tomorrow's static files. Never make a
// new module a startup dependency of a still-running older server.
if(serviceVersion){
  void import('./service-center.js').then(({mountService})=>mountService({
    entry:$('health'),serviceVersion,serviceInstance,imageSetup,health:()=>sharedQueue,flush:()=>projectsUI.flush(),
    locked:()=>sceneEditorLocked()||lastRunning||presentationUI.busy||explainerUI.busy||Boolean(mountedAnimation?.invalidRange)
  })).catch(()=>{ $('health').title=uiLanguage()==='en'?'Refresh to load Studio controls':'请刷新网页载入工作室控制面板'; });
}else if(['127.0.0.1','localhost'].includes(location.hostname)){
  $('health').setAttribute('role','button');$('health').tabIndex=0;
  $('health').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('health').click();}};
  $('health').onclick=()=>alert(uiLanguage()==='en'?'Check the launch window. Save changes, wait for idle and restart Studio, not ComfyUI.':'请检查启动窗口。保存修改、确认空闲后重启工作室，不用重启 ComfyUI。');
}
void projectsUI.flush().catch(()=>{});await refresh();
function collectingCandidates(){
  // A saved batch has no per-scene voicePending flag. If the first lookup
  // failed, keep retrying until its state is known, not after completion.
  const batch=data.voiceBatch?.id,job=voiceJobStates.get(batch);
  return data.scenes.some(s=>s.voicePending)||job?.status==='running'||(batch&&!job&&stillConnectionLost)||
    STILL_KINDS.some(k=>stillTask(data,k)&&!stillTask(data,k).status);
}
scheduleRefresh=pagePolling({
  run:hidden=>hidden?refreshJobs():refresh(),
  delay:hidden=>workspacePollDelay(hidden,collectingCandidates())
});
setInterval(()=>{if(!document.hidden){for(const row of $('scenes').children)voiceClocks.get(row)?.();showStillProgress();}},1000);
