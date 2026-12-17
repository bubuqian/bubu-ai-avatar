import {isAbsolute} from 'node:path';

const keys={vox:'AVATAR_VOX_PYTHON',matte:'AVATAR_MATTE_PYTHON',qc:'AVATAR_QC_PYTHON'};
export function isNativePath(value,platform=process.platform){
  return typeof value==='string'&&!/[\x00-\x1f"]/u.test(value)&&
    (platform==='win32'?/^[A-Za-z]:[\\/]/u.test(value):isAbsolute(value));
}
export function pythonFor(feature,{env=process.env,platform=process.platform}={}){
  const key=keys[feature],configured=(env[key]||'').trim();
  if(!configured)return platform==='win32'?'python.exe':'python3';
  if(platform==='win32'&&(!isNativePath(configured,platform)||!/\.exe$/iu.test(configured)))
    throw Error(`请将 ${key} 指向当前 Windows 磁盘上的 Python 可执行文件。`);
  return configured;
}
export function nativeSetting(key,env=process.env,platform=process.platform){
  const value=(env[key]||'').trim();
  if(value&&!isNativePath(value,platform))throw Error(`${key} 必须是本机原生目录或文件的绝对路径。`);
  return value;
}
