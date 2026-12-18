import {stat} from 'node:fs/promises';
import {win32 as path} from 'node:path';
const file=async name=>{try{return (await stat(name)).isFile();}catch{return false;}};
const local=s=>typeof s==='string'&&/^[a-z]:[\\/]/iu.test(s)&&!s.includes('\0');
const desktopRoot=/[\\/]OpenAI\.Codex_[^\\/]+[\\/]app[\\/]codex\.exe$/iu;

// No Store/registry discovery. Only resolve a configured CLI, PATH or an npm install.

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

export function windowsCodexResolver({exists=file,arch=process.arch}={}){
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

    for(const prefix of [env.NPM_CONFIG_PREFIX,env.npm_config_prefix,env.APPDATA&&path.join(env.APPDATA,'npm')]){
      if(local(prefix))dirs.add(prefix);
    }
    for(const prefix of dirs){
      if(!await exists(path.join(prefix,'node_modules','@openai','codex','package.json')))continue;
      for(const exe of npmBins(prefix,arch))if(await exists(exe))return exe;
    }
    return '';
  };
}

const windows=windowsCodexResolver();
export async function findCodex(env=process.env){
  if(process.platform!=='win32')return env.AVATAR_CODEX_BIN||'codex';
  return windows(env);
}
export function missingCodex(){
  return Object.assign(Error('未找到 Codex CLI。使用网页 AI 时，请在 PATH 或 AVATAR_CODEX_BIN 指定 CLI 后重启应用。也可改用 API 或本地规则。'),{uiId:'ai.cliMissing'});
}
export async function requireCodex(){
  const exe=await findCodex();
  if(!exe)throw missingCodex();
  return exe;
}
