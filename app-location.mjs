// App-side only. The standalone Skill cannot write a location on its own.
import {mkdir,writeFile,rename,unlink,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {appAt,inspectLocation,plainDirectory} from './skills/avatar-studio/scripts/locate.mjs';

export {inspectLocation};
export async function rememberLocation({dir,env=process.env,expected,approved,replace=false,language='zh'}){
  const fail=()=>{throw Error(language==='en'?'Cannot safely save this location. Check the app and saved folder again.':'无法安全保存应用位置。请重新核对应用目录和已记录的路径。');};
  if(approved!==true||!expected||!await appAt(dir))fail();
  const verify=async()=>{
    const current=await inspectLocation(dir,env);
    if(!current.path||current.path!==expected.path||current.status!==expected.status||current.directory!==expected.directory)fail();
  };
  await verify();
  const {path,status}=expected;
  if(status==='unchanged')return {path,status,directory:resolve(dir)};
  const replacing=status==='stale'||status==='conflict';
  if(replacing?replace!==true:status!=='missing')fail();
  const folder=dirname(path);
  if(await plainDirectory(dirname(folder))!==true)fail();
  try{await mkdir(folder);}catch(e){if(e.code!=='EEXIST')throw e;}
  if(await plainDirectory(folder)!==true)fail();
  const directory=resolve(dir),body=JSON.stringify({version:1,app:'bubu-ai-avatar',directory})+'\n';
  if(Buffer.byteLength(body)>32768)fail();
  let backup;
  if(!replacing){
    await writeFile(path,body,{flag:'wx',mode:0o600});
  }else{
    const token=randomUUID(),pending=path+'.'+token+'.tmp';
    backup=path+'.'+token+'.bak';
    await writeFile(pending,body,{flag:'wx',mode:0o600});
    try{
      await verify();
      await copyFile(path,backup,constants.COPYFILE_EXCL);
      await verify();
      await rename(pending,path);
    }finally{await unlink(pending).catch(e=>{if(e.code!=='ENOENT')throw e;});}
  }
  const confirmed=await inspectLocation(dir,env);
  if(confirmed.status!=='unchanged')fail();
  return {path,status:replacing?'replaced':'saved',directory,backup};
}
