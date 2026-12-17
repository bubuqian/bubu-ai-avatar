import {execFile} from 'node:child_process';
import {stat} from 'node:fs/promises';
import {win32 as path} from 'node:path';
import {promisify} from 'node:util';

const run=promisify(execFile);
const file=async name=>{try{return (await stat(name)).isFile();}catch{return false;}};
const local=s=>typeof s==='string'&&/^[a-z]:[\\/]/iu.test(s)&&!s.includes('\0');
const desktopRoot=/[\\/]OpenAI\.Codex_[^\\/]+[\\/]app[\\/]codex\.exe$/iu;

// Read only Codex's current-user AppX registration. Unlike starting PowerShell,
// reg.exe does not initialize the user's profile or a module cache on first use.
async function installedDesktop(env){
  const root=env.SystemRoot||env.SYSTEMROOT;
  if(!local(root))return '';
  const reg=path.join(root,'System32','reg.exe');
  const packages='HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages';
  const query=async args=>(await run(reg,['query',...args],{windowsHide:true,timeout:3000,maxBuffer:32768,encoding:'utf8'})).stdout;
  try{
    const entries=await query([packages,'/f','OpenAI.Codex_*','/k']);
    const names=entries.split(/\r?\n/u).map(s=>path.basename(s.trim()))
      .filter(s=>/^OpenAI\.Codex_[\d.]+_(?:x64|arm64|x86|neutral)__2p2nqsd0c76g0$/iu.test(s))
      .sort((a,b)=>b.localeCompare(a,'en',{numeric:true}));
    for(const name of names){
      const value=await query([path.join(packages,name),'/v','PackageRootFolder']).catch(()=>'');
      const dir=value.match(/^\s*PackageRootFolder\s+REG_SZ\s+(.+)$/imu)?.[1]?.trim();
      if(local(dir)&&path.basename(dir)===name&&await file(path.join(dir,'app','resources','codex.exe')))return dir;
    }
  }catch{/* Optional installation not registered for this Windows account. */}
  return '';
}

// npm launchers are scripts. Resolve their native executable instead of
// invoking cmd.exe with user content, or relying on shell file associations.
function* npmBins(prefix,arch){
  const root=path.join(prefix,'node_modules','@openai');
  const target=arch==='arm64'?'aarch64-pc-windows-msvc':'x86_64-pc-windows-msvc';
  const pkg='codex-win32-'+arch;
  for(const folder of [pkg,path.join('codex','node_modules','@openai',pkg),'codex']){
    for(const dir of ['bin','codex'])yield path.join(root,folder,'vendor',target,dir,'codex.exe');
  }
}

export function windowsCodexResolver({exists=file,desktop=installedDesktop,arch=process.arch}={}){
  let cached='',pending;
  return async function locate(env=process.env){
    const configured=env.AVATAR_CODEX_BIN;
    const candidate=async p=>{
      if(!local(p)||!p.toLowerCase().endsWith('.exe'))return '';
      // Windows ignores casing: app\Codex.exe is the GUI, not the CLI.
      const exe=desktopRoot.test(p)?path.join(path.dirname(p),'resources','codex.exe'):p;
      return await exists(exe)?exe:'';
    };
    const explicit=await candidate(configured);
    if(explicit)return explicit;
    const dirs=new Set((env.Path??env.PATH??'').split(';').map(s=>s.trim().replace(/^"|"$/gu,'')).filter(local));
    for(const dir of dirs){
      const exe=await candidate(path.join(dir,'codex.exe'));
      if(exe)return exe;
    }
    if(cached&&await exists(cached))return cached;
    for(const prefix of [env.NPM_CONFIG_PREFIX,env.npm_config_prefix,env.APPDATA&&path.join(env.APPDATA,'npm')]){
      if(local(prefix))dirs.add(prefix);
    }
    for(const prefix of dirs){
      if(!await exists(path.join(prefix,'node_modules','@openai','codex','package.json')))continue;
      for(const exe of npmBins(prefix,arch))if(await exists(exe))return exe;
    }
    // Coalesce refreshes; never cache a miss or a vanished versioned path.
    pending??=desktop(env).then(async root=>{
      cached=local(root)?await candidate(path.join(root,'app','resources','codex.exe')):'';
      return cached;
    }).finally(()=>{pending=undefined;});
    return pending;
  };
}

const windows=windowsCodexResolver();
export async function findCodex(env=process.env){
  if(process.platform!=='win32')return env.AVATAR_CODEX_BIN||'codex';
  return windows(env);
}
export function missingCodex(){
  return Object.assign(Error('找不到 Codex CLI。请安装 Codex 桌面版或独立 CLI，然后刷新模型。'),{uiId:'ai.cliMissing'});
}
export async function requireCodex(){
  const exe=await findCodex();
  if(!exe)throw missingCodex();
  return exe;
}
