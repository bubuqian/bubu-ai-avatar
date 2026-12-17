// Portable and read-only. Never launch, import, download or install a candidate app.
import {lstat,readFile} from 'node:fs/promises';
import {isAbsolute,join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const local=value=>typeof value==='string'&&isAbsolute(value)&&!/^[/\\]{2}|[\x00-\x1f]/u.test(value)
  &&(process.platform!=='win32'||/^[a-z]:[\\/][^:]*$/iu.test(value));
const regular=async path=>{
  try{return await lstat(path);}catch(e){if(e.code==='ENOENT')return null;throw e;}
};
export async function plainDirectory(path){
  if(!local(path))return false;
  const parts=[];
  for(let p=resolve(path);dirname(p)!==p;p=dirname(p))parts.unshift(p);
  for(const part of parts){
    const info=await regular(part);
    if(!info)return null;
    if(info.isSymbolicLink()||!info.isDirectory())return false;
  }
  return true;
}
export async function appAt(directory){
  if(!local(directory)||await plainDirectory(directory)!==true)return false;
  const skill=join(directory,'skills','avatar-studio');
  if(await plainDirectory(skill)!==true)return false;
  for(const name of ['agent.mjs','studio.cmd','INSTALL.md','install.mjs','connect-agent.mjs','setup-windows.mjs','skills/avatar-studio/SKILL.md']){
    const info=await regular(join(directory,name));
    if(!info?.isFile()||info.isSymbolicLink()||!info.size)return false;
  }
  return true;
}

// Read one fixed, per-user JSON record. A pointer is not proof of provenance.
export async function inspectLocation(app=null,env=process.env){
  const root=env.LOCALAPPDATA;
  const path=local(root)?join(root,'Bubu-AI-Avatar','app.json'):null;
  const invalid={path,status:'invalid'};
  if(!path)return invalid;
  try{
    if(await plainDirectory(dirname(path))===false)return invalid;
    const file=await regular(path);
    if(!file)return {path,status:'missing'};
    if(file.isSymbolicLink()||!file.isFile()||file.nlink!==1||file.size>32768)return invalid;
    const ref=JSON.parse(await readFile(path,'utf8'));
    if(ref?.version!==1||ref.app!=='bubu-ai-avatar'||!local(ref.directory)||
      Object.keys(ref).some(k=>!['version','app','directory'].includes(k)))return invalid;
    const directory=resolve(ref.directory);
    if(!await appAt(directory))return {path,status:'stale',directory};
    const canonical=p=>process.platform==='win32'?resolve(p).toLowerCase():resolve(p);
    const conflict=app&&canonical(app)!==canonical(directory);
    return {path,directory,status:conflict?'conflict':'unchanged'};
  }catch{return invalid;}
}

async function find(args){
  if(args.length&&(args.length!==2||args[0]!=='--app'||!local(args[1])))
    return {ok:false,status:'invalid-arguments',usage:'node locate.mjs [--app ABSOLUTE_APP_FOLDER]'};
  const explicit=args.length?resolve(args[1]):null;
  const location=await inspectLocation();
  const bundled=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
  let source='explicit',directory=explicit;
  if(!explicit){
    if(location.status==='unchanged'){
      directory=location.directory;source='remembered';
    }else if(location.status==='missing'&&await appAt(bundled)){
      directory=bundled;source='bundled';
    }else return {ok:false,status:location.status,location,next:'ask-for-app-folder'};
  }
  if(!await appAt(directory))return {ok:false,status:'incomplete',next:'verify-app-folder'};
  return {ok:true,status:'located',source,directory,entry:join(directory,'agent.mjs'),
    location:explicit?await inspectLocation(directory):location,next:'verify-source-then-check'};
}

if(import.meta.main){
  const result=await find(process.argv.slice(2)).catch(()=>({ok:false,status:'unreadable',next:'verify-app-folder'}));
  console.log(JSON.stringify(result,null,2));
  if(!result.ok)process.exitCode=1;
}
