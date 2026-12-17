// Portable Windows setup. The BAT bootstrap needs no PowerShell script execution.
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {copyFile,mkdir,mkdtemp,rename,writeFile} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {dirname,join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {findCodex} from './codex-runtime.mjs';
import {detectPoppler} from './setup-pdf.mjs';
import {createInterface} from 'node:readline/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {isNativePath} from './runtime-paths.mjs';
import {GSAP_VERSION,HYPERFRAMES_VERSION,MOTION_REGISTRY,motionHome,validMotionLock} from './motion-runtime-paths.mjs';
import {eligibleNvidia,installNative,managedPaths,modelStatus,nativeRuntimeStatus,winsupport} from './setup-native.mjs';
import {S,chooseSetupLanguage,setupGuide,setupHandoff,setupLanguage,setupList,validSetupLanguage} from './setup-language.mjs';
import {setupReadiness,formatReadiness} from './setup-readiness.mjs';

const root=fileURLToPath(new URL('.',import.meta.url));
const data=resolve(process.env.AVATAR_STUDIO_DATA||join(root,'local-data')), reports=join(data,'setup');
const motionVendor=join(root,'vendor','motion');
const motionManifests=['package.json','package-lock.json'];
const configPath=join(root,'avatar-studio.local.json'), nodePath=join(root,'avatar-node.path');
const known=new Set(`AVATAR_COMFY_URL AVATAR_FFMPEG AVATAR_FFPROBE AVATAR_PDFINFO AVATAR_PDFTOPPM AVATAR_PDFTOTEXT AVATAR_SOFFICE
AVATAR_CODEX_BIN AVATAR_HYPERFRAMES_CLI AVATAR_HYPERFRAMES_GSAP AVATAR_HYPERFRAMES_BROWSER AVATAR_ENGINE_ROOT
AVATAR_VOX_PYTHON AVATAR_VOX_RUNTIME AVATAR_VOX_MODEL
AVATAR_MATTE_PYTHON AVATAR_MATTE_COMFY_ROOT AVATAR_MATTE_MODEL AVATAR_MATTE_STANDALONE AVATAR_QC_PYTHON`.split(/\s+/u));
const nativeKeys=new Set('AVATAR_ENGINE_ROOT AVATAR_VOX_PYTHON AVATAR_VOX_RUNTIME AVATAR_VOX_MODEL AVATAR_MATTE_PYTHON AVATAR_MATTE_COMFY_ROOT AVATAR_MATTE_MODEL AVATAR_MATTE_STANDALONE AVATAR_QC_PYTHON'.split(' '));
const exists=p=>{try{return Boolean(p)&&statSync(p).isFile();}catch{return false;}};
const folder=p=>{try{return Boolean(p)&&statSync(p).isDirectory();}catch{return false;}};
const absolute=p=>isNativePath(p)?resolve(p):'';
const validVar=v=>typeof v==='string'&&v.length<=2048&&!/[\x00-\x1f]/u.test(v);
const located=(...paths)=>paths.map(absolute).find(exists)||'';
const knownPath=(base,...rest)=>base?join(base,...rest):'';
const text=v=>String(v??'').replace(/[\x00-\x1f]/gu,' ').slice(0,240);
const stringify=v=>JSON.stringify(v,null,2)+'\n';
const flags=new Set(['checkonly','savedetected','includeh3image','installmotion','confirminstall','-launch','-launch-no-browser']);
const componentIds=new Set(['ffmpeg','pdf','motion','browser','python','vox','matte','alpha','qc']);
const options=new Set(['language','comfyurl','nodepath','ffmpegpath','ffprobepath','comfyroot','comfymodels','comfypython','voxroot','voxmodel','voxpython']);
function argsOf(args){
  const result=Object.create(null);
  for(let i=0;i<args.length;i++){
    const key=args[i].toLowerCase().replace(/^-/u,'');
    if(['installcomponents','confirminstall'].includes(key)&&!args[i].startsWith('-'))throw Error(S('componentUsage'));
    if(key==='installcomponents'){
      if(result.components)throw Error(S('componentUsage'));
      result.components=new Set((args[++i]||'').split(','));
    }else if(flags.has(key))result[key]=true;
    else if(options.has(key)&&args[i+1]&&!args[i+1].startsWith('-'))result[key]=args[++i];
    else if(key==='language')throw Error(S('language'));
    else throw Error(S('arg',{arg:text(args[i]),guide:setupGuide()}));
  }
  if(result.language&&!validSetupLanguage(result.language))throw Error(S('language'));
  if(result.components||result.confirminstall){
    if(!result.confirminstall||!result.components||
      Object.keys(result).some(k=>!['confirminstall','components','language','nodepath'].includes(k))||
      [...result.components].some(k=>!componentIds.has(k))||
      (result.components.has('python')&&!['vox','matte','qc','alpha'].some(k=>result.components.has(k))))throw Error(S('componentUsage'));
  }
  if(['checkonly','savedetected','installmotion'].filter(key=>result[key]).length>1)throw Error(S('exclusive'));
  return result;
}
function localUrl(raw){
  const match=/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})\/?$/u.exec(raw||'');
  if(!match||!Number(match[2])||Number(match[2])>65535)throw Error(S('localUrl'));
  return `http://${match[1]}:${Number(match[2])}`;
}
function readConfig(){
  if(!exists(configPath))return {version:1,variables:{}};
  let cfg;
  try{cfg=JSON.parse(readFileSync(configPath,'utf8'));}catch{throw Error(S('corruptConfig'));}
  if(cfg?.version!==1||!cfg.variables||typeof cfg.variables!=='object'||Array.isArray(cfg.variables))throw Error(S('badConfig'));
  return cfg;
}
function collectConfig(saved){
  const vars={};
  for(const key of known){
    const value=process.env[key]||saved.variables[key];
    if(validVar(value)&&value&&(!nativeKeys.has(key)||isNativePath(value)))vars[key]=key==='AVATAR_COMFY_URL'?localUrl(value):value;
  }
  return vars;
}
function info(bin,args,{env=process.env,timeout=5000,stdoutOnly=false}={}){
  if(!bin)return '';
  const result=spawnSync(bin,args,{cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024,timeout,env});
  if(result.status!==0)return '';
  // Version tools may write to stderr. Never merge diagnostics into a JSON payload.
  return (stdoutOnly?result.stdout:`${result.stdout||''}\n${result.stderr||''}`).trim();
}
const queryPath=name=>info('where.exe',[`$PATH:${name}`]).split(/\r?\n/u);
function packagePaths(prefix,name){
  const store=knownPath(process.env.LOCALAPPDATA,'Microsoft','WinGet','Packages'), found=[];
  if(!folder(store))return found;
  const walk=(dir,depth)=>{
    if(depth<0)return;
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      if(entry.isFile()&&entry.name.toLowerCase()===name.toLowerCase())found.push(join(dir,entry.name));
      else if(entry.isDirectory()&&!entry.isSymbolicLink()&&depth)walk(join(dir,entry.name),depth-1);
    }
  };
  try{for(const item of readdirSync(store,{withFileTypes:true}))
    if(item.isDirectory()&&item.name.toLowerCase().startsWith(prefix.toLowerCase()+'_'))walk(join(store,item.name),4);
  }catch{}
  return found;
}
function mediaStatus(opts,vars){
  const ffmpeg=located(opts.ffmpegpath,vars.AVATAR_FFMPEG,...queryPath('ffmpeg.exe'),...packagePaths('Gyan.FFmpeg','ffmpeg.exe'));
  const ffprobe=located(opts.ffprobepath,vars.AVATAR_FFPROBE,ffmpeg?join(dirname(ffmpeg),'ffprobe.exe'):'',
    ...queryPath('ffprobe.exe'),...packagePaths('Gyan.FFmpeg','ffprobe.exe'));
  const filters=info(ffmpeg,['-hide_banner','-filters']), encoders=info(ffmpeg,['-hide_banner','-encoders']);
  const missing=['subtitles','chromakey','despill'].filter(f=>!new RegExp(`^\\s*\\S+\\s+${f}\\s+`,'mu').test(filters));
  if(!/^\s*\S+\s+libx264\s+/mu.test(encoders))missing.push('libx264');
  if(!info(ffprobe,['-version']))missing.push('ffprobe');
  return {ffmpeg,ffprobe,missing,ready:!missing.length};
}
function pdfStatus(vars){
  return detectPoppler(vars,{absolute,exists,queryPath,packagePaths,info});
}
const pdfLabel=pdf=>S(pdf.ready?'popplerReady':pdf.canRender?'popplerNoText':'popplerMissing');
function motionLockReady(dir){
  try{return validMotionLock(...motionManifests.map(name=>JSON.parse(readFileSync(join(dir,name),'utf8'))));}catch{return false;}
}
import {detectMotion,installedMotion} from './motion-check.mjs';
const motionPins={hyperframes:HYPERFRAMES_VERSION,gsap:GSAP_VERSION};
async function motionStatus(vars){
  const installRoot=motionHome(process.env);
  const motion=await detectMotion(installRoot,vars,motionPins);
  return {...motion,registryPinsValid:motionLockReady(motionVendor)};
}
async function readComfy(url){
  try{
    const res=await fetch(url+'/system_stats',{signal:AbortSignal.timeout(1900),redirect:'error'});
    const {system}=res.ok?await res.json():{};
    if(system?.comfyui_version)return {url,version:text(system.comfyui_version),torch:text(system.pytorch_version)};
  }catch{}
  return null;
}
const runtimeVerified=detail=>detail.status==='python-runtime-verified';
// Interactive setup revisits the same components several times. Avoid rehashing
// all models and reimporting Python packages on each prompt.
const probes=new Map();
function probe(kind,names,run){
  const key=JSON.stringify([kind,...names]);
  if(!probes.has(key))probes.set(key,run());
  return probes.get(key);
}
const pythonStatus=(kind,exe,extra='')=>probe('py',[kind,exe,extra],()=>nativeRuntimeStatus(kind,exe,info,extra));
const checkModel=(kind,path)=>probe('model',[kind,path],()=>modelStatus(kind,path));
async function nativeHints(opts,vars){
  const managed=managedPaths();
  const comfyRoot=absolute(opts.comfyroot||vars.AVATAR_MATTE_COMFY_ROOT);
  const modelRoot=absolute(opts.comfymodels||knownPath(comfyRoot,'models'));
  const voiceRoot=absolute(opts.voxroot||vars.AVATAR_ENGINE_ROOT);
  const commonVoice=managed.vox;
  const voiceModel=absolute(opts.voxmodel||vars.AVATAR_VOX_MODEL||knownPath(voiceRoot,'models','VoxCPM2')||(folder(commonVoice)?commonVoice:''));
  const voiceRuntime=absolute(vars.AVATAR_VOX_RUNTIME||knownPath(voiceRoot,'apps','VoxCPM2','runtime_2_0_3'));
  const nativePython=basePythonCandidates();
  const voicePython=located(opts.voxpython,vars.AVATAR_VOX_PYTHON,knownPath(voiceRoot,'.venv','Scripts','python.exe'),managed.cuda,...nativePython);
  const standalone=absolute(vars.AVATAR_MATTE_STANDALONE)||(folder(managed.matte)?managed.matte:'');
  const matteWeight=located(vars.AVATAR_MATTE_MODEL,knownPath(modelRoot,'background_removal','birefnet-hr-matting.safetensors'));
  const matteCode=exists(knownPath(comfyRoot,'comfy','bg_removal_model.py'))&&exists(knownPath(comfyRoot,'comfy','background_removal','birefnet.json'));
  const useStandalone=Boolean(standalone&&(!matteCode||!matteWeight||vars.AVATAR_MATTE_STANDALONE)&&!opts.comfypython);
  const mattePinned=located(opts.comfypython,vars.AVATAR_MATTE_PYTHON,knownPath(comfyRoot,'.venv','Scripts','python.exe'));
  const matteManaged=useStandalone&&!mattePinned?[managed.cuda,managed.cpu]
    .filter(exists).find(exe=>runtimeVerified(pythonStatus('matte',exe))):'';
  const mattePython=located(mattePinned,matteManaged,...(useStandalone?[managed.cuda,managed.cpu]:[managed.cpu,managed.cuda]),...nativePython);
  // Reuse a working detector even when the first interpreter has an
  // incompatible OpenCV build. Never install into an external environment.
  const qcChoices=[...new Set([vars.AVATAR_QC_PYTHON,managed.cpu,mattePython,managed.cuda,voicePython,...nativePython]
    .filter(Boolean).map(absolute).filter(path=>/\.exe$/iu.test(path)&&exists(path)))];
  const qcpy=qcChoices.find(path=>runtimeVerified(pythonStatus('qc',path)))||qcChoices[0]||'';
  const matteProbe=pythonStatus(useStandalone?'matte':'comfyMatte',mattePython);
  const voiceProbe=pythonStatus('vox',voicePython,folder(voiceRuntime)?voiceRuntime:'');
  const qcProbe=pythonStatus('qc',qcpy);
  const alphaReady=runtimeVerified(pythonStatus('alpha',mattePython));
  const deskDetector=alphaReady&&runtimeVerified(pythonStatus('qc',mattePython))?'matte':
    alphaReady&&runtimeVerified(qcProbe)?'qc':'unavailable';
  const voiceFiles=await checkModel('vox',voiceModel);
  const matteFiles=useStandalone?await checkModel('matte',standalone):
    {filesFound:Boolean(matteCode&&matteWeight),integrity:matteCode&&matteWeight?'external':'incomplete'};
  if(mattePython&&alphaReady)vars.AVATAR_MATTE_PYTHON=mattePython;
  if(mattePython&&runtimeVerified(matteProbe)){
    if(useStandalone&&matteFiles.filesFound)vars.AVATAR_MATTE_STANDALONE=standalone;
    else if(!useStandalone&&matteCode&&matteWeight){
      delete vars.AVATAR_MATTE_STANDALONE;
      Object.assign(vars,{AVATAR_MATTE_COMFY_ROOT:comfyRoot,AVATAR_MATTE_MODEL:matteWeight});
    }
  }
  if(qcpy&&runtimeVerified(qcProbe))vars.AVATAR_QC_PYTHON=qcpy;
  if(voiceFiles.filesFound&&runtimeVerified(voiceProbe)){
    Object.assign(vars,{AVATAR_VOX_MODEL:voiceModel,AVATAR_VOX_PYTHON:voicePython});
    if(folder(voiceRoot))vars.AVATAR_ENGINE_ROOT=voiceRoot;
    if(folder(voiceRuntime))vars.AVATAR_VOX_RUNTIME=voiceRuntime;
  }
  return {modelRoot,matte:{codeDirectory:comfyRoot,python:mattePython,weight:useStandalone?knownPath(standalone,'model.safetensors'):matteWeight,
    mode:useStandalone?'standalone':'existing-comfy-library',codeFound:useStandalone?matteFiles.filesFound:matteCode,...matteFiles,alphaReady,deskDetector,...matteProbe},
    voice:{modelDirectory:voiceModel,python:voicePython,runtime:folder(voiceRuntime)?voiceRuntime:'',...voiceFiles,...voiceProbe},qc:{python:qcpy,...qcProbe}};
}
const install=(bin,args)=>new Promise((resolvePromise,reject)=>{
  if(!bin)return reject(Error(S('toolMissing',{guide:setupGuide()})));
  const proc=spawn(bin,args,{cwd:root,stdio:'inherit',windowsHide:true});
  proc.once('error',reject);proc.once('exit',code=>code===0?resolvePromise():reject(Error(S('installFailed',{code}))));
});
async function winget(id,extra=[]){
  const bin=located(...queryPath('winget.exe'),knownPath(process.env.LOCALAPPDATA,'Microsoft','WindowsApps','winget.exe'));
  await install(bin,['install','--id',id,'--exact','--source','winget','--no-upgrade',...extra]);
}
function basePythonCandidates(){
  return [...new Set([...queryPath('python.exe').filter(p=>!/[\\/]Microsoft[\\/]WindowsApps[\\/]/iu.test(p)),
    knownPath(process.env.LOCALAPPDATA,'Programs','Python','Python311','python.exe'),
    knownPath(process.env.ProgramFiles,'Python311','python.exe'),
    ...packagePaths('Python.Python.3.11','python.exe')].map(absolute).filter(exists))];
}
function basePython311(){
  return basePythonCandidates().find(p=>info(p,['-I','-c','import sys, platform; print(sys.version_info[:2] == (3, 11) and sys.prefix == sys.base_prefix and platform.machine().upper() == "AMD64")'])==='True')||'';
}
function nativeGpuLooksSuitable(){
  const nv=located(...queryPath('nvidia-smi.exe'),knownPath(process.env.SystemRoot,'System32','nvidia-smi.exe'),
    knownPath(process.env.ProgramFiles,'NVIDIA Corporation','NVSMI','nvidia-smi.exe'));
  return eligibleNvidia(info(nv,['--query-gpu=driver_version,compute_cap','--format=csv,noheader,nounits']));
}
async function nativeOptions(opts,vars,{yes,step,notify}){
  const canAuto=winsupport();
  if(!canAuto){notify(S('archUnsupported'));return;}
  const paths=managedPaths();
  const bootstrap=async()=>{
    let py=basePython311();
    if(!py&&await yes(S('installPython'),'python')){
      await winget('Python.Python.3.11',['--scope','user']);py=basePython311();
    }
    if(!py)throw Error(S('noPython'));
    return py;
  };
  const enabled=(feature,detail)=>runtimeVerified(detail)&&(feature==='qc'||detail.filesFound);
  const prompts={vox:'installVox',matte:'installMatte',alpha:'installAlpha',qc:'installQC'};
  for(const kind of ['vox','matte','alpha','qc']){
    if(opts.components&&!opts.components.has(kind))continue;
    const native=await nativeHints(opts,vars),existing=kind==='vox'?native.voice:kind==='alpha'?native.matte:native[kind];
    if(kind==='alpha'?existing.alphaReady:enabled(kind,existing))continue;
    if(kind!=='alpha'&&existing.integrity==='mismatch'){
      notify(S('noOverwrite',{name:existing.failedFile}));continue;
    }
    if(kind==='vox'&&!nativeGpuLooksSuitable()&&!runtimeVerified(existing)){
      notify(S('gpuSkip'));continue;
    }
    if(!await yes(S(prompts[kind]),kind))continue;
    await step(async()=>{
      const externalVoice=kind==='vox'&&runtimeVerified(existing)?existing:null;
      if(kind==='vox'&&!externalVoice&&!nativeGpuLooksSuitable())throw Error(S('gpuFail'));
      const chosen=await installNative(kind,{py:externalVoice?'':await bootstrap(),paths,info,run:install,notify,
        existingModel:existing.modelDirectory,useCudaMatte:exists(paths.cuda)&&nativeGpuLooksSuitable(),externalVoice});
      if(kind==='vox'){
        delete opts.voxpython;delete opts.voxmodel;
        if(!externalVoice){delete opts.voxroot;delete vars.AVATAR_ENGINE_ROOT;delete vars.AVATAR_VOX_RUNTIME;}
      }
      if(kind==='matte'||kind==='alpha')delete opts.comfypython;
      probes.clear();
      Object.assign(vars,chosen);
      notify(S('runtimePass'));
    });
  }
}
async function installMotion(motion){
  if(motion.cli&&motion.gsap)return;
  if(!motion.installRoot)throw Error(S('userDirMissing'));
  const npm=join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
  if(!exists(npm))throw Error(S('npmMissing'));
  if(folder(motion.installRoot))throw Error(S('motionExists'));
  if(!motion.registryPinsValid)throw Error(S('motionLock'));
  const parent=dirname(motion.installRoot);
  await mkdir(parent,{recursive:true});
  const staging=await mkdtemp(join(parent,'setup-motion-'));
  await Promise.all(motionManifests.map(name=>copyFile(join(motionVendor,name),join(staging,name))));
  if(!motionLockReady(staging))throw Error(S('motionLock'));
  await install(process.execPath,[npm,'ci','--prefix',staging,'--ignore-scripts','--engine-strict','--no-audit','--no-fund',
    `--registry=${MOTION_REGISTRY}`]);
  if(!installedMotion(staging,motionPins))throw Error(S('motionIncomplete'));
  if(folder(motion.installRoot))throw Error(S('motionRace'));
  await rename(staging,motion.installRoot);
}
async function safeWrite(dest,value){
  const pending=dest+'.'+randomUUID()+'.new';
  await writeFile(pending,value,{encoding:'utf8',flag:'wx'});
  await rename(pending,dest);
}
async function setup(opts,vars){
  if(process.platform!=='win32')throw Error(S('platform'));
  if(opts.components){
    // Only run explicitly approved installers. Neither save the detected configuration nor start services.
    const wants=id=>opts.components.has(id);
    if(wants('ffmpeg')&&!mediaStatus(opts,vars).ready)await winget('Gyan.FFmpeg');
    if(wants('pdf')&&!pdfStatus(vars).ready){
      await winget('oschwartz10612.Poppler');
      const after=pdfStatus(vars);
      if(!after.ready)throw Error(S('pdfRecheck',{missing:setupList(after.missing)}));
    }
    if(wants('motion'))await installMotion(await motionStatus(vars));
    if(wants('browser')&&!(await motionStatus(vars)).browser)await winget('Google.Chrome');
    if(['vox','matte','alpha','qc'].some(wants)){
      if(!winsupport())throw Error(S('archUnsupported'));
      await nativeOptions(opts,vars,{yes:(_,id)=>wants(id),step:fn=>fn(),notify:console.log});
    }
    console.log(S('componentRecheck'));
    return;
  }
  if(opts.installmotion){
    await installMotion(await motionStatus(vars));
    const motion=await motionStatus(vars);
    console.log(S(motion.found?'motionInstalled':'motionNeedsBrowser'));
    return;
  }
  const interactive=!opts.checkonly&&!opts.savedetected&&process.stdin.isTTY;
  if(!opts.checkonly&&!opts.savedetected&&!interactive)throw Error(S('interactive'));
  // Avoid configuring a second copy. Read-only probes and the launcher have separate paths.
  if(interactive){
    const {client}=await import('./agent-client.mjs');
    const studio=client(setupLanguage());
    try{await studio.identity();}
    catch{
      throw Error(studio.lang==='en'
        ?`Cannot confirm ${studio.base} belongs to this folder. Nothing installed or saved. If Bubu AI Avatar is running, use its original installation folder. For a read-only check, run Setup-Bubu-AI-Avatar.bat -CheckOnly.`
        :`无法确认 ${studio.base} 属于本目录，未补装组件或保存配置。如已运行布布 AI 数字人，请回到该应用的原安装目录。仅检查环境可运行 Setup-Bubu-AI-Avatar.bat -CheckOnly。`);
    }
  }
  const rl=interactive?createInterface({input:process.stdin,output:process.stdout}):null;
  const notify=line=>{if(!opts.checkonly)console.log(line);};
  const yes=async prompt=>rl&&/^(y|yes|是)$/iu.test((await rl.question(prompt+(setupLanguage()==='en'?' [y/N] ':' [是/y，否/N] '))).trim());
  const step=async fn=>{try{await fn();}catch(e){notify(S('optionalFailure',{detail:e.message}));}};
  try{
    let media=mediaStatus(opts,vars),pdf=pdfStatus(vars),motion=await motionStatus(vars);
    const arch=process.env.PROCESSOR_ARCHITEW6432||process.env.PROCESSOR_ARCHITECTURE||process.arch;
    notify(S('architecture',{arch,node:process.version}));
    if(/^arm64$/iu.test(arch)&&process.arch!=='arm64')notify(S('nodeArchWarn'));
    notify(S(media.ready?'ffmpegReady':'ffmpegMissing',{missing:setupList(media.missing)}));
    if(!media.ready&&await yes(S('promptMedia'))){
      await step(()=>winget('Gyan.FFmpeg'));media=mediaStatus(opts,vars);
      notify(S(media.ready?'ffmpegReady':'ffmpegMissing',{missing:setupList(media.missing)}));
    }
    notify(pdfLabel(pdf));
    if(!pdf.ready&&await yes(S('promptPDF'))){
      await step(()=>winget('oschwartz10612.Poppler'));pdf=pdfStatus(vars);
      notify(pdfLabel(pdf));
    }
    if(interactive&&(!motion.cli||!motion.gsap)&&await yes(S('promptMotion',{version:HYPERFRAMES_VERSION}))){
      await step(()=>installMotion(motion));motion=await motionStatus(vars);
    }
    if(interactive&&motion.cli&&motion.gsap&&!motion.browser&&await yes(S('promptBrowser'))){
      await step(()=>winget('Google.Chrome'));motion=await motionStatus(vars);
    }
    notify(S(motion.found?'motionReady':'motionMissing'));
    if(media.ffmpeg)vars.AVATAR_FFMPEG=media.ffmpeg;
    if(media.ffprobe)vars.AVATAR_FFPROBE=media.ffprobe;
    for(const [key,path] of Object.entries(pdf.paths))if(path)vars[key]=path;
    if(motion.found){
      vars.AVATAR_HYPERFRAMES_BROWSER=motion.browser;
      if(!motion.managedInstalled)Object.assign(vars,{AVATAR_HYPERFRAMES_CLI:motion.cli,AVATAR_HYPERFRAMES_GSAP:motion.gsap});
    }
    const codexExe=await findCodex({...process.env,AVATAR_CODEX_BIN:vars.AVATAR_CODEX_BIN});
    // An automatically detected app package moves on update. Report it but
    // keep only a working explicit override in the user's saved settings.
    if(vars.AVATAR_CODEX_BIN!==codexExe)delete vars.AVATAR_CODEX_BIN;
    const office=located(vars.AVATAR_SOFFICE,...queryPath('soffice.exe'),knownPath(process.env.ProgramFiles,'LibreOffice','program','soffice.exe'));
    if(office)vars.AVATAR_SOFFICE=office;

    let requested=opts.comfyurl?localUrl(opts.comfyurl):vars.AVATAR_COMFY_URL||'';
    let candidates=requested?[requested]:['http://127.0.0.1:8188','http://127.0.0.1:8000'];
    const reachable=(await Promise.all(candidates.map(readComfy))).filter(Boolean);
    let chosen=reachable.length===1?reachable[0]:null;
    if(!chosen&&rl){
      if(reachable.length>1)notify(S('multiple',{urls:setupList(reachable.map(x=>x.url))}));
      while(!chosen){
        const picked=(await rl.question(S('enterComfy'))).trim();
        if(!picked)break;
        try{requested=localUrl(picked);}catch(e){notify(e.message);continue;}
        chosen=await readComfy(requested);
        break; // A valid address can be saved even when the server is not running.
      }
    }
    if(chosen)vars.AVATAR_COMFY_URL=chosen.url;
    else if(requested)vars.AVATAR_COMFY_URL=requested;
    if(reachable.length>1&&!chosen&&!requested)notify(S('multipleSkipped'));
    const includeH3Image=Boolean(opts.includeh3image);
    let graphs=null;
    if(chosen){
      notify(S('comfyFound',chosen));
      const probeArgs=[join(root,'setup-comfy-check.mjs'),...(includeH3Image?['-IncludeH3Image']:[])];
      const output=info(process.execPath,probeArgs,{stdoutOnly:true,timeout:24000,env:{...process.env,AVATAR_COMFY_URL:chosen.url}});
      try{if(output)graphs=JSON.parse(output);}catch{}
      if(graphs)for(const [name,record] of Object.entries(graphs))notify(S('workflowLine',{name,state:record.status}));
      else notify(S('graphsUnknown'));
    }else notify(S('comfyMissing'));
    notify(S('nativeChecks'));
    if(interactive)await nativeOptions(opts,vars,{yes,step,notify});
    const {modelRoot,matte,voice,qc}=await nativeHints(opts,vars);
    const manifest=JSON.parse(readFileSync(join(root,'model-manifest.json'),'utf8'));
    const requestedFiles=manifest.artifacts.filter(item=>includeH3Image||item.optional!=='h3-image');
    const modelFiles=requestedFiles.map(({group,path,bytes,optional})=>{
      const base=group==='comfy'?modelRoot:voice.modelDirectory;
      const explicitMatte=group==='comfy'&&path==='background_removal/birefnet-hr-matting.safetensors'?matte.weight:'';
      const probe=explicitMatte||(base?join(base,path):'');
      let stat;try{if(probe)stat=statSync(probe);}catch{}
      const checked=group==='vox'?voice:explicitMatte?matte:null;
      const status=!probe?'path-not-configured':!stat?.isFile()?'missing':stat.size!==bytes?'size-mismatch':
        checked?.integrity==='verified'?'checksum-verified':
        checked?.integrity==='mismatch'&&(group!=='vox'||checked.failedFile===path)?'checksum-mismatch':'file-size-matches';
      return {group,path,expectedBytes:bytes,status,...(optional?{optional}:{})};
    });
    const describe=probe=>S(({
      'python-not-found':'pythonMissing','python-runtime-verified':'pythonFound','python-runtime-failed':'pythonFailed',
      'python-dependencies-missing':'pythonDepsMissing',
    })[probe.status]||'pythonUnknown',{missing:setupList(probe.missing||[])});
    const modelLabel=detail=>S(({verified:'verifiedModel',external:'externalModel',mismatch:'failedModel'})[detail.integrity]||'modelIncomplete',{name:detail.failedFile});
    notify(S('voiceStatus',{detail:describe(voice),weights:modelLabel(voice)}));
    notify(S('matteStatus',{detail:describe(matte),weights:modelLabel(matte)}));
    notify(S('qcStatus',{detail:describe(qc)}));
    const report={version:1,language:setupLanguage(),architecture:arch,node:{path:process.execPath,version:process.version,architecture:process.arch},ffmpeg:media,pdf,motion,
      codexExe,office,comfy:{chosen,reachable,requested,graphs,modelDirectory:modelRoot,...(includeH3Image?{includeH3Image}:{})},voice,matte,qc,modelFiles,gpuTest:'not-run',dataDirectory:data,reportDirectory:reports};
    report.readiness=setupReadiness(report);
    if(opts.checkonly){console.log(stringify(report).trimEnd());return;}
    const summary=formatReadiness(report.readiness);
    await mkdir(reports,{recursive:true});
    await safeWrite(join(reports,'Setup-Report.json'),stringify(report));
    await safeWrite(join(reports,'Setup-Readiness.txt'),summary+'\n');
    const guide=readFileSync(join(root,setupHandoff()),'utf8');
    const rows=modelFiles.map(r=>`- ${r.optional?S('optionalImageLabel'):''}${r.group}/${r.path} · ${r.expectedBytes} bytes · ${r.status}`).join('\n');
    const scope=S(includeH3Image?'imageProbeRequested':'standardScope');
    await safeWrite(join(reports,'COMFYUI-TO-CODEX.md'),scope+'\n\n'+guide+'\n'+S('reportSummary',{arch:text(arch),comfy:chosen?chosen.url+' · '+chosen.version:S('notConfirmed'),rows})+'\n');
    if(opts.savedetected||await yes(S('savePrompt'))){
      if(exists(configPath))await copyFile(configPath,join(reports,'Config-before-'+randomUUID()+'.json'));
      await safeWrite(configPath,stringify({version:1,uiLanguage:setupLanguage(),variables:vars}));
      // CMD can reliably read ordinary ASCII paths. Standard Unicode paths are still found by the launcher.
      if(/^[\x20-\x7e]+$/u.test(process.execPath)&&!/[%"!^]/u.test(process.execPath))await safeWrite(nodePath,process.execPath+'\r\n');
      notify(S('configSaved'));
    }
    notify('\n'+summary);
    notify(S('reportPath',{path:reports}));
    if(interactive){
      try{
        const {connectAgent}=await import('./connect-agent.mjs');
        await connectAgent({language:setupLanguage(),rl});
      }catch(error){
        const message=setupLanguage()==='en'
          ?'Optional agent connection was not completed. Check the package and permissions, then retry via Connect-Agent.bat.'
          :'可选的 Agent 连接未完成。请检查程序包和目录权限，之后可双击 Connect-Agent.bat 重试。';
        notify(message+' ['+(error.code||'error')+']');
      }
    }
  }finally{rl?.close();}
}
async function showBrowser(url){
  for(let i=0;i<25;i++){
    try{
      const res=await fetch(url+'api/config',{signal:AbortSignal.timeout(700),redirect:'error'});
      const c=res.ok?await res.json():null;
      if(c?.profile?.id?.startsWith('avatar-production@')){
        const p=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'});
        p.on('error',()=>{});p.unref();return;
      }
    }catch{}
    await delay(300);
  }
}
async function launch(opts,vars){
  const env={...process.env};
  for(const [key,value] of Object.entries(vars))process.env[key]=value;
  process.env.AVATAR_SETUP_UI_LANGUAGE=setupLanguage();
  const port=Number(process.env.AVATAR_STUDIO_PORT||8193);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error(S('badPort'));
  const url=`http://127.0.0.1:${port}/`;
  for(const name of ['ffmpeg','ffprobe']){
    const path=vars['AVATAR_'+name.toUpperCase()];
    if(path?!exists(path):!queryPath(name+'.exe').some(exists))console.warn(S('launchMissing',{name}));
  }
  const {launchStudio}=await import('./service-launch.mjs');
  await launchStudio({env,language:setupLanguage(),open:opts['-launch-no-browser']?null:()=>showBrowser(url),
    announce:()=>console.log(S('launching',{url}))});
}
try{
  const args=process.argv.slice(2),sw=args.findIndex(v=>/^-Language$/iu.test(v));
  const requested=sw>=0?args[sw+1]:process.env.AVATAR_SETUP_LANGUAGE;
  chooseSetupLanguage(requested);
  const opts=argsOf(args),saved=readConfig();
  chooseSetupLanguage(opts.language||(validSetupLanguage(requested)?requested:saved.uiLanguage));
  const vars=collectConfig(saved);
  if(opts['-launch']||opts['-launch-no-browser'])await launch(opts,vars);
  else {
    try{await setup(opts,vars);}
    finally{
      // Headless browser discovery may leave cleanup timers behind on Windows.
      // Bound only the standalone, one-shot setup CLI after its work has finished.
      // Never schedule an exit on the server launch path.
      if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
        await Promise.all([process.stdout,process.stderr].map(stream=>new Promise(done=>stream.write('',done))));
        setTimeout(()=>process.exit(process.exitCode??0),1200).unref();
      }
    }
  }
}catch(e){console.error(e.message);process.exitCode=1;}
