import {createHash,randomUUID} from 'node:crypto';
import {createReadStream,createWriteStream,readFileSync,statSync} from 'node:fs';
import {link,mkdir,statfs,unlink} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {S} from './setup-language.mjs';

const read=(file)=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const sources=read('./native-model-sources.json');
const GiB=1024**3;
const apparentFile=p=>{try{return p&&statSync(p).isFile();}catch{return false;}};
export const winsupport=(env=process.env)=>String(env.PROCESSOR_ARCHITEW6432||env.PROCESSOR_ARCHITECTURE||process.arch).toLowerCase().replace('amd64','x64')==='x64';
export function managedPaths(env=process.env){
  if(!env.LOCALAPPDATA)return {};
  const root=join(env.LOCALAPPDATA,'AvatarStudio');
  const cpuEnv=join(root,'Native','py311-cpu-v1'),cudaEnv=join(root,'Native','py311-cu128-v1');
  return {root,cpuEnv,cudaEnv,cpu:join(cpuEnv,'Scripts','python.exe'),cuda:join(cudaEnv,'Scripts','python.exe'),
    vox:join(root,'Models','VoxCPM2'),matte:join(root,'Models','BiRefNet-HR-5d6b6f8')};
}
export function modelFilesPresent(kind,root){
  return !!root&&sources[kind].files.every(([name,bytes])=>{
    try{const s=statSync(join(root,name));return s.isFile()&&s.size===bytes;}catch{return false;}
  });
}
export function modelURL(source,name){
  if(!/^[\w.-]+\/[\w.-]+$/u.test(source.repository)||!/^[a-f0-9]{40}$/u.test(source.revision)||!/^[\w.-]+\.(?:py|json|pth|safetensors)$/u.test(name))
    throw Error(S('modelSource'));
  return `https://huggingface.co/${source.repository}/resolve/${source.revision}/${name}`;
}
function checker(bytes,digest){
  const [type,hash]=digest.split(':');
  if(!Number.isSafeInteger(bytes)||bytes<=0||!((type==='sha256'&&/^[a-f0-9]{64}$/u.test(hash))||(type==='blob'&&/^[a-f0-9]{40}$/u.test(hash))))throw Error(S('digestManifest'));
  const h=createHash(type==='blob'?'sha1':'sha256');
  if(type==='blob')h.update(`blob ${bytes}\0`);
  let count=0;
  return {update(buf){count+=buf.length;if(count>bytes)throw Error(S('downloadSize'));h.update(buf);},
    matched(){return count===bytes&&h.digest('hex')===hash;}};
}
export async function matchesModelFile(file,bytes,digest){
  const c=checker(bytes,digest);
  try{
    if(!apparentFile(file)||statSync(file).size!==bytes)return false;
    for await(const chunk of createReadStream(file))c.update(chunk);
    return c.matched();
  }catch{return false;}
}
// Only the installer's own cache is pinned. A user-supplied model directory is not
// managed, altered or presented as checksum-verified by setup.
export async function modelStatus(kind,dir,managed=managedPaths()[kind]){
  if(!modelFilesPresent(kind,dir))return {filesFound:false,integrity:'incomplete'};
  if(!managed||relative(managed,dir))return {filesFound:true,integrity:'external'};
  for(const [name,size,digest] of sources[kind].files){
    if(!await matchesModelFile(join(dir,name),size,digest))
      return {filesFound:false,integrity:'mismatch',failedFile:name};
  }
  return {filesFound:true,integrity:'verified'};
}
export async function installModelFile(source,item,dir,{fetcher=fetch}={}){
  const [name,bytes,digest]=item,url=modelURL(source,name),target=join(dir,name);
  if(apparentFile(target)){
    if(await matchesModelFile(target,bytes,digest))return 'reused';
    throw Error(S('noOverwrite',{name}));
  }
  const partial=target+'.'+randomUUID()+'.download';
  const reader=checker(bytes,digest);
  try{
    const res=await fetcher(url,{signal:AbortSignal.timeout(3*60*60*1000),redirect:'follow'});
    if(!res.ok||!res.body)throw Error(S('downloadHTTP',{name,status:res.status}));
    await pipeline(Readable.fromWeb(res.body),new Transform({transform(chunk,_,cb){try{reader.update(chunk);cb(null,chunk);}catch(e){cb(e);}}}),createWriteStream(partial,{flags:'wx'}));
    if(!reader.matched())throw Error(S('modelDigest',{name}));
    await link(partial,target); // Atomic no-overwrite install within the same local filesystem.
    return 'installed';
  }finally{await unlink(partial).catch(()=>{});}
}
export const libraries={
  vox:['numpy','soundfile','torch','torchaudio','librosa','voxcpm'],
  comfyMatte:['numpy','PIL','torch'],
  matte:['numpy','PIL','torch','torchvision','transformers','timm','kornia','einops','safetensors'],
  alpha:['numpy','PIL'],
  qc:['numpy','cv2'],
};
const common=['numpy==1.26.4','Pillow==11.3.0'];
const layout=['transformers==4.57.6','safetensors==0.7.0','einops==0.8.1'];
const extras={vox:[...common,...layout,'librosa==0.11.0','soundfile==0.13.1','pydantic==2.11.10','tqdm==4.67.1'],
  matte:[...common,...layout,'timm==1.0.22','kornia==0.8.2'],alpha:common,qc:['numpy==1.26.4','opencv-python-headless==4.11.0.86']};
const imports={vox:'from voxcpm import VoxCPM; import numpy, soundfile, torch, torchaudio, librosa; librosa.resample(numpy.zeros(512), orig_sr=48000, target_sr=16000)',
  comfyMatte:'from PIL import Image; import numpy, torch',
  matte:'from transformers import AutoModelForImageSegmentation; import torch, torchvision, timm, kornia, PIL, numpy, einops, safetensors',
  alpha:'import numpy; from PIL import Image; assert Image.new("RGBA",(2,2)).mode == "RGBA"',
  qc:'import cv2, numpy; detector = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml"); assert not detector.empty(); detector.detectMultiScale(numpy.zeros((64,64), dtype=numpy.uint8), 1.10, 6, minSize=(40,40))'};
const offlineProbe={...process.env,HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',DO_NOT_TRACK:'1'};
export const readyCheck=(feature,py,info,external='')=>Boolean(py&&info(py,['-I','-B','-c',
  (external?'import sys; sys.path.insert(0,sys.argv[1]); ':'')+imports[feature]+(feature==='vox'?'; x = torch.ones(2, device="cuda"); assert x.sum().item() == 2':'')+'; print("AVATAR_NATIVE_OK")',external,
],{timeout:90000,env:offlineProbe}).split(/\r?\n/u).includes('AVATAR_NATIVE_OK'));

// Discovery is useful for explaining missing packages, not proof that the DLLs,
// CUDA, or the OpenCV cascade can actually be used. Cache only for this setup run.
export function nativeRuntimeStatus(feature,exe,info,extra=''){
  const modules=libraries[feature];
  if(!exe)return {status:'python-not-found',missing:modules};
  const probe="import importlib.util,json,sys; p=sys.argv[1]; sys.path.insert(0,p) if p else None; print(json.dumps([m for m in sys.argv[2:] if importlib.util.find_spec(m) is None]))";
  try{
    const missing=JSON.parse(info(exe,['-I','-B','-c',probe,extra,...modules],{env:offlineProbe}));
    if(Array.isArray(missing)&&missing.length)return {status:'python-dependencies-missing',missing};
  }catch{/* Some Python builds print warnings; still require an actual smoke test. */}
  const passed=readyCheck(feature,exe,info,extra);
  return {status:passed?'python-runtime-verified':'python-runtime-failed',missing:[]};
}
const torchCheck=(py,info)=>Boolean(info(py,['-I','-c','import torch; print("AVATAR_TORCH_OK")'],{timeout:30000}).includes('AVATAR_TORCH_OK'));
export function eligibleNvidia(output){
  return String(output).split(/\r?\n/u).some(line=>{const [driver,cap]=line.split(',').map(Number);return driver>=572.61&&cap>=8&&cap<=12.1;});
}
export async function installNative(kind,{py,paths,info,run,notify,existingModel='',useCudaMatte=false,externalVoice=null}){
  const reuseVoice=kind==='vox'&&Boolean(externalVoice?.python);
  if(!winsupport()||!paths.root||(!py&&!reuseVoice))throw Error(S('nativePlatform'));
  const usingCuda=kind==='vox'||(kind==='matte'&&useCudaMatte),env=usingCuda?paths.cudaEnv:paths.cpuEnv;
  const exe=reuseVoice?externalVoice.python:usingCuda?paths.cuda:paths.cpu;
  await mkdir(paths.root,{recursive:true});
  const free=await statfs(paths.root);
  const budgetGiB={vox:12,matte:5,alpha:2,qc:2}[kind];
  if(free.bavail*free.bsize<budgetGiB*GiB)throw Error(S('diskBudget',{gib:budgetGiB}));
  const pip=(index,...pkgs)=>run(exe,['-I','-m','pip','--isolated','--disable-pip-version-check','install','--no-input','--no-cache-dir','--only-binary=:all:',
    '--index-url',index,...pkgs]);
  if(!reuseVoice){
    if(!apparentFile(exe)){await mkdir(env,{recursive:true});await run(py,['-I','-m','venv',env]);}
    if((kind==='vox'||kind==='matte')&&!torchCheck(exe,info)){
      await pip(`https://download.pytorch.org/whl/${usingCuda?'cu128':'cpu'}`,'torch==2.9.1','torchvision==0.24.1',...(usingCuda?['torchaudio==2.9.1']:[]));
    }
    if(!readyCheck(kind,exe,info)){
      // Constraints prevent a transitive dependency from replacing the selected or already installed Torch.
      const constraints=new URL('./native-python-constraints.txt',import.meta.url);
      await pip('https://pypi.org/simple','-c',fileURLToPath(constraints),...extras[kind]);
      // Inference uses VoxCPM2 + librosa WAV input, no Gradio, fine-tuning, text normalizer, or ZipEnhancer.
      // Install the exact upstream wheel without pulling those unused extras/transitive source builds.
      if(kind==='vox')await pip('https://pypi.org/simple','--no-deps','--require-hashes','-r',fileURLToPath(new URL('./native-vox-wheel.txt',import.meta.url)));
    }
  }
  if(!readyCheck(kind,exe,info,reuseVoice?externalVoice.runtime:''))throw Error(S('nativeImport'));
  if(kind==='qc')return {AVATAR_QC_PYTHON:exe};
  if(kind==='alpha')return {AVATAR_MATTE_PYTHON:exe};
  const source=sources[kind];
  const model=kind==='vox'&&modelFilesPresent('vox',existingModel)?existingModel:paths[kind];
  if(!relative(paths[kind],model)){
    // Never use the size-only discovery result as permission to reuse managed files.
    await mkdir(model,{recursive:true});
    for(const item of source.files){
      notify(S('downloadModel',{name:item[0],size:Math.ceil(item[1]/1e6)}));
      await installModelFile(source,item,model);
    }
  }
  if(!modelFilesPresent(kind,model))throw Error(S('modelIncompleteError'));
  return kind==='vox'?{AVATAR_VOX_PYTHON:exe,AVATAR_VOX_MODEL:model}:{AVATAR_MATTE_PYTHON:exe,AVATAR_MATTE_STANDALONE:model};
}
