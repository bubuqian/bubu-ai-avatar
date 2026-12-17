// Same-computer side-by-side upgrade. The previous installation IS the backup.
// No fetching, no arbitrary command/script execution, no replacement of existing data.
import {copyFile,lstat,realpath,readdir,statfs,mkdir,mkdtemp,rename,rmdir,open,unlink} from 'node:fs/promises';
import {createReadStream,constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,relative,isAbsolute,resolve,sep} from 'node:path';
import {connect} from 'node:net';
import {pathToFileURL} from 'node:url';

const check=(ok,why)=>{if(!ok)throw Error(why)};
const stat=path=>lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e});
const separate=(a,b)=>{const rel=relative(a,b);return isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)};
const digest=async f=>{const h=createHash('sha256');for await(const chunk of createReadStream(f))h.update(chunk);return h.digest('hex')};
const safeNames=['local-data','avatar-studio.local.json','avatar-node.path'];
async function inventory(dir){
  const paths=[],entries=[];
  async function walk(rel){
    const item=await stat(join(dir,rel));
    check(item&&!item.isSymbolicLink()&&(item.isFile()||item.isDirectory()),'不支持链接或特殊文件 / Links or special files are unsupported');
    if(item.isFile())entries.push({rel,bytes:item.size,modified:item.mtimeMs});
    else{
      paths.push(rel);
      for(const name of (await readdir(join(dir,rel))).sort())await walk(join(rel,name));
    }
  }
  for(const name of safeNames)if(await stat(join(dir,name)))await walk(name);
  check(paths.includes('local-data'),'找不到原数据目录 / Missing local-data');
  return {paths,entries};
}
async function quiet(port){
  check(Number.isInteger(port)&&port>0&&port<65536,'无效端口 / Invalid port');
  const free=await new Promise(done=>{
    const socket=connect({host:'127.0.0.1',port});
    socket.setTimeout(1800);
    socket.once('error',e=>done(e.code==='ECONNREFUSED'));
    socket.once('connect',()=>{socket.destroy();done(false)});
    socket.once('timeout',()=>{socket.destroy();done(false)});
  });
  check(free,'请先退出工作室，确认端口空闲 / Stop the studio first and check its port');
}
export async function upgrade(from,{to=import.meta.dirname,apply=false,port=Number(process.env.AVATAR_STUDIO_PORT||8193)}={}){
  check(from&&!process.env.AVATAR_STUDIO_DATA,'自定义数据路径请手动备份 / Back up custom data roots manually');
  const src=await realpath(from),dest=await realpath(to);
  check(separate(src,dest)&&separate(dest,src),'需要两个独立目录 / Use separate installations');
  for(const dir of [src,dest])for(const name of ['server.mjs','dist/guide.js','Start-Bubu-AI-Avatar.bat']){
    const file=join(dir,name);
    check((await stat(file))?.isFile()&&await realpath(file)===file,'请指定工作室根目录 / Select the studio root');
  }
  const blank=async()=>{for(const name of safeNames)check(!await stat(join(dest,name)),'新版已有配置或数据，请使用空白新版 / Target already contains data or settings');};
  await blank();
  const inv=await inventory(src);
  const bytes=inv.entries.reduce((a,b)=>a+b.bytes,0);
  const disk=await statfs(dest);
  const info={apply,files:inv.entries.length,bytes,freeBytes:disk.bavail*disk.bsize,settings:inv.entries.some(f=>f.rel===safeNames[1])};
  if(!apply)return info;
  check(info.freeBytes>bytes+10485760,'空间不足 / Not enough disk space');
  await quiet(port);
  const lockFile=join(dest,'.upgrade-lock');
  const lock=await open(lockFile,'wx').catch(e=>{
    if(e.code==='EEXIST')throw Error('升级已在进行或上次未结束 / Upgrade in progress or interrupted');
    throw e;
  });
  let stage;
  try{
    await blank();
    const prior=(await readdir(dest)).find(f=>f.startsWith('.upgrade-private-'));
    if(prior)throw Error('请先检查未完成的私有副本 / Inspect previous private copy: '+prior);
    stage=await mkdtemp(join(dest,'.upgrade-private-'));
    await stageAndPublish(src,dest,stage,inv,port,blank);
    await rmdir(stage);
    return {...info,verified:true};
  }catch(e){
    if(stage)e.message+=' · 请检查私有暂存目录 / Check private staging: '+stage;
    throw e;
  }finally{
    await lock.close();await unlink(lockFile);
  }
}
async function stageAndPublish(src,dest,stage,inv,port,blank){
  for(const rel of inv.paths)await mkdir(join(stage,rel));
  for(const {rel} of inv.entries){
    const a=join(src,rel),b=join(stage,rel);
    check((await lstat(a)).isFile()&&await realpath(a)===a,'源文件变化 / Source changed');
    await copyFile(a,b,constants.COPYFILE_EXCL);
    check(await digest(a)===await digest(b),'校验失败 / Checksum failed');
  }
  check(JSON.stringify(inv)===JSON.stringify(await inventory(src)),'源文件已变化 / Source changed');
  await quiet(port);await blank();
  const moved=[];
  try{
    for(const name of [...safeNames].reverse())if(await stat(join(stage,name))){
      const target=join(dest,name);
      check(!await stat(target),'目标已变化 / Target changed');
      await rename(join(stage,name),target);moved.push(name);
    }
  }catch(e){
    for(const name of moved.reverse())await rename(join(dest,name),join(stage,name));
    throw e;
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [flag,source,opt,...extra]=process.argv.slice(2);
  try{
    check(flag==='--from'&&source&&(!opt||opt==='--apply')&&!extra.length,'用法 / Usage: node upgrade.mjs --from "OLD_FOLDER" [--apply]');
    console.log(await upgrade(source,{apply:opt==='--apply'}));
    console.log(opt?'原目录保留作备份。 / Old installation preserved.':'仅检查。确认同机复制数据和配置后再加 --apply。 / Dry run. Add --apply only to copy data and settings on the same PC.');
  }catch(e){console.error('升级未完成，旧版未修改 / Upgrade not completed. Original untouched.',e.message);process.exitCode=1;}
}
