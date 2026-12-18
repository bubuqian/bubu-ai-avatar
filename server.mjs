import http from 'node:http';
import {templatePreview} from './template-library.mjs';
import {framedPreview} from './theme-packaging.mjs';
import {once} from 'node:events';
import {serviceControl} from './service-control.mjs';
import {updates,updateRoute} from './updates.mjs';
import {studioRuntime} from './studio-motion.mjs';
import {progressTracker} from './task-progress.mjs';
import {requestKind} from './dist/request-kinds.js';
import {recommend,RELEASE_VERSION} from './dist/guide.js';
import {BACKDROPS,backdropById} from './dist/backdrops.js';
import {portableRoute} from './portable-project.mjs';
import {openOperations} from './operations.mjs';
import {alignCaptions,projectSrt,renderedCaptions} from './caption-tools.mjs';
import {createPresenterShelf,productionReport,analyzeSeams} from './production-tools.mjs';
import {createShowShelf} from './show-shelf.mjs';
import {showExporter} from './show-export.mjs';
import {createReadStream,createWriteStream,existsSync} from 'node:fs';
import {access,copyFile,mkdir,mkdtemp,readFile,readdir,rename,stat,unlink,writeFile} from 'node:fs/promises';
import {basename,extname,isAbsolute,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {DESK_RIG,DESK_COMPOSITE_PROFILE,PROFILE,MOTION,STAGE,MOTION_REFERENCE_PROFILE,ANCHOR_RULES,ANCHOR_COMPOSITE_PROFILE,ANCHOR_SCENE_PROFILE,BACKGROUND_SCENE_PROFILE,MANUSCRIPT_PROFILE,VIDEO_QC,VIDEO_TAIL,LEGACY_VIDEO_TAIL,normalizePlan,videoPrompt,imagePrompt,backgroundPrompt,motionReferenceFor,tailAnchorFor,previewVideoPrompt,sha,framePlan,clean} from './profile.mjs';
import {ORIGIN,api,checkGraph,compute,download,imageGraph,backgroundGraph,queueIdle,upload,videoGraph} from './comfy.mjs';
import {alignedForJob,exec,ff,finish,probe,renderScene,sizeFor} from './render.mjs';
import {inspectMotionReference,makeVideoReference,referenceModes} from './reference-media.mjs';
import {ACTIONS,ACTION_VERSION,MAX_CUES,MOMENTS,actionCues} from './actions.mjs';
import {listDirectorModels,testDirector,ACTION_PROVIDER_LABELS,DEFAULT_ACTION_MODEL,planManuscript,planPresentation,planPerformance,recommendActions,translatePromptActions} from './openai-actions.mjs';
import {streamVoiceBatch,watchPhases,watchVoicePhases} from './voice-progress.mjs';
import {parseVoiceDelivery,resolveVoiceSettings} from './dist/voice-options.js';
import {normalizeAnchorFraming,normalizeAnchorStyle} from './dist/anchor-options.js';
import {anchorAspect,nativePhotoSize,frameAspect,projectFrameTarget,NATIVE_FRAMING_VERSION} from './dist/output-options.js';
import {FINAL_FRAMING,bodyExtensionRequested} from './profile.mjs';
import {portraitPreview} from './portrait-preview.mjs';
import {autoRetry,canAdopt,geometryQC,qualityCounts,shotSeed,shotTag,shotTake,technicalQC} from './quality.mjs';
import {createStudioViews} from './studio-view.mjs';
import {ProjectError,assertPresentationMode,openProjectStore,queuedDraftHash} from './project-store.mjs';
import {PROJECT_ID,PROJECT_TYPES,editorJobIds} from './dist/project-types.js';
import {presentationSources} from './presentation-source.mjs';
import {PRESENTATION_VERSION,PRESENTATION_COMPOSITION,PRESENTATION_MODES,P_LIMIT,verticalPresentationSelected,verticalAnchorIssue} from './dist/presentation-options.js';
import {checkGraphic,validateStudioEvidence} from './presentation-plan.mjs';
import {preflightReport} from './preflight.mjs';
import {EXPLAINER_VERSION,planExplainer,validateExplainerStoryboard} from './explainer.mjs';
import {videoPromptVersionFor} from './profile.mjs';
import {directPlan} from './director-plan.mjs';
import {directorService} from './director.mjs';
import {studioVersions} from './studio-versions.mjs';
import {studioMotionStatus} from './studio-motion.mjs';
import {nativeSetting,pythonFor} from './runtime-paths.mjs';
import {samePresenter,validateReuse} from './reuse.mjs';
import {createJobIndex} from './job-index.mjs';
import {inspectVideoAnimationClip,videoAnimationClip,overlayWindow,htmlSourceEnd} from './animation-clip.mjs';
import {HTML_ANIMATION_MAX_BYTES,inspectHtml,renderHtmlAnimation} from './animation-html.mjs';

const home=fileURLToPath(new URL('.',import.meta.url)), root=resolve(process.env.AVATAR_STUDIO_DATA||join(home,'local-data'));
if(existsSync(join(home,'.upgrade-lock')))throw Error('程序升级未完成，请等待或用原升级包回退 / Upgrade unfinished; wait or use --rollback from the matching package.');
const assets=join(root,'assets'), jobs=join(root,'jobs'), htmlAssets=join(root,'animations'), htmlPreviews=join(root,'animation-previews');
await Promise.all([assets,jobs,htmlAssets,htmlPreviews].map(p=>mkdir(p,{recursive:true})));
const projects=await openProjectStore(join(root,'projects'),PROFILE.id);
const decks=await presentationSources(root,registered);
const director=directorService({root,projects,requireAsset,readDeck:(id,owner)=>decks.read(id,owner)});
const progress=progressTracker();
const editions=studioVersions({root,jobs,assets,statusFile,progress});
const jobIndex=createJobIndex(statusFile);
const port=Number(process.env.AVATAR_STUDIO_PORT||8193), limit=192*1024*1024;
const assetPat=/^a-[a-f0-9]{16}\.(png|jpg|webp|wav|mp3|m4a|mp4|webm|mov)$/u, jobPat=/^j-[a-f0-9]{16}$/u;
const htmlPat=/^h-[a-f0-9]{16}\.html$/u, animationPreviewPat=/^preview-[a-f0-9]{24}\.mp4$/u;
const picture=/\.(png|jpg|webp)$/u, audio=/\.(wav|mp3|m4a)$/u, video=/\.(mp4|webm|mov)$/u;
const now=()=>new Date().toISOString();
const id=prefix=>`${prefix}-${randomBytes(8).toString('hex')}`;
const exists=p=>access(p).then(()=>true,()=>false);
const objectFile=p=>readFile(p,'utf8').then(JSON.parse);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8',
  '.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.m4a':'audio/mp4','.mp3':'audio/mpeg','.mp4':'video/mp4','.mov':'video/quicktime','.webm':'video/webm'};
const response=(res,s,obj)=>{res.writeHead(s,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
mime['.vtt']='text/vtt; charset=utf-8';
async function readBody(req,max=256*1024){let n=0;const slices=[];for await(const c of req){n+=c.length;if(n>max)throw Error('JSON 太大');slices.push(c);}return JSON.parse(Buffer.concat(slices).toString('utf8')||'{}');}
async function serve(req,res,file){
  const s=await stat(file);if(!s.isFile())throw Error('文件不存在');
  const headers={'Content-Type':mime[extname(file)]||'application/octet-stream','Accept-Ranges':'bytes','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  let start=0,end=s.size-1,status=200;
  if(req.headers.range){const p=/^bytes=(\d*)-(\d*)$/u.exec(req.headers.range);
    if(!p||(!p[1]&&!p[2])){res.writeHead(416,{'Content-Range':`bytes */${s.size}`});return res.end();}
    start=p[1]?Number(p[1]):Math.max(0,s.size-Number(p[2]));end=p[1]&&p[2]?Math.min(end,Number(p[2])):end;
    if(start>end||end>=s.size){res.writeHead(416,{'Content-Range':`bytes */${s.size}`});return res.end();}
    headers['Content-Range']=`bytes ${start}-${end}/${s.size}`;status=206;
  }
  headers['Content-Length']=String(end-start+1);res.writeHead(status,headers);
  if(req.method==='HEAD'||!s.size)return res.end();
  await pipeline(createReadStream(file,{start,end}),res);
}
async function requireAsset(name,pattern,label){
  if(!assetPat.test(name)||!pattern.test(name)||!await exists(join(assets,name)))throw Error(`${label} 缺失或格式不支持`);
  return join(assets,name);
}
async function imageShape(dir,file,min,label,expected=false){
  const stream=(await probe(dir,file)).streams.find(s=>s.codec_type==='video');
  const w=stream?.width,h=stream?.height;
  const aspect=anchorAspect(w,h);
  if(!Number.isFinite(w)||!Number.isFinite(h)||Math.min(w,h)<min||expected&&(!aspect||expected!==true&&aspect!==expected)){
    const required=expected===true?'4:3 / 16:9 / 9:16':expected||'';
    throw Error(`${label}需 ${required} 短边至少 ${min} 像素，请按目标比例重新构图。 / Check image ratio ${required} and minimum short edge ${min}px.`);
  }
  return {width:w,height:h};
}
const saveJson=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n','utf8');
let active='',activeProject='',directors=0,deckImports=0,htmlPreviewActive=false;
const movingToTrash=new Set();
const restoringDraft=new Set();
const startJob=(job,projectId)=>{active=job;activeProject=projectId||'';};
const endJob=()=>{progress.drop(active);active='';activeProject='';};
const withProgress=j=>j.runClock?{...j,progress:progress.describe(j)}:j;
function beginRun(s,plan,op){
  const video=['test','full'].includes(s.kind);
  const total=op?.type==='rerun'?1:op?.type==='adopt'?null:
    video?videoScenes(s,plan).length:s.kind==='voice-batch'?s.total:null;
  const completed=!total?0:!video?Object.values(s.tracks||{}).filter(t=>t.asset).length:
    op?0:Object.values(s.quality?.rows||{}).filter(row=>row.selected).length;
  progress.begin(s,{total,completed,operation:op?.type||''});
  if(video)s.runClock.postOnly=op?.type==='adopt'||!videoScenes(s,plan).some(isFreshShot);
}
function checkNotTrashed(owner){
  if(owner&&restoringDraft.has(owner.id))throw Object.assign(new ProjectError('正在恢复项目版本 / Restoring a draft.',409),{uiId:'project.busy'});
  if(owner&&(owner.trashedAt||movingToTrash.has(owner.id)))throw new ProjectError('项目已移入或正在移入回收站，请先恢复',409);
}
// Match the revision acknowledged by the editor, including after async preflight.
function requireRevision(owner,revision,{consent=false}={}){
  checkNotTrashed(owner);
  if(!owner)return;
  if(revision!==undefined&&(!Number.isSafeInteger(revision)||owner.rev!==revision||owner.archivedAt))
    throw Object.assign(new ProjectError('项目已更新，未启动任务。请刷新后重试。',409),{uiId:'project.staleSubmit'});
  if(consent&&owner.draft.consent===false)throw uiFailure('请先确认本项目素材授权。','errors.consent');
}
// Only store asset IDs. Reuse the existing history read at startup rather than
// rescanning every job to guard against using a generated portrait as input.
const generatedPortraits=new Set();
async function statusFile(j){
  const s=await objectFile(join(jobs,j,'status.json'));
  if(s.kind==='anchor'&&s.asset)generatedPortraits.add(s.asset);
  if(!s.projectId){try{const link=await objectFile(join(jobs,j,'project-owner.json'));if(PROJECT_ID.test(link.projectId))s.projectId=link.projectId;}
    catch(e){if(e.code!=='ENOENT')throw e;}}
  return s;
}
const stepUI=(stepId,stepArgs={})=>({stepId,stepArgs});
const uiFailure=(message,uiId)=>Object.assign(Error(message),{uiId});
const voiceSteps={runtime:'jobs.audioRuntime',reference:'jobs.prepareVoice',load:'jobs.audioLoad',synth:'jobs.audioSynthesis',save:'jobs.audioSave'};
async function update(s,partial,details={}){
  const closing=partial.status&&!['running','queued'].includes(partial.status);
  if(closing)progress.hold(s);
  if(Object.hasOwn(partial,'step')&&!partial.stepId){delete s.stepId;delete s.stepArgs;}
  Object.assign(s,partial,{updated:now()});const d=join(jobs,s.id);
  if(s.kind==='anchor'&&s.asset)generatedPortraits.add(s.asset);
  progress.change(s,{current:partial.current,...details});
  const temp=join(d,'status.pending'),out=join(d,'status.json');await saveJson(temp,s);
  for(let attempt=0;;attempt++){
    try{await rename(temp,out);break;}
    catch(e){
      // Windows can briefly hold the old status file open while the browser polls it.
      if(process.platform!=='win32'||!['EPERM','EBUSY'].includes(e.code)||attempt>=4)throw e;
      await delay(25*(attempt+1));
    }
  }
  if(closing)progress.publish(s);
}
const sourceFile=(s,name)=>`/media/${s.id}/${name}`;
async function registered(file){const key=id('a')+extname(file).toLowerCase();await copyFile(file,join(assets,key));return key;}
// Register the selected bytes only. Previewing the library never writes user data.
const backdropPath=scene=>join(home,'dist','backdrops',basename(scene.src));
const backdropImports=new Map();
async function registerBackdrop(scene){
  const file=backdropPath(scene),data=await readFile(file);
  const key='a-'+sha(data).slice(0,16)+'.webp',target=join(assets,key);
  try{await writeFile(target,data,{flag:'wx'});}
  catch(error){
    if(error.code!=='EEXIST')throw error;
    if(!(await readFile(target)).equals(data))throw Error('内置背景文件冲突 / Built-in background file conflict');
  }
  return key;
}
function importBackdrop(scene){
  if(!backdropImports.has(scene.id))
    backdropImports.set(scene.id,registerBackdrop(scene).finally(()=>backdropImports.delete(scene.id)));
  return backdropImports.get(scene.id);
}
async function checkVoiceQueue(){
  if(!await queueIdle())throw Error('ComfyUI 正忙；为避免争抢显存，等共享队列空闲再做试音 / Wait for the shared ComfyUI queue to clear.');
}
async function runVoice(dir,ref,text,{settings,delivery,phase,batch}){
  const bin=pythonFor('vox');
  const engine=nativeSetting('AVATAR_ENGINE_ROOT'),voiceModel=nativeSetting('AVATAR_VOX_MODEL');
  nativeSetting('AVATAR_VOX_RUNTIME');
  if(!engine&&!voiceModel)throw Error('先在本机配置中指定 VoxCPM2 权重目录（AVATAR_VOX_MODEL）。');
  const script=join(home,'voice.py'),line=join(dir,batch?'voice-lines.json':'voice-line.txt');
  const wav=batch?dir:join(dir,'voice-preview.wav');
  await writeFile(line,batch?JSON.stringify(text.map(({id,text})=>({id,text}))):text,'utf8');
  await ff(dir,['-i',ref,'-map','0:a:0','-vn','-ac','1','-ar','48000','-c:a','pcm_s16le','voice-reference.wav']);
  const reference=join(dir,'voice-reference.wav');const a=(await probe(dir,reference)).streams[0];
  if(Number(a.duration)<4||Number(a.duration)>15)throw Error('音色参考需 4–15 秒，建议 6–10 秒单人干净原声');
  const argv=[script,engine||home,reference,line,wav];
  await checkVoiceQueue();
  if(phase)await phase('runtime','正在启动本地语音环境');
  const {seed,cfg,steps}=settings;
  const encoded=delivery.instruction?Buffer.from(delivery.instruction,'utf8').toString('base64'):'';
  const args=[...argv,String(seed),String(cfg),String(steps),...(encoded?[encoded]:[])];
  const checked=report=>{
    if(report.seed!==seed||report.cfg_value!==cfg||report.inference_timesteps!==steps||report.style_instruction!==delivery.instruction)
      throw Error('语音实际参数与任务设置不一致 / Voice settings do not match the job.');
    return report;
  };
  if(batch)return streamVoiceBatch(bin,args,{cwd:dir,items:text,phase,checkNext:checkVoiceQueue,
    commit:(scene,report)=>batch(scene,join(dir,`voice-${scene.id}.wav`),checked(report))});
  const running=exec(bin,args,{cwd:dir,timeout:300000,windowsHide:true,maxBuffer:2*1024*1024});
  const flush=watchVoicePhases(running.child?.stdout,phase||(()=>{}));
  let r;try{r=await running;}finally{await flush();}
  const report=JSON.parse(r.stdout.trim().split(/\r?\n/u).at(-1));
  return {file:wav,report:checked(report)};
}
async function runCutout(s,dir,photo,background,body){
  const script=join(home,'matte.py'),out=join(dir,'anchor-draft.png'),cutout=join(dir,'cutout-foreground.png');
  const bin=pythonFor('matte');
  const comfy=nativeSetting('AVATAR_MATTE_COMFY_ROOT');
  nativeSetting('AVATAR_MATTE_STANDALONE');
  const weights=nativeSetting('AVATAR_MATTE_MODEL')||(comfy?join(comfy,'models','background_removal','birefnet-hr-matting.safetensors'):'.');
  const argv=[script,photo,out,cutout,comfy||'.',weights,body.anchorStage,body.framing.shot,body.framing.position,...(background?['--background',background]:[])];
  const desk=backdropById(body.backdropId);
  if(body.framing.target)argv.push('--delivery',Buffer.from(JSON.stringify({...FINAL_FRAMING,...body.framing,backdropId:body.backdropId})).toString('base64'));
  const deskQC=process.env.AVATAR_QC_PYTHON||'';
  if(desk?.framing&&background){
    argv.push('--desk',desk.id,'--rig',Buffer.from(JSON.stringify(body.rig||DESK_RIG[desk.id])).toString('base64'));
  }
  if((desk?.framing||body.framing.shot==='half')&&deskQC&&deskQC!==bin&&isAbsolute(deskQC))argv.push('--qc-python',deskQC);
  // If ComfyUI is not idle (or not started), use the same HR model on CPU.
  if(!await queueIdle().catch(()=>false))argv.push('--device','cpu');
  await update(s,{phase:'reference',step:'正在载入原照；透明 PNG 会直接复用原透明度',...stepUI('jobs.loadPhoto')});
  const pending=exec(bin,argv,{cwd:dir,timeout:600000,windowsHide:true,maxBuffer:2*1024*1024});
  const matteSteps={mask:'jobs.mask',cpu:'jobs.maskCPU',compose:'jobs.photoCompose',save:'jobs.photoSave'};
  const flush=watchPhases(pending.child?.stdout,(phase,step)=>update(s,{phase,step,...stepUI(matteSteps[phase])}),'AVATAR_MATTE_PHASE:',{
    mask:'BiRefNet HR 正在计算发丝及人物边缘 · 不重画原照',
    cpu:'正在使用 CPU 运行 2048 抠图模型（CPU 安装或 GPU 忙碌时）',
    compose:'正在按选定比例和位置合成背景',
    save:'正在保存无损定妆照和透明人像',
  });
  let r;try{r=await pending;}finally{await flush();}
  const stats=JSON.parse(r.stdout.trim().split(/\r?\n/u).at(-1));
  if(stats.width!==nativePhotoSize(body.framing.aspect).width||stats.height!==nativePhotoSize(body.framing.aspect).height)throw Error('合成尺寸不符合定妆照标准');
  return {out,stats};
}
async function framingResult(s,dir,body,stats={}){
  if(!body.framing.target)return {};
  try{
    const preview=await portraitPreview(dir,join(dir,'anchor-draft.png'),body.framing,stats,true);
    return {preview,framingPreview:sourceFile(s,'framing-preview.png')};
  }catch{
    // Don't discard an expensive finished still if optional preview encoding fails.
    return {preview:{unavailable:true}};
  }
}
async function checkedGraph(graph){const p=await checkGraph(graph);if(p.missing.length||p.invalid.length)throw Error(`共享 ComfyUI 图不兼容：${[...p.missing,...p.invalid].join('；')}`);}
async function comet(s,dir,graph,out,slot){
  const existing=s.comfy?.[slot];
  const still=['anchor','background'].includes(slot), label=slot==='background'?'空场景背景':'人物定妆照';
  const stillSteps={waiting:'jobs.waiting',queued:'jobs.queued',generating:slot==='background'?'jobs.imageRenderBg':'jobs.imageRenderAnchor',reconnect:'jobs.reconnect',saving:'jobs.saveMedia'};
  const mark=(phase,step)=>s.phase===phase&&s.step===step?undefined:update(s,{phase,step,...stepUI(stillSteps[phase])});
  await saveJson(join(dir,`${slot}-graph.json`),graph);
  if(still)await update(s,{phase:'check',step:'正在核对 H3 Image 工作流',...stepUI('jobs.imageCheck'),imagePrompt:graph[4].inputs.prompt});
  if(!existing)await checkedGraph(graph);
  const state=await compute(graph,{existing,onWait:()=>mark('waiting','等待共享 ComfyUI 空闲'),
    onSubmit:id=>update(s,{phase:'queued',step:'已提交到 ComfyUI，等待开始',...stepUI('jobs.queued'),comfy:{...(s.comfy||{}),[slot]:id}}),
    onSample:data=>progress.sample(s,data),
    onState:phase=>phase==='generating'&&!still
      ?update(s,{phase,step:`ComfyUI 生成中 · ${slot}`,...stepUI('jobs.videoRender',{scene:slot.match(/scene-(\d+)/u)?.[1]||s.current||1})})
      :mark(phase,{queued:'已提交到 ComfyUI，等待开始',generating:`H3 Image 正在生成${label}`,reconnect:'暂时无法读取 ComfyUI 状态，正在重连'}[phase])}).catch(error=>{
      if(!still&&error.failedPrompt&&error.failedPrompt===s.comfy?.[slot])s.failedPrompt={slot,id:error.failedPrompt};
      throw error;
    });
  await mark('saving','正在保存生成结果');
  if(!await exists(join(dir,out)))await download(state.file,join(dir,out));
  return state;
}
async function batchVoice(s,dir,body){
  const scenes=body.plan.scenes.filter(p=>body.voiceBatchScenes.includes(p.id)),tracks={...s.tracks};
  const pending=[];
  for(const [i,scene] of scenes.entries()){
    if(tracks[scene.id]?.asset&&await exists(join(assets,tracks[scene.id].asset)))continue;
    delete tracks[scene.id];
    pending.push({id:scene.id,text:scene.text,current:i+1});
  }
  const phase=(phase,label,index=0)=>{
    const {current,id:scene}=pending[index],total=scenes.length;
    return update(s,{current,total,phase,step:`音轨 ${current}/${total} · 片段 ${scene} · ${label}`,
      ...stepUI('jobs.audioBatchStep',{current,total,scene,labelId:voiceSteps[phase],label})});
  };
  const commit=async(scene,file,report)=>{
    const seconds=Number(report.seconds);
    if(!Number.isFinite(seconds)||seconds<=0)throw Error(`片段 ${scene.id} 的语音长度无效 / Invalid audio duration`);
    let alignedSeconds=null;
    try{alignedSeconds=framePlan(Math.round(seconds*PROFILE.sampleRate)).seconds;}catch{}
    tracks[scene.id]={asset:await registered(file),seconds,alignedSeconds,stats:report};
    await update(s,{tracks:{...tracks}});
    progress.checkpoint(s);
  };
  if(pending.length){
    s.tracks={...tracks};
    await phase('reference','准备语音参考');
    const ref=await requireAsset(body.plan.voiceRef,audio,'音色参考');
    const take=await mkdtemp(join(dir,'voice-batch-'));
    await runVoice(take,ref,pending,{settings:body.voiceSettings,delivery:body.voiceDelivery,phase,batch:commit});
  }
  const attention=Object.values(tracks).filter(t=>t.alignedSeconds===null).length;
  await update(s,{status:'done',phase:'done',current:scenes.length,...stepUI(attention?'jobs.audioBatchNeedsReview':'jobs.audioBatchReady',{count:attention}),step:attention?
    `批量音轨已生成 · ${attention} 段时长不符合口播要求，请试听并调整`:'批量音轨已生成 · 试听确认后可生成整片'});
}
const videoScenes=(s,plan)=>s.kind==='test'?plan.scenes.slice(0,1):plan.scenes;
const manualQuality=()=>({status:'skipped',usable:true,retry:false,reasons:['复用已验收素材或纯图解，本段不做自动人脸构图检查。']});
const isFreshShot=scene=>scene.layout!=='board'&&!scene.avatar;
function qualityState(s){
  return s.quality||=( {version:VIDEO_QC.id,rows:{},revisions:s.output?[{output:s.output}]:[]} );
}
function qualityRow(s,scene){
  return qualityState(s).rows[scene.id]||=( {id:scene.id,rerunnable:isFreshShot(scene),attempts:[],selected:null} );
}
async function timingFor(dir,scene,plan){
  return alignedForJob(dir,`voice-${scene.id}`,()=>requireAsset(scene.audio,audio,`第 ${scene.id} 段音轨`),
    {tailAnchor:tailAnchorFor(plan,scene),tailProfile:plan.tailAnchorProfile===VIDEO_TAIL.id?VIDEO_TAIL:LEGACY_VIDEO_TAIL});
}
const animationError=(id,message)=>Object.assign(Error(message),{uiId:'animation.'+id});
async function readAnimationHtml(asset){
  if(typeof asset!=='string'||!htmlPat.test(asset))throw animationError('sourceMissing','找不到 HTML 动画素材');
  const html=await readFile(join(htmlAssets,asset),'utf8').catch(e=>{if(e.code==='ENOENT')throw animationError('sourceMissing','找不到 HTML 动画素材');throw e;});
  return {html,meta:inspectHtml(html)};
}
async function prepareSceneAnimation(dir,scene,timing){
  if(!scene.animation)return scene.broll?requireAsset(scene.broll,/\.(png|jpg|webp|mp4|webm|mov)$/u,'B-roll'):'';
  overlayWindow(scene.animation,timing.seconds);
  const alpha=scene.animation.layer==='transparent';
  const prepared=join(dir,'animation-'+scene.id+(alpha?'.mov':'.mp4'));
  if(await exists(prepared))return prepared;
  if(!scene.animationHtml){const source=await requireAsset(scene.broll,video,'动画视频');return videoAnimationClip(dir,source,scene.animation,timing,prepared);}
  const {html,meta}=await readAnimationHtml(scene.animationHtml),{start,end,fit}=scene.animation;
  const stop=htmlSourceEnd({start,end},meta.duration,timing.seconds);
  if(alpha){
    await renderHtmlAnimation({html,output:prepared,start,seconds:stop-start,width:1280,height:720,fps:24,alpha:true});
    return prepared;
  }
  const captured=join(dir,'animation-'+scene.id+'-html.mp4');
  if(!await exists(captured))await renderHtmlAnimation({html,output:captured,start,seconds:stop-start,width:1280,height:720,fps:24});
  return videoAnimationClip(dir,captured,{start:0,end:null,fit},timing,prepared);
}
async function auditShot(dir,ref,clip,t,nativeAspect){
  try{
    const technical=technicalQC(await probe(dir,clip),t,nativeAspect);
    if(technical)return technical;
  }catch{return {status:'fail',usable:false,retry:true,reasons:['无法解码输出，或媒体文件不完整。']};}
  try{
    const script=join(home,'shot-qc.py'),bin=pythonFor('qc');
    const args=[script,resolve(dir,ref),resolve(dir,clip),String(t.frames),JSON.stringify(VIDEO_QC.sampleAt)];
    const r=await exec(bin,args,{cwd:dir,timeout:45000,windowsHide:true,maxBuffer:200000});
    return geometryQC(JSON.parse(r.stdout.trim().split(/\r?\n/u).at(-1)));
  }catch{
    return {status:'review',usable:true,retry:false,reasons:['本机人脸质检运行时不可用或抽样失败，请人工检查；不会视为自动通过。']};
  }
}
function shotInputs(s,dir,plan){
  let connected;
  return ()=>connected||=(async()=>{
    if(!plan.anchorApproved)throw Error('先验收定妆照，再提交口播');
    const ref=await requireAsset(plan.anchor,picture,'已批准定妆照');
    await imageShape(dir,ref,ANCHOR_RULES.approvedMin,'定妆照',plan.nativeAspect??'4:3');
    const image=await upload(ref,`${s.id}-locked${extname(ref)}`);
    let motionClip='';
    if(plan.motionRef){
      await update(s,{step:'检查无声动作参考片段',...stepUI('jobs.motionCheck')});
      const src=await requireAsset(plan.motionRef,video,'动作参考视频');
      await inspectMotionReference(dir,src);motionClip=await upload(src,`${s.id}-motion.mp4`);
    }
    return {ref,image,motionClip};
  })();
}
async function videoAttempt(s,dir,plan,scene,n,t,inputs,{auto=false}={}){
  const promptVersion=videoPromptVersionFor(plan);
  const row=qualityRow(s,scene),tag=shotTag(scene.id,n),part=shotTake(scene.id,n);
  let take=row.attempts.find(v=>v.n===n);
  if(take&&take.status!=='running')return take;
  if(!take){take={n,seed:shotSeed(n),auto,status:'running',modelSeconds:0};row.attempts.push(take);}
  if(t.tail)take.tail=t.tail;
  if(auto)await update(s,{step:`第 ${scene.id} 段未达质量门槛 · 换种子自动重跑一次`,...stepUI('jobs.autoRetry',{scene:scene.id})});
  else await update(s,{step:`第 ${scene.id} 段 · ${n>1?'单段重跑':'准备画面'}`,...stepUI(n>1?'jobs.sceneRetry':'jobs.scenePrepare',{scene:scene.id})});
  let presenter='',qc=manualQuality();
  if(isFreshShot(scene)){
    const {ref,image,motionClip}=await inputs(),raw=`${tag}-raw.mp4`;
    if(!await exists(join(dir,raw))){
      const drive=await upload(join(dir,t.aligned),`${s.id}-${t.aligned}`);
      const state=await comet(s,dir,videoGraph({nativeAspect:plan.nativeAspect,scene,image,audio:drive,length:t.generated,seed:take.seed,
        prefix:`AvatarStudio/${s.id}/${tag}`,motionClip,promptVersion,tailAnchor:t.tail?.applied===true}),raw,tag);
      take.modelSeconds=state.seconds||0;take.comfyId=state.id;
    }
    presenter=raw;
    await update(s,{step:`第 ${scene.id} 段 · 核对人脸大小、位置和帧数`,...stepUI('jobs.sceneQuality',{scene:scene.id})});
    qc=await auditShot(dir,ref,raw,t,plan.nativeAspect);
  }else if(scene.avatar)presenter=await requireAsset(scene.avatar,video,'复用口播');
  let rendering=0;
  const renderLayout={};
  if(qc.usable){
    await update(s,{step:`第 ${scene.id} 段 · 合成画面、字幕与音轨`,...stepUI('jobs.sceneRender',{scene:scene.id})});
    const start=performance.now();
    if(!await exists(join(dir,part)))await renderScene(dir,{...scene,avatar:presenter,
      broll:await prepareSceneAnimation(dir,scene,t)},plan,t,{output:part,anchorFrame:plan.anchor?join(assets,plan.anchor):undefined,layoutResult:renderLayout});
    rendering=(performance.now()-start)/1000+(t.animationSeconds||0);
    if(presenter&&!take.rawAsset&&(scene.avatar||plan.mode==='lecture'))take.rawAsset=scene.avatar||await registered(join(dir,presenter));
  }
  Object.assign(take,qc,{part:qc.usable?part:undefined,output:qc.usable?sourceFile(s,part):undefined,renderSeconds:rendering,...(t.tail?{tail:t.tail}:{}),...(Object.keys(renderLayout).length?{renderLayout}:{})});
  const record={id:scene.id,promptHash:sha(videoPrompt(scene,{motionReference:motionReferenceFor(plan,scene),version:promptVersion})),
    ...(isFreshShot(scene)?{videoPromptVersion:promptVersion}:{}),
    ...(motionReferenceFor(plan,scene)?{motionReferenceProfile:MOTION_REFERENCE_PROFILE}:{}),
    ...(scene.actionPlan?{actionProfile:scene.actionPlan.version}:{}),
    ...(scene.performancePlan?{performanceProfile:scene.performancePlan.version}:{}),...t,...take,
    // Older take records used "samples" for both PCM samples and valid face detections.
    samples:t.samples,...(take.samples!=null?{faceSamples:take.samples}:{})};
  await saveJson(join(dir,`${tag}.json`),record);
  await update(s,{});
  return take;
}
async function verifyExisting(s,dir,plan){
  const ref=plan.anchor?await requireAsset(plan.anchor,picture,'历史定妆照').catch(()=>null):null;
  let checked=0;
  for(const [i,scene] of videoScenes(s,plan).entries()){
    const row=qualityRow(s,scene);
    if(row.attempts.length){checked++;continue;}
    const tag=shotTag(scene.id,1),part=shotTake(scene.id,1);
    if(!await exists(join(dir,part)))continue;
    const t=await timingFor(dir,scene,plan),raw=`${tag}-raw.mp4`;
    const old=await objectFile(join(dir,`${tag}.json`)).catch(()=>({}));
    await update(s,{step:`历史片段 ${scene.id} · 质量复查（不改旧文件）`,...stepUI('jobs.sceneHistory',{scene:scene.id})},{current:i+1,completed:checked});
    const qc=!isFreshShot(scene)?manualQuality():ref&&(await exists(join(dir,raw))||plan.mode==='talk')?
      await auditShot(dir,ref,await exists(join(dir,raw))?raw:part,t,plan.nativeAspect):
      {status:'review',usable:true,retry:false,reasons:['找不到可用于自动对照的原始画面，请人工复核。']};
    row.attempts.push({n:1,seed:shotSeed(1),...qc,part,output:sourceFile(s,part),
      modelSeconds:old.modelSeconds||0,renderSeconds:old.renderSeconds||0,...(t.tail?{tail:t.tail}:{})});
    if(['pass','skipped'].includes(qc.status))row.selected=1;
    await update(s,{},{completed:++checked});
  }
}
async function finalizeQuality(s,dir,plan,{stitch=true,aligned}={}){
  const scenes=videoScenes(s,plan),q=qualityState(s);
  const selected=scenes.map(scene=>{const row=q.rows[scene.id];return row?.attempts.find(take=>take.n===row.selected);});
  const pending=selected.filter(t=>!t).length;
  if(pending||!stitch){
    await update(s,{status:pending?'review':'done',qualityOperation:null,...stepUI(pending?'jobs.qualityPending':'jobs.qualityDone',{count:pending,previous:Boolean(s.output)}),
      step:pending?`有 ${pending} 段待复核或重跑${s.output?' · 上一版成片保留':''}`:'检查完成 · 原成片保留，可单独重跑或采用候选'});
    return;
  }
  const timings=aligned??await Promise.all(scenes.map(scene=>timingFor(dir,scene,plan)));
  let seq=q.revisions.length+1;
  let name=seq===1?'final.mp4':`final-r${String(seq).padStart(2,'0')}.mp4`;
  // A completed rename without its job commit can be reused on resume.
  if(name==='final.mp4'&&s.output){seq++;name=`final-r${String(seq).padStart(2,'0')}.mp4`;}
  await update(s,{step:'合并已选片段并验收成片帧数及音画时长',...stepUI('jobs.joining')});
  const result=await finish(dir,selected.map(t=>t.part),timings,plan.mode,{output:name,outputFormat:plan.outputFormat,
    onVerify:()=>update(s,{step:'核验成片帧数与音画时长',...stepUI('jobs.verifyFinal')})});
  const [width,height]=sizeFor(plan.mode,plan.outputFormat);
  const modelSeconds=selected.reduce((n,t)=>n+(t.modelSeconds||0),0);
  const compositionSeconds=selected.reduce((n,t)=>n+(t.renderSeconds||0),0);
  const all=Object.values(q.rows).flatMap(r=>r.attempts);
  const used=new Set(selected);
  const discardedModelSeconds=all.filter(a=>!used.has(a)).reduce((n,t)=>n+(t.modelSeconds||0),0);
  const output=sourceFile(s,result.out);
  q.revisions.push({output,created:now(),selections:Object.fromEntries(scenes.map((sc,i)=>[sc.id,selected[i].n]))});
  await update(s,{status:'done',qualityOperation:null,step:'质量验收完成 · 已拼接',...stepUI('jobs.videoReady'),current:scenes.length,output,
    stats:{videoSeconds:result.videoSeconds,frames:result.frames,width,height,modelSeconds,compositionSeconds,joinSeconds:result.seconds,
      discardedModelSeconds,modelAndCompositionSeconds:modelSeconds+compositionSeconds+result.seconds}});
}
async function workVideo(s,dir,plan){
  const op=s.qualityOperation,scenes=videoScenes(s,plan);
  if(op?.type==='inspect'){await verifyExisting(s,dir,plan);await finalizeQuality(s,dir,plan,{stitch:false});return;}
  if(op?.type==='adopt'){await finalizeQuality(s,dir,plan);return;}
  const inputs=shotInputs(s,dir,plan);
  if(op?.type==='rerun'){
    const scene=scenes.find(sc=>sc.id===op.scene);
    if(!scene||!isFreshShot(scene))throw Error('此片段不能由 FastH3 重跑');
    const timing=await timingFor(dir,scene,plan);
    progress.layout(s,[{fresh:true,seconds:timing.seconds,done:()=>false}],sizeFor(plan.mode,plan.outputFormat).join('x'));
    await videoAttempt(s,dir,plan,scene,op.n,timing,inputs);
    const status=qualityCounts(s.quality).pending?'review':'done';
    await update(s,{status,qualityOperation:null,step:`第 ${scene.id} 段新候选已保存 · 试听确认后再采用，原成片不变`,...stepUI('jobs.sceneCandidate',{scene:scene.id})});
    return;
  }
  // Preflight all audio before spending time on video.
  const timings=[];
  for(const scene of scenes){
    await update(s,{step:`检查并对齐第 ${scene.id} 段音轨`,...stepUI('jobs.alignAudio',{scene:scene.id})});
    const timing=await timingFor(dir,scene,plan);timings.push(timing);
    if(scene.captionTrack)renderedCaptions(scene,plan.outputFormat==='portrait',timing.seconds);
    if(scene.avatar)await requireAsset(scene.avatar,video,`第 ${scene.id} 段已验收口播`);
    if(scene.broll)await requireAsset(scene.broll,/\.(png|jpg|webp|mp4|webm|mov)$/u,`第 ${scene.id} 段 B-roll`);
  }
  progress.layout(s,scenes.map((scene,i)=>({
    fresh:isFreshShot(scene),seconds:timings[i].seconds,
    animation:Boolean(scene.animation),reuse:Boolean(scene.avatar),prepared:()=>timings[i].animationSeconds,
    done:()=>Boolean(s.quality?.rows?.[scene.id]?.selected),
    measured:()=>{
      const row=s.quality?.rows?.[scene.id],t=row?.attempts.find(a=>a.n===row.selected);
      return t?{model:t.modelSeconds/timings[i].seconds,render:t.renderSeconds/timings[i].seconds}:null;
    }
  })),sizeFor(plan.mode,plan.outputFormat).join('x'));
  // Resolve external visuals before spending any time on the presenter model.
  for(const [index,scene] of scenes.entries()){
    if(!scene.animation)continue;
    await update(s,{step:'准备第 '+scene.id+' 段动画素材',...stepUI('animation.preparingScene',{scene:scene.id})},{current:index+1});
    const at=performance.now();await prepareSceneAnimation(dir,scene,timings[index]);timings[index].animationSeconds=(performance.now()-at)/1000;
  }
  for(const [index,scene] of scenes.entries()){
    const row=qualityRow(s,scene);
    if(row.selected)continue;
    progress.checkpoint(s);
    await update(s,{current:index+1,total:scenes.length,step:`第 ${scene.id} 段 · 准备画面`,...stepUI('jobs.scenePrepare',{scene:scene.id})});
    let take=row.attempts.at(-1);
    if(!take||take.status==='running')take=await videoAttempt(s,dir,plan,scene,take?.n||1,timings[index],inputs,{auto:take?.auto});
    if(autoRetry(take,take.n))take=await videoAttempt(s,dir,plan,scene,take.n+1,timings[index],inputs,{auto:true});
    if(['pass','skipped'].includes(take.status))row.selected=take.n;
    progress.checkpoint(s);
    await update(s,{},{completed:scenes.filter(sc=>s.quality.rows[sc.id]?.selected).length});
  }
  await finalizeQuality(s,dir,plan,{aligned:timings});
}
async function work(s,body){
  const dir=join(jobs,s.id),plan=body.plan;
  try{
    if(s.kind==='voice-batch'){await batchVoice(s,dir,body);return;}
    if(s.kind==='background'){
      await update(s,{step:'本地 H3 Image · 生成空场景底图',...stepUI('jobs.imageBackground')});
      const result=await comet(s,dir,backgroundGraph({aspect:body.backgroundAspect,brief:body.backgroundBrief,seed:body.backgroundSeed,photoStyle:body.photoStyle,prefix:`AvatarStudio/${s.id}/background`}), 'background-draft.png','background');
      const asset=await registered(join(dir,'background-draft.png'));
      await update(s,{status:'done',phase:'done',step:'背景图可预览，确认后选作定妆背景',...stepUI('jobs.backgroundReady'),output:sourceFile(s,'background-draft.png'),asset,stats:{modelSeconds:result.seconds}});return;
    }
    if(s.kind==='anchor'){
      await update(s,{phase:'reference',step:body.background?'正在验证并准备原照与背景图':'正在验证并准备人物原照',...stepUI(body.background?'jobs.preparePhotoBg':'jobs.preparePhoto')});
      const photo=await requireAsset(body.photo,picture,'人物原照');
      await imageShape(dir,photo,ANCHOR_RULES.sourceMin,'人物原照');
      let background='';
      if(body.background){
        const scene=await requireAsset(body.background,picture,'定妆背景图');
        await imageShape(dir,scene,ANCHOR_RULES.backgroundMin,'背景图');
        background=scene;
      }
      if(body.anchorMethod==='cutout'){
        const {out,stats}=await runCutout(s,dir,photo,background,body),asset=await registered(out);
        const preview=await framingResult(s,dir,body,stats);
        await update(s,{status:'done',phase:'done',step:'原照合成完成，待人工验收',...stepUI('jobs.cutoutReady'),output:sourceFile(s,'anchor-draft.png'),foreground:sourceFile(s,'cutout-foreground.png'),asset,stats,...preview});return;
      }
      if(background)background=await upload(background,`${s.id}-scene${extname(background)}`);
      const input=await upload(photo,`${s.id}-id${extname(photo)}`);
      const r=await comet(s,dir,imageGraph({stage:plan.stage,photo:input,background,backgroundDetails:body.backgroundDetails,framing:body.framing,photoStyle:body.photoStyle,
        extendBody:body.extendBody,seed:body.anchorSeed,prefix:`AvatarStudio/${s.id}/anchor`}), 'anchor-draft.png','anchor');
      const ref=await registered(join(dir,'anchor-draft.png'));
      const preview=await framingResult(s,dir,body);
      await update(s,{status:'done',phase:'done',step:'定妆照待人工验收',...stepUI('jobs.anchorReady'),output:sourceFile(s,'anchor-draft.png'),asset:ref,anchorStage:plan.stage,stats:{modelSeconds:r.seconds},...preview});return;
    }
    if(s.kind==='voice'){
      await update(s,{phase:'reference',step:'正在准备音色参考',...stepUI('jobs.prepareVoice')});
      const ref=await requireAsset(plan.voiceRef,audio,'音色参考');
      const r=await runVoice(dir,ref,plan.scenes[0].text,{settings:body.voiceSettings,delivery:body.voiceDelivery,
        phase:(phase,step)=>update(s,{phase,step,...stepUI(voiceSteps[phase])})});const voice=await registered(r.file);
      await update(s,{status:'done',phase:'done',step:'音轨已生成，待试听',...stepUI('jobs.voiceReady'),output:sourceFile(s,'voice-preview.wav'),asset:voice,stats:r.report});return;
    }
    await workVideo(s,dir,plan);
  }catch(e){await update(s,{status:'error',step:'任务已暂停，可检查后继续',...stepUI('jobs.errorState'),error:(e.stderr||e.message||String(e)).slice(-2200),...(e.uiId?{errorId:e.uiId}:{})});}finally{endJob();}
}
async function enroll(body,{retryOf='',operationId,operationRev,projectRev,reuseRecipe,anchorSeed=body.background?PROFILE.anchorCompositeSeed:PROFILE.imageSeed}={}){
  if(active)throw uiFailure('已有制作任务正在运行','errors.busy');
  const kind=body.kind;
  const owner=body.projectId?await projects.read(body.projectId):null;
  requireRevision(owner,projectRev);
  if(body.extendBody===true)await historySeed;
  const extendBody=bodyExtensionRequested(body,owner?.draft,generatedPortraits);
  if(owner&&(owner.archivedAt||PROJECT_TYPES[owner.type].planned))throw new ProjectError('此项目目前不能提交生成任务',409);
  if(owner?.type==='presentation'&&kind==='voice'){
    if(owner.draft.presentation?.version!==PRESENTATION_VERSION||body.plan?.mode!=='talk')
      throw Object.assign(new ProjectError('请先确认演示编排并应用到片段',409),{uiId:'errors.applyPlan'});
  }else if(owner?.type==='presentation'&&['voice-batch','test','full'].includes(kind)){
    const raw=body.plan;
    if(raw?.mode!=='lecture'||raw.presentation?.version!==PRESENTATION_VERSION)throw Object.assign(new ProjectError('请先确认演示编排并应用到片段',409),{uiId:'errors.applyPlan'});
    assertPresentationMode(owner,raw.presentation.mode);
    const deck=await decks.read(raw.presentation.deckId,owner.id);
    if(!Array.isArray(raw.scenes))throw uiFailure('需要演示片段','errors.noScene');
    raw.scenes=raw.scenes.map(scene=>{
      const references=Array.isArray(scene.pages)?scene.pages.map(n=>deck.pages.find(p=>p.n===n)):[];
      if(!references.length||references.length>4||references.some(p=>!p))throw Error('演示片段缺少正确的课件页码');
      if(scene.graphic){
        if(scene.broll||raw.presentation.mode!=='studio')throw Error('改绘图解只适用于智能自由编排');
        const notes=owner.draft.deckWork?.deckId===deck.id?owner.draft.deckWork.pageNotes:null;
        if(scene.animationHtml||scene.graphic.chartVersion===1)validateStudioEvidence(scene,deck,notes);
        const sources=references.map(p=>notes?.[p.n]||p.text).filter(Boolean);
        return {...scene,graphic:checkGraphic(scene.graphic,sources,{legacy:true})};
      }
      if(references.length!==1||scene.broll!==references[0].asset)throw Error('原始课件图片与引用页码不一致');
      return raw.themeScope==='show'&&scene.layout==='split'
        ?{...scene,pageHeading:references[0].title}:scene;
    });
  }else if(body.plan?.mode==='lecture'&&body.plan?.presentation)throw Error('演示配方须在所属的演示讲解项目中提交');
  if(owner?.type==='explainer'&&['voice','voice-batch','test','full'].includes(kind)){
    if(owner.draft.explainer?.version!==EXPLAINER_VERSION||
       (kind!=='voice'&&(body.plan?.mode!=='lecture'||body.plan?.explainer?.version!==EXPLAINER_VERSION)))
      throw Object.assign(new ProjectError('请先确认知识讲解分镜并应用到片段',409),{uiId:'errors.applyPlan'});
  }else if(body.plan?.mode==='lecture'&&body.plan?.explainer)throw Error('知识讲解配方须在所属项目中提交');
  // Single-scene narration uses a temporary talk plan, even for lectures.
  // Its source project's camera is irrelevant and remains on the saved draft.
  const jobPlan=['voice','voice-batch'].includes(kind)?{...body.plan,captions:false}:body.plan;
  if(kind==='voice'){delete jobPlan.nativeAspect;delete jobPlan.wideCropTop;}
  const plan=normalizePlan(jobPlan);
  if(owner?.type==='manuscript'&&plan.mode!=='talk')throw new ProjectError('稿件口播只能提交纯口播任务',409);
  if(!['background','anchor','voice','voice-batch','test','full'].includes(kind))throw Error('未知工作操作');
  if(kind!=='background'&&!plan.consent)throw uiFailure('先确认肖像、音色和第三方素材有权使用','errors.consent');
  if(['test','full'].includes(kind)&&!plan.voiceApproved)throw uiFailure('生成视频前先确认音轨已试听','errors.approveAudio');
  const newVertical=['test','full'].includes(kind)&&plan.presentation?.mode==='vertical'&&videoScenes({kind},plan).some(isFreshShot);
  if(newVertical){
    const issue=verticalAnchorIssue({...plan,anchorApprovedPosition:body.plan.anchorApprovedPosition,verticalAnchorChecked:body.plan.verticalAnchorChecked});
    if(issue)throw new ProjectError(issue,409);
    plan.verticalAnchorChecked=plan.anchor;
  }
  const photoStyle=['background','anchor'].includes(kind)?normalizeAnchorStyle(body.photoStyle):undefined;
  const anchorMethod=kind==='anchor'?(body.anchorMethod??(retryOf?'h3':'cutout')):undefined;
  if(kind==='anchor'&&!['cutout','h3'].includes(anchorMethod))throw Error('请选择支持的定妆方式');
  if(kind==='anchor'&&body.background&&plan.stage!=='studio')throw Error('自定义背景与绿幕、浅色底预设不能同时使用');
  if(anchorMethod==='cutout'&&!body.background&&plan.stage==='studio')throw Error('原照合成请选择背景图，或使用均匀绿幕、浅色素背景');
  // Only apply geometry for the exact library asset, never a user upload.
  if(kind==='anchor'&&!retryOf&&body.plan?.backgroundMode==='library'){
    const scene=backdropById(body.plan.backdropId);
    if(!scene||!body.background||body.background!==await importBackdrop(scene))
      throw Error('内置背景与选择不一致，请重新选择 / Select the built-in background again');
    body={...body,backdropId:scene.id};
  }else body={...body,backdropId:undefined};
  const backgroundSeed=kind==='background'&&body.backgroundVariation===true?randomBytes(4).readUInt32BE(0):PROFILE.imageSeed;
  const framing=kind==='anchor'?normalizeAnchorFraming(body.framing):undefined;
  if(framing&&!retryOf&&owner?.type==='presentation'&&(verticalPresentationSelected(owner.draft)||verticalPresentationSelected(body.plan)))framing.position='center';
  const imageFields=kind==='background'?{backgroundBrief:body.backgroundBrief,backgroundSeed,photoStyle,...(body.backgroundAspect?{backgroundAspect:body.backgroundAspect}:{}),sceneProfile:BACKGROUND_SCENE_PROFILE,
    imagePrompt:backgroundPrompt(body.backgroundBrief,photoStyle,body.backgroundAspect)}:anchorMethod==='cutout'?{anchorMethod,anchorStage:plan.stage,framing,...(DESK_RIG[body.backdropId]?{sceneProfile:DESK_COMPOSITE_PROFILE,rig:DESK_RIG[body.backdropId]}:{sceneProfile:ANCHOR_COMPOSITE_PROFILE})}:kind==='anchor'?{anchorMethod,anchorStage:plan.stage,anchorSeed,framing,photoStyle,...(retryOf?{retryOf}:{}),sceneProfile:ANCHOR_SCENE_PROFILE,
    ...(extendBody?{extendBody:true}:{}),
    imagePrompt:imagePrompt(plan.stage,{background:Boolean(body.background),backgroundDetails:body.backgroundDetails,framing,photoStyle,extendBody})}:{};
  // Check the exact requested still path before registering a job or sending
  // personal inputs to ComfyUI. Applies to API clients and historical retries.
  if(kind==='background'||anchorMethod==='h3'){
    const route=kind==='background'?'background':body.background?'sceneAnchor':'image';
    const check=(await preflightReport(route))[route];
    if(check.status==='unverified')throw uiFailure('未能核实 H3 Image，请检查 ComfyUI 连接或改用原照抠图。','background.h3Unavailable');
    if(check.status!=='api-verified')throw Object.assign(uiFailure('可选的 H3 Image 未就绪，请按需配置或改用原照抠图。','background.h3Missing'),{uiArgs:{detail:''}});
  }
  let voiceBatchScenes;
  if(kind==='voice-batch'){
    if(!plan.voiceRef)throw Error('批量口播先准备口播片段和音色参考');
    if(!Array.isArray(body.voiceBatchScenes)||!body.voiceBatchScenes.length||
      new Set(body.voiceBatchScenes).size!==body.voiceBatchScenes.length||
      body.voiceBatchScenes.some(id=>!plan.scenes.some(s=>s.id===id&&s.videoSource!=='reuse'&&!s.avatar))){
      throw Error('批量音轨片段选择无效；仅支持新生成的纯口播片段');
    }
    voiceBatchScenes=body.voiceBatchScenes;
  }
  const voiceSettings=['voice','voice-batch'].includes(kind)?resolveVoiceSettings(kind==='voice'?body.voiceOptions:undefined,
    {variation:kind==='voice'&&body.voiceVariation===true,previousSeed:body.previousVoiceSeed,randomSeed:()=>randomBytes(4).readUInt32BE(0)}):null;
  // A batch may opt into the saved series' steady delivery only. Individual
  // auditions retain the existing explicit control and unchanged default.
  const batchDelivery=owner?.draft?.showDefaults?.delivery==='steady'?'steady':undefined;
  const voiceFields=voiceSettings?{voiceSeed:voiceSettings.seed,voiceSettings,voiceDelivery:parseVoiceDelivery(kind==='voice'?body.voiceDelivery:batchDelivery)}:{};
  if(owner){
    const latest=await projects.read(owner.id);
    requireRevision(latest,projectRev??owner.rev,{consent:kind!=='background'&&(projectRev!==undefined||Boolean(retryOf))});
    if(operationId&&(latest.rev!==operationRev||latest.archivedAt))throw new ProjectError('项目已变更 / Project has changed',409);
    if(kind==='full'&&operations.hasPending(owner.id,operationId))throw Object.assign(new ProjectError('项目已排队，请先在运行中心取消等待。',409),{uiId:'jobs.alreadyQueued'});
  }
  if(active)throw uiFailure('已有制作任务正在运行','errors.busy');
  const ownership={...(owner?{projectId:owner.id}:{}),...(operationId?{queuedRevision:operationRev,queuedDraftHash:queuedDraftHash(owner.draft)}:{}),...(kind==='full'&&body.partial===true?{partial:true}:{})};
  if(framing?.target)imageFields.framingProfile=framing.aspect?NATIVE_FRAMING_VERSION:FINAL_FRAMING.id;
  const j=id('j');startJob(j,owner?.id);
  try{
    const dir=join(jobs,j);await mkdir(dir);
    const s={id:j,title:plan.title,created:now(),updated:now(),profile:PROFILE.id,status:'running',kind,step:'准备中',...stepUI('jobs.prepare'),comfy:{},
      ...ownership,...(plan.presentation?{presentationMode:plan.presentation.mode}:{}),...imageFields,...voiceFields,...(voiceBatchScenes?{tracks:{},total:voiceBatchScenes.length}:{})};
    const snapshot={kind,plan,...(body.backdropId?{backdropId:body.backdropId}:{}),...(reuseRecipe?{reuseRecipe}:{}),photo:body.photo,...ownership,...imageFields,...voiceFields,...(voiceBatchScenes?{voiceBatchScenes}:{}),
      ...(kind==='anchor'&&body.background?{background:body.background,backgroundDetails:clean(body.backgroundDetails,ANCHOR_RULES.briefMax)}:{})};
    beginRun(s,plan);
    await saveJson(join(dir,'project.json'),snapshot);await saveJson(join(dir,'status.json'),s);
    void work(s,snapshot);return withProgress(s);
  }catch(e){endJob();throw e;}
}

const shelf=createPresenterShelf({root,requireAsset,checkAnchor:file=>imageShape(root,file,ANCHOR_RULES.approvedMin,'定妆照',true)});
const shows=createShowShelf({root,shelf,projects,profile:PROFILE.id});
const exportShow=showExporter({root,projects,shows,statusFile,editions});
const operations=await openOperations({root,projects,enroll,statusFile,
  inspect:async({projectId,plan})=>productionReport({plan,owner:await projects.read(projectId),recent:[],root,probe,decks,requireAsset}),
  isProjectBusy:id=>activeProject===id||editions.busy(id)||restoringDraft.has(id),isBusy:()=>Boolean(active||htmlPreviewActive),isBackendIdle:queueIdle});
// Populate the speed baseline once, off the request path. Never poll the full archive.
async function seedTimings(){
  const names=(await readdir(jobs)).filter(x=>jobPat.test(x));
  const list=await jobIndex.list(names);
  const recent=await jobIndex.load(list.slice(0,80),active);
  for(const job of recent.reverse())progress.remember(job);
}
const historySeed=seedTimings().catch(()=>{}); // Missing history is an unknown ETA, not a startup failure.
async function taskReport(url){
  const projectId=url.searchParams.get('projectId'),jobId=url.searchParams.get('jobId');
  if(url.searchParams.getAll('projectId').length>1||url.searchParams.getAll('jobId').length>1||
    projectId!==null&&!PROJECT_ID.test(projectId)||jobId!==null&&!/^(?:[jvr]-[a-f0-9]{16}|q-[a-f0-9]{24})$/u.test(jobId))
    throw new ProjectError('任务或项目编号无效 / Invalid task or project ID',400);
  const report=progress.snapshot(await operations.handle({action:'list'}),{projectId,jobId});
  if(jobId&&jobPat.test(jobId)&&!report.tasks.length&&!report.recent.length){
    const job=await statusFile(jobId).catch(()=>null);
    if(job?.id===jobId&&job.runClock&&(!projectId||job.projectId===projectId)){
      if(job.status==='running'&&active!==jobId)job.status='paused';
      report[job.status==='running'?'tasks':'recent'].push(progress.describe(job));
    }
  }
  return report;
}
function trackOperation(req,res,path,action=''){
  const type=requestKind(path,req.method,action);
  if(!type||type==='submit')return;
  // Optional correlation for assets and tools whose URL carries no project ID.
  // Telemetry only: never use this hint to authorize reads or writes.
  const hint=req.headers['x-avatar-progress-project'];
  const projectId=path.match(/\/(p-[a-f0-9]{24})(?:\/|$)/u)?.[1]||(typeof hint==='string'&&PROJECT_ID.test(hint)?hint:'');
  const done=progress.request(id('r'),type,projectId);
  const success=()=>res.statusCode<400&&!res.operationIssue;
  res.once('finish',()=>done(success()));
  res.once('close',()=>done(res.writableFinished&&success()));
}
const studioViews=createStudioViews(async id=>checkNotTrashed(await projects.read(id)));
const server=http.createServer(async(req,res)=>{
  let finishOperation;
  res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','SAMEORIGIN');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'");
  try{
    if(!['127.0.0.1','localhost','[::1]'].includes(new URL('http://'+req.headers.host).hostname))return response(res,403,{error:'布布 AI 数字人只接受 loopback 请求'});
    if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`)return response(res,403,{error:'不接受跨站请求'});
    const url=new URL(req.url,'http://127.0.0.1'),path=url.pathname;
    const post=req.method==='POST';
    if(service.closing())return response(res,503,{issue:'closing'});
    if(path==='/api/studio/service')return await service.route(req,res);
    if(!post&&['/service-center.js','/service-center.css'].includes(path))return await serve(req,res,join(home,'dist',basename(path)));
    if(post)finishOperation=service.beginWrite();
    else if(req.method==='GET'&&/^\/(?:assets\/|media\/|studio-media\/|animation-preview\/|author-film\.|api\/portable\/download\/)/u.test(path))
      finishOperation=service.beginTransfer();
    if(path==='/api/studio/updates')return await routeUpdates(req,res);
    if(req.method==='GET'&&path==='/update-settings.js')return await serve(req,res,join(home,'dist','update-settings.js'));
    if(['GET','HEAD'].includes(req.method)){
      if(path==='/live'||['/live.js','/live.css','/live-gallery.js','/live-gallery.css'].includes(path))
        return await serve(req,res,join(home,'dist',path==='/live'?'live.html':basename(path)));
      if(/^\/docs\/gallery-(zh|en)-[12]\.jpg$/.test(path))return await serve(req,res,join(home,'docs',basename(path)));
    }
    if(path.startsWith('/api/agent/views')){
      if(post&&!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return response(res,415,{error:'JSON required'});
      if(post&&path==='/api/agent/views')return response(res,200,await studioViews.update(await readBody(req,2048)));
      const match=/^\/api\/agent\/views\/(v-[a-f0-9]{32})(\/select)?$/.exec(path);
      if(post&&match?.[2])return response(res,200,studioViews.choose(match[1],await readBody(req,1024)));
      if(req.method==='GET'&&match&&!match[2])return response(res,200,studioViews.visit(match[1],req.headers['x-studio-view']==='live'));
      return response(res,404,{error:'Not found'});
    }
    if(req.method==='GET'&&path==='/api/progress')return response(res,200,await taskReport(url));
    if(['GET','HEAD'].includes(req.method)&&path==='/backdrops.js')return await serve(req,res,join(home,'dist','backdrops.js'));
    if(['GET','HEAD'].includes(req.method)&&path.startsWith('/backdrops/')){
      const scene=BACKDROPS.find(item=>item.src===path);
      if(!scene)return response(res,404,{error:'未知内置背景 / Unknown built-in background'});
      return await serve(req,res,backdropPath(scene));
    }
    if(post&&path==='/api/backdrops'){
      const scene=backdropById((await readBody(req,1024))?.id);
      if(!scene)return response(res,400,{error:'未知内置背景 / Unknown built-in background'});
      return response(res,200,{asset:await importBackdrop(scene)});
    }
    if(req.method==='GET'&&path.startsWith('/api/templates/')){
      const [,id,view]=/^\/api\/templates\/([a-z0-9-]+)\/(preview|framed)$/.exec(path)||[];
      const html=view==='framed'?framedPreview(id,url.searchParams.get('ui')):templatePreview(id);
      if(!html)return response(res,404,{error:'Unknown template'});
      res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'self'");
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(html);
    }
    if(['/task-progress.js','/task-progress.css','/request-kinds.js','/progress-label.js'].includes(path)&&!post)
      return await serve(req,res,join(home,'dist',basename(path)));
    if(path!=='/api/operations')trackOperation(req,res,path);
    if(post&&path==='/api/agent/guide')return response(res,200,recommend(await readBody(req,16384)));
    if(path==='/api/agent/identity')return response(res,200,{protocol:1,studioView:1,instance:sha(home+'\n'+root),profile:PROFILE.id,nativeDirector:1,visualTemplates:1,themePackaging:1,backdrops:1,deskRig:1,graphics:1,portraitFraming:1,nativePortrait:1,bodyExtension:1,talkFormats:1,portraitDraft:1,releaseVersion:RELEASE_VERSION});
    if(path==='/api/author-film')return response(res,200,{
      available:await exists(join(root,'author','intro.mp4')),english:await exists(join(root,'author','intro.en.vtt'))
    });
    if(path==='/author-film.mp4'||path==='/author-film.en.vtt'){
      const file=join(root,'author',path==='/author-film.mp4'?'intro.mp4':'intro.en.vtt');
      if(!await exists(file))return response(res,404,{error:'Not installed'});
      return await serve(req,res,file);
    }
    if(['/guide.js','/help-center.js','/help-topics.js','/help-center.css','/director-ui.js'].includes(path))return await serve(req,res,join(home,'dist',basename(path)));
    // Older local scripts may omit the revision. Stale browser tabs must reload.
    const revision=body=>req.headers['x-avatar-project-rev']!==undefined?Number(req.headers['x-avatar-project-rev']):
      body.projectRev!==undefined?body.projectRev:req.headers.origin?null:undefined;
    if(path.startsWith('/api/portable/'))return await portableRoute({req,res,path,url,root,projects,editions,jobIndex,profile:PROFILE.id,busy:id=>activeProject===id||editions.busy(id)});
    if(path==='/api/operations'&&(post||req.method==='GET')){
      const input=post?await readBody(req):{action:'list'};
      trackOperation(req,res,path,input?.action);
      const result=await operations.handle(input);
      res.operationIssue=!!result?.issue;
      return response(res,200,result);
    }
    if(path==='/api/presenters'&&(post||req.method==='GET'))return response(res,200,await shelf(post?await readBody(req):{action:'list'}));
    if(path==='/api/shows'&&(post||req.method==='GET'))return response(res,200,await shows(post?await readBody(req,16384):{action:'list'}));
    if(path==='/api/shows/export'&&post){
      const controller=new AbortController();
      res.once('close',()=>{if(!res.writableFinished)controller.abort();});
      const result=await exportShow(await readBody(req,4096),controller.signal);
      return response(res,201,result);
    }
    if(!post&&/^\/show-exports\/e-[a-f0-9]{24}\.mp4$/u.test(path))
      return await serve(req,res,join(root,'show-exports',basename(path)));
    if(path==='/show-ui.js'&&req.method==='GET')return await serve(req,res,join(home,'dist','show-ui.js'));
    if(post&&path==='/api/production/report'){
      const {plan,projectId}=await readBody(req,2*1024*1024);
      const owner=await projects.read(projectId);checkNotTrashed(owner);
      const names=(await readdir(jobs)).filter(x=>jobPat.test(x));
      const recent=await jobIndex.load((await jobIndex.list(names)).slice(0,80),active);
      return response(res,200,await productionReport({plan,owner,recent,root,probe,decks,requireAsset}));
    }
    if(post&&path==='/api/captions/align'){
      const body=await readBody(req);
      return response(res,200,await alignCaptions(await requireAsset(body.audio,audio,'片段音轨'),body));
    }
    const reviewReport=/^\/api\/jobs\/(j-[a-f0-9]{16})\/(srt|seams)$/u.exec(path);
    if(post&&reviewReport){
      const [,job,action]=reviewReport,s=await statusFile(job);
      if(!['test','full'].includes(s.kind)||!s.output||!['done','review'].includes(s.status))throw uiFailure('请先完成视频','jobs.needOutput');
      const dir=join(jobs,job),{plan}=await objectFile(join(dir,'project.json'));
      const scenes=videoScenes(s,plan);
      if(action==='srt')return response(res,200,{srt:await projectSrt(dir,plan,scenes)});
      const cut=s.projectId&&s.presentationMode==='studio'?await editions.activeCut(s.projectId,s.id):null;
      return response(res,200,await analyzeSeams({dir,scenes,job:s,ff,cut}));
    }
    if(path==='/project-history.js'&&req.method==='GET')return await serve(req,res,join(home,'dist','project-history.js'));
    const historyPath=/^\/api\/projects\/(p-[a-f0-9]{24})\/history$/u.exec(path);
    if(historyPath&&post){
      const project=historyPath[1],input=await readBody(req,4096),restore=input?.action==='restore';
      const busy=id=>activeProject===id||movingToTrash.has(id)||editions.busy(id)||operations.hasPending(id);
      if(restoringDraft.has(project)||restore&&busy(project))return response(res,409,{error:'busy'});
      if(restore)restoringDraft.add(project);
      try{return response(res,200,await projects.history(project,input,{decks,busy,statusFile}));}
      catch(e){return response(res,e instanceof ProjectError?e.http:400,{error:e.historyCode||'unavailable'});}
      finally{if(restore)restoringDraft.delete(project);}
    }
    if(path==='/api/projects'){
      if(post){
        const body=await readBody(req,2*1024*1024);
        const prepare=body.imported===true&&!body.legacy?async(editor,id)=>{
          // History and pending jobs belong to the original project, not its clone.
          editor.consent=false;
          delete editor.voiceBatch;
          delete editor.stillTasks;
          delete editor.anchorCandidateJob;
          if(editor.backgroundCandidate)delete editor.backgroundCandidate.id;
          for(const scene of editor.scenes){delete scene.timelineTake;delete scene.voicePending;}
          if(body.type!=='presentation')return editor;
          try{return await decks.importRecipe(editor,id,body.sourceProjectId,projects.read);}
          catch{throw uiFailure('导入失败：本机找不到原项目课件或页面素材。JSON 不是完整备份，请先恢复原项目和数据目录。','project.missingDeck');}
        }:undefined;
        return response(res,201,await projects.create(body,prepare));
      }
      if(req.method==='GET')return response(res,200,await projects.list({
        jobs:async()=>jobIndex.list((await readdir(jobs)).filter(name=>jobPat.test(name))),
        queued:new Map((await operations.handle({action:'list'})).items?.filter(row=>row.job).map(row=>[row.job,row.rev])),
        statusFile,active,looks:()=>shelf({action:'list'}),selected:(pid,job)=>editions.activeOutput(pid,job)
      }));
    }
    const continuePortrait=/^\/api\/projects\/(p-[a-f0-9]{24})\/continue-portrait$/u.exec(path);
    if(post&&continuePortrait){
      const pid=continuePortrait[1],input=await readBody(req,2*1024*1024);
      const busy=()=>activeProject===pid||movingToTrash.has(pid)||editions.busy(pid)||operations.hasPending(pid);
      if(restoringDraft.has(pid)||busy())throw new ProjectError('项目正忙，请稍后检查。 / Project busy. Inspect later.',409);
      restoringDraft.add(pid);
      try{return response(res,200,await projects.continuePortrait(pid,input,{statusFile,busy}));}
      finally{restoringDraft.delete(pid);}
    }
    const projectPath=/^\/api\/projects\/(p-[a-f0-9]{24})(?:\/(archive|attach|trash))?$/u.exec(path);
    if(projectPath){
      const [,project,op]=projectPath;
      if(!op&&req.method==='GET')return response(res,200,await projects.read(project));
      if(!op&&post)return response(res,200,await projects.save(project,await readBody(req,2*1024*1024)));
      if(op==='archive'&&post)return response(res,200,await projects.archive(project,(await readBody(req)).archived));
      if(op==='trash'&&post){
        const change=await readBody(req);
        if(typeof change?.trashed!=='boolean')throw new ProjectError('回收站操作无效');
        if(movingToTrash.has(project)||restoringDraft.has(project))throw new ProjectError('项目状态正在变更，请稍后重试',409);
        if(change.trashed!==true)return response(res,200,await projects.trash(project,change));
        if((active&&activeProject===project)||editions.busy(project))throw new ProjectError('本项目还有任务正在运行，任务结束后再删除',409);
        movingToTrash.add(project);
        try{return response(res,200,await projects.trash(project,change));}finally{movingToTrash.delete(project);}
      }
      if(op==='attach'&&post){
        const {job}=await readBody(req);
        if(typeof job!=='string'||!jobPat.test(job))throw new ProjectError('任务编号无效');
        const owner=await projects.read(project);checkNotTrashed(owner);
        if(owner.archivedAt)throw new ProjectError('请先恢复目标项目',409);
        const prev=await statusFile(job);
        if(prev.projectId===project)return response(res,200,prev);
        if(prev.projectId||active===job)throw new ProjectError('任务已归属其他项目或仍在执行，不能移动',409);
        try{await writeFile(join(jobs,job,'project-owner.json'),JSON.stringify({projectId:project})+'\n',{flag:'wx',encoding:'utf8'});}
        catch(e){if(e.code==='EEXIST')throw new ProjectError('任务已经归档，请刷新',409);throw e;}
        jobIndex.attach(job,project);
        return response(res,200,{...prev,projectId:project});
      }
    }
    const editionRoute=/^\/api\/studio-versions\/(p-[a-f0-9]{24})(?:\/(j-[a-f0-9]{16})(?:\/(render|adopt))?)?$/u.exec(path);
    if(editionRoute){
      const [,pid,job,op]=editionRoute,owner=await projects.read(pid);
      checkNotTrashed(owner);
      if(owner.type!=='presentation'||owner.archivedAt)throw new ProjectError('仅当前可编辑的演示讲解项目可以改版',409);
      if(req.method==='GET'&&!op)return response(res,200,job?await editions.inspect(pid,job):await editions.library(pid));
      if(post&&job&&op==='render'){
        if(active===job)throw Error('这条口播任务正在调整质量，请稍等。');
        const body=await readBody(req,4096);
        checkNotTrashed(await projects.read(pid));
        return response(res,202,await editions.start(pid,job,body));
      }
      if(post&&job&&op==='adopt'){
        await editions.inspect(pid,job);
        return response(res,200,await editions.adopt(pid,job,(await readBody(req,1024)).id));
      }
    }
    if(post&&path==='/api/presentation/graphic'){
      const params=await readBody(req,256*1024),owner=await projects.read(params.projectId);
      if(owner.type!=='presentation'||owner.archivedAt)throw new ProjectError('仅可编辑演示项目 / Editable presentation required',409);
      assertPresentationMode(owner,'studio');
      const deck=await decks.read(params.deckId,owner.id);
      validateStudioEvidence(params,deck,params.pageNotes);
      return response(res,200,{graphic:checkGraphic(params.graphic)});
    }
    const deckRoute=/^\/api\/presentation\/(p-[a-f0-9]{24})\/(file|url|plan|deck)$/u.exec(path);
    if(deckRoute){
      const [,pid,action]=deckRoute,owner=await projects.read(pid);
      checkNotTrashed(owner);
      if(owner.type!=='presentation'||owner.archivedAt)throw new ProjectError('仅当前可编辑的演示讲解项目可使用课件',409);
      if(action==='deck'&&req.method==='GET')return response(res,200,await decks.read(url.searchParams.get('id'),pid));
      if(post&&['file','url'].includes(action)){
        if(deckImports)throw Error('有课件正在导入，请稍后');
        deckImports++;
        try{
          const params=action==='file'?{stream:req,ext:String(req.headers['x-avatar-deck-ext']||'').toLowerCase(),
            name:decodeURIComponent(String(req.headers['x-avatar-deck-name']||'').slice(0,1600))}:await readBody(req);
          if(action==='file'&&Number(req.headers['content-length']||0)>P_LIMIT.upload)throw Error('课件文件超过 48 MB');
          if(action==='url'&&typeof params.url!=='string')throw Error('请填写公开网页地址');
          return response(res,201,await decks.add(pid,{...params,graphicStyle:owner.draft.graphicStyle}));
        }finally{deckImports--;}
      }
      if(post&&action==='plan'){
        if(directors)return response(res,409,{error:'已有 AI 请求正在进行，请稍后再试。',errorId:'ai.busy'});
        directors++;
        try{
          const params=await readBody(req);
          assertPresentationMode(owner,params.mode);
          const deck=await decks.read(params.deckId,pid);
          return response(res,200,await planPresentation(params,deck));
        }finally{directors--;}
      }
    }
    if(post&&path==='/api/assets'){
      const ext=String(req.headers['x-avatar-ext']||'').toLowerCase().replace(/^\.jpeg$/u,'.jpg');const key=id('a')+ext;
      const maxBytes=video.test(ext)?512*1024*1024:limit;
      const invalid=`素材超过 ${maxBytes/1024/1024} MB 或格式不支持`;
      if(!assetPat.test(key)||Number(req.headers['content-length']||0)>maxBytes)throw Error(invalid);
      const temp=join(assets,key+'.part');let size=0;
      await pipeline(req,new Transform({transform(ch,enc,cb){size+=ch.length;cb(size>maxBytes?Error(invalid):null,ch);}}),createWriteStream(temp,{flags:'wx'}));
      if(!size)throw Error('素材为空');
      await rename(temp,join(assets,key));return response(res,201,{asset:key,url:`/assets/${key}`});
    }
    if(post&&path==='/api/video-reference'){
      const {source,mode,start,duration}=await readBody(req);
      if(!Object.hasOwn(referenceModes,mode))throw Error('未知参考素材类型');
      const input=await requireAsset(source,video,'自拍视频'), key=id('a')+referenceModes[mode].extension;
      const temp=join(assets,`${key.slice(0,18)}.working${referenceModes[mode].extension}`);
      try{
        const info=await makeVideoReference(assets,input,temp,{mode,start,duration});
        await rename(temp,join(assets,key));return response(res,201,{asset:key,url:`/assets/${key}`, ...info});
      }finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
    }
    if(post&&path==='/api/compile'){
      const p=normalizePlan(await readBody(req,2*1024*1024));
      return response(res,200,{plan:p,anchorPrompt:imagePrompt(p.stage),prompts:p.scenes.map(s=>({id:s.id,prompt:videoPrompt(s,{motionReference:motionReferenceFor(p,s),version:videoPromptVersionFor(p)})}))});
    }
    if(post&&path==='/api/prompts/preview')return response(res,200,previewVideoPrompt(await readBody(req)));
    if(post&&path==='/api/anchor/check'){
      const {asset,preview,legacyCrop}=await readBody(req),file=await requireAsset(asset,picture,'待验收定妆照');
      const shape=await imageShape(root,file,ANCHOR_RULES.approvedMin,'定妆照',true);
      const actual=anchorAspect(shape.width,shape.height);
      if(actual!=='4:3')shape.nativeAspect=actual;
      if(preview){
        const framing=normalizeAnchorFraming(actual==='4:3'&&legacyCrop!==undefined?
          {...preview,aspect:undefined,wideCropTop:legacyCrop}:preview);
        if(!framing.target)throw Error('请指定成片画幅 / Specify a delivery frame');
        if(actual!=='4:3'){
          if(frameAspect(framing.target)!==actual||framing.wideCropTop!==undefined)
            throw Error('该定妆照和当前镜位不匹配，请重新构图。 / Reframe this portrait for the selected shot.');
          framing.aspect=actual;
        }else delete framing.aspect;
        shape.preview=await portraitPreview(root,file,framing);
      }
      return response(res,200,shape);
    }
    if(post&&path==='/api/audio/info'){
      const {asset}=await readBody(req),file=await requireAsset(asset,audio,'片段音轨'),info=await probe(root,file);
      const stream=info.streams.find(s=>s.codec_type==='audio');
      const seconds=[stream?.duration,info.format?.duration].map(Number).find(value=>Number.isFinite(value)&&value>0);
      if(!stream||!Number.isFinite(seconds)||seconds<=0)throw Error('无法读取这段音轨的时长');
      let alignedSeconds=null;
      try{alignedSeconds=framePlan(Math.round(seconds*PROFILE.sampleRate)).seconds;}catch{}
      return response(res,200,{seconds,alignedSeconds,minSeconds:PROFILE.minSeconds,maxSeconds:PROFILE.maxSeconds});
    }
    if(post&&path==='/api/actions/validate'){
      const {cues,text}=await readBody(req);
      return response(res,200,{version:ACTION_VERSION,cues:actionCues(cues,text)});
    }
    if(post&&path==='/api/animations/video-info'){
      const {asset}=await readBody(req),source=await requireAsset(asset,video,'动画视频');
      const {duration}=await inspectVideoAnimationClip(root,source);
      return response(res,200,{duration});
    }
    if(post&&path==='/api/animations/html'){
      const {html}=await readBody(req,HTML_ANIMATION_MAX_BYTES*6+512),meta=inspectHtml(html);
      const asset=id('h')+'.html';await writeFile(join(htmlAssets,asset),html,{encoding:'utf8',flag:'wx'});
      return response(res,201,{asset,meta});
    }
    if(post&&path==='/api/animations/preview'){
      const {asset,start=0,seconds,layer='auto'}=await readBody(req),{html,meta}=await readAnimationHtml(asset);
      if(!['transparent','auto'].includes(layer))throw animationError('layerInvalid','不支持的预览类型');
      if(!Number.isFinite(start)||start<0||!Number.isFinite(seconds)||seconds<.25||seconds>15||start>300||meta.duration!==null&&start+seconds>meta.duration+.00001)
        throw animationError('rangeInvalid','动画预览取用区间无效');
      const fps=12,width=640,height=360,name='preview-'+sha(JSON.stringify([asset,start,seconds,width,height,fps,layer])).slice(0,24)+'.mp4';
      const file=join(htmlPreviews,name);
      if(!await exists(file)){
        if(htmlPreviewActive)throw animationError('previewBusy','有另一段 HTML 正在生成预览');
        htmlPreviewActive=true;
        const temp=join(htmlPreviews,id('render')+'.mp4');
        try{await renderHtmlAnimation({html,output:temp,start,seconds,width,height,viewportWidth:1280,viewportHeight:720,fps,checkerboard:layer==='transparent'});await rename(temp,file);}
        finally{htmlPreviewActive=false;await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
      }
      return response(res,200,{url:'/animation-preview/'+name,start,duration:seconds,frames:Math.ceil(seconds*fps-1e-8),fps});
    }
    if(post&&path==='/api/director/plan')return response(res,200,await directPlan(await readBody(req,128*1024)));
    if(post&&/^\/api\/director\/(preview|candidate|status|latest|brief|submit|frames|graphic)$/u.test(path)){
      const op=path.split('/').at(-1);
      return response(res,200,await director(op,await readBody(req,op==='submit'?768*1024:128*1024)));
    }
    if(post&&path==='/api/explainer/plan')return response(res,200,planExplainer(await readBody(req,128*1024)));
    if(post&&path==='/api/explainer/validate')return response(res,200,validateExplainerStoryboard(await readBody(req,128*1024)));
    if(post&&path==='/api/ai/models'){
      const params=await readBody(req,8192);
      return response(res,200,await listDirectorModels(params));
    }
    const assistant=post&&({'/api/ai/test':testDirector,'/api/actions/recommend':recommendActions,'/api/performance/plan':planPerformance,'/api/prompts/translate-actions':translatePromptActions,'/api/manuscript/plan':planManuscript})[path];
    if(assistant){
      const input=await readBody(req);
      if(directors)return response(res,409,{error:'已有 AI 请求正在进行，请稍后再试。',errorId:'ai.busy'});
      directors++;
      try{return response(res,200,await assistant(input));}finally{directors--;}
    }
    if(post&&path==='/api/jobs'){
      const body=await readBody(req,2*1024*1024);
      return response(res,202,await enroll(body,{projectRev:revision(body)}));
    }
    const recompose=/^\/api\/jobs\/(j-[a-f0-9]{16})\/recompose$/u.exec(path);
    const recomposeScene=/^\/api\/jobs\/(j-[a-f0-9]{16})\/recompose-scene$/u.exec(path);
    if(post&&recomposeScene){
      const job=recomposeScene[1],previous=await statusFile(job),body=await readBody(req,2*1024*1024),{plan:raw,projectId,scene}=body;
      const projectRev=revision(body);
      if(projectId)requireRevision(await projects.read(projectId),projectRev);
      const issue=()=>animationError('cannotReuseShot','口播已经改动，或没有可复用的已验收片段');
      if(!previous.projectId||previous.projectId!==projectId||!['full','test'].includes(previous.kind)||!['done','review'].includes(previous.status)||!/^\d\d$/u.test(scene||''))throw issue();
      const snapshot=await objectFile(join(jobs,job,'project.json'));
      const source=snapshot.reuseRecipe||snapshot.plan,next=normalizePlan(raw);
      const a=source.scenes.find(v=>v.id===scene), b=next.scenes[0],row=previous.quality?.rows?.[scene],adopted=row?.attempts?.find(v=>v.n===row.selected);
      // A post-only request must never fall through to H3, including for a
      // second edit of an already recomposed single scene.
      if(next.scenes.length!==1||source.mode!==next.mode||!next.consent||!next.voiceApproved||
         Boolean(source.presentation)!==Boolean(next.presentation)||Boolean(source.explainer)!==Boolean(next.explainer)||
         !a||!adopted||!Number.isSafeInteger(adopted.n)||!samePresenter(source,a,next,b))throw issue();
      const actual=snapshot.plan.scenes.find(v=>v.id===scene);
      let presenter=adopted.rawAsset||actual?.avatar;
      if(!presenter){
        const path=join(jobs,job,shotTag(scene,adopted.n)+'-raw.mp4');
        if(!await exists(path))throw issue();
        presenter=await registered(path);
      }
      await requireAsset(presenter,video,'已验收口播');
      const timing=await objectFile(join(jobs,job,'voice-'+scene+'.json'));
      const audio=timing.tail?.applied?await registered(join(jobs,job,'voice-'+scene+'-aligned.wav')):actual.audio;
      raw.scenes=[{...raw.scenes[0],audio,captionTrack:b.captionTrack?{...b.captionTrack,audio}:undefined,avatar:presenter,videoSource:'reuse'}];
      return response(res,202,await enroll({kind:'test',projectId,plan:raw},{reuseRecipe:next,projectRev}));
    }
    if(post&&recompose){
      const [,job]=recompose,previous=await statusFile(job),body=await readBody(req,2*1024*1024),{plan:raw,projectId}=body;
      const projectRev=revision(body);
      if(projectId)requireRevision(await projects.read(projectId),projectRev);
      if(!previous.projectId||previous.projectId!==projectId||previous.kind!=='full'||previous.partial||previous.status!=='done')throw Error('只可重合成本项目已完成的整片');
      const snapshot=await objectFile(join(jobs,job,'project.json'));
      const source=snapshot.reuseRecipe||snapshot.plan,newPlan=normalizePlan(raw);
      if(source.mode!==newPlan.mode||Boolean(source.presentation)!==Boolean(newPlan.presentation)||Boolean(source.explainer)!==Boolean(newPlan.explainer)||source.scenes.length!==newPlan.scenes.length)throw uiFailure('片段数量已变化，不能直接复用口播','jobs.reuseCount');
      // Old talking-head jobs keep the clean H3 file in the job directory rather
      // than registering a second copy. First validate the entire recipe without writes.
      const pending=new Map();
      for(const scene of source.scenes){
        const row=previous.quality?.rows?.[scene.id],used=row?.attempts?.find(t=>t.n===row.selected);
        if(!used||used.rawAsset||source.mode!=='talk'||!/^\d\d$/u.test(scene.id)||!Number.isSafeInteger(used.n))continue;
        if(scene.avatar){used.rawAsset=scene.avatar;continue;}
        const file=join(jobs,job,shotTag(scene.id,used.n)+'-raw.mp4');
        if(await exists(file)){
          const token='unregistered:'+scene.id;
          pending.set(token,file);used.rawAsset=token;
        }
      }
      const presenters=validateReuse(source,newPlan,previous.quality);
      if(!newPlan.consent||!newPlan.voiceApproved)throw uiFailure('请确认授权与音轨。','errors.consent');
      raw.scenes=await Promise.all(raw.scenes.map(async(s,i)=>{
        const original=snapshot.plan.scenes[i],ref=presenters[i];
        const avatar=pending.has(ref)?await registered(pending.get(ref)):ref;
        const timing=await objectFile(join(jobs,job,'voice-'+original.id+'.json'));
        // Once aligned, reuse the registered waveform even on later post-only edits.
        const audio=timing.tail?.applied?await registered(join(jobs,job,'voice-'+original.id+'-aligned.wav')):original.audio;
        const track=newPlan.scenes[i].captionTrack;
        return {...s,audio,captionTrack:track?{...track,audio}:undefined,avatar,videoSource:avatar?'reuse':'new'};
      }));
      return response(res,202,await enroll({kind:'full',projectId,plan:raw},{reuseRecipe:newPlan,projectRev}));
    }
    const qualityAction=/^\/api\/jobs\/(j-[a-f0-9]{16})\/quality\/(inspect|rerun|adopt)$/u.exec(path);
    if(post&&qualityAction){
      if(active)throw Error('正在执行其他任务，请等待完成');
      const [,job,action]=qualityAction,body=await readBody(req);
      const s=await statusFile(job),dir=join(jobs,job),snapshot=await objectFile(join(dir,'project.json'));
      if(!['test','full'].includes(s.kind)||!['done','review'].includes(s.status))throw Error('质量操作只适用于已生成或待验收的视频任务');
      const scene=videoScenes(s,snapshot.plan).find(sc=>sc.id===body.scene);
      const row=s.quality?.rows?.[body.scene];
      let op={type:action};
      if(action==='inspect'){
        if(!s.output)throw Error('请直接复核已经登记的片段候选');
      }else{
        if(!scene||!row)throw Error('先复查这条任务，或选择已有的片段');
        if(action==='rerun'){
          if(!row.rerunnable||!snapshot.plan.consent||!snapshot.plan.voiceApproved)throw Error('该素材不能用原任务重跑');
          const n=Math.max(0,...row.attempts.map(a=>a.n))+1;
          if(n>VIDEO_QC.maxAttempts)throw Error('已达到单段候选数量上限');
          op={...op,scene:scene.id,n};
        }else{
          const take=row.attempts.find(a=>a.n===body.attempt);
          if(!take||!canAdopt(take,body.confirmReview===true)||!take.part||!await exists(join(dir,take.part)))throw Error('候选不可采用，或需要先人工确认');
          if(row.selected===take.n)throw Error('该候选已选用');
          row.selected=take.n;take.humanConfirmed=take.status!=='pass';
          op={...op,scene:scene.id,n:take.n};
        }
      }
      if(s.projectId)requireRevision(await projects.read(s.projectId),action==='inspect'?undefined:revision(body),{consent:action!=='inspect'});
      if(active)throw Error('正在执行其他任务，请等待完成');
      startJob(job,s.projectId);
      beginRun(s,snapshot.plan,op);
      try{await update(s,{status:'running',error:'',qualityOperation:op,step:'已登记片段质量操作',...stepUI('jobs.qualityRegistered')});void work(s,snapshot);}
      catch(e){endJob();throw e;}
      return response(res,202,withProgress(s));
    }
    const retryAnchor=/^\/api\/jobs\/(j-[a-f0-9]{16})\/retry-anchor$/u.exec(path);
    if(post&&retryAnchor){
      if(active)throw Error('已有任务正在运行，请等它结束再重试');
      const retryOf=retryAnchor[1],old=await statusFile(retryOf);
      const body=await readBody(req),{projectId}=body;
      if(projectId&&old.projectId&&projectId!==old.projectId)throw new ProjectError('不能使用其他项目的任务直接登记重试',409);
      if(old.kind!=='anchor')throw Error('只能重试定妆照任务');
      const snapshot=await objectFile(join(jobs,retryOf,'project.json'));
      if(snapshot.anchorMethod==='cutout')throw Error('原照合成没有随机种子，调整构图或背景后请重新合成');
      if((body.extendBody??false)!==(snapshot.extendBody===true))
        throw Error('请重新确认是否补全上身；不能在重试时更换定妆方式 / Confirm body extension again. Do not change portrait methods on retry.');
      if(!snapshot.photo)throw Error('这条旧任务没有保存人物原照，不能原样重试');
      const previous=old.anchorSeed??snapshot.anchorSeed??(snapshot.background?PROFILE.anchorCompositeSeed:PROFILE.imageSeed);
      let anchorSeed;do{anchorSeed=randomBytes(4).readUInt32BE(0);}while(anchorSeed===previous);
      return response(res,202,await enroll({...snapshot,projectId:old.projectId||projectId},{retryOf,anchorSeed,projectRev:revision(body)}));
    }
    const resume=/^\/api\/jobs\/(j-[a-f0-9]{16})\/resume$/u.exec(path);
    if(post&&resume){
      if(active)throw Error('已有任务正在运行');const j=resume[1],s=await statusFile(j);
      if(!['error','running','paused'].includes(s.status)||!['full','test','voice-batch'].includes(s.kind))throw Error('只恢复未完成的视频或批量音轨任务；单次制图和试音请单独处理');
      const snapshot=await objectFile(join(jobs,j,'project.json'));
      const body=await readBody(req,1024),{retryFailedId}=body;
      if(s.projectId)requireRevision(await projects.read(s.projectId),revision(body),{consent:true});
      const failure=s.failedPrompt;
      if(failure||retryFailedId){
        if(!failure||failure.id!==retryFailedId||s.comfy?.[failure.slot]!==failure.id||
           s.status!=='error'||!['full','test'].includes(s.kind))throw uiFailure('请刷新后确认要重新计算的片段','jobs.retryChanged');
        const history=await api('/history/'+encodeURIComponent(failure.id));
        if(history[failure.id]?.status?.status_str!=='error')throw uiFailure('无法确认旧任务已经失败，未重复提交','jobs.retryUnknown');
        s.failedAttempts=[...(s.failedAttempts||[]),failure];
        delete s.comfy[failure.slot];
        delete s.failedPrompt;
      }
      if(failure&&s.projectId)requireRevision(await projects.read(s.projectId),revision(body),{consent:true});
      if(active)throw Error('已有任务正在运行');
      if(s.kind==='full'&&s.projectId&&operations.hasPending(s.projectId))throw Object.assign(new ProjectError('项目已排队，请先在运行中心取消等待。',409),{uiId:'jobs.alreadyQueued'});
      startJob(j,s.projectId);
      beginRun(s,snapshot.plan,s.qualityOperation);
      try{await update(s,{status:'running',error:'',errorId:undefined,step:failure?'重新计算失败的片段':s.kind==='voice-batch'?'正在恢复；已生成的音轨不重复计算':'恢复；已有 ComfyUI ID 不重复提交',
        ...stepUI(failure?'jobs.retryingFailed':s.kind==='voice-batch'?'jobs.resumedVoice':'jobs.resumed')});void work(s,snapshot);}catch(e){endJob();throw e;}
      return response(res,202,withProgress(s));
    }
    if(post)return response(res,404,{error:'未知操作'});
    if(!['GET','HEAD'].includes(req.method))return response(res,405,{error:'不支持该请求'});
    if(path==='/api/config')return response(res,200,{profile:PROFILE,serviceVersion:RELEASE_VERSION,serviceInstance,appUpdates:1,motion:MOTION,stage:STAGE,manuscript:MANUSCRIPT_PROFILE,videoTail:VIDEO_TAIL,presentationComposition:PRESENTATION_COMPOSITION,presentationModes:Object.keys(PRESENTATION_MODES),projectTrash:true,studioVersions:true,studioStyleFreeform:true,visualTemplates:true,themePackaging:true,backdrops:true,deskRig:1,graphics:1,portraitFraming:1,nativePortrait:1,bodyExtension:1,talkFormats:1,...studioMotionStatus(),uiLanguageDefault:process.env.AVATAR_SETUP_UI_LANGUAGE==='en'?'en':'zh',actionPlanner:{version:ACTION_VERSION,kinds:ACTIONS,moments:MOMENTS,max:MAX_CUES,providers:ACTION_PROVIDER_LABELS,defaultModel:DEFAULT_ACTION_MODEL}});
    if(path==='/api/health'){
      try{const sys=(await api('/system_stats')).system;const idle=await queueIdle();return response(res,200,{online:true,idle,version:sys.comfyui_version,torch:sys.pytorch_version,active});}
      catch(e){return response(res,200,{online:false,message:`请核对并启动本机现有 ComfyUI（${ORIGIN}）`,active});}
    }
    if(path==='/work-check.js'||path==='/first-project.js')return await serve(req,res,join(home,'dist',basename(path)));
    if(path==='/api/preflight')return response(res,200,{...await preflightReport(url.searchParams.get('scope')||'video'),profile:PROFILE.id});
    if(!post&&['/image-setup.js','/image-setup.css'].includes(path))return await serve(req,res,join(home,'dist',basename(path)));
    if(path==='/api/jobs'){
      const scope=url.searchParams.get('project');
      const watch=scope&&scope!=='unassigned'?new Set(editorJobIds((await projects.read(scope)).draft)):new Set();
      const names=(await readdir(jobs)).filter(x=>jobPat.test(x));
      const list=await jobIndex.list(names);
      if(scope===null)return response(res,200,(await jobIndex.load(list.slice(0,30),active)).map(withProgress));
      const review=scope!=='unassigned'&&url.searchParams.get('view')==='full';
      const matched=list.filter(j=>(!review||j.full)&&(scope==='unassigned'?!j.projectId:j.projectId===scope));
      const offset=Math.max(0,Math.floor(Number(url.searchParams.get('offset')))||0);
      const shown=await jobIndex.load(matched.slice(offset,offset+8),active),visible=new Set(shown.map(j=>j.id));
      const tracked=await jobIndex.load(list.filter(j=>watch.has(j.id)&&!visible.has(j.id)&&(!j.projectId||j.projectId===scope)),active);
      // The player and agents can resolve an off-page take from the timeline.
      // The adopted cut must be the same regardless of the current history page.
      await Promise.all([...shown,...tracked].filter(j=>PROJECT_ID.test(j.projectId)&&j.presentationMode==='studio'&&!j.partial&&j.kind==='full'&&j.status==='done').map(async j=>{
        const selected=await editions.activeOutput(j.projectId,j.id).catch(()=>null);
        if(selected&&selected!==j.output)j.studioAdopted=selected;
      }));
      return response(res,200,{items:shown.map(withProgress),tracked:tracked.map(withProgress),total:matched.length,active:active||null});
    }
    const asset=/^\/assets\/([^/]+)$/u.exec(path);
    if(asset&&assetPat.test(asset[1]))return await serve(req,res,join(assets,asset[1]));
    const media=/^\/media\/(j-[a-f0-9]{16})\/(final(?:-r\d{2,3})?\.mp4|anchor-draft\.png|framing-preview\.png|cutout-foreground\.png|background-draft\.png|voice-preview\.wav|take-\d\d(?:-a\d\d)?\.mp4|scene-\d\d(?:-a\d\d)?-raw\.mp4|project\.json)$/u.exec(path);
    if(media)return await serve(req,res,join(jobs,media[1],media[2]));
    const editionMedia=/^\/studio-media\/(p-[a-f0-9]{24})\/(j-[a-f0-9]{16})\/(v-[a-f0-9]{16})\/(final\.mp4|take-\d\d\.mp4)$/u.exec(path);
    if(editionMedia)return await serve(req,res,await editions.media(...editionMedia.slice(1)));
    const anim=/^\/animation-preview\/([^/]+)$/u.exec(path);
    if(anim&&animationPreviewPat.test(anim[1]))return await serve(req,res,join(htmlPreviews,anim[1]));
    if(['/','/app.js','/ai-settings.js','/audio-review.js','/voice-options.js','/still-review.js','/anchor-options.js','/project-types.js','/project-ui.js','/presentation-options.js','/graphic-editor.js','/graphic-options.js','/chart-art.js','/presentation-ui.js','/explainer-options.js','/explainer-ui.js','/studio-versions-ui.js','/studio-design.js','/output-options.js','/style.css','/ui-language.js','/ui-messages.js','/scene-timeline.js','/scene-timeline.css','/scene-workspace.js','/animation-ui.js','/portable-project.js','/caption-tools.js','/operations.js','/production-tools.js','/production-tools.css','/library-ux.js','/library-ux.css','/timeline-tools.js','/preview-ux.js','/preview-ux.css','/edit-state.js','/studio-shell.js','/studio-shell.css'].includes(path))return await serve(req,res,join(home,'dist',path==='/'?'index.html':basename(path)));
    return response(res,404,{error:'找不到该页面',errorId:'errors.missing'});
  }catch(e){if(!res.headersSent)response(res,e instanceof ProjectError?e.http:e.code==='ENOENT'?404:400,{error:e.message,...(e.uiId?{errorId:e.uiId,errorArgs:e.uiArgs}:{})});else res.end();}
  finally{finishOperation?.();}
});
const serviceInstance=sha(home+'\n'+root);
const routeUpdates=updateRoute({instance:serviceInstance,readBody,respond:response});
server.on('listening',()=>server.once('close',updates.schedule()));
const service=serviceControl({instance:serviceInstance,operations,server,readBody,respond:response,backendIdle:queueIdle,
  motionStatus:studioMotionStatus,checkMotion:studioRuntime,
  localBusy:()=>Boolean(active||htmlPreviewActive||directors||deckImports||movingToTrash.size||
    editions.isActive()||progress.snapshot().tasks.length)});
server.listen(port,'127.0.0.1',()=>console.log(`Bubu AI Avatar local: http://127.0.0.1:${server.address().port}/`));
await once(server,'listening');
if(process.env.BUBU_LAUNCHER_WORKER==='1'&&process.send){
  process.once('disconnect',()=>void service.launcherClosed().catch(()=>{}));
  if(process.connected)process.channel.unref();
  else await service.launcherClosed();
}
